from datetime import date, datetime, timezone
from pathlib import Path
import uuid
import mimetypes

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, UploadFile, File, Form
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from backend import config
from backend.deps import Context, get_context, get_owned
from database.connection import get_db
from database.models import (AgentRun, AuditLog, BusinessProfile, Campaign, CampaignChannel, CampaignExecution, CampaignMetric, ContentItem,
                             MarketingChannel, OptimizationRecommendation, Strategy)
from backend.services.analytics.analytics_service import summarize_performance
from orchestrator.workflow import daily_totals, metric_rows, run_campaign_workflow, run_optimization
from backend.config import UPLOAD_DIR, MAX_UPLOAD_MB
from backend.schemas.content import ContentCreate, CaptionRequest
from database.models import PlatformConnection
from backend.services.llm.client import LLMClient, LLMError
from backend.services.storage import save_bytes
from backend.services.token_vault import decrypt_secret
from backend.services.visual_content.poster_assets import render_poster_asset

router = APIRouter(prefix="/api/campaigns", tags=["Campaigns"])
EDITABLE = {"draft", "failed", "changes_requested"}


class CampaignIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    objective: str | None = Field(None, max_length=120)
    description: str | None = None
    start_date: datetime | None = None
    end_date: datetime | None = None
    budget_amount: float | None = Field(None, ge=0)
    budget_currency: str = Field("INR", min_length=3, max_length=3)
    channels: list[str] = []


class MetricIn(BaseModel):
    channel: str
    metric_date: date
    impressions: int = Field(0, ge=0)
    reach: int = Field(0, ge=0)
    clicks: int = Field(0, ge=0)
    engagements: int = Field(0, ge=0)
    conversions: int = Field(0, ge=0)
    spend: float = Field(0, ge=0)
    revenue: float | None = Field(None, ge=0)


class PosterRequest(BaseModel):
    content_id: int
    width: int = Field(1080, ge=320, le=2160)
    height: int = Field(1350, ge=320, le=3840)
    cta: str = Field("Learn more", max_length=80)


