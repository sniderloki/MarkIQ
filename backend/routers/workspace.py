"""Dashboard, calendar, agents, notifications and settings."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ai_services.ollama_service import OllamaService
from backend.auth.security import hash_password, verify_password
from backend.deps import Context, get_context
from database.connection import get_db
from database.models import (AgentRun, ApprovalRequest, Campaign, CampaignChannel, CampaignMetric, ContentItem, MarketingChannel,
                             Notification, Subscription)

router = APIRouter(prefix="/api", tags=["Workspace"])
AGENTS = [("research", "Research Agent"), ("strategy", "Strategy Agent"), ("content", "Content Agent"), ("optimization", "Optimization Agent")]


@router.get("/dashboard")
def dashboard(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    org = ctx.organization.id
    m = db.execute(select(func.coalesce(func.sum(CampaignMetric.impressions), 0), func.coalesce(func.sum(CampaignMetric.clicks), 0))
                   .join(CampaignChannel, CampaignChannel.id == CampaignMetric.campaign_channel_id)
                   .join(Campaign, Campaign.id == CampaignChannel.campaign_id).where(Campaign.organization_id == org)).one()
    has_metrics = db.scalar(select(func.count(CampaignMetric.id)).join(CampaignChannel, CampaignChannel.id == CampaignMetric.campaign_channel_id)
                            .join(Campaign, Campaign.id == CampaignChannel.campaign_id).where(Campaign.organization_id == org)) > 0
    runs = db.scalars(select(AgentRun).where(AgentRun.organization_id == org).order_by(AgentRun.created_at.desc()).limit(8)).all()
    return {
        "active_campaigns": db.scalar(select(func.count()).where(Campaign.organization_id == org, Campaign.status.in_(["running", "pending_approval", "approved", "queued"]))),
        "pending_approvals": db.scalar(select(func.count()).where(ApprovalRequest.organization_id == org, ApprovalRequest.status == "pending")),
        "agent_runs": db.scalar(select(func.count()).where(AgentRun.organization_id == org)),
        "impressions": int(m[0]) if has_metrics else None, "clicks": int(m[1]) if has_metrics else None,
        "recent_runs": [{"id": r.id, "agent": r.agent_name, "status": r.status, "campaign_id": r.campaign_id, "created_at": r.created_at} for r in runs],
    }


@router.get("/calendar")
def calendar(start: datetime | None = None, end: datetime | None = None, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    q = (select(ContentItem, Campaign.name, MarketingChannel.code).join(Campaign, Campaign.id == ContentItem.campaign_id)
         .outerjoin(MarketingChannel, MarketingChannel.id == ContentItem.channel_id)
         .where(ContentItem.organization_id == ctx.organization.id, ContentItem.scheduled_at.is_not(None), ContentItem.status.in_(["approved", "scheduled", "published"])))
    if start:
        q = q.where(ContentItem.scheduled_at >= start)
    if end:
        q = q.where(ContentItem.scheduled_at <= end)
    return [{"id": i.id, "title": i.title, "channel": code, "status": i.status, "scheduled_at": i.scheduled_at, "campaign": name}
            for i, name, code in db.execute(q.order_by(ContentItem.scheduled_at)).all()]


@router.get("/agents")
def agents(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    result = []
    for key, name in AGENTS:
        last = db.scalar(select(AgentRun).where(AgentRun.organization_id == ctx.organization.id, AgentRun.agent_name == key).order_by(AgentRun.created_at.desc()))
        total = db.scalar(select(func.count()).where(AgentRun.organization_id == ctx.organization.id, AgentRun.agent_name == key))
        result.append({"key": key, "name": name, "runs": total, "last_status": last.status if last else None,
                       "last_error": last.error_message if last else None, "last_run_at": last.created_at if last else None})
    svc = OllamaService()
    return {"agents": result, "llm": {"provider": "ollama", "model": svc.model, "available": svc.is_available()}}


@router.get("/notifications")
def notifications(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    rows = db.scalars(select(Notification).where(Notification.user_id == ctx.user.id).order_by(Notification.created_at.desc()).limit(30))
    return [{"id": n.id, "title": n.title, "message": n.message, "type": n.notification_type, "is_read": n.is_read, "created_at": n.created_at} for n in rows]


@router.post("/notifications/read-all")
def read_all(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    for n in db.scalars(select(Notification).where(Notification.user_id == ctx.user.id, Notification.is_read.is_(False))):
        n.is_read, n.read_at = True, now
    db.commit()
    return {"ok": True}


class AccountIn(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=150)
    organization_name: str | None = Field(None, min_length=2, max_length=180)


class PasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


@router.get("/settings")
def get_settings(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    sub = db.scalar(select(Subscription).where(Subscription.organization_id == ctx.organization.id))
    return {"user": {"name": ctx.user.full_name, "email": ctx.user.email}, "role": ctx.role,
            "organization": {"id": ctx.organization.id, "name": ctx.organization.name},
            "subscription": {"plan": sub.plan_name, "status": sub.status} if sub else None}


@router.patch("/settings")
def update_settings(data: AccountIn, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    if data.name:
        ctx.user.full_name = data.name.strip()
    if data.organization_name:
        if ctx.role != "owner":
            raise HTTPException(403, "Only the workspace owner can rename it.")
        ctx.organization.name = data.organization_name.strip()
    db.add_all([ctx.user, ctx.organization])
    db.commit()
    return get_settings(ctx, db)


@router.post("/settings/password")
def change_password(data: PasswordIn, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    if not verify_password(data.current_password, ctx.user.password_hash):
        raise HTTPException(400, "Current password is incorrect.")
    ctx.user.password_hash = hash_password(data.new_password)
    db.add(ctx.user)
    db.commit()
    return {"message": "Password updated."}
