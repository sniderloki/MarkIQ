from backend.services.llm.client import LLMClient
from backend.services.marketing.schemas import StrategyResult


class StrategyService:
    def __init__(self, llm=None): self.llm = llm or LLMClient()

    def generate(self, inputs: dict) -> StrategyResult:
        return self.llm.generate_json(
            "Create an editable, evidence-grounded marketing strategy with every field in the schema. "
            "Mark assumptions as assumptions; do not invent performance results. Inputs:\n" + str(inputs), StrategyResult)
