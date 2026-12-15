"""Content asset generation (poster, video), manual export, and publishing routes."""
from datetime import datetime, timezone
from pathlib import Path
import uuid

from fastapi import APIRouter, Depends, HTTPException
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend import config
from backend.deps import Context, get_context, get_owned
from backend.services.storage import ensure_local, get_signed_url, save_bytes
from backend.services.token_vault import decrypt_secret
from backend.services.visual_content.poster_assets import render_poster_asset
from backend.services.visual_content.video_generator import generate_video, validate_export_profile
from database.connection import get_db
from database.models import (
    AuditLog,
    BusinessProfile,
    Campaign,
    CampaignChannel,
    CampaignExecution,
    ContentItem,
    MarketingChannel,
    PlatformConnection,
)

router = APIRouter(prefix="/api/content", tags=["Content"])
EDITABLE_COPY_STATUSES = ("draft", "changes_requested", "rejected", "failed")


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _stored(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value.astimezone(timezone.utc).replace(tzinfo=None) if value.tzinfo else value


class PosterIn(BaseModel):
    width: int = Field(default=1080, ge=320, le=2400)
    height: int = Field(default=1350, ge=320, le=2400)
    cta: str = Field(default="Learn more", min_length=1, max_length=80)


class VideoIn(BaseModel):
    profile: str = Field(default="instagram_reel")
    duration_seconds: int = Field(default=9, ge=3, le=600)
    cta: str = Field(default="Learn more", min_length=1, max_length=80)


class PublishIn(BaseModel):
    privacy_status: str = Field(default="private", pattern="^(private|unlisted|public)$")
    idempotency_key: str | None = Field(default=None, max_length=120)


class ContentPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    body: str | None = Field(default=None, min_length=1, max_length=5000)
    hashtags: list[str] | None = None
    youtube_metadata: dict | None = None
    scheduled_at: datetime | None = None


def _brand_colors(db: Session, organization_id: int) -> tuple[str, str]:
    profile = db.scalar(select(BusinessProfile).where(BusinessProfile.organization_id == organization_id))
    guidelines = (profile.brand_guidelines or {}) if profile else {}
    background = str(guidelines.get("background_color", "#111315"))
    accent = str(guidelines.get("accent_color", "#FF7548"))
    for color in (background, accent):
        if not (len(color) == 7 and color.startswith("#") and all(c in "0123456789abcdefABCDEF" for c in color[1:])):
            raise HTTPException(422, "Brand guideline colors must use #RRGGBB format.")
    return background, accent


def _require_approved(item: ContentItem, allowed: tuple[str, ...] = ("approved",)):
    if item.status not in allowed:
        raise HTTPException(409, f"Content must be approved before this action (current status: {item.status}).")


@router.patch("/{content_id}")
def update_content(content_id: int, data: ContentPatch, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    """Edit draft copy and set, move, or clear a content item's scheduled date."""
    item = get_owned(db, ContentItem, content_id, ctx.organization.id)
    fields = data.model_fields_set
    if not fields:
        raise HTTPException(422, "Provide at least one field to update.")
    copy_fields = fields & {"title", "body", "hashtags", "youtube_metadata"}
    if copy_fields and item.status not in EDITABLE_COPY_STATUSES:
        raise HTTPException(409, f"Content that is '{item.status}' can't be edited. Reschedule it without changing copy.")
    if "title" in fields:
        if not data.title:
            raise HTTPException(422, "Title can't be empty.")
        item.title = data.title
    if "body" in fields:
        if not data.body:
            raise HTTPException(422, "Body can't be empty.")
        item.body = data.body
    if "hashtags" in fields:
        item.hashtags = data.hashtags
    if "youtube_metadata" in fields:
        metadata = data.youtube_metadata or {}
        if len(metadata.get("title") or item.title or "") > 100:
            raise HTTPException(422, "YouTube title must be 100 characters or fewer.")
        if len(metadata.get("description") or item.body or "") > 5000:
            raise HTTPException(422, "YouTube description must be 5,000 characters or fewer.")
        item.youtube_metadata = data.youtube_metadata
    if "scheduled_at" in fields:
        if item.status == "published":
            raise HTTPException(409, "Published content can't be rescheduled.")
        scheduled = _stored(data.scheduled_at)
        item.scheduled_at = scheduled
        if item.status == "approved" and scheduled:
            item.status = "scheduled"
        elif item.status == "scheduled" and not scheduled:
            item.status = "approved"
        for execution in db.scalars(select(CampaignExecution).where(
            CampaignExecution.content_item_id == item.id, CampaignExecution.status != "published",
        )):
            execution.scheduled_at = scheduled
    db.add(AuditLog(organization_id=ctx.organization.id, user_id=ctx.user.id, action="content.updated",
                    entity_type="content_item", entity_id=str(item.id), details={"fields": sorted(fields)}))
    db.commit()
    db.refresh(item)
    channel = db.get(MarketingChannel, item.channel_id) if item.channel_id else None
    return {"id": item.id, "campaign_id": item.campaign_id, "title": item.title, "body": item.body,
            "content_type": item.content_type, "channel": channel.code if channel else None,
            "hashtags": item.hashtags, "media_urls": item.media_urls or [],
            "youtube_metadata": item.youtube_metadata, "status": item.status, "scheduled_at": item.scheduled_at}


@router.post("/{content_id}/generate-poster", status_code=201)
def generate_content_poster(content_id: int, data: PosterIn, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    item = get_owned(db, ContentItem, content_id, ctx.organization.id)
    _require_approved(item)
    campaign = get_owned(db, Campaign, item.campaign_id, ctx.organization.id)
    background, accent = _brand_colors(db, ctx.organization.id)

    try:
        asset = render_poster_asset(
            db=db, organization_id=ctx.organization.id, campaign_id=campaign.id, content_id=item.id,
            headline=item.title or campaign.name, description=item.body, cta=data.cta,
            width=data.width, height=data.height, background=background, accent=accent,
        )
    except OSError as exc:
        raise HTTPException(503, "Poster rendering failed. Check image-rendering dependencies.") from exc
    item.media_urls = list(item.media_urls or []) + [asset]
    db.add(AuditLog(organization_id=ctx.organization.id, user_id=ctx.user.id, action="content.poster_generated",
                    entity_type="content_item", entity_id=str(item.id)))
    db.commit()
    return asset


@router.post("/{content_id}/generate-video", status_code=201)
def generate_content_video(content_id: int, data: VideoIn, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    item = get_owned(db, ContentItem, content_id, ctx.organization.id)
    _require_approved(item)
    try:
        validate_export_profile(data.profile, data.duration_seconds)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc

    campaign = get_owned(db, Campaign, item.campaign_id, ctx.organization.id)
    background, accent = _brand_colors(db, ctx.organization.id)
    rel_path = f"{ctx.organization.id}/{campaign.id}/generated/video-{item.id}-{uuid.uuid4().hex}.mp4"
    destination = config.UPLOAD_DIR / rel_path

    try:
        metadata = generate_video(
            destination,
            item.title or campaign.name,
            item.body,
            data.cta,
            profile=data.profile,
            duration_seconds=data.duration_seconds,
            background_color=background,
            accent_color=accent,
        )
    except RuntimeError as exc:
        raise HTTPException(503, str(exc)) from exc

    stored = save_bytes(rel_path, destination.read_bytes(), "video/mp4")
    asset = {
        "type": "video",
        "asset_type": "generated_video",
        "filename": destination.name,
        "path": stored["path"],
        "url": stored["url"],
        "storage": stored["storage"],
        **metadata,
        "version": 1,
    }
    item.media_urls = list(item.media_urls or []) + [asset]
    db.add(AuditLog(organization_id=ctx.organization.id, user_id=ctx.user.id, action="content.video_generated",
                    entity_type="content_item", entity_id=str(item.id), details={"profile": data.profile}))
    db.commit()
    return asset


@router.get("/{content_id}/export")
def export_content(content_id: int, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    """Manual export bundle for approved content when direct publishing is unavailable."""
    item = get_owned(db, ContentItem, content_id, ctx.organization.id)
    _require_approved(item, allowed=("approved", "scheduled", "published"))
    channel = db.get(MarketingChannel, item.channel_id) if item.channel_id else None

    assets = []
    for asset in (item.media_urls or []):
        entry = dict(asset)
        path = entry.get("path")
        if not path and isinstance(entry.get("url"), str) and entry["url"].startswith("/uploads/"):
            path = entry["url"][len("/uploads/"):]
        if path:
            entry["download_url"] = get_signed_url(path)
        assets.append(entry)

    return {
        "content_id": item.id,
        "campaign_id": item.campaign_id,
        "platform": channel.code if channel else None,
        "content_type": item.content_type,
        "status": item.status,
        "title": item.title,
        "body": item.body,
        "hashtags": item.hashtags or [],
        "youtube_metadata": item.youtube_metadata,
        "assets": assets,
        "exported_at": _now(),
    }


@router.post("/{content_id}/publish")
def publish_content(content_id: int, data: PublishIn | None = None, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    """Publish approved content through a configured platform integration."""
    req = data or PublishIn()
    item = get_owned(db, ContentItem, content_id, ctx.organization.id)
    _require_approved(item, allowed=("approved", "scheduled"))

    channel = db.get(MarketingChannel, item.channel_id) if item.channel_id else None
    platform = channel.code if channel else "unknown"
    camp_channel = db.scalar(select(CampaignChannel).where(
        CampaignChannel.campaign_id == item.campaign_id,
        CampaignChannel.channel_id == item.channel_id,
    )) if item.channel_id else None

    if req.idempotency_key:
        existing = db.scalar(select(CampaignExecution).where(CampaignExecution.idempotency_key == req.idempotency_key))
        if existing:
            return {"execution_id": existing.id, "status": existing.status, "external_post_id": existing.external_post_id}

    if platform != "youtube":
        raise HTTPException(
            501,
            f"Direct publishing for '{platform}' is not configured yet. Use GET /api/content/{item.id}/export for manual publishing.",
        )

    conn = db.scalar(select(PlatformConnection).where(
        PlatformConnection.organization_id == ctx.organization.id,
        PlatformConnection.platform == "youtube",
        PlatformConnection.status == "connected",
    ))
    if not conn or not conn.encrypted_access_token:
        raise HTTPException(409, "YouTube account is not connected. Connect YouTube in Integrations first.")

    video_asset = next((a for a in (item.media_urls or []) if a.get("type") == "video" and a.get("path")), None)
    if not video_asset:
        raise HTTPException(422, "A rendered or uploaded video asset is required before publishing to YouTube.")

    try:
        video_path = ensure_local(str(video_asset["path"]))
    except FileNotFoundError as exc:
        raise HTTPException(404, "Video file could not be found on storage.") from exc

    execution = CampaignExecution(
        campaign_id=item.campaign_id,
        content_item_id=item.id,
        campaign_channel_id=camp_channel.id if camp_channel else None,
        status="running",
        idempotency_key=req.idempotency_key,
    )
    db.add(execution)
    db.flush()

    try:
        access_token = decrypt_secret(conn.encrypted_access_token)
        refresh_token = decrypt_secret(conn.encrypted_refresh_token) if conn.encrypted_refresh_token else None
        creds = Credentials(
            token=access_token,
            refresh_token=refresh_token,
            token_uri="https://oauth2.googleapis.com/token",
            client_id=config.YOUTUBE_CLIENT_ID,
            client_secret=config.YOUTUBE_CLIENT_SECRET,
            scopes=config.YOUTUBE_SCOPES,
        )
        yt = build("youtube", "v3", credentials=creds, cache_discovery=False)
        meta = item.youtube_metadata or {}
        body = {
            "snippet": {
                "title": (meta.get("title") or item.title or "MarkIQ Video")[:100],
                "description": (meta.get("description") or item.body or "")[:5000],
                "tags": (meta.get("tags") or item.hashtags or [])[:20],
            },
            "status": {"privacyStatus": req.privacy_status},
        }
        media = MediaFileUpload(str(video_path), mimetype="video/mp4", resumable=True)
        resp = yt.videos().insert(part="snippet,status", body=body, media_body=media).execute()
        video_id = resp.get("id")

        execution.status = "published"
        execution.executed_at = _now()
        execution.external_post_id = video_id
        item.status = "published"
        item.published_at = _now()
        db.add(AuditLog(
            organization_id=ctx.organization.id,
            user_id=ctx.user.id,
            action="content.published",
            entity_type="content_item",
            entity_id=str(item.id),
            details={"platform": "youtube", "external_post_id": video_id},
        ))
        db.commit()
        return {
            "execution_id": execution.id,
            "status": "published",
            "platform": "youtube",
            "external_post_id": video_id,
            "url": f"https://www.youtube.com/watch?v={video_id}" if video_id else None,
        }
    except Exception as exc:
        execution.status = "failed"
        execution.executed_at = _now()
        execution.error_message = f"{exc}"[:2000]
        db.add(AuditLog(
            organization_id=ctx.organization.id,
            user_id=ctx.user.id,
            action="content.publish_failed",
            entity_type="content_item",
            entity_id=str(item.id),
            details={"platform": "youtube", "error": f"{exc}"[:500]},
        ))
        db.commit()
        raise HTTPException(502, f"YouTube publishing failed: {exc}") from exc
