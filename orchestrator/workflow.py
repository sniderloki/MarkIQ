"""Coordinates ordinary marketing services and persists workflow steps."""
import logging
import traceback
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

from sqlalchemy import select

from backend.services.content.content_generator import ContentGenerator
from backend.services.marketing.document_context import extract_text_from_bytes
from backend.services.storage import read_bytes
from backend.services.marketing.research_service import ResearchService
from backend.services.marketing.strategy_service import StrategyService
from backend.services.analytics.rules_engine import recommendations
from campaign.approval import request_approval
from database.connection import SessionLocal
from database.models import (AgentRun, BusinessProfile, Campaign, CampaignChannel, CampaignMetric, ContentItem,
                             KnowledgeDocument, MarketingChannel, Notification, OptimizationRecommendation, Strategy,
                             WorkflowExecution)
from backend.services.analytics.analytics_service import summarize_performance

log = logging.getLogger("markiq.workflow")


class WorkflowOutputError(RuntimeError):
    pass


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _jsonable(v):
    if isinstance(v, datetime):
        return v.isoformat()
    if isinstance(v, Decimal):
        return float(v)
    if isinstance(v, dict):
        return {k: _jsonable(x) for k, x in v.items()}
    if isinstance(v, list):
        return [_jsonable(x) for x in v]
    return v


def _run_step(db, campaign, user_id, name, fn, payload):
    run = AgentRun(organization_id=campaign.organization_id, campaign_id=campaign.id, initiated_by_user_id=user_id,
                   agent_name=name, status="running", input_data=_jsonable(payload), started_at=_now())
    db.add(run)
    db.commit()
    try:
        out = fn(payload)
        if not isinstance(out, dict):
            raise WorkflowOutputError(f"{name} service must return a dict, got {type(out).__name__}.")
        run.output_data, run.status = _jsonable(out), "completed"
        return run, out
    except Exception as exc:
        run.status, run.error_message = "failed", f"{exc}"[:4000]
        raise
    finally:
        run.completed_at = _now()
        db.commit()


def _profile_dict(p: BusinessProfile | None) -> dict:
    if not p:
        return {}
    fields = (
        "business_name", "industry", "business_type", "company_size", "founded_year",
        "website", "contact_email", "contact_phone", "description", "products_services",
        "unique_selling_proposition", "country", "location", "target_audience",
        "brand_voice", "brand_guidelines", "marketing_goals", "competitors",
        "preferred_channels", "monthly_marketing_budget", "budget_currency", "social_links",
    )
    data = {k: getattr(p, k) for k in fields}
    if data.get("monthly_marketing_budget") is not None:
        data["monthly_marketing_budget"] = float(data["monthly_marketing_budget"])
    return data


def _load_knowledge(db, organization_id: int, limit: int = 5, max_chars: int = 1500) -> list[dict]:
    docs = db.scalars(
        select(KnowledgeDocument)
        .where(
            KnowledgeDocument.organization_id == organization_id,
            KnowledgeDocument.processing_status == "ready",
        )
        .order_by(KnowledgeDocument.created_at.desc())
        .limit(limit)
    ).all()
    items = []
    for doc in docs:
        if not doc.storage_path:
            continue
        try:
            text = extract_text_from_bytes(read_bytes(doc.storage_path), doc.filename).strip()
        except (OSError, ValueError):
            continue
        if text:
            items.append({"filename": doc.filename, "excerpt": text[:max_chars]})
    return items


def campaign_dict(c: Campaign, channels: list[str]) -> dict:
    return {"id": c.id, "name": c.name, "objective": c.objective, "description": c.description,
            "start_date": c.start_date, "end_date": c.end_date, "budget_amount": float(c.budget_amount) if c.budget_amount is not None else None,
            "budget_currency": c.budget_currency, "channels": channels}


def _notify(db, campaign, user_id, title, message, kind):
    if user_id:
        db.add(Notification(organization_id=campaign.organization_id, user_id=user_id, title=title, message=message, notification_type=kind))