def _stored(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value.astimezone(timezone.utc).replace(tzinfo=None) if value.tzinfo else value


def _channels(db, campaign_id):
    return list(db.scalars(select(MarketingChannel.code).join(CampaignChannel, CampaignChannel.channel_id == MarketingChannel.id).where(CampaignChannel.campaign_id == campaign_id)))


def out(db, c: Campaign):
    return {"id": c.id, "name": c.name, "objective": c.objective, "description": c.description, "status": c.status,
            "start_date": c.start_date, "end_date": c.end_date, "budget_amount": float(c.budget_amount) if c.budget_amount is not None else None,
            "budget_currency": c.budget_currency, "channels": _channels(db, c.id), "created_at": c.created_at, "updated_at": c.updated_at}


def _set_channels(db, campaign, codes):
    found = db.scalars(select(MarketingChannel).where(MarketingChannel.code.in_([c.lower() for c in codes]))).all()
    missing = set(c.lower() for c in codes) - {f.code for f in found}
    if missing:
        raise HTTPException(422, f"Unknown channel(s): {', '.join(sorted(missing))}. See GET /api/channels.")
    db.execute(delete(CampaignChannel).where(CampaignChannel.campaign_id == campaign.id))
    db.add_all([CampaignChannel(campaign_id=campaign.id, channel_id=f.id) for f in found])


def _validate(data: CampaignIn):
    if data.start_date and data.end_date and data.end_date < data.start_date:
        raise HTTPException(422, "End date must be after start date.")


@router.get("")
def list_campaigns(status: str | None = None, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    q = select(Campaign).where(Campaign.organization_id == ctx.organization.id).order_by(Campaign.created_at.desc())
    if status:
        q = q.where(Campaign.status == status)
    return [out(db, c) for c in db.scalars(q)]


@router.post("", status_code=201)
def create_campaign(data: CampaignIn, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    _validate(data)
    c = Campaign(organization_id=ctx.organization.id, created_by_user_id=ctx.user.id, status="draft", **data.model_dump(exclude={"channels"}))
    db.add(c)
    db.flush()
    _set_channels(db, c, data.channels)
    db.commit()
    return out(db, c)


@router.get("/{campaign_id}")
def get_campaign(campaign_id: int, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    c = get_owned(db, Campaign, campaign_id, ctx.organization.id)
    strat = db.scalar(select(Strategy).where(Strategy.campaign_id == c.id).order_by(Strategy.version.desc()))
    runs = db.scalars(select(AgentRun).where(AgentRun.campaign_id == c.id).order_by(AgentRun.created_at.desc()).limit(20)).all()
    return {**out(db, c),
            "strategy": {"id": strat.id, "version": strat.version, "data": strat.strategy_data} if strat else None,
            "agent_runs": [{"id": r.id, "agent": r.agent_name, "status": r.status, "error": r.error_message, "started_at": r.started_at, "completed_at": r.completed_at} for r in runs]}


@router.put("/{campaign_id}")
def update_campaign(campaign_id: int, data: CampaignIn, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    c = get_owned(db, Campaign, campaign_id, ctx.organization.id)
    if c.status not in EDITABLE:
        raise HTTPException(409, f"A campaign that is '{c.status}' can't be edited.")
    _validate(data)
    for k, v in data.model_dump(exclude={"channels"}).items():
        setattr(c, k, v)
    _set_channels(db, c, data.channels)
    db.commit()
    return out(db, c)


@router.delete("/{campaign_id}", status_code=204)
def delete_campaign(campaign_id: int, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    c = get_owned(db, Campaign, campaign_id, ctx.organization.id)
    if c.status == "running":
        raise HTTPException(409, "Wait for the campaign workflow to finish before deleting this campaign.")
    db.delete(c)
    db.commit()


@router.post("/{campaign_id}/run", status_code=202)
def run_campaign(campaign_id: int, bg: BackgroundTasks, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    c = get_owned(db, Campaign, campaign_id, ctx.organization.id)
    if c.status not in EDITABLE:
        raise HTTPException(409, f"A campaign that is '{c.status}' can't be run again.")
    if not db.scalar(select(BusinessProfile.id).where(BusinessProfile.organization_id == ctx.organization.id)):
        raise HTTPException(422, "Set up your business profile before starting the campaign workflow.")
    if not _channels(db, c.id):
        raise HTTPException(422, "Choose at least one channel before starting the campaign workflow.")
    c.status = "queued"
    db.commit()
    bg.add_task(run_campaign_workflow, c.id, ctx.user.id)
    return {"id": c.id, "status": c.status}


@router.get("/{campaign_id}/content")
def campaign_content(campaign_id: int, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    get_owned(db, Campaign, campaign_id, ctx.organization.id)
    rows = db.execute(select(ContentItem, MarketingChannel.code).outerjoin(MarketingChannel, MarketingChannel.id == ContentItem.channel_id)
                      .where(ContentItem.campaign_id == campaign_id).order_by(ContentItem.id)).all()
    return [{"id": i.id, "title": i.title, "body": i.body, "channel": code,
             "content_type": i.content_type, "hashtags": i.hashtags,
             "media_urls": i.media_urls or [], "youtube_metadata": i.youtube_metadata or {},
             "status": i.status, "scheduled_at": i.scheduled_at} for i, code in rows]


@router.post("/{campaign_id}/metrics", status_code=201)
def add_metric(campaign_id: int, m: MetricIn, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    """Manual metric entry, used until platform integrations import metrics automatically."""
    c = get_owned(db, Campaign, campaign_id, ctx.organization.id)
    cc = db.scalar(select(CampaignChannel).join(MarketingChannel, MarketingChannel.id == CampaignChannel.channel_id)
                   .where(CampaignChannel.campaign_id == c.id, MarketingChannel.code == m.channel.lower()))
    if not cc:
        raise HTTPException(422, f"Channel '{m.channel}' is not part of this campaign.")
    day = datetime.combine(m.metric_date, datetime.min.time())
    row = db.scalar(select(CampaignMetric).where(CampaignMetric.campaign_channel_id == cc.id, CampaignMetric.metric_date == day))
    if not row:
        row = CampaignMetric(campaign_channel_id=cc.id, metric_date=day)
        db.add(row)
    for k, v in m.model_dump(exclude={"channel", "metric_date"}).items():
        setattr(row, k, v)
    db.commit()
    return {"saved": True}


@router.post("/{campaign_id}/metrics/sync")
def sync_campaign_metrics(campaign_id: int, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    """Sync published YouTube video statistics into today's campaign metrics."""
    campaign = get_owned(db, Campaign, campaign_id, ctx.organization.id)
    published = list(db.scalars(select(CampaignExecution).where(
        CampaignExecution.campaign_id == campaign.id,
        CampaignExecution.status == "published",
        CampaignExecution.external_post_id.is_not(None),
    ).order_by(CampaignExecution.id)))
    if not published:
        raise HTTPException(422, "Publish content to YouTube before syncing metrics.")

    connection = db.scalar(select(PlatformConnection).where(
        PlatformConnection.organization_id == ctx.organization.id,
        PlatformConnection.platform == "youtube",
        PlatformConnection.status.in_(("connected", "active")),
    ).order_by(PlatformConnection.id.desc()))
    if not connection or not connection.encrypted_access_token:
        raise HTTPException(409, "Connect a YouTube channel in Integrations before syncing metrics.")

    entries = []
    for execution in published:
        item = db.get(ContentItem, execution.content_item_id) if execution.content_item_id else None
        channel = db.get(MarketingChannel, item.channel_id) if item and item.channel_id else None
        code = channel.code if channel else None
        cc_id = execution.campaign_channel_id
        if cc_id is None and item and item.channel_id:
            campaign_channel = db.scalar(select(CampaignChannel).where(
                CampaignChannel.campaign_id == campaign.id,
                CampaignChannel.channel_id == item.channel_id,
            ))
            cc_id = campaign_channel.id if campaign_channel else None
        if cc_id and code is None:
            campaign_channel = db.get(CampaignChannel, cc_id)
            linked = db.get(MarketingChannel, campaign_channel.channel_id) if campaign_channel else None
            code = linked.code if linked else None
        if code == "youtube" and cc_id and execution.external_post_id:
            entries.append({"post_id": execution.external_post_id, "campaign_channel_id": cc_id, "channel": "youtube"})
    if not entries:
        raise HTTPException(422, "No published YouTube posts with external video IDs are available to sync.")

    try:
        credentials = Credentials(
            token=decrypt_secret(connection.encrypted_access_token),
            refresh_token=decrypt_secret(connection.encrypted_refresh_token) if connection.encrypted_refresh_token else None,
            token_uri="https://oauth2.googleapis.com/token",
            client_id=config.YOUTUBE_CLIENT_ID,
            client_secret=config.YOUTUBE_CLIENT_SECRET,
            scopes=config.YOUTUBE_SCOPES,
        )
        youtube = build("youtube", "v3", credentials=credentials, cache_discovery=False)
        ids = sorted({entry["post_id"] for entry in entries})
        response = youtube.videos().list(part="statistics", id=",".join(ids)).execute()
    except Exception as exc:
        raise HTTPException(502, f"YouTube metrics sync failed: {exc}") from exc

    by_post = {entry["post_id"]: entry for entry in entries}
    aggregates: dict[int, dict] = {}
    synced_videos = 0
    for video in (response.get("items", []) if isinstance(response, dict) else []):
        entry = by_post.get(str(video.get("id")))
        if not entry:
            continue
        stats = video.get("statistics") or {}
        views = int(stats.get("viewCount") or 0)
        likes = int(stats.get("likeCount") or 0)
        comments = int(stats.get("commentCount") or 0)
        bucket = aggregates.setdefault(entry["campaign_channel_id"], {
            "channel": entry["channel"],
            "campaign_channel_id": entry["campaign_channel_id"],
            "impressions": 0,
            "reach": 0,
            "engagements": 0,
        })
        bucket["impressions"] += views
        bucket["reach"] += views
        bucket["engagements"] += likes + comments
        synced_videos += 1

    today = datetime.combine(datetime.now(timezone.utc).date(), datetime.min.time())
    channels = []
    for cc_id in sorted(aggregates):
        bucket = aggregates[cc_id]
        row = db.scalar(select(CampaignMetric).where(
            CampaignMetric.campaign_channel_id == cc_id,
            CampaignMetric.metric_date == today,
        ))
        if not row:
            row = CampaignMetric(campaign_channel_id=cc_id, metric_date=today, clicks=0, conversions=0, spend=0)
            db.add(row)
        row.impressions = bucket["impressions"]
        row.reach = bucket["reach"]
        row.engagements = bucket["engagements"]
        channels.append({
            "channel": bucket["channel"],
            "campaign_channel_id": cc_id,
            "impressions": bucket["impressions"],
            "reach": bucket["reach"],
            "engagements": bucket["engagements"],
        })

    db.add(AuditLog(
        organization_id=ctx.organization.id,
        user_id=ctx.user.id,
        action="metrics.synced",
        entity_type="campaign",
        entity_id=str(campaign.id),
        details={"synced_videos": synced_videos, "metric_date": today.date().isoformat(),
                 "channels": [channel["channel"] for channel in channels]},
    ))
    db.commit()
    return {
        "campaign_id": campaign.id,
        "synced_videos": synced_videos,
        "metric_date": today.date().isoformat(),
        "channels": channels,
    }


@router.get("/{campaign_id}/analytics")
def campaign_analytics(campaign_id: int, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    get_owned(db, Campaign, campaign_id, ctx.organization.id)
    rows = metric_rows(db, campaign_id)
    daily = daily_totals(rows)
    return {"summary": summarize_performance(rows), "daily": daily}


@router.post("/{campaign_id}/optimize", status_code=202)
def optimize(campaign_id: int, bg: BackgroundTasks, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    c = get_owned(db, Campaign, campaign_id, ctx.organization.id)
    if not metric_rows(db, c.id):
        raise HTTPException(422, "Add performance metrics before generating recommendations.")
    bg.add_task(run_optimization, c.id, ctx.user.id)
    return {"id": c.id, "status": "optimization_queued"}


@router.get("/{campaign_id}/recommendations")
def recommendations(campaign_id: int, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    get_owned(db, Campaign, campaign_id, ctx.organization.id)
    recs = db.scalars(select(OptimizationRecommendation).where(OptimizationRecommendation.campaign_id == campaign_id).order_by(OptimizationRecommendation.created_at.desc()))
    return [{"id": r.id, "title": r.title, "description": r.description, "priority": r.priority, "status": r.status, "created_at": r.created_at} for r in recs]


@router.get("/{campaign_id}/executions")
def executions(campaign_id: int, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    get_owned(db, Campaign, campaign_id, ctx.organization.id)
    rows = db.scalars(select(CampaignExecution).where(CampaignExecution.campaign_id == campaign_id))
    return [{"id": e.id, "content_item_id": e.content_item_id, "status": e.status, "scheduled_at": e.scheduled_at, "executed_at": e.executed_at, "error": e.error_message} for e in rows]


channels_router = APIRouter(prefix="/api/channels", tags=["Campaigns"])


@channels_router.get("")
def list_channels(db: Session = Depends(get_db), _: Context = Depends(get_context)):
    return [{"code": c.code, "name": c.display_name} for c in db.scalars(select(MarketingChannel).where(MarketingChannel.is_supported).order_by(MarketingChannel.id))]


# Campaign creative and YouTube-ready content preparation
ALLOWED_ASSETS = {
    ".jpg": {"image/jpeg"}, ".jpeg": {"image/jpeg"}, ".png": {"image/png"},
    ".webp": {"image/webp"}, ".mp4": {"video/mp4"}, ".mov": {"video/quicktime"},
    ".webm": {"video/webm"},
}
MAX_ASSET_BYTES = MAX_UPLOAD_MB * 1024 * 1024


@router.post("/{campaign_id}/assets", status_code=201)
async def upload_campaign_asset(campaign_id: int, file: UploadFile = File(...),
                                ctx: Context = Depends(get_context),
                                db: Session = Depends(get_db)):
    campaign = get_owned(db, Campaign, campaign_id, ctx.organization.id)
    filename = Path(file.filename or "asset").name
    extension = Path(filename).suffix.lower()
    if extension not in ALLOWED_ASSETS or file.content_type not in ALLOWED_ASSETS[extension]:
        raise HTTPException(415, "Upload a JPG, PNG, WEBP poster or MP4, MOV, WEBM video.")
    content = await file.read(MAX_ASSET_BYTES + 1)
    if not content:
        raise HTTPException(400, "The uploaded file is empty.")
    if len(content) > MAX_ASSET_BYTES:
        raise HTTPException(413, f"File exceeds the configured {MAX_UPLOAD_MB} MB limit.")
    # Basic file signature checks prevent trusting a spoofed browser MIME type.
    signatures = {
        ".jpg": (b"\xff\xd8\xff",), ".jpeg": (b"\xff\xd8\xff",),
        ".png": (b"\x89PNG\r\n\x1a\n",), ".webp": (b"RIFF",),
        ".mp4": (b"\x00\x00\x00",), ".mov": (b"\x00\x00\x00",),
        ".webm": (b"\x1aE\xdf\xa3",),
    }
    if not any(content.startswith(sig) for sig in signatures[extension]):
        raise HTTPException(415, "The file contents do not match the selected file type.")
    asset_type = "video" if extension in {".mp4", ".mov", ".webm"} else "image"
    rel_path = f"{ctx.organization.id}/{campaign.id}/{uuid.uuid4().hex}{extension}"
    stored = save_bytes(rel_path, content, file.content_type or "application/octet-stream")
    return {"type": asset_type, "asset_type": asset_type, "filename": filename,
            "path": stored["path"], "url": stored["url"], "storage": stored["storage"],
            "size_bytes": len(content), "mime_type": file.content_type}


@router.post("/{campaign_id}/content", status_code=201)
def create_campaign_content(campaign_id: int, data: ContentCreate,
                            ctx: Context = Depends(get_context),
                            db: Session = Depends(get_db)):
    campaign = get_owned(db, Campaign, campaign_id, ctx.organization.id)
    youtube = data.youtube_metadata or {}
    if youtube:
        if len(youtube.get("title", data.title)) > 100:
            raise HTTPException(422, "YouTube title must be 100 characters or fewer.")
        if len(youtube.get("description", data.body)) > 5000:
            raise HTTPException(422, "YouTube description must be 5,000 characters or fewer.")
    item = ContentItem(
        organization_id=ctx.organization.id, campaign_id=campaign.id,
        title=data.title, body=data.body, content_type=data.content_type,
        media_urls=data.media_urls, youtube_metadata=youtube or None,
        scheduled_at=_stored(data.scheduled_at), status="draft")
    db.add(item); db.commit(); db.refresh(item)
    return {"id": item.id, "campaign_id": campaign.id, "title": item.title,
            "body": item.body, "content_type": item.content_type,
            "media_urls": item.media_urls, "youtube_metadata": item.youtube_metadata,
            "status": item.status, "scheduled_at": item.scheduled_at}


@router.post("/{campaign_id}/generate-poster", status_code=201)
def generate_campaign_poster(campaign_id: int, data: PosterRequest,
                             ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    campaign = get_owned(db, Campaign, campaign_id, ctx.organization.id)
    item = db.scalar(select(ContentItem).where(ContentItem.id == data.content_id,
        ContentItem.campaign_id == campaign.id, ContentItem.organization_id == ctx.organization.id))
    if not item:
        raise HTTPException(404, "Content item not found.")
    if item.status != "approved":
        raise HTTPException(409, "Approve the content before generating a campaign poster.")
    profile = db.scalar(select(BusinessProfile).where(BusinessProfile.organization_id == ctx.organization.id))
    guidelines = (profile.brand_guidelines or {}) if profile else {}
    background = str(guidelines.get("background_color", "#111315"))
    accent = str(guidelines.get("accent_color", "#FF7548"))
    if not all(len(color) == 7 and color.startswith("#") and all(c in "0123456789abcdefABCDEF" for c in color[1:]) for color in (background, accent)):
        raise HTTPException(422, "Brand guideline colors must use #RRGGBB format.")
    try:
        asset = render_poster_asset(
            db=db, organization_id=ctx.organization.id, campaign_id=campaign.id, content_id=item.id,
            headline=item.title or campaign.name, description=item.body, cta=data.cta,
            width=data.width, height=data.height, background=background, accent=accent,
        )
    except OSError as exc:
        raise HTTPException(503, "Poster rendering failed. Check the backend image-rendering dependencies.") from exc
    item.media_urls = list(item.media_urls or []) + [asset]
    db.commit()
    return asset


@router.post("/{campaign_id}/generate-caption")
def generate_campaign_caption(campaign_id: int, data: CaptionRequest,
                              ctx: Context = Depends(get_context),
                              db: Session = Depends(get_db)):
    campaign = get_owned(db, Campaign, campaign_id, ctx.organization.id)
    if data.campaign_id != campaign.id:
        raise HTTPException(422, "Campaign ID mismatch.")
    profile = db.scalar(select(BusinessProfile).where(
        BusinessProfile.organization_id == ctx.organization.id))
    business_context = {
        "business_name": profile.business_name if profile else None,
        "industry": profile.industry if profile else None,
        "business_type": profile.business_type if profile else None,
        "brand_voice": profile.brand_voice if profile else None,
        "description": profile.description if profile else None,
        "products_services": profile.products_services if profile else None,
        "unique_selling_proposition": profile.unique_selling_proposition if profile else None,
        "target_audience": profile.target_audience if profile else None,
        "marketing_goals": profile.marketing_goals if profile else None,
    }
    prompt = f"""
Create YouTube-ready marketing copy. Return ONLY valid JSON with keys:
title (max 100 characters), description (max 5000 characters), tags (array of
plain keywords, each max 30 characters), hashtags (array), call_to_action.
Do not invent product claims, prices, discounts, statistics, links or guarantees.
Use the supplied facts only. Write in {data.language}. Tone: {data.tone}.
Campaign: {campaign.name}
Objective: {data.objective or campaign.objective or "Not specified"}
Business context: {business_context}
Content title/topic: {data.title}
Key points: {data.key_points}
Call to action: {data.call_to_action or "Use a natural, non-intrusive CTA."}
"""
    class CaptionOutput(BaseModel):
        title: str
        description: str
        tags: list[str] = []
        hashtags: list[str] = []
        call_to_action: str = ""
    try:
        result_model = LLMClient().generate_json(prompt, CaptionOutput,
            system="You are MarkIQ's careful marketing copywriter. Never fabricate facts.")
        result = result_model.model_dump()
    except LLMError as exc:
        raise HTTPException(503, f"Caption generation unavailable: {exc}") from exc
    title = str(result.get("title") or "").strip()
    description = str(result.get("description") or "").strip()
    tags = result.get("tags") if isinstance(result.get("tags"), list) else []
    hashtags = result.get("hashtags") if isinstance(result.get("hashtags"), list) else []
    if not title or not description:
        raise HTTPException(502, "The caption model returned incomplete metadata. Try again.")
    return {"title": title[:100], "description": description[:5000],
            "tags": [str(x)[:30] for x in tags[:30]],
            "hashtags": [str(x)[:50] for x in hashtags[:30]],
            "call_to_action": str(result.get("call_to_action") or "")}


@router.post("/{campaign_id}/content/{content_id}/youtube-readiness")
def youtube_readiness(campaign_id: int, content_id: int,
                      ctx: Context = Depends(get_context),
                      db: Session = Depends(get_db)):
    campaign = get_owned(db, Campaign, campaign_id, ctx.organization.id)
    item = db.scalar(select(ContentItem).where(
        ContentItem.id == content_id, ContentItem.campaign_id == campaign.id,
        ContentItem.organization_id == ctx.organization.id))
    if not item:
        raise HTTPException(404, "Content item not found.")
    connection = db.scalar(select(PlatformConnection).where(
        PlatformConnection.organization_id == ctx.organization.id,
        PlatformConnection.platform == "youtube",
        PlatformConnection.status == "connected").order_by(PlatformConnection.id.desc()))
    meta = item.youtube_metadata or {}
    errors = []
    if not connection:
        errors.append("Connect a YouTube channel in Integrations.")
    if not any((a.get("type") == "video") for a in (item.media_urls or []) if isinstance(a, dict)):
        errors.append("Upload a video file before publishing to YouTube.")
    title = str(meta.get("title") or item.title or "")
    description = str(meta.get("description") or item.body or "")
    if not title.strip(): errors.append("Add a YouTube title.")
    if len(title) > 100: errors.append("YouTube title exceeds 100 characters.")
    if len(description) > 5000: errors.append("YouTube description exceeds 5,000 characters.")
    if item.status not in {"draft", "approved"}:
        errors.append("Content must be a draft or approved item.")
    return {"content_id": item.id, "ready": not errors, "checks": {
        "youtube_connected": bool(connection), "video_attached": any(
            a.get("type") == "video" for a in (item.media_urls or []) if isinstance(a, dict)),
        "title_valid": bool(title.strip()) and len(title) <= 100,
        "description_valid": len(description) <= 5000,
        "content_status": item.status,
    }, "issues": errors, "publish_action_enabled": not errors,
        "message": "Ready for final review. Approve content before scheduling or publishing to YouTube."}
