class StrategyAgent:
    """Creates campaign strategy recommendations based on research data."""

    def plan(self, inputs: dict) -> dict:
        return {"strategy": inputs, "status": "strategy_ready"}
