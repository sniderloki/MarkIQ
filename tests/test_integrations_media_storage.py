import io
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-for-markiq-unit-tests-123456")

from cryptography.fernet import Fernet

os.environ.setdefault("YOUTUBE_TOKEN_ENCRYPTION_KEY", Fernet.generate_key().decode())

from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from backend import config
from backend.main import app
from backend.routers.integrations import _callback_redirect
from backend.services.token_vault import encrypt_secret
from campaign.execution import queue_content
from database.connection import Base, get_db
from database.models import (
    Campaign,
    CampaignChannel,
    CampaignExecution,
    CampaignMetric,
    ContentItem,
    MarketingChannel,
    PlatformConnection,
    User,
)

ALL_CHANNELS = [
    ("instagram", "Instagram"), ("facebook", "Facebook"), ("linkedin", "LinkedIn"),
    ("youtube", "YouTube"), ("x", "X"), ("tiktok", "TikTok"),
]


def png_bytes(width: int = 8, height: int = 8) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), "#FF7548").save(buf, format="PNG")
    return buf.getvalue()


def docx_bytes(text: str) -> bytes:
    from docx import Document
    doc = Document()
    doc.add_paragraph(text)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


class ApiTestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._tmp = tempfile.TemporaryDirectory()
        cls._orig_upload_dir = config.UPLOAD_DIR
        config.UPLOAD_DIR = Path(cls._tmp.name) / "uploads"
        config.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        cls._key = Fernet.generate_key().decode()
        os.environ["YOUTUBE_TOKEN_ENCRYPTION_KEY"] = cls._key
        cls._orig_cfg_key = getattr(config, "YOUTUBE_TOKEN_ENCRYPTION_KEY", None)
        config.YOUTUBE_TOKEN_ENCRYPTION_KEY = cls._key

        db_path = Path(cls._tmp.name) / "test.db"
        cls.engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
        Base.metadata.create_all(bind=cls.engine)
        cls.SessionLocal = sessionmaker(bind=cls.engine, autoflush=False, autocommit=False, expire_on_commit=False)

        with cls.SessionLocal() as db:
            existing = {c.code for c in db.scalars(select(MarketingChannel)).all()}
            db.add_all([
                MarketingChannel(code=code, display_name=name, is_supported=True)
                for code, name in ALL_CHANNELS if code not in existing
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
        config.YOUTUBE_TOKEN_ENCRYPTION_KEY = cls._orig_cfg_key
        cls.engine.dispose()
        cls._tmp.cleanup()

    def register(self, email: str, business: str) -> tuple[dict, int]:
        res = self.client.post("/api/auth/register", json={
            "name": "Owner", "email": email, "password": "Password123!",
            "business": business, "industry": "SaaS", "business_type": "B2B",
            "country": "India", "description": "Automated marketing software.",
            "target_audience": "Growth marketers.",
        })
        self.assertEqual(res.status_code, 201, res.text)
        data = res.json()
        return {"Authorization": f"Bearer {data['access_token']}"}, data["organization"]["id"]

    def create_campaign(self, headers: dict, name: str = "Campaign", channels: list[str] | None = None) -> int:
        res = self.client.post("/api/campaigns", headers=headers, json={
            "name": name, "channels": channels or [],
        })
        self.assertEqual(res.status_code, 201, res.text)
        return res.json()["id"]

    def create_content(self, headers: dict, campaign_id: int, **overrides) -> dict:
        payload = {"title": "Launch teaser", "body": "Meet MarkIQ.", "content_type": "post"}
        payload.update(overrides)
        res = self.client.post(f"/api/campaigns/{campaign_id}/content", headers=headers, json=payload)
        self.assertEqual(res.status_code, 201, res.text)
        return res.json()

    def set_item(self, item_id: int, **values):
        with self.SessionLocal() as db:
            item = db.get(ContentItem, item_id)
            for key, value in values.items():
                setattr(item, key, value)
            db.commit()

    def user_id_for(self, email: str) -> int:
        with self.SessionLocal() as db:
            return db.scalar(select(User.id).where(User.email == email))

    def channel_id(self, code: str) -> int:
        with self.SessionLocal() as db:
            return db.scalar(select(MarketingChannel.id).where(MarketingChannel.code == code))


class TestCorrectnessFixes(ApiTestCase):
    def test_callback_redirects_to_business_integrations(self):
        response = _callback_redirect(None, "connected")
        location = response.headers["location"]
        self.assertIn("/business/integrations?", location)
        self.assertIn("youtube=connected", location)

    def test_connected_status_queues_execution(self):
        headers, org = self.register("queue-connected@example.com", "Queue Connected")
        user_id = self.user_id_for("queue-connected@example.com")
        with self.SessionLocal() as db:
            campaign = Campaign(organization_id=org, created_by_user_id=user_id, name="Queue", status="approved")
            db.add(campaign)
            db.flush()
            channel = db.scalar(select(MarketingChannel).where(MarketingChannel.code == "youtube"))
            item = ContentItem(organization_id=org, campaign_id=campaign.id, channel_id=channel.id,
                               title="Video", body="Body", status="approved")
            db.add(item)
            db.add(PlatformConnection(organization_id=org, platform="youtube",
                                      external_account_id="chan-queue", status="connected"))
            db.flush()
            execution = queue_content(db, campaign, item)
            self.assertEqual(execution.status, "queued")

    def test_publish_reads_encrypted_token_fields(self):
        headers, org = self.register("publish-token@example.com", "Publish Token")
        campaign = self.create_campaign(headers)
        created = self.create_content(headers, campaign)
        yt_id = self.channel_id("youtube")
        rel = f"{org}/{campaign}/clip.mp4"
        video_path = config.UPLOAD_DIR / rel
        video_path.parent.mkdir(parents=True, exist_ok=True)
        video_path.write_bytes(b"\x00\x00\x00\x18ftypmp42")
        self.set_item(created["id"], channel_id=yt_id, status="approved", media_urls=[{
            "type": "video", "asset_type": "uploaded_video", "filename": "clip.mp4",
            "path": rel, "url": f"/uploads/{rel}",
        }])
        with self.SessionLocal() as db:
            db.add(PlatformConnection(
                organization_id=org, platform="youtube", external_account_id="chan-pub",
                status="connected", encrypted_access_token=encrypt_secret("access-token"),
                encrypted_refresh_token=encrypt_secret("refresh-token"),
            ))
            db.commit()
        with patch.object(config, "YOUTUBE_CLIENT_ID", "client-id"), \
                patch.object(config, "YOUTUBE_CLIENT_SECRET", "client-secret"), \
                patch("backend.routers.content.build", side_effect=RuntimeError("boom")):
            res = self.client.post(f"/api/content/{created['id']}/publish", headers=headers, json={})
        self.assertEqual(res.status_code, 502, res.text)
        self.assertIn("boom", res.text)


class TestStorageAndVideo(ApiTestCase):
    def test_campaign_poster_returns_unified_storage_metadata(self):
        headers, _ = self.register("poster-meta@example.com", "Poster Meta")
        campaign = self.create_campaign(headers)
        created = self.create_content(headers, campaign)
        self.set_item(created["id"], status="approved")
        res = self.client.post(f"/api/campaigns/{campaign}/generate-poster", headers=headers, json={
            "content_id": created["id"], "width": 400, "height": 400, "cta": "Go",
        })
        self.assertEqual(res.status_code, 201, res.text)
        asset = res.json()
        for key in ("path", "url", "storage", "type", "asset_type", "filename"):
            self.assertIn(key, asset)
        self.assertEqual(asset["type"], "image")
        self.assertEqual(asset["asset_type"], "generated_poster")
        self.assertEqual(asset["storage"], "local")
        self.assertTrue((config.UPLOAD_DIR / asset["path"]).exists())

    def test_campaign_upload_uses_storage_and_marks_video_type(self):
        headers, _ = self.register("upload-assets@example.com", "Upload Assets")
        campaign = self.create_campaign(headers, channels=["youtube"])
        png = png_bytes()
        res = self.client.post(f"/api/campaigns/{campaign}/assets", headers=headers,
                               files={"file": ("poster.png", png, "image/png")})
        self.assertEqual(res.status_code, 201, res.text)
        image_asset = res.json()
        self.assertEqual(image_asset["type"], "image")
        self.assertEqual(image_asset["asset_type"], "image")
        self.assertEqual(image_asset["storage"], "local")
        self.assertTrue((config.UPLOAD_DIR / image_asset["path"]).exists())

        mp4 = b"\x00\x00\x00\x18ftypmp42"
        res = self.client.post(f"/api/campaigns/{campaign}/assets", headers=headers,
                               files={"file": ("clip.mp4", mp4, "video/mp4")})
        self.assertEqual(res.status_code, 201, res.text)
        video_asset = res.json()
        self.assertEqual(video_asset["type"], "video")
        self.assertEqual(video_asset["asset_type"], "video")
        self.assertTrue((config.UPLOAD_DIR / video_asset["path"]).exists())

        org = self.client.get("/api/settings", headers=headers).json()["organization"]["id"]
        yt_id = self.channel_id("youtube")
        with self.SessionLocal() as db:
            db.add(PlatformConnection(organization_id=org, platform="youtube",
                                      external_account_id="chan-upload", status="connected"))
            db.commit()
        created = self.create_content(headers, campaign, media_urls=[video_asset])
        self.set_item(created["id"], channel_id=yt_id, status="approved")
        readiness = self.client.post(
            f"/api/campaigns/{campaign}/content/{created['id']}/youtube-readiness", headers=headers
        )
        self.assertEqual(readiness.status_code, 200, readiness.text)
        self.assertTrue(readiness.json()["checks"]["video_attached"], readiness.text)

    def test_export_derives_download_url_for_legacy_asset(self):
        headers, _ = self.register("export-legacy@example.com", "Export Legacy")
        campaign = self.create_campaign(headers)
        created = self.create_content(headers, campaign, media_urls=[{
            "type": "image", "asset_type": "uploaded_image", "filename": "legacy.png",
            "url": "/uploads/legacy/asset.png",
        }])
        self.set_item(created["id"], status="approved")
        res = self.client.get(f"/api/content/{created['id']}/export", headers=headers)
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["assets"][0]["download_url"], "/uploads/legacy/asset.png")

    def test_generate_video_reports_missing_ffmpeg(self):
        headers, _ = self.register("video-ffmpeg@example.com", "Video FFmpeg")
        campaign = self.create_campaign(headers)
        created = self.create_content(headers, campaign)
        self.set_item(created["id"], status="approved")
        with patch("backend.routers.content.generate_video",
                   side_effect=RuntimeError("FFmpeg is not installed or available on PATH.")):
            res = self.client.post(f"/api/content/{created['id']}/generate-video", headers=headers,
                                   json={"profile": "youtube_short", "duration_seconds": 9})
        self.assertEqual(res.status_code, 503, res.text)
        self.assertIn("FFmpeg", res.text)


class TestDocumentsAndAssets(ApiTestCase):
    def test_docx_extraction_and_knowledge_upload(self):
        from backend.services.marketing.document_context import extract_text_from_bytes
        extracted = extract_text_from_bytes(docx_bytes("Brand fact alpha"), "notes.docx")
        self.assertIn("Brand fact alpha", extracted)

        headers, _ = self.register("docx-upload@example.com", "DOCX Upload")
        res = self.client.post("/api/knowledge", headers=headers,
                               files={"file": ("notes.docx", docx_bytes("Brand fact alpha"), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")})
        self.assertEqual(res.status_code, 201, res.text)
        self.assertEqual(res.json()["status"], "ready")

        search = self.client.get("/api/knowledge/search", headers=headers, params={"q": "alpha"})
        self.assertEqual(search.status_code, 200, search.text)
        self.assertTrue(any("Brand fact alpha" in match for r in search.json() for match in r["matches"]))

        bad = self.client.post("/api/knowledge", headers=headers,
                               files={"file": ("bad.exe", b"MZ", "application/octet-stream")})
        self.assertEqual(bad.status_code, 415, bad.text)

    def test_pdf_extraction_and_knowledge_upload(self):
        from backend.services.marketing.document_context import extract_text_from_bytes
        page = MagicMock()
        page.extract_text.return_value = "PDF hello world"
        reader = MagicMock()
        reader.pages = [page]
        with patch("pypdf.PdfReader", return_value=reader):
            extracted = extract_text_from_bytes(b"%PDF-1.4", "brief.pdf")
        self.assertIn("PDF hello world", extracted)

        headers, _ = self.register("pdf-upload@example.com", "PDF Upload")
        with patch("backend.routers.knowledge.extract_text_from_bytes", return_value="PDF hello world"):
            res = self.client.post("/api/knowledge", headers=headers,
                                   files={"file": ("brief.pdf", b"%PDF-1.4", "application/pdf")})
        self.assertEqual(res.status_code, 201, res.text)
        self.assertEqual(res.json()["status"], "ready")

    def test_workspace_asset_upload_list_isolation_delete(self):
        headers, _ = self.register("assets-a@example.com", "Assets A")
        headers_b, _ = self.register("assets-b@example.com", "Assets B")
        png = png_bytes(16, 12)
        res = self.client.post("/api/assets", headers=headers, data={"asset_type": "logo"},
                               files={"file": ("logo.png", png, "image/png")})
        self.assertEqual(res.status_code, 201, res.text)
        logo = res.json()
        self.assertEqual(logo["asset_type"], "logo")
        self.assertEqual(logo["width"], 16)
        self.assertEqual(logo["height"], 12)
        self.assertTrue(logo["url"].startswith("/uploads/"))
        stored_path = config.UPLOAD_DIR / logo["path"]
        self.assertTrue(stored_path.exists())

        listed = self.client.get("/api/assets", headers=headers, params={"asset_type": "logo"})
        self.assertEqual(listed.status_code, 200, listed.text)
        self.assertEqual([a["id"] for a in listed.json()], [logo["id"]])
        self.assertEqual(self.client.get("/api/assets", headers=headers_b).json(), [])
        self.assertEqual(self.client.delete(f"/api/assets/{logo['id']}", headers=headers_b).status_code, 404)

        bad = self.client.post("/api/assets", headers=headers, data={"asset_type": "logo"},
                               files={"file": ("bad.exe", b"MZ", "application/octet-stream")})
        self.assertEqual(bad.status_code, 415, bad.text)

        removed = self.client.delete(f"/api/assets/{logo['id']}", headers=headers)
        self.assertEqual(removed.status_code, 204, removed.text)
        self.assertFalse(stored_path.exists())
        self.assertEqual(self.client.get("/api/assets", headers=headers).json(), [])

    def test_poster_uses_workspace_logo(self):
        headers, _ = self.register("logo-poster@example.com", "Logo Poster")
        res = self.client.post("/api/assets", headers=headers, data={"asset_type": "logo"},
                               files={"file": ("logo.png", png_bytes(), "image/png")})
        self.assertEqual(res.status_code, 201, res.text)
        campaign = self.create_campaign(headers)
        created = self.create_content(headers, campaign)
        self.set_item(created["id"], status="approved")
        captured = []

        def spy(destination, headline, description="", cta="Learn more",
                size=(1080, 1350), background="#111315", accent="#FF7548",
                logo_path=None, image_path=None):
            captured.append(logo_path)
            destination.parent.mkdir(parents=True, exist_ok=True)
            Image.new("RGB", size, background).save(destination, format="PNG")
            return {"width": size[0], "height": size[1], "format": "PNG"}

        with patch("backend.services.visual_content.poster_assets.generate_poster", side_effect=spy):
            poster = self.client.post(f"/api/campaigns/{campaign}/generate-poster", headers=headers, json={
                "content_id": created["id"], "width": 400, "height": 400, "cta": "Go",
            })
        self.assertEqual(poster.status_code, 201, poster.text)
        self.assertEqual(len(captured), 1)
        self.assertIsNotNone(captured[0])
        self.assertTrue(Path(captured[0]).exists())


class TestProvidersAndMetricSync(ApiTestCase):
    def test_provider_catalog_and_connect_errors(self):
        headers, _ = self.register("providers@example.com", "Providers")
        with patch.object(config, "INSTAGRAM_CLIENT_ID", None), \
                patch.object(config, "INSTAGRAM_CLIENT_SECRET", None):
            res = self.client.get("/api/integrations/providers", headers=headers)
        self.assertEqual(res.status_code, 200, res.text)
        providers = {p["platform"]: p for p in res.json()}
        self.assertTrue({"youtube", "instagram", "facebook", "linkedin", "x", "tiktok"} <= set(providers))
        self.assertTrue(providers["youtube"]["supports_publish"])
        self.assertFalse(providers["instagram"]["supports_publish"])
        self.assertFalse(providers["instagram"]["configured"])

        with patch.object(config, "LINKEDIN_CLIENT_ID", None), \
                patch.object(config, "LINKEDIN_CLIENT_SECRET", None):
            missing = self.client.get("/api/integrations/linkedin/connect", headers=headers)
        self.assertEqual(missing.status_code, 503, missing.text)
        self.assertIn("LINKEDIN_CLIENT_ID", missing.text)

        with patch.object(config, "LINKEDIN_CLIENT_ID", "id"), \
                patch.object(config, "LINKEDIN_CLIENT_SECRET", "secret"):
            unsupported = self.client.get("/api/integrations/linkedin/connect", headers=headers)
        self.assertEqual(unsupported.status_code, 501, unsupported.text)

        unknown = self.client.get("/api/integrations/nope/connect", headers=headers)
        self.assertEqual(unknown.status_code, 404, unknown.text)

    def test_metrics_sync_upserts_youtube_statistics(self):
        headers, org = self.register("sync-metrics@example.com", "Sync Metrics")
        campaign = self.create_campaign(headers, channels=["youtube"])
        yt_id = self.channel_id("youtube")
        with self.SessionLocal() as db:
            cc = db.scalar(select(CampaignChannel).where(
                CampaignChannel.campaign_id == campaign, CampaignChannel.channel_id == yt_id))
            item = ContentItem(organization_id=org, campaign_id=campaign, channel_id=yt_id,
                               title="Video", body="Body", status="published")
            db.add(item)
            db.flush()
            db.add(CampaignExecution(campaign_id=campaign, content_item_id=item.id,
                                     campaign_channel_id=cc.id, status="published",
                                     external_post_id="vid123"))
            db.add(PlatformConnection(
                organization_id=org, platform="youtube", external_account_id="chan-sync",
                status="connected", encrypted_access_token=encrypt_secret("access-token"),
                encrypted_refresh_token=encrypt_secret("refresh-token"),
            ))
            db.commit()
            cc_id = cc.id

        fake_yt = MagicMock()
        fake_yt.videos.return_value.list.return_value.execute.return_value = {
            "items": [{"id": "vid123", "statistics": {"viewCount": "1000", "likeCount": "50", "commentCount": "5"}}]
        }
        with patch.object(config, "YOUTUBE_CLIENT_ID", "cid"), \
                patch.object(config, "YOUTUBE_CLIENT_SECRET", "sec"), \
                patch("backend.routers.campaigns.build", return_value=fake_yt):
            res = self.client.post(f"/api/campaigns/{campaign}/metrics/sync", headers=headers)
        self.assertEqual(res.status_code, 200, res.text)
        payload = res.json()
        self.assertEqual(payload["synced_videos"], 1)
        self.assertEqual(payload["channels"][0]["channel"], "youtube")
        self.assertEqual(payload["channels"][0]["impressions"], 1000)
        self.assertEqual(payload["channels"][0]["engagements"], 55)

        with self.SessionLocal() as db:
            row = db.scalar(select(CampaignMetric).where(CampaignMetric.campaign_channel_id == cc_id))
            self.assertIsNotNone(row)
            self.assertEqual(row.impressions, 1000)
            self.assertEqual(row.reach, 1000)
            self.assertEqual(row.engagements, 55)

    def test_metrics_sync_requires_published_content_and_connection(self):
        headers, _ = self.register("sync-empty@example.com", "Sync Empty")
        campaign = self.create_campaign(headers)
        res = self.client.post(f"/api/campaigns/{campaign}/metrics/sync", headers=headers)
        self.assertEqual(res.status_code, 422, res.text)

        headers_b, org_b = self.register("sync-noconn@example.com", "Sync No Conn")
        campaign_b = self.create_campaign(headers_b)
        with self.SessionLocal() as db:
            db.add(CampaignExecution(campaign_id=campaign_b, status="published", external_post_id="vid999"))
            db.commit()
        res = self.client.post(f"/api/campaigns/{campaign_b}/metrics/sync", headers=headers_b)
        self.assertEqual(res.status_code, 409, res.text)


if __name__ == "__main__":
    unittest.main()
