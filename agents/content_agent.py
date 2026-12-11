class ContentAgent:
    """Generates campaign content and messaging variations."""

    def draft(self, brief: dict) -> dict:
        return {"brief": brief, "status": "content_ready"}
