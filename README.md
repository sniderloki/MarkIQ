# MarkIQ

MarkIQ is a React + FastAPI marketing workspace backed by SQLAlchemy and PostgreSQL (including Supabase PostgreSQL). The application includes authentication, organization scoped business profiles and campaigns, unified local/Supabase media storage, human approvals, notifications, analytics entry and YouTube metric sync, YouTube OAuth publishing, brand logo/media uploads, and PDF/DOCX knowledge document extraction.

## Architecture

- `frontend/`: React/Vite dashboard and authenticated API client.
- `backend/`: FastAPI routes, authentication, configuration and services.
- `backend/services/llm/`: one configurable OpenAI compatible hosted LLM client with JSON/Pydantic validation and bounded retries.
- `backend/services/marketing/` and `content/`: research, strategy and content services.
- `backend/services/analytics/`: deterministic metric formulas and rules based recommendations.
- `backend/services/visual_content/`: Pillow template poster generator (with workspace logo support), shared poster asset helper, and Pillow + FFmpeg video renderer.
- `backend/services/storage.py`: unified storage layer for local `UPLOAD_DIR` and private Supabase Storage with signed URLs, read/delete, and local materialization for publishing/rendering.
- `backend/services/integrations/providers.py`: provider registry and capability/configuration metadata for YouTube, Instagram, Facebook, LinkedIn, X, and TikTok.
- `database/` and `migrations/`: SQLAlchemy schema and additive Alembic history. Historical agent-run rows remain for data compatibility.
- `campaign/`: campaign approval and execution queue behavior.

The marketing workflow is ordinary Python background work. It submits content to the existing approval path; approval remains required before an item can be scheduled or published. YouTube OAuth connection, encrypted token storage, readiness checks, manual publish (`POST /api/content/{id}/publish`), and metric sync are implemented. Publishing is request-triggered rather than a background worker. Other social platforms are registered as provider scaffolding only; direct OAuth/publishing for them is not implemented.

## Setup

1. Create a Python virtual environment and install `pip install -r requirements.txt`.
2. Copy `.env.example` to `.env`. Set a strong `JWT_SECRET_KEY`, `DATABASE_URL`, and, for generation, a hosted provider `LLM_API_KEY`. Keep `.env` private.
3. For Supabase, use its PostgreSQL connection string in SQLAlchemy form, such as `postgresql+psycopg://...`; production does not fall back to SQLite.
4. Run `alembic upgrade head` and `uvicorn backend.main:app --reload` from the repository root.
5. In another terminal, run `cd frontend`, `npm install`, and `npm run dev`. Set `VITE_API_BASE_URL=http://127.0.0.1:8000` in `frontend/.env.local` if needed.
6. Open `http://localhost:5173`. API docs are at `http://127.0.0.1:8000/docs`.

LLM settings: `LLM_PROVIDER`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_TIMEOUT_SECONDS`, `LLM_MAX_RETRIES`, and `LLM_TEMPERATURE`. The default endpoint is OpenAI compatible and configurable. API usage may incur provider charges. Without credentials, non-LLM operations remain available and generation returns a clear configuration error.

## API overview

Interactive OpenAPI docs at `/docs` are the source of truth. Main endpoints include:

- `/api/auth/*`: registration, login and password reset.
- `/api/business/*`: organization business profile.
- `/api/campaigns`: campaign CRUD, workflow queue, metrics, analytics, recommendations, content, secure-to-organization upload endpoints, YouTube readiness, and `POST /api/campaigns/{id}/metrics/sync` (YouTube statistics sync).
- `/api/approvals/*`: review actions, `GET /api/approvals/counts` status totals, and atomic `POST /api/approvals/batch`.
- `/api/content/{id}`: `PATCH` draft copy, hashtags, YouTube metadata, and scheduling (`scheduled_at`, applied only to approved content); plus poster/video generation, export, and manual publishing.
- `/api/assets`: organization-scoped workspace logo and media upload/list/delete (`GET/POST /api/assets`, `DELETE /api/assets/{id}`).
- `/api/workspaces`: list/create workspaces and manage members (`GET/POST /members`, `PATCH/DELETE /members/{user_id}`; owner-only writes).
- `/api/settings`: profile/workspace settings plus self-serve `PATCH /api/settings/plan` (local plan stub, owner-only).
- `/api/calendar`, `/api/dashboard`, `/api/analytics`, `/api/marketing-intelligence`.
- `/api/integrations/*`: YouTube OAuth connection status, connect/callback/disconnect endpoints, `GET /api/integrations/providers` provider catalog, and generic `GET /api/integrations/{platform}/connect` errors for scaffolding-only providers.
- `/api/knowledge/*`: TXT/Markdown/CSV/JSON/PDF/DOCX brand document storage and keyword-based context lookup. This is not vector search.
- `/api/health`, `/api/health/database`.

## Media & storage

Campaign uploads, generated posters, generated videos, knowledge documents, and workspace assets all persist through `backend/services/storage.py`. When `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_STORAGE_BUCKET` are configured, objects are uploaded to Supabase Storage and returned as signed URLs; otherwise files live under `UPLOAD_DIR` and are served from `/uploads/`. Publishing materializes remote video objects locally before upload, and knowledge search/workflow context reads bytes through the same storage layer.

Poster rendering uses Pillow templates and the latest uploaded workspace logo from `/api/assets` (`asset_type=logo`). Video rendering uses Pillow slides plus FFmpeg discovered on `PATH` or bundled through `imageio-ffmpeg`; if neither is available, `POST /api/content/{id}/generate-video` returns `503` with an actionable message. PDF text extraction uses `pypdf` and DOCX extraction uses `python-docx`.

## Data and migrations

Migrations are additive and preserve existing accounts, campaigns, agent run history, strategies, approvals and integration records. The latest migration adds `workspace_assets` and seeds the `tiktok` marketing channel. `workflow_executions` was added for future first-class execution tracking; current workflow step history continues in the legacy `agent_runs` table pending a fully compatible data migration. Review migration SQL against a staging Supabase database before production rollout.

## Verification

Run backend checks with `python -m compileall backend database orchestrator campaign migrations`, the endpoint suite with `python -m unittest discover -s tests -v`, and frontend production build with `cd frontend && npm run build`. Database connectivity, OAuth, YouTube API, and LLM calls require configured external credentials.

## Retired modules

The unused agent stubs, local Ollama client, RAG-style chunk ranker, and linear forecast/evaluation modules were removed after confirming the active campaign routes no longer import them. Their database history and foreign keys remain intact for existing data.
