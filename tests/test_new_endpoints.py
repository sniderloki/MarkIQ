import os
import tempfile
import unittest
from pathlib import Path

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-for-markiq-unit-tests-123456")

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from backend.main import app
from database.connection import Base, get_db
from database.models import (
    ApprovalRequest,
    AuditLog,
    Campaign,
    CampaignExecution,
    ContentItem,
    MarketingChannel,
    OrganizationMember,
    Subscription,
    User,
)


class ApiTestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._tmp = tempfile.TemporaryDirectory()
        db_path = Path(cls._tmp.name) / "test.db"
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
        cls.engine.dispose()
        cls._tmp.cleanup()

    def register(self, email: str, business: str) -> tuple[dict, int]:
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

    def create_campaign(self, headers: dict, name: str = "Campaign") -> int:
        res = self.client.post("/api/campaigns", headers=headers, json={"name": name, "channel_codes": []})
        self.assertEqual(res.status_code, 201, res.text)
        return res.json()["id"]

    def seed_approval(self, org_id: int, campaign_id: int, approval_status: str = "pending",
                      item_status: str = "pending_approval") -> tuple[int, int]:
        with self.SessionLocal() as db:
            item = ContentItem(organization_id=org_id, campaign_id=campaign_id, title="Draft",
                               body="Draft copy", status=item_status)
            db.add(item)
            db.flush()
            approval = ApprovalRequest(organization_id=org_id, content_item_id=item.id, status=approval_status)
            db.add(approval)
            db.commit()
            return item.id, approval.id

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

    def add_existing_member(self, org_id: int, user_id: int, role: str = "member") -> None:
        with self.SessionLocal() as db:
            db.add(OrganizationMember(organization_id=org_id, user_id=user_id, role=role, status="active"))
            db.commit()


