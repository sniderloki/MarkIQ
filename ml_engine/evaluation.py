import math


def evaluate_model(predictions: list[float], actuals: list[float]) -> dict:
    """MAE, RMSE and MAPE for a forecast against observed values."""
    if not predictions or len(predictions) != len(actuals):
        raise ValueError("predictions and actuals must be non-empty and the same length")
    errs = [p - a for p, a in zip(predictions, actuals)]
    nonzero = [(e, a) for e, a in zip(errs, actuals) if a]
    return {
        "n": len(errs),
        "mae": round(sum(abs(e) for e in errs) / len(errs), 4),
        "rmse": round(math.sqrt(sum(e * e for e in errs) / len(errs)), 4),
        "mape": round(100 * sum(abs(e / a) for e, a in nonzero) / len(nonzero), 2) if nonzero else None,
    }
