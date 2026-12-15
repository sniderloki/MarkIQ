from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.deps import Context, get_context, get_owned
from campaign.approval import review
from database.connection import get_db
from database.models import ApprovalRequest, AuditLog, Campaign, ContentItem, MarketingChannel

router = APIRouter(prefix="/api/approvals", tags=["Approvals"])


class Decision(BaseModel):
    decision: str = Field(pattern="^(approved|rejected)$")
    comment: str | None = Field(None, max_length=2000)


class BatchDecision(BaseModel):
    approval_ids: list[int] = Field(min_length=1, max_length=100)
    decision: str = Field(pattern="^(approved|rejected)$")
    comment: str | None = Field(None, max_length=2000)


@router.get("")
def list_approvals(status: str = "pending", ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    rows = db.execute(select(ApprovalRequest, ContentItem, Campaign.name, MarketingChannel.code)
                      .join(ContentItem, ContentItem.id == ApprovalRequest.content_item_id)
                      .join(Campaign, Campaign.id == ContentItem.campaign_id)
                      .outerjoin(MarketingChannel, MarketingChannel.id == ContentItem.channel_id)
                      .where(ApprovalRequest.organization_id == ctx.organization.id, ApprovalRequest.status == status)
                      .order_by(ApprovalRequest.created_at.desc())).all()
    return [{"id": a.id, "status": a.status, "comment": a.review_comment, "requested_at": a.created_at, "reviewed_at": a.reviewed_at,
             "campaign": {"id": i.campaign_id, "name": name},
             "content": {"id": i.id, "title": i.title, "body": i.body, "channel": code, "content_type": i.content_type,
                         "hashtags": i.hashtags, "media_urls": i.media_urls or [], "scheduled_at": i.scheduled_at}}
            for a, i, name, code in rows]


@router.get("/counts")
def approval_counts(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    rows = db.execute(select(ApprovalRequest.status, func.count(ApprovalRequest.id))
                      .where(ApprovalRequest.organization_id == ctx.organization.id)
                      .group_by(ApprovalRequest.status)).all()
    counts = {status: 0 for status in ("pending", "approved", "rejected")}
    counts.update({status: count for status, count in rows})
    return counts


@router.post("/batch")
def batch_decide(data: BatchDecision, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    """Review several pending approvals atomically: all succeed or nothing changes."""
    ids = list(dict.fromkeys(data.approval_ids))
    reqs = db.scalars(select(ApprovalRequest).where(
        ApprovalRequest.id.in_(ids), ApprovalRequest.organization_id == ctx.organization.id,
    )).all()
    found = {req.id for req in reqs}
    missing = [approval_id for approval_id in ids if approval_id not in found]
    if missing:
        raise HTTPException(404, f"Approval request(s) not found: {', '.join(map(str, missing))}.")
    reviewed = [req.id for req in reqs if req.status != "pending"]
    if reviewed:
        raise HTTPException(409, f"Approval request(s) already reviewed: {', '.join(map(str, reviewed))}.")
    try:
        for req in reqs:
            review(db, req, data.decision, ctx.user.id, data.comment)
            db.add(AuditLog(organization_id=ctx.organization.id, user_id=ctx.user.id,
                            action=f"approval.{data.decision}", entity_type="approval_request", entity_id=str(req.id)))
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"updated": len(reqs), "decision": data.decision,
            "approvals": [{"id": req.id, "status": req.status} for req in reqs]}


@router.post("/{approval_id}")
def decide(approval_id: int, data: Decision, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    req = get_owned(db, ApprovalRequest, approval_id, ctx.organization.id)
    review(db, req, data.decision, ctx.user.id, data.comment)
    db.add(AuditLog(organization_id=ctx.organization.id, user_id=ctx.user.id, action=f"approval.{data.decision}", entity_type="approval_request", entity_id=str(req.id)))
    db.commit()
    return {"id": req.id, "status": req.status}