class TestApprovalsBatch(ApiTestCase):
    def test_counts_are_org_scoped(self):
        headers_a, org_a = self.register("counts-a@example.com", "Counts A")
        headers_b, org_b = self.register("counts-b@example.com", "Counts B")
        campaign_a = self.create_campaign(headers_a)
        campaign_b = self.create_campaign(headers_b)
        self.seed_approval(org_a, campaign_a, "pending")
        self.seed_approval(org_a, campaign_a, "pending")
        self.seed_approval(org_a, campaign_a, "approved")
        self.seed_approval(org_b, campaign_b, "pending")

        res = self.client.get("/api/approvals/counts", headers=headers_a)
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json(), {"pending": 2, "approved": 1, "rejected": 0})

        res_b = self.client.get("/api/approvals/counts", headers=headers_b)
        self.assertEqual(res_b.status_code, 200, res_b.text)
        self.assertEqual(res_b.json(), {"pending": 1, "approved": 0, "rejected": 0})

    def test_batch_approve_is_atomic_and_settles_campaign(self):
        headers, org = self.register("batch-ok@example.com", "Batch OK")
        campaign = self.create_campaign(headers)
        _, approval_one = self.seed_approval(org, campaign)
        _, approval_two = self.seed_approval(org, campaign)

        res = self.client.post("/api/approvals/batch", headers=headers, json={
            "approval_ids": [approval_one, approval_two],
            "decision": "approved",
        })
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["updated"], 2)
        self.assertEqual({a["status"] for a in res.json()["approvals"]}, {"approved"})

        with self.SessionLocal() as db:
            statuses = [a.status for a in db.scalars(
                select(ApprovalRequest).where(ApprovalRequest.id.in_([approval_one, approval_two]))
            ).all()]
            self.assertEqual(statuses, ["approved", "approved"])
            self.assertEqual(db.get(Campaign, campaign).status, "approved")
            logs = db.scalars(select(AuditLog).where(
                AuditLog.organization_id == org, AuditLog.action == "approval.approved"
            )).all()
            self.assertEqual(len(logs), 2)

        counts = self.client.get("/api/approvals/counts", headers=headers).json()
        self.assertEqual(counts, {"pending": 0, "approved": 2, "rejected": 0})

    def test_batch_deduplicates_ids(self):
        headers, org = self.register("batch-dup@example.com", "Batch Dup")
        campaign = self.create_campaign(headers)
        _, approval_id = self.seed_approval(org, campaign)

        res = self.client.post("/api/approvals/batch", headers=headers, json={
            "approval_ids": [approval_id, approval_id],
            "decision": "approved",
        })
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["updated"], 1)

    def test_batch_mixed_status_changes_nothing(self):
        headers, org = self.register("batch-mixed@example.com", "Batch Mixed")
        campaign = self.create_campaign(headers)
        _, pending_id = self.seed_approval(org, campaign, "pending")
        _, approved_id = self.seed_approval(org, campaign, "approved", "approved")

        res = self.client.post("/api/approvals/batch", headers=headers, json={
            "approval_ids": [pending_id, approved_id],
            "decision": "approved",
        })
        self.assertEqual(res.status_code, 409, res.text)

        with self.SessionLocal() as db:
            self.assertEqual(db.get(ApprovalRequest, pending_id).status, "pending")
            self.assertEqual(db.get(ApprovalRequest, approved_id).status, "approved")

    def test_batch_rejects_cross_org_and_missing_ids(self):
        headers_a, _ = self.register("batch-org-a@example.com", "Batch Org A")
        headers_b, org_b = self.register("batch-org-b@example.com", "Batch Org B")
        campaign_b = self.create_campaign(headers_b)
        _, approval_b = self.seed_approval(org_b, campaign_b)

        cross = self.client.post("/api/approvals/batch", headers=headers_a, json={
            "approval_ids": [approval_b],
            "decision": "approved",
        })
        self.assertEqual(cross.status_code, 404, cross.text)
        self.assertEqual(self.client.post("/api/approvals/batch", headers=headers_a, json={
            "approval_ids": [999999],
            "decision": "approved",
        }).status_code, 404)

    def test_batch_validates_payload(self):
        headers, _ = self.register("batch-valid@example.com", "Batch Valid")
        self.assertEqual(self.client.post("/api/approvals/batch", headers=headers, json={
            "approval_ids": [], "decision": "approved",
        }).status_code, 422)
        self.assertEqual(self.client.post("/api/approvals/batch", headers=headers, json={
            "approval_ids": list(range(1, 102)), "decision": "approved",
        }).status_code, 422)
        self.assertEqual(self.client.post("/api/approvals/batch", headers=headers, json={
            "approval_ids": [1], "decision": "maybe",
        }).status_code, 422)


