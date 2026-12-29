# Project access

Who it is for: people outside the organisation's page permissions who work on one project. Examples are a freelance creator with a Gmail account, or a colleague with no Marketing pages. They hold a project grant: the project ID in `members.permissions_json.__directProjects`, plus one row in `project_function_access` with their levels, publishing authority and access duration. Employees' page permissions, project owners (`__projectOwners`), selected-project access (`__projectIds`) and administrators are unchanged and are never weakened from Manage Access.

**The project decides which records a person can reach. Their permissions decide what they can do there. There is one editor: the shared Studio.**

## One editor

Collaborators open `/studio/project?project=PRJ…`. That page renders the shared `StudioPage` with `projectMember`, so every entry point is the same code staff use: New Record, existing records, calendar, list, timeline, linked tasks, notification and direct links, duplicate and idea to content. There is no simplified form and no separate API.

- Reads: `GET /api/studio?project=…` takes the grant path (`grantStudioGet`) when the person has no `marketing.content_studio` edit. The dataset is narrowed by `lib/projects/grant-studio.ts` `grantDataset()`: only this project's Project, Planner and Tracker rows; hidden functions removed; KPI and money fields blanked; dropdowns (Project, Preference ID, Assigned To) limited to this project.
- Saves: `POST /api/studio` runs `grantWrite()` first. It refuses other projects, sensitive and locked fields, unknown fields, formulas, project creation, and assignees outside the project. New content gets `Preference ID` and the project name from the server.
- New content opens on the Creative tab with the project filled in. Collaborators are never offered a new Project.
- Media, destinations and scheduling use `lib/studio/creative-access.ts` `studioAssetAccessFor()`, the same check staff use. Publishing uses `lib/studio/publishing/service.ts` `publishingAccess()`, so connected accounts load without an "Unavailable account" error. Account lists carry display names only, never tokens.

Guards in `tests/project-function-access.cjs` fail if `/api/project-editor`, `project-create.tsx` or `editor-policy.ts` come back, or if the project page stops using `StudioPage`.

## Levels

| Function | Hidden | View | Edit |
|---|---|---|---|
| Details | Project fields empty | Read | Change project fields (not ID or type) |
| Team | Not shown | Read | Manage participants |
| Content | No content records | Read | Everything in "Content: Edit includes" below |
| Tasks | No tasks | Read | Create, assign within the project, update, complete |
| Timeline, Partners, Documents | Not shown | Read | Change |
| History | Not shown | Read | Never editable |
| KPIs | Tab and `/api/kpi` refused | Read | Not available to collaborators |
| Budget | Money fields blanked, finance refused | Expenses and budgets, read only | Not available |
| Financial records | Invoices refused | Invoices, read only | Not available |

**Content: Edit includes** (`CONTENT_EDIT_INCLUDES`): create and duplicate content, captions for each destination, upload and reorder media, choose approved destinations, schedule and reschedule (Facebook and Instagram dates are independent), linked production tasks, comments and versions, post previews.

## Publishing authority

Previously, final review used approve and the queue, worker, cancellation and immediate publishing all used publish. Project-only editors could neither set up automatic posting nor choose an account.

Content edit enables record creation and duplication. Each project can separately delegate media, destinations, scheduling, automatic setup, creative review, final review, scheduled execution, immediate publishing and cancellation. Connection management and access changes stay administrative. A saved time alone grants no publishing authority. A project automatic submission requires the approved destination, current media, rights, completed production work and a future time. The scheduled service checks the actor again. Open assigned approval steps remain binding.

Legacy grants inherit creative from approve, automatic and cancel from publish, and retain media, destinations and scheduling. Explicit values take precedence. Automatic setup defaults off. No existing job is rewritten. Test the isolated service with PROJECT_SCHEDULE_TEST set to a fixture project identifier when running node tests/studio-publishing.cjs.

## Roles (presets)

Select Project's Marketing in Team → Manage access or open the same project manager from People & access. It includes project operational editing, artwork and final review, automatic posting, immediate publishing and cancellation. It leaves KPIs, budgets and finance hidden and grants no connection or access administration. Individual switches can be changed before saving. Unrelated invitations retain the Content Editor default.

Project Owner (inherited, not managed here), Project Manager, Project Editor, Content Editor (default for new people), Content Editor & Publisher, Project's Marketing, Task Editor, Contributor, Viewer, Finance & KPI Reviewer. Any change after a preset shows as Custom. Grants from before roles act as Project Editor with no expiry, so nothing changed for them.

## Access duration

- Until project ends (default for new people): follows the project's End Date. Moving the end date moves the access. No end date means no expiry.
- No expiry.
- Custom date (end of that day, Bangkok time).

Expiry is never extended automatically. Manage Access shows "Ends …" within 14 days and "Access ended" afterwards.

## Manage Access

`app/studio/manage-access.tsx`, opened from the share dialog of a project. Owner and administrators only. It uses the shared record popup.

- People tab: compact list with filters (All, Internal, External) and search; add staff by name or anyone by Google email, several at once; role and duration chosen when adding.
- Settings on one person opens their permissions in the same popup: role, duration, project functions, sensitive information, content permissions with the two authority switches, and previews.
- Previews are calculated by the server with the same rules as their Studio (`GET ?preview=email` for saved, `POST` for proposed). Nobody is signed in as them and nothing is saved.
- Bulk toolbar appears only after selecting people: role, one permission, expiry, copy from, remove.
- Review step lists every change and highlights KPIs, budget, finance, publishing and removals. Save sends `PUT` with each row's revision. A conflicting edit returns 409 and the draft stays. After saving, the server reads the access back and shows it.
- Access history tab: who changed what and when (`project_function_access_log`).
- Phones: fullscreen popup, people as cards, no sideways scrolling.

Nothing is emailed. Adding someone sends no invitation.

## Where it is enforced (server)

- `lib/projects/function-access.ts`: functions, presets, authority, duration rules.
- `lib/projects/function-access-store.ts`: `projectGrant()` is the source of truth; `expiredProjects()` covers custom dates and project end dates.
- `lib/access.ts` `directProjects()` leaves out expired grants, so every grant route stops at once.
- `lib/projects/grant-studio.ts` and `app/api/studio/route.ts`: shared Studio reads and saves.
- `lib/studio/creative-access.ts`, `lib/studio/publishing/service.ts`: media, destinations, approval and publishing.
- `lib/studio/project-team-access.ts`: Team, Settings, Links and Finance panels, mapped to their functions.
- `app/api/projects/finance`, `app/api/kpi`, `lib/projects/visibility.ts`: KPI, budget and invoice rules.
- `app/api/project-access`: Manage Access.
