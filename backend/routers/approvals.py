from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.deps import Context, get_context, get_owned
from campaign.approval import review
from database.connection import get_db
from database.models import ApprovalRequest, AuditLog, Campaign, ContentItem, MarketingChannel

router = APIRouter(prefix="/api/approvals", tags=["Approvals"])


class Decision(BaseModel):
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


@router.post("/{approval_id}")
def decide(approval_id: int, data: Decision, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    req = get_owned(db, ApprovalRequest, approval_id, ctx.organization.id)
    review(db, req, data.decision, ctx.user.id, data.comment)
    db.add(AuditLog(organization_id=ctx.organization.id, user_id=ctx.user.id, action=f"approval.{data.decision}", entity_type="approval_request", entity_id=str(req.id)))
    db.commit()
    return {"id": req.id, "status": req.status}