class TestContentScheduling(ApiTestCase):
    def test_create_content_accepts_scheduled_date_but_stays_draft(self):
        headers, _ = self.register("schedule-create@example.com", "Schedule Create")
        campaign = self.create_campaign(headers)
        created = self.create_content(headers, campaign, scheduled_at="2026-12-20T10:00:00")
        self.assertEqual(created["status"], "draft")
        self.assertTrue(created["scheduled_at"].startswith("2026-12-20T10:00:00"))
        with self.SessionLocal() as db:
            self.assertIsNotNone(db.get(ContentItem, created["id"]).scheduled_at)

    def test_patch_draft_copy(self):
        headers, _ = self.register("patch-draft@example.com", "Patch Draft")
        campaign = self.create_campaign(headers)
        created = self.create_content(headers, campaign)

        res = self.client.patch(f"/api/content/{created['id']}", headers=headers, json={
            "title": "Updated title",
            "body": "Updated copy",
            "hashtags": ["#markiq"],
        })
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["title"], "Updated title")
        self.assertEqual(res.json()["body"], "Updated copy")
        self.assertEqual(res.json()["hashtags"], ["#markiq"])
        self.assertEqual(res.json()["status"], "draft")

    def test_patch_pending_copy_is_blocked_but_schedule_allowed(self):
        headers, _ = self.register("patch-pending@example.com", "Patch Pending")
        campaign = self.create_campaign(headers)
        created = self.create_content(headers, campaign)
        self.set_item(created["id"], status="pending_approval")

        blocked = self.client.patch(f"/api/content/{created['id']}", headers=headers, json={"body": "Sneaky edit"})
        self.assertEqual(blocked.status_code, 409, blocked.text)

        scheduled = self.client.patch(f"/api/content/{created['id']}", headers=headers, json={
            "scheduled_at": "2026-12-21T09:00:00",
        })
        self.assertEqual(scheduled.status_code, 200, scheduled.text)
        self.assertEqual(scheduled.json()["status"], "pending_approval")
        self.assertTrue(scheduled.json()["scheduled_at"].startswith("2026-12-21T09:00:00"))

    def test_schedule_and_reschedule_approved_content_syncs_execution_and_calendar(self):
        headers, _ = self.register("schedule-calendar@example.com", "Schedule Calendar")
        campaign = self.create_campaign(headers)
        created = self.create_content(headers, campaign)
        self.set_item(created["id"], status="approved")
        with self.SessionLocal() as db:
            db.add(CampaignExecution(campaign_id=campaign, content_item_id=created["id"],
                                     status="queued", idempotency_key=f"content-{created['id']}"))
            db.commit()

        scheduled = self.client.patch(f"/api/content/{created['id']}", headers=headers, json={
            "scheduled_at": "2026-12-22T15:30:00",
        })
        self.assertEqual(scheduled.status_code, 200, scheduled.text)
        self.assertEqual(scheduled.json()["status"], "scheduled")
        with self.SessionLocal() as db:
            execution = db.scalar(select(CampaignExecution).where(
                CampaignExecution.content_item_id == created["id"]))
            self.assertIsNotNone(execution.scheduled_at)

        calendar = self.client.get("/api/calendar", headers=headers, params={
            "start": "2026-12-22T00:00:00", "end": "2026-12-23T00:00:00",
        })
        self.assertEqual(calendar.status_code, 200, calendar.text)
        self.assertEqual([event["id"] for event in calendar.json()], [created["id"]])

        rescheduled = self.client.patch(f"/api/content/{created['id']}", headers=headers, json={
            "scheduled_at": "2026-12-24T08:00:00",
        })
        self.assertEqual(rescheduled.status_code, 200, rescheduled.text)
        with self.SessionLocal() as db:
            execution = db.scalar(select(CampaignExecution).where(
                CampaignExecution.content_item_id == created["id"]))
            self.assertTrue(execution.scheduled_at.isoformat().startswith("2026-12-24T08:00:00"))

        cleared = self.client.patch(f"/api/content/{created['id']}", headers=headers, json={"scheduled_at": None})
        self.assertEqual(cleared.status_code, 200, cleared.text)
        self.assertEqual(cleared.json()["status"], "approved")
        self.assertIsNone(cleared.json()["scheduled_at"])
        with self.SessionLocal() as db:
            execution = db.scalar(select(CampaignExecution).where(
                CampaignExecution.content_item_id == created["id"]))
            self.assertIsNone(execution.scheduled_at)

        calendar_after = self.client.get("/api/calendar", headers=headers, params={
            "start": "2026-12-22T00:00:00", "end": "2026-12-25T00:00:00",
        })
        self.assertEqual(calendar_after.json(), [])

    def test_published_content_cannot_be_rescheduled(self):
        headers, _ = self.register("schedule-published@example.com", "Schedule Published")
        campaign = self.create_campaign(headers)
        created = self.create_content(headers, campaign)
        self.set_item(created["id"], status="published")

        res = self.client.patch(f"/api/content/{created['id']}", headers=headers, json={
            "scheduled_at": "2026-12-25T12:00:00",
        })
        self.assertEqual(res.status_code, 409, res.text)

    def test_patch_content_cross_org_404(self):
        headers_a, _ = self.register("schedule-org-a@example.com", "Schedule Org A")
        headers_b, _ = self.register("schedule-org-b@example.com", "Schedule Org B")
        campaign = self.create_campaign(headers_a)
        created = self.create_content(headers_a, campaign)

        res = self.client.patch(f"/api/content/{created['id']}", headers=headers_b, json={"title": "Hijack"})
        self.assertEqual(res.status_code, 404, res.text)

    def test_patch_content_requires_fields(self):
        headers, _ = self.register("schedule-empty@example.com", "Schedule Empty")
        campaign = self.create_campaign(headers)
        created = self.create_content(headers, campaign)

        res = self.client.patch(f"/api/content/{created['id']}", headers=headers, json={})
        self.assertEqual(res.status_code, 422, res.text)


