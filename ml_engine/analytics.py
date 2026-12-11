def _ratio(a, b):
    return round(a / b, 4) if b else None


def summarize_performance(rows: list[dict]) -> dict:
    """Aggregate metric rows (impressions, reach, clicks, engagements, conversions, spend, revenue)."""
    keys = ["impressions", "reach", "clicks", "engagements", "conversions", "spend", "revenue"]
    t = {k: sum(float(r.get(k) or 0) for r in rows) for k in keys}
    return {
        "totals": {k: (round(v, 2) if k in ("spend", "revenue") else int(v)) for k, v in t.items()},
        "ctr": _ratio(t["clicks"], t["impressions"]),
        "engagement_rate": _ratio(t["engagements"], t["impressions"]),
        "conversion_rate": _ratio(t["conversions"], t["clicks"]),
        "cpc": _ratio(t["spend"], t["clicks"]),
        "cpa": _ratio(t["spend"], t["conversions"]),
        "roas": _ratio(t["revenue"], t["spend"]),
        "days": len({str(r.get("metric_date"))[:10] for r in rows}),
    }
