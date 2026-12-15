def summarize_performance(rows: list[dict]) -> dict:
    totals = {k: sum(float(row.get(k) or 0) for row in rows) for k in
              ("impressions", "reach", "clicks", "engagements", "conversions", "spend", "revenue")}
    impressions = totals["impressions"]
    spend = totals["spend"]
    totals.update({"engagement_rate": totals["engagements"] / impressions if impressions else None,
                   "click_through_rate": totals["clicks"] / impressions if impressions else None,
                   "cost_per_click": spend / totals["clicks"] if totals["clicks"] else None,
                   "cost_per_acquisition": spend / totals["conversions"] if totals["conversions"] else None,
                   "return_on_ad_spend": totals["revenue"] / spend if spend else None})
    return totals
