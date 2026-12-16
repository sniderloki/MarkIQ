"""Queues approved content for publishing.

Publishing to real platforms needs their APIs (Meta, LinkedIn, etc.), which are not
built yet. Items are queued, or marked 'awaiting_integration' when the channel has
no active connection.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from database.models import Campaign, CampaignChannel, CampaignExecution, ContentItem, MarketingChannel, PlatformConnection


def queue_content(db: Session, campaign: Campaign, item: ContentItem) -> CampaignExecution:
    key = f"content-{item.id}"
    existing = db.scalar(select(CampaignExecution).where(CampaignExecution.idempotency_key == key))
    if existing:
        return existing
    cc = None
    status = "awaiting_integration"
    if item.channel_id:
        cc = db.scalar(select(CampaignChannel).where(CampaignChannel.campaign_id == campaign.id, CampaignChannel.channel_id == item.channel_id))
        code = db.get(MarketingChannel, item.channel_id).code
        if db.scalar(select(PlatformConnection).where(PlatformConnection.organization_id == campaign.organization_id,
                                                      PlatformConnection.platform == code,
                                                      PlatformConnection.status.in_(("connected", "active")))):
            status = "queued"
    ex = CampaignExecution(campaign_id=campaign.id, content_item_id=item.id, campaign_channel_id=cc.id if cc else None,
                           status=status, scheduled_at=item.scheduled_at, idempotency_key=key)
    item.status = "scheduled" if item.scheduled_at else "approved"
    db.add(ex)
    return ex


def execute_campaign(db: Session, campaign: Campaign) -> list[CampaignExecution]:
    items = db.scalars(select(ContentItem).where(ContentItem.campaign_id == campaign.id, ContentItem.status == "approved")).all()
    return [queue_content(db, campaign, i) for i in items]
