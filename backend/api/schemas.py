from datetime import datetime
from decimal import Decimal
from pydantic import BaseModel, Field, ConfigDict, HttpUrl


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class BusinessProfileInput(BaseModel):
    business_name: str = Field(min_length=1, max_length=180)
    industry: str | None = None
    business_type: str | None = None
    company_size: str | None = None
    founded_year: int | None = Field(default=None, ge=1800, le=2100)
    website: str | None = None
    contact_email: str | None = None
    contact_phone: str | None = None
    description: str | None = None
    products_services: str | None = None
    unique_selling_proposition: str | None = None
    country: str | None = None
    location: str | None = None
    target_audience: dict | None = None
    brand_voice: str | None = None
    brand_guidelines: dict | None = None
    marketing_goals: list[str] | None = None
    competitors: list[str] | None = None
    preferred_channels: list[str] | None = None
    monthly_marketing_budget: float | None = Field(default=None, ge=0)
    budget_currency: str = Field(default="INR", min_length=3, max_length=3)
    social_links: dict | None = None


class CampaignCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    objective: str | None = None
    description: str | None = None
    client_account_id: int | None = None
    start_date: datetime | None = None
    end_date: datetime | None = None
    budget_amount: Decimal | None = Field(default=None, ge=0)
    budget_currency: str = Field(default="INR", min_length=3, max_length=3)
    channel_codes: list[str] = []


class CampaignUpdate(BaseModel):
    name: str | None = None
    objective: str | None = None
    description: str | None = None
    status: str | None = None
    start_date: datetime | None = None
    end_date: datetime | None = None
    budget_amount: Decimal | None = Field(default=None, ge=0)


class ContentCreate(BaseModel):
    campaign_id: int
    title: str | None = None
    content_type: str = "post"
    body: str = Field(min_length=1)
    channel_id: int | None = None
    hashtags: list[str] | None = None
    media_urls: list[str] | None = None
    scheduled_at: datetime | None = None


class ApprovalDecision(BaseModel):
    decision: str = Field(pattern="^(approved|rejected|changes_requested)$")
    comment: str | None = None


class MetricInput(BaseModel):
    campaign_channel_id: int
    metric_date: datetime
    impressions: int = Field(default=0, ge=0)
    reach: int = Field(default=0, ge=0)
    clicks: int = Field(default=0, ge=0)
    engagements: int = Field(default=0, ge=0)
    conversions: int = Field(default=0, ge=0)
    spend: Decimal = Field(default=0, ge=0)
    revenue: Decimal | None = Field(default=None, ge=0)


class RecommendationCreate(BaseModel):
    campaign_id: int
    title: str
    description: str
    priority: str = "medium"