class TestSettingsPlan(ApiTestCase):
    def test_owner_switches_plan(self):
        headers, _ = self.register("plan-owner@example.com", "Plan Owner")

        res = self.client.patch("/api/settings/plan", headers=headers, json={"plan": "Growth"})
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json(), {"plan": "growth", "status": "active"})

        settings = self.client.get("/api/settings", headers=headers)
        self.assertEqual(settings.status_code, 200, settings.text)
        self.assertEqual(settings.json()["subscription"], {"plan": "growth", "status": "active"})

    def test_invalid_plan_is_rejected(self):
        headers, _ = self.register("plan-invalid@example.com", "Plan Invalid")
        res = self.client.patch("/api/settings/plan", headers=headers, json={"plan": "enterprise"})
        self.assertEqual(res.status_code, 422, res.text)

    def test_non_owner_cannot_change_plan(self):
        _, org_a = self.register("plan-owner-a@example.com", "Plan Owner A")
        headers_b, _ = self.register("plan-member-b@example.com", "Plan Member B")
        self.add_existing_member(org_a, self.user_id_for("plan-member-b@example.com"), role="member")

        res = self.client.patch("/api/settings/plan", headers={**headers_b, "X-Organization-Id": str(org_a)},
                                json={"plan": "scale"})
        self.assertEqual(res.status_code, 403, res.text)

    def test_plan_update_creates_missing_subscription(self):
        headers, org = self.register("plan-missing@example.com", "Plan Missing")
        with self.SessionLocal() as db:
            sub = db.scalar(select(Subscription).where(Subscription.organization_id == org))
            db.delete(sub)
            db.commit()

        res = self.client.patch("/api/settings/plan", headers=headers, json={"plan": "free"})
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["plan"], "free")
        with self.SessionLocal() as db:
            self.assertIsNotNone(db.scalar(select(Subscription).where(Subscription.organization_id == org)))


