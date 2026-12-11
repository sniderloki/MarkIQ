"""Human-in-the-loop review: nothing is scheduled until a person approves it."""
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from campaign.execution import queue_content
from database.models import ApprovalRequest, Campaign, ContentItem


def request_approval(db: Session, campaign: Campaign, items: list[ContentItem], user_id: int | None) -> list[ApprovalRequest]:
    reqs = [ApprovalRequest(organization_id=campaign.organization_id, content_item_id=i.id, requested_by_user_id=user_id, status="pending") for i in items]
    for i in items:
        i.status = "pending_approval"
    db.add_all(reqs)
    campaign.status = "pending_approval"
    return reqs


def review(db: Session, req: ApprovalRequest, decision: str, reviewer_id: int, comment: str | None) -> ApprovalRequest:
    if req.status != "pending":
        raise HTTPException(409, f"This request was already {req.status}.")
    if decision not in ("approved", "rejected"):
        raise HTTPException(422, "decision must be 'approved' or 'rejected'.")
    req.status, req.reviewed_by_user_id, req.review_comment = decision, reviewer_id, comment
    req.reviewed_at = datetime.now(timezone.utc).replace(tzinfo=None)
    item = db.get(ContentItem, req.content_item_id)
    campaign = db.get(Campaign, item.campaign_id)
    item.status = decision
    if decision == "approved":
        queue_content(db, campaign, item)
    db.flush()
    _settle_campaign(db, campaign)
    return req


def _settle_campaign(db: Session, campaign: Campaign):
    """Once every item is reviewed, move the campaign on."""
    counts = dict(db.execute(select(ApprovalRequest.status, func.count()).join(ContentItem, ContentItem.id == ApprovalRequest.content_item_id)
                             .where(ContentItem.campaign_id == campaign.id).group_by(ApprovalRequest.status)).all())
    if counts.get("pending"):
        return
    campaign.status = "approved" if counts.get("approved") else "changes_requested"
