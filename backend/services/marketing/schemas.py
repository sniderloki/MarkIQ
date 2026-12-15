from pydantic import BaseModel, Field


class ResearchResult(BaseModel):
    summary: str
    observations: list[str] = Field(default_factory=list)
    interpretations: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    sources: list[dict] = Field(default_factory=list)


class StrategyResult(BaseModel):
    campaign_overview: str
    marketing_objective: str
    target_audience: str
    positioning_and_messaging: list[str]
    recommended_platforms: list[str]
    content_themes: list[str]
    recommended_content_formats: list[str]
    publishing_frequency: str
    campaign_schedule: list[str]
    budget_considerations: list[str]
    performance_metrics: list[str]
    risks_and_assumptions: list[str]


class ContentResult(BaseModel):
    items: list[dict]