class TestWorkspaces(ApiTestCase):
    def test_list_create_and_switch_workspace(self):
        headers, org = self.register("ws-owner@example.com", "Primary Space")

        listed = self.client.get("/api/workspaces", headers=headers)
        self.assertEqual(listed.status_code, 200, listed.text)
        self.assertEqual([(w["name"], w["role"], w["is_active"]) for w in listed.json()],
                         [("Primary Space", "owner", True)])

        created = self.client.post("/api/workspaces", headers=headers, json={"name": "Second Space"})
        self.assertEqual(created.status_code, 201, created.text)
        workspace = created.json()
        self.assertEqual(workspace["name"], "Second Space")
        self.assertEqual(workspace["role"], "owner")
        self.assertFalse(workspace["is_active"])

        listed = self.client.get("/api/workspaces", headers=headers).json()
        self.assertEqual({w["name"]: w["is_active"] for w in listed},
                         {"Primary Space": True, "Second Space": False})

        new_headers = {**headers, "X-Organization-Id": str(workspace["id"])}
        switched = self.client.get("/api/settings", headers=new_headers)
        self.assertEqual(switched.status_code, 200, switched.text)
        self.assertEqual(switched.json()["organization"]["name"], "Second Space")

        self.create_campaign(new_headers, "Second Space Campaign")
        self.assertEqual(len(self.client.get("/api/campaigns", headers=headers).json()), 0)
        self.assertEqual(len(self.client.get("/api/campaigns", headers=new_headers).json()), 1)

        with self.SessionLocal() as db:
            sub = db.scalar(select(Subscription).where(Subscription.organization_id == workspace["id"]))
            self.assertEqual((sub.plan_name, sub.status), ("free", "trial"))

    def test_create_workspace_requires_valid_name(self):
        headers, _ = self.register("ws-invalid@example.com", "Invalid Space")
        res = self.client.post("/api/workspaces", headers=headers, json={"name": "x"})
        self.assertEqual(res.status_code, 422, res.text)

    def test_add_and_list_existing_member(self):
        headers, _ = self.register("ws-owner-members@example.com", "Member Space")
        self.register("ws-member@example.com", "Member Own Space")

        before = self.client.get("/api/workspaces/members", headers=headers)
        self.assertEqual(before.status_code, 200, before.text)
        self.assertEqual([m["email"] for m in before.json()], ["ws-owner-members@example.com"])

        added = self.client.post("/api/workspaces/members", headers=headers, json={
            "email": "ws-member@example.com", "role": "member",
        })
        self.assertEqual(added.status_code, 201, added.text)
        self.assertEqual(added.json()["email"], "ws-member@example.com")
        self.assertEqual(added.json()["role"], "member")

        after = self.client.get("/api/workspaces/members", headers=headers).json()
        self.assertEqual({m["email"] for m in after}, {"ws-owner-members@example.com", "ws-member@example.com"})

    def test_add_member_rejects_unknown_and_duplicate(self):
        headers, _ = self.register("ws-dup-owner@example.com", "Dup Space")
        self.register("ws-dup-member@example.com", "Dup Member Space")

        unknown = self.client.post("/api/workspaces/members", headers=headers, json={
            "email": "nobody@example.com", "role": "member",
        })
        self.assertEqual(unknown.status_code, 404, unknown.text)

        self.assertEqual(self.client.post("/api/workspaces/members", headers=headers, json={
            "email": "ws-dup-member@example.com", "role": "member",
        }).status_code, 201)
        duplicate = self.client.post("/api/workspaces/members", headers=headers, json={
            "email": "ws-dup-member@example.com", "role": "admin",
        })
        self.assertEqual(duplicate.status_code, 409, duplicate.text)

    def test_non_owner_cannot_manage_members(self):
        _, org = self.register("ws-owner-perm@example.com", "Perm Space")
        headers_member, _ = self.register("ws-member-perm@example.com", "Perm Member Space")
        self.add_existing_member(org, self.user_id_for("ws-member-perm@example.com"), role="member")
        member_headers = {**headers_member, "X-Organization-Id": str(org)}

        self.assertEqual(self.client.post("/api/workspaces/members", headers=member_headers, json={
            "email": "ws-owner-perm@example.com", "role": "member",
        }).status_code, 403)
        self.assertEqual(self.client.patch(
            f"/api/workspaces/members/{self.user_id_for('ws-owner-perm@example.com')}",
            headers=member_headers, json={"role": "member"},
        ).status_code, 403)
        self.assertEqual(self.client.delete(
            f"/api/workspaces/members/{self.user_id_for('ws-owner-perm@example.com')}",
            headers=member_headers,
        ).status_code, 403)

    def test_change_role_and_remove_member(self):
        headers, org = self.register("ws-role-owner@example.com", "Role Space")
        self.register("ws-role-member@example.com", "Role Member Space")
        member_user_id = self.user_id_for("ws-role-member@example.com")
        self.add_existing_member(org, member_user_id, role="member")

        changed = self.client.patch(f"/api/workspaces/members/{member_user_id}", headers=headers,
                                    json={"role": "admin"})
        self.assertEqual(changed.status_code, 200, changed.text)
        self.assertEqual(changed.json()["role"], "admin")

        removed = self.client.delete(f"/api/workspaces/members/{member_user_id}", headers=headers)
        self.assertEqual(removed.status_code, 204, removed.text)
        self.assertEqual([m["email"] for m in self.client.get("/api/workspaces/members", headers=headers).json()],
                         ["ws-role-owner@example.com"])

    def test_owner_membership_is_protected(self):
        headers, org = self.register("ws-protect@example.com", "Protect Space")
        owner_id = self.user_id_for("ws-protect@example.com")

        self.assertEqual(self.client.patch(f"/api/workspaces/members/{owner_id}", headers=headers,
                                           json={"role": "member"}).status_code, 409)
        self.assertEqual(self.client.delete(f"/api/workspaces/members/{owner_id}", headers=headers).status_code, 409)


if __name__ == "__main__":
    unittest.main()
