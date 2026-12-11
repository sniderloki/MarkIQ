def _linear_fit(ys: list[float]):
    n = len(ys)
    xs = list(range(n))
    mx, my = sum(xs) / n, sum(ys) / n
    var = sum((x - mx) ** 2 for x in xs)
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / var if var else 0.0
    return slope, my - slope * mx


def predict_response(daily: list[dict], metric: str = "clicks", horizon: int = 7, min_points: int = 5) -> dict:
    """Least-squares linear trend forecast of a daily metric. Needs at least `min_points` days."""
    ys = [float(d.get(metric) or 0) for d in daily]
    if len(ys) < min_points:
        return {"metric": metric, "available": False, "reason": f"Need at least {min_points} days of data; have {len(ys)}."}
    slope, intercept = _linear_fit(ys)
    n = len(ys)
    forecast = [max(0.0, round(intercept + slope * (n + i), 2)) for i in range(horizon)]
    return {"metric": metric, "available": True, "trend_per_day": round(slope, 3), "horizon_days": horizon, "forecast": forecast}
