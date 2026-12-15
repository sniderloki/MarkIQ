from backend.services.analytics.analytics_service import summarize_performance


def recommendations(rows: list[dict], budget_amount: float | None = None) -> list[dict]:
    summary = summarize_performance(rows)
    result = []
    if budget_amount is not None and summary["spend"] > budget_amount:
        result.append({"title": "Campaign spend exceeds budget", "description": f"Recorded spend {summary['spend']:.2f} exceeds the campaign budget {budget_amount:.2f}.", "priority": "high"})
    by_channel = {}
    for row in rows:
        item = by_channel.setdefault(row["channel"], {"clicks": 0, "impressions": 0, "engagements": 0})
        for key in item: item[key] += float(row.get(key) or 0)
    rates = {ch: v["clicks"] / v["impressions"] for ch, v in by_channel.items() if v["impressions"]}
    if len(rates) > 1:
        best = max(rates, key=rates.get)
        worst = min(rates, key=rates.get)
        result.append({"title": "Compare channel click-through rates", "description": f"Recorded CTR is {rates[best]:.2%} on {best} and {rates[worst]:.2%} on {worst}. Consider a controlled test; this comparison does not establish causation.", "priority": "medium"})
    if summary["impressions"] and summary["clicks"] == 0:
        result.append({"title": "Review calls to action", "description": "Impressions are recorded but no clicks are present in the supplied metrics. Review the CTA and destination tracking.", "priority": "medium"})
    return result
