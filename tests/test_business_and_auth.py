import os
import tempfile
import unittest
from decimal import Decimal
from pathlib import Path

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-for-markiq-unit-tests-123456")

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend.main import app
from database.connection import Base, get_db
from database.models import BusinessProfile
from orchestrator.workflow import _jsonable, _profile_dict


class BusinessAndAuthTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._tmp = tempfile.TemporaryDirectory()
        db_path = Path(cls._tmp.name) / "test.db"
        cls.engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
        Base.metadata.create_all(bind=cls.engine)
        cls.TestingSessionLocal = sessionmaker(bind=cls.engine, autoflush=False, autocommit=False, expire_on_commit=False)

        def override_get_db():
            db = cls.TestingSessionLocal()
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

    def test_register_requires_business_details(self):
        res = self.client.post("/api/auth/register", json={
            "name": "Test User",
            "email": "incomplete@example.com",
            "password": "Password123!",
        })
        self.assertEqual(res.status_code, 422)

    def test_register_creates_full_business_profile_and_allows_updates(self):
        res = self.client.post("/api/auth/register", json={
            "name": "Asha Rao",
            "email": "asha@example.com",
            "password": "Password123!",
            "business": "Roast & Co",
            "industry": "Specialty Coffee",
            "business_type": "D2C",
            "company_size": "2-10",
            "country": "India",
            "location": "Bengaluru",
            "website": "https://roastco.example.com",
            "brand_voice": "Warm and craft-focused",
            "description": "Single-origin specialty coffee roaster delivering fresh beans weekly.",
            "target_audience": "Home espresso enthusiasts and remote workers aged 25-40.",
            "products_services": "Whole bean subscriptions, pour-over kits",
            "marketing_goals": ["Grow recurring subscribers", "Increase Instagram engagement"],
        })
        self.assertEqual(res.status_code, 201, res.text)
        token = res.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        profile_res = self.client.get("/api/business-profile", headers=headers)
        self.assertEqual(profile_res.status_code, 200)
        profile = profile_res.json()
        self.assertEqual(profile["business_name"], "Roast & Co")
        self.assertEqual(profile["business_type"], "D2C")
        self.assertEqual(profile["country"], "India")
        self.assertEqual(profile["target_audience"], {"description": "Home espresso enthusiasts and remote workers aged 25-40."})

        update_res = self.client.put("/api/business-profile", headers=headers, json={
            "business_name": "Roast & Co",
            "industry": "Specialty Coffee",
            "business_type": "D2C",
            "company_size": "11-50",
            "founded_year": 2021,
            "website": "https://roastco.example.com",
            "contact_email": "hello@roastco.example.com",
            "contact_phone": "+91-9000000000",
            "country": "India",
            "location": "Bengaluru",
            "description": "Single-origin specialty coffee roaster delivering fresh beans weekly.",
            "products_services": "Whole bean subscriptions, cold brew concentrates",
            "unique_selling_proposition": "Roasted to order within 24 hours of dispatch.",
            "target_audience": {"description": "Home espresso enthusiasts"},
            "brand_voice": "Warm and craft-focused",
            "brand_guidelines": {"background_color": "#111315", "accent_color": "#FF7548"},
            "marketing_goals": ["Grow recurring subscribers"],
            "competitors": ["Blue Tokai", "Third Wave"],
            "preferred_channels": ["instagram", "youtube"],
            "monthly_marketing_budget": 50000,
            "budget_currency": "inr",
            "social_links": {"instagram": "@roastco"},
        })
        self.assertEqual(update_res.status_code, 200, update_res.text)
        updated = update_res.json()
        self.assertEqual(updated["founded_year"], 2021)
        self.assertEqual(updated["budget_currency"], "INR")
        self.assertEqual(updated["monthly_marketing_budget"], 50000.0)
        self.assertEqual(updated["preferred_channels"], ["instagram", "youtube"])

        bad_color = self.client.put("/api/business-profile", headers=headers, json={
            "business_name": "Roast & Co",
            "brand_guidelines": {"background_color": "not-hex", "accent_color": "#FF7548"},
        })
        self.assertEqual(bad_color.status_code, 422)

    def test_orchestrator_profile_and_jsonable_handle_decimal(self):
        bp = BusinessProfile(
            organization_id=1,
            business_name="Roast & Co",
            business_type="D2C",
            monthly_marketing_budget=Decimal("25000.50"),
            budget_currency="INR",
        )
        d = _profile_dict(bp)
        self.assertEqual(d["business_type"], "D2C")
        self.assertEqual(d["monthly_marketing_budget"], 25000.5)
        self.assertEqual(_jsonable({"budget": Decimal("100.25")}), {"budget": 100.25})


if __name__ == "__main__":
    unittest.main()
