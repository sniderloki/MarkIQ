from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.deps import Context, get_context
from database.connection import get_db
from database.models import BusinessProfile

router = APIRouter(prefix="/api/business-profile", tags=["Business profile"])
FIELDS = (
    "business_name",
    "industry",
    "business_type",
    "company_size",
    "founded_year",
    "website",
    "contact_email",
    "contact_phone",
    "description",
    "products_services",
    "unique_selling_proposition",
    "country",
    "location",
    "target_audience",
    "brand_voice",
    "brand_guidelines",
    "marketing_goals",
    "competitors",
    "preferred_channels",
    "monthly_marketing_budget",
    "budget_currency",
    "social_links",
)


class ProfileIn(BaseModel):
    business_name: str = Field(min_length=1, max_length=180)
    industry: str | None = Field(None, max_length=120)
    business_type: str | None = Field(None, max_length=80)
    company_size: str | None = Field(None, max_length=50)
    founded_year: int | None = Field(None, ge=1800, le=2100)
    website: str | None = Field(None, max_length=500)
    contact_email: str | None = Field(None, max_length=255)
    contact_phone: str | None = Field(None, max_length=50)
    description: str | None = None
    products_services: str | None = None
    unique_selling_proposition: str | None = None
    country: str | None = Field(None, max_length=100)
    location: str | None = Field(None, max_length=180)
    target_audience: dict[str, Any] | None = None
    brand_voice: str | None = Field(None, max_length=120)
    brand_guidelines: dict[str, Any] | None = None
    marketing_goals: list[str] | None = None
    competitors: list[str] | None = None
    preferred_channels: list[str] | None = None
    monthly_marketing_budget: float | None = Field(None, ge=0)
    budget_currency: str = Field(default="INR", min_length=3, max_length=3)
    social_links: dict[str, Any] | None = None


def out(p: BusinessProfile | None):
    if not p:
        return None
    data = {"id": p.id, **{f: getattr(p, f) for f in FIELDS}, "updated_at": p.updated_at}
    if data.get("monthly_marketing_budget") is not None:
        data["monthly_marketing_budget"] = float(data["monthly_marketing_budget"])
    return data


def _validate_hex_colors(guidelines: dict[str, Any] | None):
    if not guidelines:
        return
    for key in ("background_color", "accent_color"):
        val = guidelines.get(key)
        if val is not None:
            s = str(val).strip()
            if not (len(s) == 7 and s.startswith("#") and all(c in "0123456789abcdefABCDEF" for c in s[1:])):
                raise HTTPException(422, f"{key} must use #RRGGBB format.")


@router.get("")
def get_profile(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    return out(db.scalar(select(BusinessProfile).where(BusinessProfile.organization_id == ctx.organization.id)))


@router.put("")
def save_profile(data: ProfileIn, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    _validate_hex_colors(data.brand_guidelines)
    p = db.scalar(select(BusinessProfile).where(BusinessProfile.organization_id == ctx.organization.id))
    if not p:
        p = BusinessProfile(organization_id=ctx.organization.id, business_name=data.business_name)
        db.add(p)
    payload = data.model_dump()
    payload["budget_currency"] = (payload.get("budget_currency") or "INR").upper()
    for k, v in payload.items():
        setattr(p, k, v)
    db.commit()
    db.refresh(p)
    return out(p)
