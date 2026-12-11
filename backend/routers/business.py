from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.deps import Context, get_context
from database.connection import get_db
from database.models import BusinessProfile

router = APIRouter(prefix="/api/business-profile", tags=["Business profile"])
FIELDS = ("business_name", "industry", "website", "description", "country", "location", "target_audience", "brand_voice", "brand_guidelines", "marketing_goals")


class ProfileIn(BaseModel):
    business_name: str = Field(min_length=1, max_length=180)
    industry: str | None = Field(None, max_length=120)
    website: str | None = Field(None, max_length=500)
    description: str | None = None
    country: str | None = Field(None, max_length=100)
    location: str | None = Field(None, max_length=180)
    target_audience: dict[str, Any] | None = None
    brand_voice: str | None = Field(None, max_length=120)
    brand_guidelines: dict[str, Any] | None = None
    marketing_goals: list | None = None


def out(p: BusinessProfile | None):
    return None if not p else {"id": p.id, **{f: getattr(p, f) for f in FIELDS}, "updated_at": p.updated_at}


@router.get("")
def get_profile(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    return out(db.scalar(select(BusinessProfile).where(BusinessProfile.organization_id == ctx.organization.id)))


@router.put("")
def save_profile(data: ProfileIn, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    p = db.scalar(select(BusinessProfile).where(BusinessProfile.organization_id == ctx.organization.id))
    if not p:
        p = BusinessProfile(organization_id=ctx.organization.id, business_name=data.business_name)
        db.add(p)
    for k, v in data.model_dump().items():
        setattr(p, k, v)
    db.commit()
    db.refresh(p)
    return out(p)
