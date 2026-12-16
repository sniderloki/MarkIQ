# MarkIQ Workspace Context

- **Product**: MarkIQ — AI-powered digital marketing workspace (FastAPI backend + React/Vite frontend).
- **Active Workstream**: Cross-screen UI/UX audit remediation (`generative_ui_audit_fixes`) + Generative UI interactive audit artifact.
- **Canonical Docs**:
  - [PRD](docs/PRD.md)
  - [TRD](docs/TRD.md)
  - [Architecture](docs/Architecture.md)
  - [Roadmap](docs/Roadmap.md)
  - [State](docs/State.md)
- **Key Guardrails**:
  - Preserve backend API contracts (`PUT /api/business-profile`, `POST /api/campaigns`, `POST /api/campaigns/{id}/metrics`, `POST /api/campaigns/{id}/optimize`, `GET/POST /api/approvals`).
  - Preserve additive contracts: `GET /api/approvals/counts`, `POST /api/approvals/batch`, `PATCH /api/content/{id}`, `PATCH /api/settings/plan`, and `/api/workspaces*` (list/create, members).
  - Keep `brand_guidelines` (`background_color`, `accent_color`) intact in `BusinessProfile` storage so `POST /api/campaigns/{id}/generate-poster` keeps working.
  - Approval stays the gate before scheduling: `POST /api/campaigns/{id}/content` with `scheduled_at` still stores `draft`; only approved content flips to `scheduled` via `PATCH /api/content/{id}`.
  - Keep all existing comments/docstrings unrelated to changes intact.
