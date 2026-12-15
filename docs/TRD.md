# MarkIQ UI/UX Audit Fixes — Technical Requirements Document (TRD)

## 1. Architecture & Tech Stack
- **Frontend**: React 18, React Router DOM v6, Lucide React icons, Vite 6, custom CSS design tokens in `frontend/src/styles/global.css`.
- **Backend (Existing Contracts)**: FastAPI + SQLAlchemy + Pydantic (`backend/routers/*.py`). Existing REST contracts are preserved; schema changes are additive only (Alembic revision `c3f5a9d21b70` adds `workspace_assets` and seeds `tiktok`).

## 2. API Compatibility & Data Flow
1. **Brand Guidelines & Social Links Consolidation**:
   - `BusinessProfile` database model and `PUT /api/business-profile` remain the persistence store for `brand_guidelines`, `brand_voice`, `social_links`, and `marketing_goals`.
   - `BusinessProfile.jsx` retains `data` snapshot on load and merges existing `brand_guidelines`, `brand_voice`, and `social_links` on `PUT /api/business-profile` so saving business profile fields never erases brand assets.
   - `KnowledgeBase.jsx` loads `/api/business-profile` alongside `/api/knowledge`, allowing users to edit and persist `brand_voice`, `brand_guidelines` (`background_color`, `accent_color`), and `social_links` via `PUT /api/business-profile` while preserving all other profile fields. If `business_name` has not yet been set, `KnowledgeBase.jsx` falls back to `organization?.name` or prompts completion.
   - `POST /api/campaigns/{campaign_id}/generate-poster` continues reading `profile.brand_guidelines` seamlessly.
2. **Structured Marketing Goals & Campaign Objectives**:
   - `BusinessProfile.jsx`: `marketing_goals` (`list[str]`) maps to selectable goal chips (`Brand awareness`, `Lead generation`, `Sales`, `Engagement`, `Customer retention`, `Product launch`) plus custom string chips added via inline input. Existing newline-saved goals hydrate cleanly into matching preset chips or custom chips.
   - `Campaigns.jsx`: `objective` (`str | None`) maps to structured pill/dropdown selection (`Brand awareness`, `Lead generation`, `Sales & conversions`, `Engagement`, `Product launch`, `Event promotion`).
3. **Analytics Metric Logging & Optimization**:
   - `Analytics.jsx` fetches `/api/analytics` and `/api/campaigns`.
   - `+ Log metrics` submits `POST /api/campaigns/{id}/metrics` with `{ channel, metric_date, impressions, reach, clicks, engagements, conversions, spend, revenue }`.
   - `Run optimization` is disabled when `rows.length === 0`; when enabled, triggers `POST /api/campaigns/{id}/optimize` for the selected campaign.
4. **Approvals Live Counts & Batch Approval**:
   - `Approvals.jsx` fetches `pending`, `approved`, and `rejected` queues in parallel via `apiRequest` so tab counts `Pending (N)`, `Approved (N)`, `Changes requested (N)` stay live.
   - `GET /api/approvals/counts` returns org-scoped `{ pending, approved, rejected }` totals.
   - Campaign and channel filters operate client-side on the active tab list.
   - Batch approve executes one atomic `POST /api/approvals/batch` (`{ approval_ids, decision, comment }`) for visible pending items and refreshes counts. The endpoint deduplicates ids, rejects missing ids with 404 and any non-pending id with 409 before changing state, then calls the existing review path per item and commits once.

5. **Content Scheduling & Draft Editing**:
   - `POST /api/campaigns/{id}/content` accepts optional `scheduled_at`; generation still ends in `draft` so approval remains the scheduling gate.
   - `PATCH /api/content/{content_id}` edits `title`, `body`, `hashtags`, `youtube_metadata` only while copy is editable (`draft`, `changes_requested`, `rejected`, `failed`), and sets/moves/clears `scheduled_at` for non-published items.
   - Scheduling an `approved` item flips it to `scheduled`; clearing the date restores `approved`. Pending `CampaignExecution.scheduled_at` rows stay in sync, and the content calendar reads the same field.
   - `Campaigns.jsx` exposes a `datetime-local` schedule control per approved/scheduled item.

6. **Workspace Switching & Members**:
   - `GET /api/workspaces` lists the caller's active memberships with the current workspace flagged `is_active`; `X-Organization-Id` switches scoped requests.
   - `POST /api/workspaces` creates an organization plus owner membership and a `free`/`trial` subscription.
   - `GET/POST /api/workspaces/members` and `PATCH/DELETE /api/workspaces/members/{user_id}` manage existing accounts by email (admin/member roles); owner-only for writes, owner membership immutable, duplicate/inactive handling via 404/409 and reactivation.
   - `Sidebar.jsx` lists workspaces, switches by updating the stored session organization, and creates new workspaces via prompt.

7. **Plan Switching**:
   - `PATCH /api/settings/plan` accepts `free`, `growth`, or `scale` (case-insensitive), owner-only, upserts the `Subscription`, and updates `Settings.jsx` plan cards. This is a local billing stub; no external checkout is called.
