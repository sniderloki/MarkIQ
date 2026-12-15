from datetime import datetime

from pydantic import BaseModel, Field


class ContentCreate(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    body: str = Field(default="", max_length=5000)
    content_type: str = Field(default="video", max_length=50)
    media_urls: list[dict] = Field(default_factory=list)
    youtube_metadata: dict = Field(default_factory=dict)
    scheduled_at: datetime | None = None


class CaptionRequest(BaseModel):
    campaign_id: int
    platform: str = "youtube"
    title: str = Field(min_length=2, max_length=100)
    objective: str | None = None
    key_points: list[str] = Field(default_factory=list)
    tone: str = "professional"
    call_to_action: str | None = None
    language: str = "English"
