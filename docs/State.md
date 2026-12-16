# Project State

- **Current Phase**: Completed (All P0, P1, P2, Screens 8–12, Vite Build, and Generative UI Artifact Complete)
- **Branch / Worktree**: `generative_ui_audit_fixes`
- **Decisions Locked**:
  1. Delivered both full React codebase audit fixes and standalone interactive Generative UI explorer artifact.
  2. Sidebar active pattern: solid orange pill for top-level active; left orange accent bar + dark fill for active sub-item; subtle text highlight for parent.
  3. Workspace switcher moved to top of left sidebar.
  4. Breadcrumbs: `Workspace / Parent / Child` for nested routes; `Workspace / Page` for top-level routes; Sentence case across headers and labels (Title Case for proper nouns).
  5. Brand colors, brand voice, and social links consolidated into `Brand guidelines & assets`; `Campaign workspace` merged into `Campaigns`.
  6. Missing backend capabilities implemented test-first as additive endpoints: approvals counts + atomic batch, content scheduling/PATCH, local plan switching, and workspace/member management.
  7. Member management adds existing accounts by email (no invitations/schema migration). Plan switching is a local billing stub with no external checkout.
  8. Scheduling remains gated by approval: content created with `scheduled_at` stays `draft`; approved content flips to `scheduled` only when a date is applied.
- **Files Modified**:
  - `frontend/src/components/layout/Sidebar.jsx`
  - `frontend/src/components/layout/Topbar.jsx`
  - `frontend/src/styles/global.css`
  - `frontend/src/pages/Dashboard.jsx`
  - `frontend/src/components/dashboard/DashboardWidgets.jsx`
  - `frontend/src/pages/BusinessProfile.jsx`
  - `frontend/src/pages/KnowledgeBase.jsx`
  - `frontend/src/pages/Campaigns.jsx`
  - `frontend/src/pages/ContentCalendar.jsx`
  - `frontend/src/pages/Agents.jsx`
  - `frontend/src/pages/Analytics.jsx`
  - `frontend/src/pages/Approvals.jsx`
  - `frontend/src/pages/Settings.jsx`
  - `frontend/src/context/AuthContext.jsx`, `frontend/src/context/WorkspaceContext.jsx` (new)
  - `frontend/src/main.jsx`, `frontend/src/components/layout/AppLayout.jsx`, `frontend/src/components/layout/Topbar.jsx`, `frontend/src/components/auth/Field.jsx`
  - `frontend/src/pages/auth/Login.jsx`, `frontend/src/pages/auth/Register.jsx`
  - `frontend/tests/ui-contracts.test.mjs` (new)
  - `backend/routers/approvals.py`, `backend/routers/content.py`, `backend/routers/campaigns.py`
  - `backend/routers/workspace.py`, `backend/routers/workspaces.py` (new), `backend/main.py`
  - `backend/schemas/content.py`
  - `tests/test_new_endpoints.py` (new)
  - Docs: `context.md`, `docs/PRD.md`, `docs/TRD.md`, `docs/Architecture.md`, `docs/Roadmap.md`, `docs/State.md`
- **Verification**:
  - `frontend` `npm ci` + `npm run build` (`vite build`) passed with zero errors.
  - Expanded `MarkIQ AI assistant` panel (`DashboardWidgets.jsx`, `Dashboard.jsx`, `global.css`) to stretch to the full height of the dashboard main column with larger action cards and a workspace context footer.
  - Replaced all native OS `<select>` elements across Dashboard, Analytics, Approvals, Content Calendar, Business Profile, and Campaigns with a unified dark `CustomSelect` component (`CustomSelect.jsx`) eliminating the double-ring focus outline and bright OS blue option menu.
  - Softened `.campaign-promo` / onboarding checklist card brightness with frosted dark translucency (`global.css`) and removed the decorative `.promo-sparkle` icon (`DashboardWidgets.jsx`).
  - Restructured IA per user feedback: `Analytics & reports` promoted to standalone top-level entity; `Content studio` collapsible group now holds `Campaigns`, `Content calendar`, and `Workflow status`; each campaign inside `Campaigns.jsx` exposes 4 integrated studio tabs (`Brief & strategy`, `Content studio`, `Calendar`, `Workflow`) with inline brief editing.
  - Restored `Generation configuration` details (`Provider`, `Model`, `Ready` badge, credential status) in `Settings.jsx`.
  - Moved `Brand guidelines & assets` directly below `Business profile` in `Sidebar.jsx`.
  - Consolidated `Integrations` (YouTube OAuth connection) into `Brand guidelines & assets` (`KnowledgeBase.jsx`), removed `Integrations` from sidebar nav, and redirected `/integrations` -> `/knowledge` preserving OAuth callback query params (`App.jsx`).
  - Removed the sparkle icon and chevron from the sidebar plan card (`Sidebar.jsx`, `global.css`).
  - Combined `Brand guidelines` and `Assets` into `Brand guidelines & assets` (`/business/guidelines`), leaving 3 clean sections under `Business profile`: `Business details`, `Brand guidelines & assets`, and `Integrations & URLs`.
  - Removed the duplicate bottom-left `Settings` link from `Sidebar.jsx` so `Manage workspace settings` in the workspace switcher is the single Settings entry.
  - Moved `Approvals` into the `Content studio` sidebar dropdown group (`Sidebar.jsx`, `Topbar.jsx`).
  - Standalone Generative UI artifact created at `markiq_audit_explorer.html`.
  - Added `GET /api/approvals/counts` and atomic `POST /api/approvals/batch`; Approvals tabs now use server counts and one batch request.
  - Added `ContentPatch` and `PATCH /api/content/{content_id}` for draft copy edits plus approved↔scheduled date changes with `CampaignExecution` sync; `POST /api/campaigns/{id}/content` accepts `scheduled_at` but keeps `draft`.
  - Added `PATCH /api/settings/plan` (owner-only local plan stub) wired into Settings plan cards.
  - Added `backend/routers/workspaces.py`: workspace list/create and owner-only member add/role/remove by email, with audit logs and notifications; Sidebar lists/switches/creates workspaces via stored session organization.
  - Verification: `python -m unittest discover -s tests -v` (31 tests) passed; `python -m compileall backend campaign database` passed; `frontend` `npm run build` passed.
  - E2E Smoke Test & Audit Fixes (`2026-12-16`): Ran local backend (`127.0.0.1:8001`, SQLite `markiq_dev.db`) + frontend (`127.0.0.1:5174`), `45/45` backend tests, `5/5` TDD UI contract tests (`frontend/tests/ui-contracts.test.mjs`), `vite build`, and live Chrome e2e verification (`0` console errors, `0` React Router future-flag warnings, `0` `id`/`name` input issues).
  - Implemented `WorkspaceProvider` (`WorkspaceContext.jsx`) sharing `/api/settings` and `/api/workspaces` across `Sidebar.jsx` and `Settings.jsx`; replaced `window.prompt` in `Sidebar.jsx` with inline workspace creation + `Escape`/outside-click dismissal; wired `Workspace members` CRUD UI (`GET/POST/PATCH/DELETE /api/workspaces/members*`) into `Settings.jsx`; added React Router v7 future flags (`main.jsx`) and input `id`/`name`/`autoComplete` attributes.