def run_campaign_workflow(campaign_id: int, user_id: int) -> None:
    """Background job: Research -> Strategy -> Content, then send content for approval."""
    db = SessionLocal()
    execution = None
    try:
        campaign = db.get(Campaign, campaign_id)
        if not campaign:
            return
        execution = WorkflowExecution(organization_id=campaign.organization_id, campaign_id=campaign.id,
            initiated_by_user_id=user_id, workflow_name="campaign_generation", status="running",
            current_step="context", started_at=_now())
        db.add(execution)
        db.commit()
        channel_rows = db.execute(select(MarketingChannel).join(CampaignChannel, CampaignChannel.channel_id == MarketingChannel.id)
                                  .where(CampaignChannel.campaign_id == campaign.id)).scalars().all()
        channel_by_code = {c.code: c for c in channel_rows}
        profile = _profile_dict(db.scalar(select(BusinessProfile).where(BusinessProfile.organization_id == campaign.organization_id)))
        camp = campaign_dict(campaign, list(channel_by_code))
        campaign.status = "running"
        db.commit()

        query = (f"Campaign '{camp['name']}' (objective: {camp['objective'] or 'not set'}) for "
                 f"{profile.get('business_name') or 'the business'} in {profile.get('industry') or 'an unspecified industry'}. "
                 f"Audience: {profile.get('target_audience') or 'not set'}. Channels: {', '.join(camp['channels']) or 'not set'}. "
                 f"Details: {camp['description'] or ''}")
        execution.current_step = "research"
        db.commit()
        _, research = _run_step(db, campaign, user_id, "research", lambda q: ResearchService().research(q["business"], q["campaign"]).model_dump(), {"query": query, "business": profile, "campaign": camp})

        execution.current_step = "strategy"
        db.commit()
        s_in = {"campaign": camp, "business_profile": profile, "research": research}
        s_run, strategy = _run_step(db, campaign, user_id, "strategy", lambda p: StrategyService().generate(p).model_dump(), s_in)
        version = (db.scalar(select(Strategy.version).where(Strategy.campaign_id == campaign.id).order_by(Strategy.version.desc())) or 0) + 1
        strat = Strategy(campaign_id=campaign.id, created_by_agent_run_id=s_run.id, version=version, status="draft", strategy_data=_jsonable(strategy))
        db.add(strat)
        db.commit()

        knowledge = _load_knowledge(db, campaign.organization_id)
        c_in = {"campaign": camp, "business_profile": profile, "strategy": strategy, "knowledge": knowledge}

        def content_fn(brief):
            out = ContentGenerator().generate(brief).model_dump()
            items = out.get("items") if isinstance(out, dict) else None
            if not items or not isinstance(items, list):
                raise WorkflowOutputError("Content generation returned no items.")
            for i, it in enumerate(items):
                if not isinstance(it, dict) or not str(it.get("body") or "").strip():
                    raise WorkflowOutputError(f"Content item {i} needs a non-empty 'body'.")
            return out

        execution.current_step = "content"
        db.commit()
        c_run, content = _run_step(db, campaign, user_id, "content", content_fn, c_in)
        created = []
        for it in content["items"]:
            ch = channel_by_code.get(str(it.get("channel") or "").lower())
            sched = it.get("scheduled_at")
            try:
                sched = datetime.fromisoformat(sched) if isinstance(sched, str) else None
            except ValueError:
                sched = None
            ci = ContentItem(organization_id=campaign.organization_id, campaign_id=campaign.id, strategy_id=strat.id, agent_run_id=c_run.id,
                             channel_id=ch.id if ch else None, title=(it.get("title") or None), content_type=it.get("content_type") or "post",
                             body=str(it["body"]).strip(), hashtags=it.get("hashtags"), media_urls=it.get("media_urls"), scheduled_at=sched)
            db.add(ci)
            created.append(ci)
        db.flush()
        request_approval(db, campaign, created, user_id)
        _notify(db, campaign, user_id, "Content ready for review", f"{len(created)} item(s) for '{campaign.name}' are waiting for approval.", "approval")
        db.commit()
        execution.status, execution.current_step, execution.completed_at = "completed", "approval_pending", _now()
        execution.output_data = {"strategy_id": strat.id, "content_item_ids": [item.id for item in created]}
        db.commit()
    except Exception as exc:
        db.rollback()
        log.error("Workflow failed for campaign %s: %s\n%s", campaign_id, exc, traceback.format_exc())
        campaign = db.get(Campaign, campaign_id)
        if execution is not None:
            execution = db.get(WorkflowExecution, execution.id)
            execution.status, execution.error_message, execution.completed_at = "failed", str(exc)[:4000], _now()
            db.commit()
        if campaign:
            campaign.status = "failed"
            _notify(db, campaign, user_id, "Campaign run failed", str(exc)[:500], "error")
            db.commit()
    finally:
        db.close()


