from backend.services.llm.client import LLMClient
from backend.services.marketing.schemas import ContentResult

PLATFORM_LIMITS = {"youtube": 5000, "x": 280, "instagram": 2200, "facebook": 63206, "linkedin": 3000}


class ContentGenerator:
    def __init__(self, llm=None): self.llm = llm or LLMClient()

    def generate(self, brief: dict) -> ContentResult:
        result = self.llm.generate_json(
            "Generate one draft per requested platform. Return items with channel, title, body, content_type, hashtags. "
            "Use supplied product facts only; do not create unsupported claims. Inputs:\n" + str(brief), ContentResult)
        allowed = {str(c).lower() for c in brief.get("campaign", {}).get("channels", [])}
        if not result.items: raise ValueError("Content generation returned no items.")
        for item in result.items:
            if not isinstance(item, dict) or not str(item.get("body") or "").strip():
                raise ValueError("Generated content item requires a body.")
            channel = str(item.get("channel") or "").lower()
            if channel not in allowed: raise ValueError(f"Generated content has an unselected channel: {channel or 'missing'}.")
            limit = PLATFORM_LIMITS.get(channel)
            if limit and len(item["body"]) > limit: raise ValueError(f"Generated {channel} content exceeds {limit} characters.")
            item["channel"] = channel
        return result
