# People & Access, Organization and HR Management

Branch `feat/people-access-hr-management`. This note records what exists, what was retired and how to recover it.

## Where things are

| Area | Route | Code |
| --- | --- | --- |
| People & Access workspace (Directory, Organization, Access, Performance) | `/people`, `/people?tab=organization|access|performance` | `app/people/`, `lib/people/` |
| My profile (account menu) | opens over any back-office page | `app/people/my-profile.tsx`, `app/api/people/me` |
| HR Management placeholder | `/hr-management` | `app/people/hr-management.tsx` |
| Old addresses | `/roles` → `/people?tab=access`, `/team` → `/people`, `/leave-requests` → `/hr-management` | `app/[section]/page.tsx` |

Shared identity for other screens: `usePeople()`, `PersonAvatar` and `AvatarByEmail` in `app/people/person-avatar.tsx`. Studio, tasks and comments do not use them yet; that is left for integration so Studio files stay untouched.

## Storage (additive, created on first use)

Four new D1 tables, created with `CREATE TABLE IF NOT EXISTS` by `lib/people/store.ts`. No existing table is altered.

- `people_profiles` — one row per work email with a permanent `person_id`; profile and organization fields as JSON.
- `people_photos` — one cropped 256px photo per person.
- `people_org_units` — departments and teams; archived, never deleted.
- `people_audit` — who changed what, with before and after. Access changes, organization moves, profile edits and every access preview are written here.

Sign-in and page access still live only in `members`. Organization fields never feed access: moving a person between departments cannot grant a page or remove a project.

## Access rules added to `/api/roles`

`accessRefusal` in `lib/people/model.ts` now guards save, restricted project editing and removal:

- the Owner account cannot be changed;
- nobody can change or remove their own access;
- only the Owner or an Admin can change an Admin, grant Admin, or grant access management;
- anyone else with access management can grant no more than they hold themselves.

Before this branch any account with access management could grant Admin.

## Preview access ("view as")

A read-only report computed with the same functions the server uses (`getPermissions`, `getProjectScope`, `directProjects`, `ownedProjects`, `editorSections`, `sidebarSections`). It never signs in as the person, never opens their session and has no write path. Each preview is recorded in `people_audit`.

## Retired: employee and team performance

- The Team Performance sheet is no longer shown, served by `/api/marketing-operations` or recalculated by `lib/marketing/calculations.mjs`.
- The stored sheet and its rows are untouched. `teamMetrics` remains in `scripts/tracker-migration/calculation-parity.mjs`.
- To restore: put the `teamMetrics` recompute line back in `calculations.mjs`, add `"Team Performance"` back to the `team` sheets in `app/api/marketing-operations/route.ts` and `app/page.tsx`.
- Marketing KPI, content, sales, advertising, finance and project KPI code was not changed.

## Retired: leave request form

What existed: leave requests are `company_records` rows with `module='leave'` (`lib/company/modules.ts`), saved through `/api/company`. Fields: requester, type, dates, days, status, approver, notes. No attachments, no scheduled job, no email. Approval was Owner or Admin only. Readers: the approvals inbox (`companyApprovals`), global search and `lib/work/read.ts`.

What changed: `/api/company` refuses leave writes from anyone except the Owner or an Admin. Reading is unchanged, so the approvals inbox and search still work. The table and its history are untouched.

Recovery path: on `/hr-management` the Owner or an Admin sees outstanding requests and can open "Review and decide these requests", which shows the original form.

Production audit, 21 Dec 2026 (read-only): `company_records` held no leave rows, so no request was pending when the form was retired.

## PRJ035 check, 21 Dec 2026 (read-only, nothing changed)

All six restricted editors still hold PRJ035; none holds Budgets or KPI Performance page access; the project owner is still recorded as owner of PRJ035. The Owner account is fixed in code (`OWNER_EMAIL`).

## Tests

`node tests/people-access.cjs` — self-profile limits, reporting loops, access guards, change review, ten account kinds, directory search/filter/group, redirects, retired performance and leave form. The account kinds are simulated from permission sets, not live sign-ins.
