# MarkIQ UI/UX Audit Fixes — Roadmap & ToDo

## Phase 1: P0 Copy, Form & Wizard Polish
- [x] Audit existing React pages, components, CSS, and backend schemas.
- [x] Fix `"Preffered"` / `"rules based"` / `"keyword based"` / `"Add a document"` microcopy across all pages.
- [x] Upgrade color inputs on Brand guidelines & assets to embedded swatches + visual pickers + live mini-preview.
- [x] Hide `+ New campaign` header CTA while inline wizard is open.
- [x] Add `✓` completion badges to completed steps in Campaign wizard stepper.
- [x] Pin `Cancel` to bottom-left on all wizard steps and group `Back` + `Continue` / `Create campaign` on bottom-right.

## Phase 2: P1 Navigation, IA & Dashboard Hierarchy
- [x] Unify sidebar active states (solid orange top-level pill, left accent bar + dark fill sub-items, subtle parent highlight).
- [x] Remove `○` submenu dots and native `title` tooltips on untruncated sidebar links.
- [x] Move workspace switcher to top of left sidebar; remove duplicate `Settings` from topbar account menu.
- [x] Standardize breadcrumbs (`Workspace / Parent / Child` for nested routes) and Sentence case across all sidebar labels & page H1s.
- [x] Merge `Content Studio > Campaign workspace` into `Campaigns`.
- [x] Move brand colors, brand voice, and social links from `BusinessProfile.jsx` to `Brand guidelines & assets` (`KnowledgeBase.jsx`).
- [x] Personalize Dashboard greeting to logged-in user's first name.
- [x] Consolidate Dashboard CTAs (3-step onboarding checklist in hero for new accounts + merged Assistant/Quick Actions).
- [x] Collapse zeroed Dashboard KPI cards into a compact status bar until live metrics exist.
- [x] Restyle Dashboard workflow pipeline as connected horizontal stepper with clickable stages.

## Phase 3: P2 Form, Calendar & Screens 8–12 UX
- [x] Add sticky dirty-state save bar (`Unsaved changes` + `Discard` + `Save profile`) on Business Profile.
- [x] Merge Monthly budget + Currency into compound input with muted placeholder (`25,000`).
- [x] Replace Business Profile Marketing goals textarea with structured goal chips + custom goal input.
- [x] Convert Campaign Objective to structured selectable pills; improve channel chip contrast; format Step 3 summary dates (`Jan 1, 2026 – May 1, 2026`) and default start date to today.
- [x] Content Calendar: add `Month / Week` toggle, `Channel` filter, `+ Create campaign` in empty banner, hover `+` schedule triggers on cells, and higher contrast on outside-month dates.
- [x] Workflow status: rename H1 to `Workflow status`, align to 5 stages, move AI engine config to Settings, remove raw backend model IDs.
- [x] Analytics & reports: add `Total spend` 10th card (5×2 grid), wire `+ Log metrics` and `Run optimization` (disabled when 0 records), fix subtitle repetition and dropdown outline.
- [x] Approvals: add live tab count badges, campaign/channel filter dropdowns, and batch-approve for filtered pending items.
- [x] Settings: separate Account vs. Workspace cards, fix Owner vs. Administrator plan contradiction, capitalize plan/status badges (`Free`, `Trial`).

## Phase 4: Verification & Generative UI Deliverable
- [x] Run `npm run build` in `frontend/` and verify zero errors (`vite build` succeeded in 5.15s).
- [x] Build standalone interactive Generative UI HTML artifact (`markiq_audit_explorer.html`).
- [x] Run live Chrome e2e smoke test, lift shared `WorkspaceContext`, add inline workspace creation + `Settings` member management UI, and resolve React Router v7 + form `id`/`name` console warnings.
