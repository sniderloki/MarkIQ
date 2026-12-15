import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-for-markiq-unit-tests-123456")

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from backend import config
from backend.main import app
from backend.services.analytics.analytics_service import summarize_performance
from backend.services.analytics.rules_engine import recommendations
from backend.services.visual_content.video_generator import validate_export_profile
from database.connection import Base, get_db
from database.models import ApprovalRequest, AuditLog, Campaign, ContentItem, MarketingChannel, Strategy


class AcceptanceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._tmp = tempfile.TemporaryDirectory()
        cls._orig_upload_dir = config.UPLOAD_DIR
        config.UPLOAD_DIR = Path(cls._tmp.name) / "uploads"
        config.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

        db_path = Path(cls._tmp.name) / "acceptance.db"
        cls.engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
        Base.metadata.create_all(bind=cls.engine)
        cls.SessionLocal = sessionmaker(bind=cls.engine, autoflush=False, autocommit=False, expire_on_commit=False)

        with cls.SessionLocal() as db:
            db.add_all([
                MarketingChannel(code="instagram", display_name="Instagram", is_supported=True),
                MarketingChannel(code="youtube", display_name="YouTube", is_supported=True),
            ])
            db.commit()

        def override_get_db():
            db = cls.SessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls):
        app.dependency_overrides.clear()
        config.UPLOAD_DIR = cls._orig_upload_dir
        cls.engine.dispose()
        cls._tmp.cleanup()

    def _register(self, email: str, business: str) -> tuple[dict, int]:
        res = self.client.post("/api/auth/register", json={
            "name": "Owner",
            "email": email,
            "password": "Password123!",
            "business": business,
            "industry": "SaaS",
            "business_type": "B2B",
            "country": "India",
            "description": "Automated marketing software for teams.",
            "target_audience": "Growth marketers and founders.",
        })
        self.assertEqual(res.status_code, 201, res.text)
        data = res.json()
        return {"Authorization": f"Bearer {data['access_token']}"}, data["organization"]["id"]

    def test_cross_org_isolation_strategy_approval_poster_video_export_publish(self):
        headers_a, org_a = self._register("orga@example.com", "Org A")
        headers_b, _ = self._register("orgb@example.com", "Org B")

        # Create campaign in Org A
        camp_res = self.client.post("/api/campaigns", headers=headers_a, json={
            "name": "Q4 Launch",
            "objective": "leads",
            "description": "Launch campaign",
            "channel_codes": ["youtube"],
        })
        self.assertEqual(camp_res.status_code, 201, camp_res.text)
        camp_id = camp_res.json()["id"]

        # Seed a draft strategy + draft content item + pending approval in Org A
        with self.SessionLocal() as db:
            yt = db.scalar(select(MarketingChannel).where(MarketingChannel.code == "youtube"))
            strat = Strategy(campaign_id=camp_id, version=1, status="draft", strategy_data={"summary": "Initial"})
            db.add(strat)
            db.flush()
            item = ContentItem(
                organization_id=org_a,
                campaign_id=camp_id,
                strategy_id=strat.id,
                channel_id=yt.id,
                title="Launch Teaser",
                content_type="video",
                body="Meet the fastest way to run campaigns.",
                hashtags=["#marketing", "#saas"],
                status="pending_approval",
            )
            db.add(item)
            db.flush()
            approval = ApprovalRequest(organization_id=org_a, content_item_id=item.id, status="pending")
            db.add(approval)
            db.commit()
            strat_id, item_id, approval_id = strat.id, item.id, approval.id

        # 1. Cross-org isolation: Org B cannot read/modify Org A's campaign, strategy, content, or approval
        self.assertEqual(self.client.get(f"/api/campaigns/{camp_id}", headers=headers_b).status_code, 404)
        self.assertEqual(self.client.get(f"/api/strategies/{strat_id}", headers=headers_b).status_code, 404)
        self.assertEqual(self.client.get(f"/api/content/{item_id}/export", headers=headers_b).status_code, 404)
        self.assertEqual(self.client.post(f"/api/approvals/{approval_id}", headers=headers_b, json={"decision": "approved"}).status_code, 404)

        # 2. Strategy edit & approve
        patch_res = self.client.patch(f"/api/strategies/{strat_id}", headers=headers_a, json={
            "strategy_data": {"summary": "Updated summary", "pillars": ["Speed", "Clarity"]},
        })
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.json()["strategy_data"]["summary"], "Updated summary")

        app_strat = self.client.post(f"/api/strategies/{strat_id}/approve", headers=headers_a, json={"comment": "Looks solid"})
        self.assertEqual(app_strat.status_code, 200)
        self.assertEqual(app_strat.json()["status"], "approved")

        # 3. Approval gate: unapproved content cannot generate poster, video, export, or publish
        self.assertEqual(self.client.post(f"/api/content/{item_id}/generate-poster", headers=headers_a, json={}).status_code, 409)
        self.assertEqual(self.client.post(f"/api/content/{item_id}/generate-video", headers=headers_a, json={}).status_code, 409)
        self.assertEqual(self.client.get(f"/api/content/{item_id}/export", headers=headers_a).status_code, 409)
        self.assertEqual(self.client.post(f"/api/content/{item_id}/publish", headers=headers_a, json={}).status_code, 409)

        # Approve the content item
        dec = self.client.post(f"/api/approvals/{approval_id}", headers=headers_a, json={"decision": "approved"})
        self.assertEqual(dec.status_code, 200)

        # 4. Poster generation succeeds after approval
        poster = self.client.post(f"/api/content/{item_id}/generate-poster", headers=headers_a, json={"width": 1080, "height": 1080, "cta": "Try free"})
        self.assertEqual(poster.status_code, 201, poster.text)
        self.assertEqual(poster.json()["width"], 1080)
        self.assertTrue((config.UPLOAD_DIR / poster.json()["path"]).exists())

        # 5. Video profile validation & mocked video generation
        self.assertEqual(validate_export_profile("youtube_short", 15)["height"], 1920)
        with self.assertRaises(ValueError):
            validate_export_profile("unknown_profile", 10)

        def fake_video(dest, *args, **kwargs):
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(b"ftypmp42")
            return {"width": 1080, "height": 1920, "duration_seconds": 9, "fps": 30, "profile": "youtube_short", "format": "mp4", "bytes": 8}

        with patch("backend.routers.content.generate_video", side_effect=fake_video):
            vid = self.client.post(f"/api/content/{item_id}/generate-video", headers=headers_a, json={"profile": "youtube_short", "duration_seconds": 9})
        self.assertEqual(vid.status_code, 201, vid.text)
        self.assertEqual(vid.json()["type"], "video")

        # 6. Manual export returns copy + both assets
        exp = self.client.get(f"/api/content/{item_id}/export", headers=headers_a)
        self.assertEqual(exp.status_code, 200)
        self.assertEqual(len(exp.json()["assets"]), 2)
        self.assertEqual(exp.json()["platform"], "youtube")

        # 7. Publishing without connected YouTube returns 409 (not silently succeeding)
        pub = self.client.post(f"/api/content/{item_id}/publish", headers=headers_a, json={})
        self.assertEqual(pub.status_code, 409)

        # Verify audit logs recorded
        with self.SessionLocal() as db:
            actions = [a.action for a in db.scalars(select(AuditLog).where(AuditLog.organization_id == org_a)).all()]
            self.assertIn("strategy.updated", actions)
            self.assertIn("strategy.approved", actions)
            self.assertIn("content.poster_generated", actions)
            self.assertIn("content.video_generated", actions)

    def test_analytics_and_rules_engine(self):
        rows = [{"impressions": 1000, "reach": 800, "clicks": 50, "engagements": 80, "conversions": 5, "spend": 100.0}]
        summary = summarize_performance(rows)
        self.assertEqual(summary["impressions"], 1000)
        self.assertAlmostEqual(summary["click_through_rate"], 0.05)
        recs = recommendations([{"channel": "youtube", "impressions": 1000, "clicks": 5, "engagements": 10, "spend": 200.0, "conversions": 0}])
        self.assertIsInstance(recs, list)


if __name__ == "__main__":
    unittest.main()
