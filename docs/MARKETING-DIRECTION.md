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

## Content Ideas: Marketing team boards (shared Ideas engine)

Team ideas use the same Ideas whiteboard (`lib/ideas`, `/ideation`), not a second canvas or ideas store.

- **Board context.** A team board's `idea_boards.owner` is `team:marketing` instead of a person's email. `idea_team_boards` records who made it. Personal boards are unchanged and stay owner-only.
- **Access.** Ideation (`marketing.ideation`): read lets someone see team boards, and edit lets them make boards, edit, vote and plan. The Owner account has both. Selected-project accounts never see team boards, their images or the pipeline. Nobody gains access with this change.
- **Share to Marketing.** From a personal idea's details, *Share a copy* writes a new idea onto a team board, with the sharer as *Suggested By*, and records it in `idea_shares`. The private idea is not moved or changed, later private edits do not follow, and the same idea cannot be shared to the same board twice. Ideas never move between personal and team boards by any other path.
- **Votes and strategy.** These are kept in `idea_votes` (one per person; only counts and the person's own votes leave the server) and `idea_plans` (direction, pillars and audiences, each checked against a saved Marketing Direction record).
- **Pipeline.** Marketing Direction → Content Ideas shows team ideas only, as Pipeline, List and Boards views. The stage is the idea's own *Evaluation Status*. *In Studio* means a Content ID exists. Nothing can be marked published from here.
- **Conversion.** This still goes through Ideas' existing single conversion (`/api/ideas/convert`, `idea_conversions`). For a team idea, its direction and pillars are added as `md_links` to the new content. Nothing is scheduled, approved or published.
- **Images.** Images on a team board are visible to team viewers. A teammate may keep an image that is already on the board in the layout.
- **Deletion.** Deleting a team board is soft, and only its maker or the Owner account can do it. Any team editor can archive it.
## Annual briefs

Choose the year, quarter and brand before creating a strategy. New directions inherit the period. The Strategy tab includes overlapping and undated records. Review dates before saving. Drafts remain in Strategy, active briefs can also appear in Overview. Historical years with dated directions remain selectable.

Use one description line per section, with spaces around separators. Examples:

    Audience • Families
    Journey • Discover → Compare → Book
    Colour • Salmon #F9644E • Jade #087C64
    Source | https://docs.google.com/presentation/d/example/edit

Source links open separately under Drive permissions. No file is published or copied by the viewer.

### Annual Marketing Direction dashboards

Owner-only Dashboard uses year-specific, versioned snapshots. Import a matching annual JSON file or edit sections and images in place. Review source discrepancies before using targets. Changes to the original documents require a fresh import. Reload each year and verify figures and source imagery after saving. Roll back the web Worker to 4257beeb-41ac-4af7-8f3d-1154e98785b9 if needed. Leave dashboard revisions intact.

### Reusable annual reporting

Dashboard uses 13 standard topics. Edit annual figures in full units, leaving unavailable values blank. Compare years uses the selected baseline and keeps actuals separate from targets. Zero baselines have no relative change. Use individual media files for galleries. Retain historical snapshots. Prior Worker ddc94c58-c591-4cd3-a3f6-d2c598339eb8 lacks the new chart types so avoid saving newer records with the previous editor.

### Annual comparison editor

Choose a basis and baseline in Compare years. Each pair shares a scale. Save one cell at a time. Clearing removes the value and preserves zero as a valid entry. A revision check protects against concurrent changes and the editor reads back the saved year. Run node tests/marketing-annual-comparison.cjs to test isolation. Previous web version 53692a92-a080-4cb8-b4db-fbb8780dfe8b uses the same storage.

### Section editing

Open an item or section in the annual plan. Preview changes before saving the section. Single photos and groups share a gallery block. The editor preserves earlier media references on reorder. Do not use older editors to save gallery revisions. Prior Worker 4c2d8603-7aa9-46a4-a8b2-cf05042cd0de.
