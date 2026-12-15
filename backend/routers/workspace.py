"""Dashboard, calendar, marketing intelligence, notifications and settings."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from backend.config import LLM_API_KEY, LLM_MODEL, LLM_PROVIDER
from backend.auth.security import hash_password, verify_password
from backend.deps import Context, get_context
from database.connection import get_db
from database.models import (ApprovalRequest, AuditLog, Campaign, CampaignChannel, CampaignMetric, ContentItem,
                             MarketingChannel, Notification, Subscription, OptimizationRecommendation, WorkflowExecution)
from backend.services.analytics.analytics_service import summarize_performance

router = APIRouter(prefix="/api", tags=["Workspace"])


@router.get("/dashboard")
def dashboard(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    org = ctx.organization.id
    m = db.execute(select(func.coalesce(func.sum(CampaignMetric.impressions), 0), func.coalesce(func.sum(CampaignMetric.clicks), 0))
                   .join(CampaignChannel, CampaignChannel.id == CampaignMetric.campaign_channel_id)
                   .join(Campaign, Campaign.id == CampaignChannel.campaign_id).where(Campaign.organization_id == org)).one()
    has_metrics = db.scalar(select(func.count(CampaignMetric.id)).join(CampaignChannel, CampaignChannel.id == CampaignMetric.campaign_channel_id)
                            .join(Campaign, Campaign.id == CampaignChannel.campaign_id).where(Campaign.organization_id == org)) > 0
    campaign = db.scalar(select(Campaign).where(Campaign.organization_id == org).order_by(Campaign.created_at.desc()).limit(1))
    runs = db.scalars(select(WorkflowExecution).where(WorkflowExecution.organization_id == org).order_by(WorkflowExecution.created_at.desc()).limit(8)).all()
    workflow = None
    if campaign:
        latest_run = db.scalar(select(WorkflowExecution).where(
            WorkflowExecution.organization_id == org, WorkflowExecution.campaign_id == campaign.id,
        ).order_by(WorkflowExecution.created_at.desc()).limit(1))
        content_statuses = db.execute(select(ContentItem.status, func.count(ContentItem.id)).where(
            ContentItem.organization_id == org, ContentItem.campaign_id == campaign.id,
        ).group_by(ContentItem.status)).all()
        approvals = db.execute(select(ApprovalRequest.status, func.count(ApprovalRequest.id)).where(
            ApprovalRequest.organization_id == org,
            or_(ApprovalRequest.campaign_id == campaign.id, ApprovalRequest.content_item_id.in_(
                select(ContentItem.id).where(ContentItem.organization_id == org, ContentItem.campaign_id == campaign.id)
            )),
        ).group_by(ApprovalRequest.status)).all()
        contents = dict(content_statuses)
        approval_counts = dict(approvals)
        total_content = sum(contents.values())
        workflow = {
            "campaign_id": campaign.id,
            "campaign_status": campaign.status,
            "run_status": latest_run.status if latest_run else None,
            "current_step": latest_run.current_step if latest_run else None,
            "error": latest_run.error_message if latest_run else None,
            "content_count": total_content,
            "content_statuses": contents,
            "pending_approvals": approval_counts.get("pending", 0),
            "rejected_approvals": approval_counts.get("rejected", 0),
            "approved_content": contents.get("approved", 0),
            "scheduled_content": contents.get("scheduled", 0),
            "published_content": contents.get("published", 0),
        }
    return {
        "active_campaigns": db.scalar(select(func.count()).where(Campaign.organization_id == org, Campaign.status.in_(["running", "pending_approval", "approved", "queued"]))),
        "pending_approvals": db.scalar(select(func.count()).where(ApprovalRequest.organization_id == org, ApprovalRequest.status == "pending")),
        "workflow_runs": db.scalar(select(func.count()).where(WorkflowExecution.organization_id == org)),
        "impressions": int(m[0]) if has_metrics else None, "clicks": int(m[1]) if has_metrics else None,
        "recent_runs": [{"id": r.id, "agent": r.workflow_name, "status": r.status, "campaign_id": r.campaign_id, "created_at": r.created_at} for r in runs],
        "workflow": workflow,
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


@router.get("/marketing-intelligence")
def marketing_intelligence(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    runs = db.scalars(select(WorkflowExecution).where(WorkflowExecution.organization_id == ctx.organization.id).order_by(WorkflowExecution.created_at.desc()).limit(20)).all()
    return {"llm": {"provider": LLM_PROVIDER, "model": LLM_MODEL, "configured": bool(LLM_API_KEY)},
            "recent_workflows": [{"id": r.id, "step": r.current_step or r.workflow_name, "status": r.status, "campaign_id": r.campaign_id,
                                  "error": r.error_message, "created_at": r.created_at} for r in runs]}


@router.get("/analytics")
def analytics(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    rows = db.execute(select(CampaignMetric, MarketingChannel.code, Campaign.id, Campaign.name)
        .join(CampaignChannel, CampaignChannel.id == CampaignMetric.campaign_channel_id)
        .join(MarketingChannel, MarketingChannel.id == CampaignChannel.channel_id)
        .join(Campaign, Campaign.id == CampaignChannel.campaign_id)
        .where(Campaign.organization_id == ctx.organization.id)).all()
    metrics = [{"channel": code, "impressions": m.impressions, "reach": m.reach, "clicks": m.clicks,
                "engagements": m.engagements, "conversions": m.conversions, "spend": float(m.spend or 0),
                "revenue": float(m.revenue) if m.revenue is not None else None} for m, code, _, _ in rows]
    recs = db.scalars(select(OptimizationRecommendation).where(OptimizationRecommendation.organization_id == ctx.organization.id,
        OptimizationRecommendation.status == "new").order_by(OptimizationRecommendation.created_at.desc()).limit(20)).all()
    return {"summary": summarize_performance(metrics), "campaigns": [{"id": cid, "name": name, "channel": code,
        "metric_date": m.metric_date.date().isoformat(), "impressions": m.impressions, "reach": m.reach,
        "clicks": m.clicks, "engagements": m.engagements, "conversions": m.conversions,
        "spend": float(m.spend or 0), "revenue": float(m.revenue) if m.revenue is not None else None}
        for m, code, cid, name in rows],
        "recommendations": [{"id": r.id, "campaign_id": r.campaign_id, "title": r.title,
        "description": r.description, "priority": r.priority} for r in recs]}


@router.get("/search")
def search_workspace(q: str, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    term = q.strip()[:100]
    if len(term) < 2:
        return {"results": []}
    pattern = f"%{term}%"
    campaigns = db.scalars(select(Campaign).where(Campaign.organization_id == ctx.organization.id,
        or_(Campaign.name.ilike(pattern), Campaign.objective.ilike(pattern), Campaign.description.ilike(pattern)))
        .order_by(Campaign.created_at.desc()).limit(5)).all()
    content = db.execute(select(ContentItem.id, ContentItem.title, ContentItem.campaign_id, Campaign.name)
        .join(Campaign, Campaign.id == ContentItem.campaign_id)
        .where(ContentItem.organization_id == ctx.organization.id,
            or_(ContentItem.title.ilike(pattern), ContentItem.body.ilike(pattern)))
        .order_by(ContentItem.created_at.desc()).limit(5)).all()
    return {"results": ([{"type": "campaign", "id": c.id, "campaign_id": c.id,
        "title": c.name, "detail": c.objective or c.status} for c in campaigns] +
        [{"type": "content", "id": item_id, "campaign_id": campaign_id,
          "title": title or "Untitled content", "detail": f"Content · {campaign_name}"}
         for item_id, title, campaign_id, campaign_name in content])[:8]}


@router.get("/notifications")
def notifications(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    rows = db.scalars(select(Notification).where(Notification.user_id == ctx.user.id, Notification.organization_id == ctx.organization.id).order_by(Notification.created_at.desc()).limit(30))
    return [{"id": n.id, "title": n.title, "message": n.message, "type": n.notification_type, "is_read": n.is_read, "created_at": n.created_at} for n in rows]


@router.post("/notifications/read-all")
def read_all(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    for n in db.scalars(select(Notification).where(Notification.user_id == ctx.user.id, Notification.organization_id == ctx.organization.id, Notification.is_read.is_(False))):
        n.is_read, n.read_at = True, now
    db.commit()
    return {"ok": True}


class AccountIn(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=150)
    organization_name: str | None = Field(None, min_length=2, max_length=180)


class PasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class PlanIn(BaseModel):
    plan: str = Field(min_length=1, max_length=40)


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


@router.patch("/settings/plan")
def update_plan(data: PlanIn, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    """Self-serve plan switch. Billing provider hand-off is not configured, so the plan is stored locally."""
    if ctx.role != "owner":
        raise HTTPException(403, "Only the workspace owner can change the plan.")
    plan = data.plan.strip().lower()
    if plan not in {"free", "growth", "scale"}:
        raise HTTPException(422, "Plan must be one of: free, growth, scale.")
    sub = db.scalar(select(Subscription).where(Subscription.organization_id == ctx.organization.id))
    if not sub:
        sub = Subscription(organization_id=ctx.organization.id, plan_name="free", status="trial")
        db.add(sub)
    previous = sub.plan_name
    sub.plan_name = plan
    if plan != "free":
        sub.status = "active"
    db.add(AuditLog(organization_id=ctx.organization.id, user_id=ctx.user.id, action="settings.plan_changed",
                    entity_type="subscription", entity_id=str(sub.id), details={"from": previous, "to": plan}))
    db.commit()
    return {"plan": sub.plan_name, "status": sub.status}


@router.post("/settings/password")
def change_password(data: PasswordIn, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    if not verify_password(data.current_password, ctx.user.password_hash):
        raise HTTPException(400, "Current password is incorrect.")
    ctx.user.password_hash = hash_password(data.new_password)
    db.add(ctx.user)
    db.commit()
    return {"message": "Password updated."}
