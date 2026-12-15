from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.deps import Context, get_context
from database.connection import get_db
from database.models import AuditLog, Campaign, Strategy

router = APIRouter(prefix="/api/strategies", tags=["Strategies"])


class StrategyPatch(BaseModel):
    strategy_data: dict[str, Any]
    status: str | None = Field(default=None, pattern="^(draft|approved|archived)$")


class StrategyApproveIn(BaseModel):
    comment: str | None = Field(default=None, max_length=2000)


def _get_owned_strategy(db: Session, strategy_id: int, organization_id: int) -> Strategy:
    row = db.execute(
        select(Strategy, Campaign)
        .join(Campaign, Campaign.id == Strategy.campaign_id)
        .where(Strategy.id == strategy_id, Campaign.organization_id == organization_id)
    ).first()
    if not row:
        raise HTTPException(404, "Strategy not found.")
    return row[0]


def _out(s: Strategy) -> dict:
    return {
        "id": s.id,
        "campaign_id": s.campaign_id,
        "version": s.version,
        "status": s.status,
        "strategy_data": s.strategy_data,
        "created_at": s.created_at,
        "updated_at": s.updated_at,
    }


@router.get("/{strategy_id}")
def get_strategy(strategy_id: int, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    s = _get_owned_strategy(db, strategy_id, ctx.organization.id)
    return _out(s)


@router.patch("/{strategy_id}")
def update_strategy(strategy_id: int, data: StrategyPatch, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    s = _get_owned_strategy(db, strategy_id, ctx.organization.id)
    s.strategy_data = data.strategy_data
    if data.status is not None:
        s.status = data.status
    db.add(AuditLog(
        organization_id=ctx.organization.id,
        user_id=ctx.user.id,
        action="strategy.updated",
        entity_type="strategy",
        entity_id=str(s.id),
        details={"version": s.version, "status": s.status},
    ))
    db.commit()
    db.refresh(s)
    return _out(s)


@router.post("/{strategy_id}/approve")
def approve_strategy(strategy_id: int, data: StrategyApproveIn | None = None, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    s = _get_owned_strategy(db, strategy_id, ctx.organization.id)
    s.status = "approved"
    db.add(AuditLog(
        organization_id=ctx.organization.id,
        user_id=ctx.user.id,
        action="strategy.approved",
        entity_type="strategy",
        entity_id=str(s.id),
        details={"version": s.version, "comment": data.comment if data else None},
    ))
    db.commit()
    db.refresh(s)
    return _out(s)
