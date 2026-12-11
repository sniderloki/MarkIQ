# Adding the four agents

The backend, database and approval flow are finished. The four files in `agents/` are the only
part left for you. The orchestrator (`orchestrator/workflow.py`) calls them in this order and
saves every input and output in the `agent_runs` table.

**Keep each class name and method name exactly as they are.** The orchestrator imports them by
these names. Each method must return a `dict`.

| Order | File | Method | Receives |
|---|---|---|---|
| 1 | `research_agent.py` | `ResearchAgent().analyze(query: str)` | One text description of the business and campaign |
| 2 | `strategy_agent.py` | `StrategyAgent().plan(inputs: dict)` | `campaign`, `business_profile`, `research` (step 1 output) |
| 3 | `content_agent.py` | `ContentAgent().draft(brief: dict)` | `campaign`, `business_profile`, `strategy` (step 2 output), `knowledge` (snippets from the Knowledge Base) |
| 4 | `optimization_agent.py` | `OptimizationAgent().optimize(metrics: dict)` | `campaign`, `summary` (CTR, CPC, ROAS…), `forecast`, `daily` |

Steps 1–3 run when you click **Run agents**. Step 4 runs from `POST /api/campaigns/{id}/optimize`,
after you have added metrics.

## What each agent must return

**Research and Strategy:** any dict you like. The research dict is passed to Strategy. The strategy dict is saved
as a versioned strategy and passed to Content.

**Content:** must return a non-empty `items` list. Each item becomes one approval card:

```python
{"items": [
    {"channel": "instagram",          # must be one of the campaign's channels: instagram, facebook, linkedin, x, email, google_ads, blog
     "title": "Winter launch teaser",   # optional
     "body": "The post text…",          # required
     "content_type": "post",            # optional: post, story, email, ad, article…
     "hashtags": ["#coffee"],           # optional
     "scheduled_at": "2026-12-20T10:00:00"},  # optional ISO date; puts it on the calendar after approval
]}
```

**Optimization:** must return a `recommendations` list:

```python
{"recommendations": [
    {"title": "Move budget to Instagram", "description": "Instagram CTR is 2x email…", "priority": "high"},  # priority: low, medium or high
]}
```

If an agent returns the wrong shape, the run is marked **Failed** with a message saying what was
missing. You'll see that message on the Campaigns page.

## Using the local LLM

`ai_services/ollama_service.py` is ready to use:

```python
from ai_services.ollama_service import OllamaService

llm = OllamaService()                       # model from OLLAMA_MODEL in .env
text = llm.generate("Write a tagline for …")
data = llm.generate_json("Return JSON with keys 'items' …", system="You are a marketing copywriter.")
```

Setup:
1. Install Ollama from https://ollama.com.
2. Run `ollama pull llama3.1`, or another model; if you use another, set `OLLAMA_MODEL` in `.env`.
3. Keep Ollama running. `GET /api/agents` reports whether the model is reachable.

## Example: a minimal Content Agent

```python
from ai_services.ollama_service import OllamaService


class ContentAgent:
    """Generates campaign content and messaging variations."""

    def draft(self, brief: dict) -> dict:
        prompt = (
            "Write one social post per channel for this campaign. "
            'Return JSON: {"items": [{"channel": str, "title": str, "body": str, "hashtags": [str]}]}\n\n'
            f"Campaign: {brief['campaign']}\nBusiness: {brief['business_profile']}\n"
            f"Strategy: {brief['strategy']}\nBrand notes: {[k['text'] for k in brief['knowledge']]}"
        )
        return OllamaService().generate_json(prompt, system="You are a senior marketing copywriter.")
```

## Testing an agent

1. Restart the backend.
2. On **Campaigns**, open a failed campaign and click **Run agents** again.
3. Expand the campaign to see each step's status. The full input and output of each step are in the `agent_runs` table.
