import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from database.connection import get_db
from database.models import (
    Organization, BusinessProfile, Campaign, CampaignChannel, MarketingChannel,
    AgentRun, Strategy, ContentItem, ApprovalRequest, CampaignExecution,
    CampaignMetric, OptimizationRecommendation, KnowledgeDocument,
    PlatformConnection, Notification, AuditLog, ClientAccount
)
from backend.auth.dependencies import get_tenant_context
from backend.api.schemas import (
    BusinessProfileInput, CampaignCreate, CampaignUpdate, ContentCreate,
    ApprovalDecision, MetricInput, RecommendationCreate
)

router = APIRouter(prefix="/api", tags=["MarkIQ Workspace"])
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(15 * 1024 * 1024)))
ALLOWED_MIME = {
    "application/pdf", "text/plain", "text/markdown",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}


def ctx_dep(ctx=Depends(get_tenant_context)):
    return ctx


def _campaign_or_404(db, org_id, campaign_id):
    obj = db.scalar(select(Campaign).where(
        Campaign.id == campaign_id, Campaign.organization_id == org_id))
    if not obj:
        raise HTTPException(404, "Campaign not found.")
    return obj


@router.get("/workspace")
def workspace(ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    org_id = ctx["organization_id"]
    org = db.get(Organization, org_id)
    return {"organization": {"id": org.id, "name": org.name},
            "user": {"id": ctx["user"].id, "name": ctx["user"].full_name,
                     "email": ctx["user"].email, "role": ctx["membership"].role}}


@router.get("/business-profile")
def get_business_profile(ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    profile = db.scalar(select(BusinessProfile).where(
        BusinessProfile.organization_id == ctx["organization_id"],
        BusinessProfile.client_account_id.is_(None)))
    return profile


@router.put("/business-profile")
def upsert_business_profile(data: BusinessProfileInput, ctx=Depends(ctx_dep),
                            db: Session = Depends(get_db)):
    profile = db.scalar(select(BusinessProfile).where(
        BusinessProfile.organization_id == ctx["organization_id"],
        BusinessProfile.client_account_id.is_(None)))
    if profile is None:
        profile = BusinessProfile(organization_id=ctx["organization_id"])
        db.add(profile)
    for key, value in data.model_dump().items():
        setattr(profile, key, value)
    db.commit(); db.refresh(profile)
    return profile


@router.get("/campaigns")
def list_campaigns(ctx=Depends(ctx_dep), db: Session = Depends(get_db),
                   status: str | None = None, limit: int = Query(50, ge=1, le=100)):
    q = select(Campaign).where(Campaign.organization_id == ctx["organization_id"])
    if status:
        q = q.where(Campaign.status == status)
    return db.scalars(q.order_by(Campaign.created_at.desc()).limit(limit)).all()


@router.post("/campaigns", status_code=201)
def create_campaign(data: CampaignCreate, ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    org_id = ctx["organization_id"]
    if data.client_account_id:
        client = db.scalar(select(ClientAccount).where(
            ClientAccount.id == data.client_account_id,
            ClientAccount.organization_id == org_id))
        if not client:
            raise HTTPException(404, "Client account not found.")
    campaign = Campaign(
        organization_id=org_id, created_by_user_id=ctx["user"].id,
        name=data.name, objective=data.objective, description=data.description,
        client_account_id=data.client_account_id, start_date=data.start_date,
        end_date=data.end_date, budget_amount=data.budget_amount,
        budget_currency=data.budget_currency.upper(), status="draft")
    db.add(campaign); db.flush()
    if data.channel_codes:
        channels = db.scalars(select(MarketingChannel).where(
            MarketingChannel.code.in_(data.channel_codes),
            MarketingChannel.is_supported.is_(True))).all()
        found = {c.code for c in channels}
        missing = set(data.channel_codes) - found
        if missing:
            db.rollback()
            raise HTTPException(422, f"Unsupported channel codes: {', '.join(sorted(missing))}")
        db.add_all([CampaignChannel(campaign_id=campaign.id, channel_id=c.id)
                    for c in channels])
    db.add(AuditLog(organization_id=org_id, user_id=ctx["user"].id,
                    action="campaign.created", entity_type="campaign", entity_id=str(campaign.id)))
    db.commit(); db.refresh(campaign)
    return campaign


@router.get("/campaigns/{campaign_id}")
def get_campaign(campaign_id: int, ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    return _campaign_or_404(db, ctx["organization_id"], campaign_id)


@router.patch("/campaigns/{campaign_id}")
def update_campaign(campaign_id: int, data: CampaignUpdate,
                    ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    campaign = _campaign_or_404(db, ctx["organization_id"], campaign_id)
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(campaign, key, value)
    db.commit(); db.refresh(campaign)
    return campaign


@router.delete("/campaigns/{campaign_id}", status_code=204)
def delete_campaign(campaign_id: int, ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    campaign = _campaign_or_404(db, ctx["organization_id"], campaign_id)
    db.delete(campaign); db.commit()
    return None


@router.get("/channels")
def list_channels(db: Session = Depends(get_db)):
    return db.scalars(select(MarketingChannel).where(
        MarketingChannel.is_supported.is_(True)).order_by(MarketingChannel.display_name)).all()


@router.post("/content", status_code=201)
def create_content(data: ContentCreate, ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    campaign = _campaign_or_404(db, ctx["organization_id"], data.campaign_id)
    item = ContentItem(organization_id=ctx["organization_id"],
        campaign_id=campaign.id, title=data.title, content_type=data.content_type,
        body=data.body, channel_id=data.channel_id, hashtags=data.hashtags,
        media_urls=data.media_urls, scheduled_at=data.scheduled_at, status="draft")
    db.add(item); db.commit(); db.refresh(item)
    return item


@router.get("/content")
def list_content(ctx=Depends(ctx_dep), db: Session = Depends(get_db),
                 status: str | None = None, campaign_id: int | None = None):
    q = select(ContentItem).where(ContentItem.organization_id == ctx["organization_id"])
    if status: q = q.where(ContentItem.status == status)
    if campaign_id: q = q.where(ContentItem.campaign_id == campaign_id)
    return db.scalars(q.order_by(ContentItem.created_at.desc())).all()


@router.post("/content/{content_id}/request-approval", status_code=201)
def request_content_approval(content_id: int, ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    item = db.scalar(select(ContentItem).where(
        ContentItem.id == content_id, ContentItem.organization_id == ctx["organization_id"]))
    if not item: raise HTTPException(404, "Content item not found.")
    if item.status not in {"draft", "changes_requested"}:
        raise HTTPException(409, "Only draft or revised content can be submitted for approval.")
    pending = db.scalar(select(ApprovalRequest).where(
        ApprovalRequest.content_item_id == item.id, ApprovalRequest.status == "pending"))
    if pending: raise HTTPException(409, "This content already has a pending approval.")
    approval = ApprovalRequest(organization_id=ctx["organization_id"],
        content_item_id=item.id, requested_by_user_id=ctx["user"].id, status="pending")
    item.status = "pending_approval"
    db.add(approval); db.commit(); db.refresh(approval)
    return approval


@router.get("/approvals")
def list_approvals(ctx=Depends(ctx_dep), db: Session = Depends(get_db),
                   status: str = "pending"):
    return db.scalars(select(ApprovalRequest).where(
        ApprovalRequest.organization_id == ctx["organization_id"],
        ApprovalRequest.status == status).order_by(ApprovalRequest.created_at.desc())).all()


@router.post("/approvals/{approval_id}/decision")
def decide_approval(approval_id: int, data: ApprovalDecision,
                    ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    approval = db.scalar(select(ApprovalRequest).where(
        ApprovalRequest.id == approval_id,
        ApprovalRequest.organization_id == ctx["organization_id"]))
    if not approval: raise HTTPException(404, "Approval request not found.")
    if approval.status != "pending": raise HTTPException(409, "Approval already reviewed.")
    approval.status = data.decision
    approval.review_comment = data.comment
    approval.reviewed_by_user_id = ctx["user"].id
    approval.reviewed_at = datetime.now(timezone.utc)
    if approval.content_item_id:
        item = db.get(ContentItem, approval.content_item_id)
        item.status = "approved" if data.decision == "approved" else data.decision
    db.add(AuditLog(organization_id=ctx["organization_id"], user_id=ctx["user"].id,
        action=f"approval.{data.decision}", entity_type="approval", entity_id=str(approval.id)))
    db.commit(); db.refresh(approval)
    return approval


@router.post("/campaigns/{campaign_id}/queue-execution", status_code=201)
def queue_campaign_execution(campaign_id: int, ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    campaign = _campaign_or_404(db, ctx["organization_id"], campaign_id)
    approved_items = db.scalars(select(ContentItem).where(
        ContentItem.campaign_id == campaign.id, ContentItem.status == "approved")).all()
    if not approved_items:
        raise HTTPException(409, "No approved content is available for execution.")
    created = []
    for item in approved_items:
        existing = db.scalar(select(CampaignExecution).where(
            CampaignExecution.content_item_id == item.id,
            CampaignExecution.status.in_(["queued", "processing", "published"])))
        if existing: continue
        execution = CampaignExecution(campaign_id=campaign.id,
            content_item_id=item.id, status="queued",
            idempotency_key=f"content-{item.id}-v1")
        db.add(execution); created.append(execution)
    campaign.status = "queued"
    db.commit()
    return {"campaign_id": campaign.id, "queued": len(created),
            "message": "Approved content queued. Publishing requires a configured platform adapter."}


@router.get("/campaign-executions")
def list_executions(ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    q = select(CampaignExecution).join(Campaign).where(
        Campaign.organization_id == ctx["organization_id"])
    return db.scalars(q.order_by(CampaignExecution.created_at.desc())).all()


@router.post("/metrics", status_code=201)
def add_metric(data: MetricInput, ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    channel = db.scalar(select(CampaignChannel).join(Campaign).where(
        CampaignChannel.id == data.campaign_channel_id,
        Campaign.organization_id == ctx["organization_id"]))
    if not channel: raise HTTPException(404, "Campaign channel not found.")
    metric = CampaignMetric(**data.model_dump())
    db.add(metric); db.commit(); db.refresh(metric)
    return metric


@router.get("/analytics/overview")
def analytics_overview(ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    org_id = ctx["organization_id"]
    campaigns = db.scalar(select(func.count(Campaign.id)).where(Campaign.organization_id == org_id)) or 0
    pending = db.scalar(select(func.count(ApprovalRequest.id)).where(
        ApprovalRequest.organization_id == org_id, ApprovalRequest.status == "pending")) or 0
    metric_rows = db.execute(select(
        func.coalesce(func.sum(CampaignMetric.impressions), 0),
        func.coalesce(func.sum(CampaignMetric.clicks), 0),
        func.coalesce(func.sum(CampaignMetric.engagements), 0),
        func.coalesce(func.sum(CampaignMetric.conversions), 0),
        func.coalesce(func.sum(CampaignMetric.spend), 0),
        func.coalesce(func.sum(CampaignMetric.revenue), 0)
    ).join(CampaignChannel).join(Campaign).where(
        Campaign.organization_id == org_id)).one()
    return {"campaigns": campaigns, "pending_approvals": pending,
            "metrics": {"impressions": int(metric_rows[0]), "clicks": int(metric_rows[1]),
                        "engagements": int(metric_rows[2]), "conversions": int(metric_rows[3]),
                        "spend": float(metric_rows[4]), "revenue": float(metric_rows[5])},
            "data_available": bool(metric_rows[0] or metric_rows[1] or metric_rows[2] or metric_rows[3])}


@router.get("/recommendations")
def list_recommendations(ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    return db.scalars(select(OptimizationRecommendation).where(
        OptimizationRecommendation.organization_id == ctx["organization_id"]
    ).order_by(OptimizationRecommendation.created_at.desc())).all()


@router.post("/recommendations", status_code=201)
def create_recommendation(data: RecommendationCreate, ctx=Depends(ctx_dep),
                          db: Session = Depends(get_db)):
    _campaign_or_404(db, ctx["organization_id"], data.campaign_id)
    item = OptimizationRecommendation(organization_id=ctx["organization_id"], **data.model_dump())
    db.add(item); db.commit(); db.refresh(item)
    return item


@router.get("/agent-runs")
def list_agent_runs(ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    return db.scalars(select(AgentRun).where(
        AgentRun.organization_id == ctx["organization_id"]
    ).order_by(AgentRun.created_at.desc())).all()


@router.get("/notifications")
def list_notifications(ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    from database.models import Notification
    return db.scalars(select(Notification).where(
        Notification.user_id == ctx["user"].id
    ).order_by(Notification.created_at.desc()).limit(100)).all()


@router.patch("/notifications/{notification_id}/read")
def mark_notification_read(notification_id: int, ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    from database.models import Notification
    item = db.scalar(select(Notification).where(
        Notification.id == notification_id, Notification.user_id == ctx["user"].id))
    if not item: raise HTTPException(404, "Notification not found.")
    item.is_read = True; item.read_at = datetime.now(timezone.utc)
    db.commit()
    return {"status": "read"}


@router.get("/knowledge-documents")
def list_knowledge_documents(ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    return db.scalars(select(KnowledgeDocument).where(
        KnowledgeDocument.organization_id == ctx["organization_id"]
    ).order_by(KnowledgeDocument.created_at.desc())).all()


@router.post("/knowledge-documents", status_code=201)
async def upload_knowledge_document(ctx=Depends(ctx_dep), db: Session = Depends(get_db),
                                   file: UploadFile = File(...)):
    if file.content_type not in ALLOWED_MIME:
        raise HTTPException(415, "Unsupported document type.")
    content = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Document exceeds the upload size limit.")
    safe_name = Path(file.filename or "document").name
    storage_root = Path(os.getenv("UPLOAD_DIR", "storage/knowledge"))
    org_dir = storage_root / str(ctx["organization_id"])
    org_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}_{safe_name}"
    destination = org_dir / stored_name
    destination.write_bytes(content)
    doc = KnowledgeDocument(organization_id=ctx["organization_id"],
        uploaded_by_user_id=ctx["user"].id, filename=safe_name,
        storage_path=str(destination.as_posix()), mime_type=file.content_type,
        file_size_bytes=len(content), processing_status="pending")
    db.add(doc); db.commit(); db.refresh(doc)
    return {"id": doc.id, "filename": doc.filename, "processing_status": doc.processing_status,
            "message": "Stored securely for indexing. Configure the RAG worker to process embeddings."}


@router.get("/platform-connections")
def list_platform_connections(ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    # Never return encrypted tokens or secret fields.
    items = db.scalars(select(PlatformConnection).where(
        PlatformConnection.organization_id == ctx["organization_id"])).all()
    return [{"id": x.id, "platform": x.platform, "account_name": x.account_name,
             "status": x.status, "token_expires_at": x.token_expires_at} for x in items]

# Additional tenant-scoped workspace endpoints


@router.get("/clients")
def list_clients(ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    return db.scalars(select(ClientAccount).where(
        ClientAccount.organization_id == ctx["organization_id"]
    ).order_by(ClientAccount.created_at.desc())).all()


@router.post("/clients", status_code=201)
def create_client(data: dict, ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    name = str(data.get("name", "")).strip()
    if not name or len(name) > 180:
        raise HTTPException(422, "Client name is required (maximum 180 characters).")
    item = ClientAccount(organization_id=ctx["organization_id"], name=name,
        industry=data.get("industry"), website=data.get("website"),
        contact_email=data.get("contact_email"), status="active")
    db.add(item); db.commit(); db.refresh(item)
    return item


@router.get("/strategies")
def list_strategies(campaign_id: int | None = None, ctx=Depends(ctx_dep),
                    db: Session = Depends(get_db)):
    q = select(Strategy).join(Campaign).where(
        Campaign.organization_id == ctx["organization_id"])
    if campaign_id:
        q = q.where(Strategy.campaign_id == campaign_id)
    return db.scalars(q.order_by(Strategy.created_at.desc())).all()


@router.get("/subscriptions/current")
def current_subscription(ctx=Depends(ctx_dep), db: Session = Depends(get_db)):
    from database.models import Subscription
    sub = db.scalar(select(Subscription).where(
        Subscription.organization_id == ctx["organization_id"]))
    if not sub:
        raise HTTPException(404, "Subscription not found.")
    return {"plan_name": sub.plan_name, "status": sub.status,
            "current_period_start": sub.current_period_start,
            "current_period_end": sub.current_period_end}


@router.post("/campaigns/{campaign_id}/start-workflow", status_code=202)
def start_campaign_workflow(campaign_id: int, ctx=Depends(ctx_dep),
                            db: Session = Depends(get_db)):
    campaign = _campaign_or_404(db, ctx["organization_id"], campaign_id)
    active = db.scalar(select(AgentRun).where(
        AgentRun.campaign_id == campaign.id,
        AgentRun.status.in_(["queued", "running"])))
    if active:
        raise HTTPException(409, "A workflow is already running for this campaign.")
    # Orchestrator queues the four established agents; their implementations
    # are intentionally separate and are added in the agent-integration phase.
    names = ["research", "strategy", "content", "optimization"]
    runs = [AgentRun(organization_id=ctx["organization_id"],
        campaign_id=campaign.id, initiated_by_user_id=ctx["user"].id,
        agent_name=name, status="queued",
        input_data={"campaign_id": campaign.id, "workflow_stage": name})
        for name in names]
    db.add_all(runs)
    campaign.status = "researching"
    db.add(AuditLog(organization_id=ctx["organization_id"], user_id=ctx["user"].id,
        action="campaign.workflow_queued", entity_type="campaign", entity_id=str(campaign.id)))
    db.commit()
    return {"campaign_id": campaign.id, "workflow_status": "queued",
            "orchestrator": "queued", "agent_runs": [
                {"agent": r.agent_name, "status": r.status} for r in runs],
            "note": "Agent execution workers are intentionally not implemented yet."}


@router.get("/agents")
def agent_catalog():
    return [
        {"name": "research", "display_name": "Research Agent", "purpose": "Market, audience and competitor research"},
        {"name": "strategy", "display_name": "Strategy Agent", "purpose": "Campaign objectives, positioning and channel strategy"},
        {"name": "content", "display_name": "Content Agent", "purpose": "Draft campaign content for human approval"},
        {"name": "optimization", "display_name": "Optimization Agent", "purpose": "Analyze observed performance and recommend improvements"},
    ]


@router.post("/campaigns/{campaign_id}/strategies", status_code=201)
def save_strategy(campaign_id: int, data: dict, ctx=Depends(ctx_dep),
                  db: Session = Depends(get_db)):
    campaign = _campaign_or_404(db, ctx["organization_id"], campaign_id)
    if not isinstance(data, dict) or not data:
        raise HTTPException(422, "strategy_data must be a non-empty JSON object.")
    latest = db.scalar(select(func.max(Strategy.version)).where(Strategy.campaign_id == campaign.id)) or 0
    strategy = Strategy(campaign_id=campaign.id, version=latest + 1,
                        status="draft", strategy_data=data)
    db.add(strategy); db.commit(); db.refresh(strategy)
    return strategy


@router.get("/services/ollama")
async def ollama_health():
    from ai_services.ollama_service import OllamaService
    service = OllamaService()
    try:
        available = await service.health()
    except Exception:
        available = False
    return {"configured": True, "available": available,
            "model": service.model,
            "message": "Ollama reachable." if available else "Ollama is not reachable; agent execution is unavailable."}
