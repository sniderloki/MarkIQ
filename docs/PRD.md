# MarkIQ UI/UX Audit Fixes — Product Requirements Document (PRD)

## 1. Purpose & Problem Statement
A comprehensive cross-screen UX/UI audit of the **MarkIQ** marketing automation workspace identified information architecture overlaps, inconsistent navigation states, breadcrumb/H1 mismatches, fragmented dashboard CTAs, high empty-state fatigue, raw backend strings in user-facing views, and form usability friction across all 10 authenticated screens.

This initiative resolves every P0, P1, P2, and Screen 8–12 audit item to deliver a cohesive, high-contrast, predictable workspace experience, paired with an interactive Generative UI audit & prototype explorer.

## 2. Target Users & Roles
- **Workspace Owner**: Configures business context, brand assets, integrations, campaigns, approvals, analytics, and workspace plan/settings.
- **Workspace Member / Reviewer**: Reviews campaign drafts in Approvals, monitors Workflow status, inspects Content calendar and Analytics & reports.

## 3. Scope & Requirements

### 3.1 Cross-Screen Information Architecture & Navigation
- **Campaigns Consolidation**: Merge `Content Studio > Campaign workspace` into top-level `Campaigns` (`/campaigns`), eliminating duplicate megaphone icons and split campaign management.
- **Brand Assets Single Source of Truth**: Consolidate visual brand guidelines (hex colors with swatch pickers + live preview), brand voice, social links/handles, and reference documents under `Brand guidelines & assets` (`/knowledge`), removing duplicated brand color and social link fields from `Business profile`.
- **Unified Sidebar Active States**:
  - Top-level active route: solid orange pill (`linear-gradient` orange fill).
  - Active sub-item: dark surface fill + left vertical orange accent bar.
  - Parent group highlight: subtle text highlight only (`color: #fff`), no border/outline conflict.
  - Remove hollow circle (`○`) radio-like bullets on sub-items; rely on indentation + feature icon.
  - Remove native `title` attributes from untruncated sidebar links.
- **Workspace Switcher & Breadcrumbs**:
  - Move the workspace switcher (`organization.name`) from the topbar header to the top of the left sidebar.
  - Standardize breadcrumbs: `Workspace / Parent / Child` for nested routes and `Workspace / Page` for top-level routes.
- **Typography & Casing**:
  - Enforce **Sentence case** for all page H1s, breadcrumbs, KPI labels, section titles, and primary CTAs (preserving Title Case only for proper nouns/brands like `MarkIQ`, `YouTube`, `Instagram`, `LinkedIn`, `X`, `Free`, `Trial`).
  - Match every page H1 to its active sidebar link's exact label and casing.
  - Standardize primary CTA phrasing without articles (`+ New campaign`, `+ Log metrics`, `+ Add document`).

### 3.2 Screen-by-Screen Requirements
1. **Dashboard (`/`)**:
   - Greet user by first name (`Good evening, <FirstName>!`), not workspace name.
   - Collapse empty/zeroed 4-card KPI row into a compact status bar until live campaign metrics exist.
   - Consolidate 3 competing campaign-creation CTAs: turn promo hero into a 3-step onboarding checklist for new workspaces; merge Quick Actions into MarkIQ AI Assistant.
   - Restyle the 5-stage workflow (`Research → Strategy → Content → Approval → Publish`) as a connected horizontal stepper with clickable stages.
   - Fix `"Rules based"` -> `"Rules-based"`.
2. **Business profile (`/business`)**:
   - Fix `"Preffered channels"` -> `"Preferred channels"`.
   - Sticky bottom dirty-state save bar (`Unsaved changes` + `Discard` + `Save profile`) triggered on any modification.
   - Compound `[ Currency ▾ | Budget ]` input with muted placeholder (`25,000`) instead of `0`.
   - Structured marketing goal chips (`Brand awareness`, `Lead generation`, `Sales`, `Engagement`, etc.) + custom goal input.
   - Link cleanly to `Brand guidelines & assets` for visual tokens, voice, and social handles.
3. **Brand guidelines & assets (`/knowledge`)**:
   - Host Brand identity & guidelines (Brand voice, Poster background & accent colors with embedded color swatch pickers + live mini-preview, Social links) alongside TXT/MD/CSV/JSON knowledge documents.
   - Primary CTA: `+ Add document`; fix `"keyword-based"`.
4. **Campaigns & Creation Wizard (`/campaigns`)**:
   - Hide/disable top-right `+ New campaign` button while inline wizard is open.
   - Show `✓` badge on completed wizard steps.
   - Anchor `Cancel` bottom-left on every wizard step; group `Back` + `Continue` / `Create campaign` bottom-right.
   - Convert free-text Objective to structured selectable pills/dropdown.
   - Increase selected channel chip contrast, default start date to today, format summary dates cleanly (`Jan 1, 2026 – May 1, 2026`), and remove duplicate campaign title in review box.
5. **Content calendar (`/calendar`)**:
   - Add `Month` / `Week` view toggle and `Channel` filter dropdown next to date navigation.
   - Add `+ Create campaign` action inside empty-state banner and subtle `+` schedule trigger on cell hover.
   - Increase contrast on adjacent-month overflow dates.
6. **Workflow status (`/agents`)**:
   - Rename H1 to `Workflow status` with breadcrumb `Workspace / Marketing Intelligence / Workflow status`.
   - Align pipeline to the unified 5-stage model (`Research → Strategy → Content → Approval → Publish`).
   - Move `Generation configuration` (provider/model details) out into `Settings`; remove raw backend identifiers from user-facing copy.
7. **Analytics & reports (`/analytics`)**:
   - Add `Total spend` as a 10th KPI card (5×2 desktop grid) to eliminate orphaned 9th card.
   - Add `+ Log metrics` modal/drawer and `Run optimization` CTA (disabled when `0` metric records exist).
   - Fix `"rules-based"` hyphenation, remove repeated `"metric records"` phrasing, and unify `<select>` focus styling.
8. **Approvals (`/approvals`)**:
   - Live count badges on tabs: `Pending (N)`, `Approved (N)`, `Changes requested (N)`.
   - Campaign and channel filter dropdowns + batch approve for filtered pending items.
9. **Settings (`/settings`)**:
   - Separate `Account` (user-level), `Security` (password), and `Workspace & plan` (org-level + AI engine configuration).
   - Remove duplicate `Settings` link from top-right user menu.
   - Fix Owner vs. Administrator contradiction (enable self-serve plan management view for owners; standardize `Free` / `Trial` / `Active` badge casing).

## 4. Success Criteria
- Zero TypeScript/Vite build errors (`npm run build` succeeds cleanly).
- Every audit item across P0, P1, P2, and Screens 8–12 verified against rendered components and CSS.
- Backend API contracts preserved (`PUT /api/business-profile`, `POST /api/campaigns`, `POST /api/campaigns/{id}/metrics`, `POST /api/campaigns/{id}/optimize`, `GET /api/approvals`, etc.).
- Interactive Generative UI HTML artifact delivered for visual verification and audit sign-off.
