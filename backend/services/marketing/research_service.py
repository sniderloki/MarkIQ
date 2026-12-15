from backend.services.llm.client import LLMClient
from backend.services.marketing.schemas import ResearchResult


class ResearchService:
    def __init__(self, llm=None): self.llm = llm or LLMClient()

    def research(self, business: dict, campaign: dict, historical_metrics: list[dict] | None = None, user_competitors: list[str] | None = None) -> ResearchResult:
        evidence = {"business_profile": business, "campaign": campaign,
                    "historical_campaign_metrics": historical_metrics or [],
                    "user_provided_competitors": user_competitors or [],
                    "external_market_sources": []}
        return self.llm.generate_json(
            "Summarize only the supplied evidence. Do not invent competitors, facts, or statistics. "
            "Separate direct observations from interpretations and list missing information. "
            "Sources must be empty unless supplied with URLs and retrieval dates. Evidence:\n" + str(evidence),
            ResearchResult)
