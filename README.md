# MarkIQ

MarkIQ is a React + FastAPI marketing workspace backed by SQLAlchemy and PostgreSQL (including Supabase PostgreSQL). The existing application includes authentication, organization scoped business profiles and campaigns, uploads, human approvals, notifications, analytics entry, and YouTube OAuth connection/readiness checks.

## Architecture

- `frontend/`: React/Vite dashboard and authenticated API client.
- `backend/`: FastAPI routes, authentication, configuration and services.
- `backend/services/llm/`: one configurable OpenAI compatible hosted LLM client with JSON/Pydantic validation and bounded retries.
- `backend/services/marketing/` and `content/`: research, strategy and content services.
- `backend/services/analytics/`: deterministic metric formulas and rules based recommendations.
- `backend/services/visual_content/`: Pillow template poster generator.
- `database/` and `migrations/`: SQLAlchemy schema and additive Alembic history. Historical agent-run rows remain for data compatibility.
- `campaign/`: campaign approval and execution queue behavior.

The marketing workflow is ordinary Python background work. It submits content to the existing approval path; approval remains required before an item can be scheduled. No social publishing worker is enabled. YouTube OAuth connection, encrypted token storage and readiness checks are implemented, but YouTube video upload/publishing is not.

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
- `/api/campaigns`: campaign CRUD, workflow queue, metrics, analytics, recommendations, content, secure-to-organization upload endpoints and YouTube readiness.
- `/api/approvals/*`: review and approval actions.
- `/api/calendar`, `/api/dashboard`, `/api/analytics`, `/api/marketing-intelligence`.
- `/api/integrations/*`: YouTube OAuth connection status and token lifecycle endpoints.
- `/api/knowledge/*`: text/Markdown/CSV/JSON brand document storage and keyword-based context lookup. This is not vector search.
- `/api/health`, `/api/health/database`.

## Media

Poster composition is provided as a Python service (`generate_poster`) using Pillow templates and can be called by backend workflows. Existing campaign upload endpoints store files in `UPLOAD_DIR` for local development. For production, configure durable private storage and controlled/signed access before storing sensitive assets. Reel/video rendering is not implemented; it requires FFmpeg and a configured rendering pipeline. Template posters do not create generated photography or video.

## Data and migrations

Migrations are additive and preserve existing accounts, campaigns, agent run history, strategies, approvals and integration records. `workflow_executions` was added for future first-class execution tracking; current workflow step history continues in the legacy `agent_runs` table pending a fully compatible data migration. Review migration SQL against a staging Supabase database before production rollout.

## Verification

Run backend checks with `python -m compileall backend database orchestrator campaign migrations` and frontend production build with `cd frontend && npm run build`. Database connectivity and OAuth/LLM calls require configured external credentials. The project does not claim YouTube publishing support.

## Retired modules

The unused agent stubs, local Ollama client, RAG-style chunk ranker, and linear forecast/evaluation modules were removed after confirming the active campaign routes no longer import them. Their database history and foreign keys remain intact for existing data.