def metric_rows(db, campaign_id: int) -> list[dict]:
    rows = db.execute(select(CampaignMetric, MarketingChannel.code).join(CampaignChannel, CampaignChannel.id == CampaignMetric.campaign_channel_id)
                      .join(MarketingChannel, MarketingChannel.id == CampaignChannel.channel_id)
                      .where(CampaignChannel.campaign_id == campaign_id).order_by(CampaignMetric.metric_date)).all()
    return [{"channel": code, "metric_date": m.metric_date.date().isoformat(), "impressions": m.impressions, "reach": m.reach, "clicks": m.clicks,
             "engagements": m.engagements, "conversions": m.conversions, "spend": float(m.spend or 0),
             "revenue": float(m.revenue) if m.revenue is not None else None} for m, code in rows]


def daily_totals(rows: list[dict]) -> list[dict]:
    by_day: dict[str, dict] = {}
    for r in rows:
        d = by_day.setdefault(r["metric_date"], {"metric_date": r["metric_date"], "clicks": 0, "conversions": 0, "impressions": 0})
        for k in ("clicks", "conversions", "impressions"):
            d[k] += r[k]
    return [by_day[k] for k in sorted(by_day)]


def run_optimization(campaign_id: int, user_id: int) -> None:
    """Background job: recorded metrics -> deterministic rules -> stored recommendations."""
    db = SessionLocal()
    try:
        campaign = db.get(Campaign, campaign_id)
        rows = metric_rows(db, campaign.id)
        daily = daily_totals(rows)
        channels = [r["channel"] for r in rows]
        payload = {"campaign": campaign_dict(campaign, sorted(set(channels))), "summary": summarize_performance(rows), "daily": daily}

        def opt_fn(p):
            return {"recommendations": recommendations(rows, float(campaign.budget_amount) if campaign.budget_amount is not None else None)}

        run, out = _run_step(db, campaign, user_id, "optimization", opt_fn, payload)
        for r in out["recommendations"]:
            if isinstance(r, dict) and r.get("title") and r.get("description"):
                pr = str(r.get("priority") or "medium").lower()
                db.add(OptimizationRecommendation(organization_id=campaign.organization_id, campaign_id=campaign.id, agent_run_id=run.id,
                                                  title=str(r["title"])[:255], description=str(r["description"]), priority=pr if pr in ("low", "medium", "high") else "medium"))
        _notify(db, campaign, user_id, "Optimization complete", f"New recommendations for '{campaign.name}'.", "optimization")
        db.commit()
    except Exception as exc:
        db.rollback()
        log.error("Optimization failed for campaign %s: %s", campaign_id, exc)
        campaign = db.get(Campaign, campaign_id)
        if campaign:
            _notify(db, campaign, user_id, "Optimization failed", str(exc)[:500], "error")
            db.commit()
    finally:
        db.close()