5. **Content Calendar Week/Month & Cell Schedule**:
   - `ContentCalendar.jsx` calculates API `start`/`end` bounds for either the selected month (with adjacent overflow days) or active 7-day week.
   - Hover `+` button on cells navigates to `/campaigns?create=1&date=YYYY-MM-DD`, which `CampaignForm` reads to pre-populate `start_date`.

8. **Integrations, Media & Storage Remediation**:
   - **Correctness fixes**: YouTube OAuth callback redirects to `/business/integrations`; execution queuing treats `connected` (and legacy `active`) platform connections as active; publishing decrypts `encrypted_access_token` / `encrypted_refresh_token`; campaign upload file-signature checks use real byte sentinels and return `type`/`asset_type`/`path`/`storage` metadata.
   - **Unified storage**: `backend/services/storage.py` reads Supabase settings from `backend.config` dynamically and adds `read_bytes`, `delete_object`, `ensure_local`, and legacy absolute-path normalization. Campaign uploads, posters, videos, knowledge docs, and workspace assets persist via `save_bytes`; exports derive `download_url` from legacy `/uploads/...` URLs; frontend `resolveAssetUrl` preserves absolute signed URLs.
   - **Video rendering**: `POST /api/content/{id}/generate-video` is wired to Campaigns UI for approved content with profile/duration/CTA options; `imageio-ffmpeg` is added to requirements and missing FFmpeg returns `503`.
   - **Documents & workspace assets**: `document_context.extract_text_from_bytes` supports TXT/MD/CSV/JSON/PDF (`pypdf`)/DOCX (`python-docx`); `GET/POST /api/assets` and `DELETE /api/assets/{id}` manage org-scoped `logo`/`media` images with Pillow validation; poster generation passes the latest workspace logo to `generate_poster`.
   - **Provider framework**: `GET /api/integrations/providers` reports configuration/capabilities/connection state for YouTube, Instagram, Facebook, LinkedIn, X, TikTok; `GET /api/integrations/{platform}/connect` returns 404 unknown, 503 missing env vars, 501 configured-but-unimplemented. YouTube remains the only live publisher.
   - **YouTube metric sync**: `POST /api/campaigns/{campaign_id}/metrics/sync` validates published executions (`422` none), YouTube connection (`409` missing), calls `videos.list(part="statistics")`, maps `viewCount` to impressions/reach and `likeCount + commentCount` to engagements, upserts today's UTC `CampaignMetric` preserving other fields, audits `metrics.synced`, and returns `{ synced_videos, metric_date, channels }`. Analytics UI adds campaign selector + Sync YouTube metrics button.

## 3. Design System Tokens & CSS Rules
- **Sidebar Active Rules**:
  - `.nav-link.active`: `background: linear-gradient(105deg, #c94e20, #ff7548); color: #fff;`
  - `.nav-sublink.active`: `background: #1d2023; color: #fff; box-shadow: inset 3px 0 0 var(--orange);`
  - `.nav-group-toggle.group-active`: subtle white text highlight (`color: #f5f3ef`), transparent background, no outline.
- **Unified Pill / Chip Pattern**:
  - `.chip`: `border: 1px solid #3b3e44; background: #202226; color: #d8d8d7;`
  - `.chip.on`: `background: rgba(255, 117, 72, 0.2); border-color: #ff7548; color: #ffd4c4; font-weight: 600;` (high-contrast active indicator used uniformly across channels, goals, and objectives).
- **Unified Select Focus**:
  - Remove divergent browser default double-ring outlines on `.analytics-filter select` and align to `border-color: #c9623a; box-shadow: 0 0 0 3px rgba(255, 117, 72, .12); outline: none;`.
- **Sticky Dirty-State Bar**:
  - Fixed/sticky footer bar inside `.form-panel` (`position: sticky; bottom: 16px; z-index: 3`) rendered only when `isDirty === true`.
- **Color Swatch Input**:
  - `.color-input-wrap` embeds `<input type="color">` swatch trigger inside `.field-box` next to the `#RRGGBB` text input, paired with `.brand-mini-preview`.

## 4. Verification Plan
- `npm run build` in `frontend/` passes with zero errors or broken imports.
- Static verification of route table, breadcrumb mapping, H1 casing, and removed duplicates (`Campaign workspace`, `○` dots, `title=` on sidebar links, duplicate `Settings` in topbar).
- Backend endpoint suite: `python -m unittest discover -s tests -v` (45 tests, including `tests/test_new_endpoints.py` and `tests/test_integrations_media_storage.py` coverage of correctness fixes, unified storage, video errors, DOCX/PDF extraction, workspace assets/logo posters, provider catalog/connect errors, and YouTube metric sync).
- `python -m compileall backend database orchestrator campaign migrations` passes (includes the new `workspace_assets` migration).
- Interactive Generative UI HTML artifact verified in browser/pane.
