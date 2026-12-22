# Marketing Direction

Back Office → Marketing → **Direction** (`/marketing-direction`). This is the strategic layer over records that already exist. It stores strategy records and links to existing records. It never copies campaigns, projects, Studio content or tasks.

## Data

Additive D1 tables, created on first use (`marketing-direction-v1`):

- `md_records`: one row per direction, audience, content pillar, roadmap milestone, review, decision, plus the singleton settings record `SET-GLOBAL`. `revision` is used for compare-and-set, so a stale save gets a 409.
- `md_versions`: every save, with its status, data, reason, actor and time. This keeps earlier targets, approvals and change reasons. It also keeps the version used for reporting after an approved direction changes.
- `md_links`: a strategy record → `project` / `content` / `task` by the Studio record id. Studio records are never changed. Content counts as classified only when someone links it here; nothing is guessed.

## Rules

- **Direction status:** Draft → In review → Approved → Active → Archived.
  - Approve and activate need the approver capability.
  - Changing an approved or active direction needs a reason. Without approval rights, the change goes back to review.
- **Completed reviews are fixed.** They carry a KPI snapshot taken at completion, so later data changes never rewrite them.
- **Starter priorities, audiences and pillars are suggestions only.** Adding one creates a draft with no targets.
- **KPI results** are either *Manual* (requires evidence) or *Not connected*. Missing figures show as —, never as 0. Automatic KPI sources (advertising, website, bookings, surveys) are not connected yet.
- **Counting method:** one Studio content record is one creative concept. Each platform on it is one destination publication. Pillar shares use concepts. Content with no pillar is *Unclassified*.

## Access (existing page keys; nobody gains access with this release)

| Capability | Requires |
|---|---|
| View | Marketing Overview read |
| Edit strategy, audiences, pillars, roadmap, reviews, decisions | Marketing Overview edit |
| Approve / activate a direction | Owner, or Marketing Overview edit **and** Approvals edit |
| KPI figures | Marketing Overview read **and** Marketing Performance read |
| Budget | Marketing Overview read **and** Finance budgets read **and** Advertising read |
| Selected-project (external) accounts | Never: no page, no API |

KPI and budget fields are removed on the server for people without access. A save by such a person keeps the stored values.

Campaign, project and content lists come from `GET /api/studio`, with Studio's own permissions and project scope. Nothing new is read from Meta or the sheets.

## Waiting on the shared Ideas engine (AI 4)

The Content Ideas tab says plainly that team boards are not connected yet. Today the Ideas engine (`lib/ideas/server.ts`) is personal only: `access()` returns the signed-in owner, and every board query filters on `lower(trim(owner))`.

Marketing team boards need these from the engine, without a second canvas:

1. **Board context.** A board owned by a context such as `team:marketing` or `project:<id>`, alongside personal boards. Personal boards stay owner-only.
2. **A collaborator check per context.** For example, `marketing.ideation` view/edit for the Marketing context, and the existing project scope for project boards. External project editors must never reach unrelated boards.
3. **An explicit "share to Marketing" snapshot.** Copy one selected note (and only the selected attachments) into a team board, with the contributor recorded. Later private edits do not propagate. A duplicate share of the same note is refused.
4. **Per-idea metadata hooks**, so Marketing can store direction, audience, pillar, stage, votes and comments in its own tables keyed by idea id.

Once those exist, Marketing Direction adds the Board / List / Pipeline views, voting and the strategy fields on top. It uses Ideas' existing single Studio conversion (`idea_links`).
