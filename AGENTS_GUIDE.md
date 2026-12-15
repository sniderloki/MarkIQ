# Marketing workflow notes

MarkIQ uses ordinary Python services. Campaign generation runs research, strategy and content services from `orchestrator/workflow.py`; language model requests go through `backend/services/llm/client.py`. The provider must be configured with backend environment variables. LLM results are parsed into Pydantic schemas before they reach persistence.

Campaign content enters `pending_approval`. The existing approval endpoint is the gate before scheduling. Do not call publishing integrations from generation code.

Analytics calculations live in `backend/services/analytics/analytics_service.py`, and deterministic recommendations live in `rules_engine.py`. Keep the metric calculations in Python and ground any interpretation in supplied measurements.

Poster rendering is a Pillow template function exposed through `POST /api/campaigns/{campaign_id}/generate-poster`. It requires an approved content item and organization scoped campaign access. The renderer creates a branded layout, not generated photography. Reel and video rendering remain unimplemented.

The `agent_runs` table and identifiers remain in the current schema for existing records and foreign-key compatibility. New execution tracking has an additive `workflow_executions` migration; moving runtime history to it requires a follow-up contract migration.
