# Marketing workflow notes

MarkIQ uses ordinary Python services. Campaign generation runs research, strategy and content services from `orchestrator/workflow.py`; language model requests go through `backend/services/llm/client.py`. The provider must be configured with backend environment variables. LLM results are parsed into Pydantic schemas before they reach persistence.

Campaign content enters `pending_approval`. The existing approval endpoint is the gate before scheduling. Do not call publishing integrations from generation code.

Analytics calculations live in `backend/services/analytics/analytics_service.py`, and deterministic recommendations live in `rules_engine.py`. Keep the metric calculations in Python and ground any interpretation in supplied measurements.

Poster rendering is a Pillow template function shared through `backend/services/visual_content/poster_assets.py` and exposed through `POST /api/campaigns/{campaign_id}/generate-poster` and `POST /api/content/{content_id}/generate-poster`. It requires an approved content item and organization scoped campaign access, uses brand colors from `BusinessProfile.brand_guidelines`, and applies the latest workspace logo from `workspace_assets` when available. The renderer creates a branded layout, not generated photography.

Video rendering runs through `POST /api/content/{content_id}/generate-video` using Pillow slides and FFmpeg (`PATH` or `imageio-ffmpeg`). It also requires approval and returns `503` with an actionable message when FFmpeg is unavailable. YouTube publishing is a separate request-triggered step via `POST /api/content/{content_id}/publish` and must stay behind the approval gate; do not call publishing integrations from generation code.

All new file persistence should use `backend/services/storage.py` (`save_bytes`, `read_bytes`, `delete_object`, `ensure_local`, `get_signed_url`) so local and Supabase Storage backends stay consistent. Store relative storage keys (not absolute local paths) on models. Knowledge documents support `.txt`, `.md`, `.csv`, `.json`, `.pdf`, and `.docx` through `extract_text_from_bytes`.

The `agent_runs` table and identifiers remain in the current schema for existing records and foreign-key compatibility. New execution tracking has an additive `workflow_executions` migration; moving runtime history to it requires a follow-up contract migration.
