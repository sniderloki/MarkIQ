# MarkIQ Frontend Architecture

## 1. Shell & Navigation Hierarchy
```
AppLayout
├── Sidebar (Left rail, 268px desktop / slide-over mobile)
│   ├── Brand mark (MarkIQ)
│   ├── WorkspaceSwitcher (organization.name + role pill -> Manage workspace settings)
│   ├── Primary Nav (Top-level active = solid orange pill)
│   │   ├── Dashboard (/)
│   │   ├── Business profile (Collapsible group)  <-- sub-item active = left orange bar + dark fill
│   │   │   ├── Business details (/business)
│   │   │   ├── Brand guidelines & assets (/business/guidelines)
│   │   │   └── Integrations & URLs (/business/integrations)
│   │   ├── Content studio (Collapsible group)
│   │   │   ├── Campaigns (/campaigns)  <-- integrated Brief, Content studio, Calendar, Workflow tabs
│   │   │   ├── Content calendar (/calendar)
│   │   │   ├── Approvals (/approvals)
│   │   │   └── Workflow status (/agents)
│   │   └── Analytics & reports (/analytics)  <-- standalone top-level entity
│   └── Bottom Rail
│       ├── WorkspacePlanCard (Capitalized plan/status -> /settings#plan)
│       └── SystemStatus (API & DB health)
└── Main Area
    ├── Topbar
    │   ├── MobileMenuButton
    │   ├── Breadcrumb (Workspace / Page  OR  Workspace / Parent / Child)
    │   └── Actions: GlobalSearch (Cmd/Ctrl+K) | NotificationsPopover | AccountMenu (Name, Email, Role, Sign out)
    └── PageContent (<Outlet />)
```

## 2. Route, Breadcrumb & H1 Mapping
| Route | Sidebar Label | Breadcrumb | Page H1 |
|---|---|---|---|
| `/` | `Dashboard` | `Workspace / Dashboard` | `Good <time>, <FirstName>!` |
| `/business` | `Business details` | `Workspace / Business profile / Business details` | `Business details` |
| `/business/guidelines` | `Brand guidelines & assets` | `Workspace / Business profile / Brand guidelines & assets` | `Brand guidelines & assets` |
| `/business/integrations` | `Integrations & URLs` | `Workspace / Business profile / Integrations & URLs` | `Integrations & URLs` |
| `/campaigns` | `Campaigns` | `Workspace / Content studio / Campaigns` | `Campaigns` |
| `/calendar` | `Content calendar` | `Workspace / Content studio / Content calendar` | `Content calendar` |
| `/agents` | `Workflow status` | `Workspace / Content studio / Workflow status` | `Workflow status` |
| `/analytics` | `Analytics & reports` | `Workspace / Analytics & reports` | `Analytics & reports` |
| `/approvals` | `Approvals` | `Workspace / Content studio / Approvals` | `Approvals` |
| `/settings` | `Settings` | `Workspace / Settings` | `Settings` |

## 3. Shared 5-Stage Campaign Workflow Model
Both `Dashboard` and `Workflow status` render the same canonical 5 stages:
1. `Research` — Market & audience insights (`/agents`)
2. `Strategy` — Marketing plan & content approach (`/campaigns`)
3. `Content` — Captions and visual assets (`/campaigns`)
4. `Approval` — Review & approve content (`/approvals`)
5. `Publish` — Schedule & export readiness (`/calendar`)

## 4. Data Ownership Across Profile & Brand Assets
- `BusinessProfile.jsx` owns company identity, contact info, offerings/USP, competitors, audience, budget/currency, marketing goals, and preferred channels.
- `KnowledgeBase.jsx` (`Brand guidelines & assets`) owns brand voice, visual identity colors (`background_color`, `accent_color`) with live preview, social handles, workspace logo/media uploads (`/api/assets`), and uploaded reference documents (`.txt`, `.md`, `.csv`, `.json`, `.pdf`, `.docx`). The latest logo is used on generated campaign posters.
- Both synchronize cleanly with `/api/business-profile` without clobbering fields owned by the sibling screen.
