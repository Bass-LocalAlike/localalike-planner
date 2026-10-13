# Marketing Operations backend readiness audit

Audit date: 13 October 2026

Reviewed inputs:

- Existing `Code.gs` (Planner, Asset, permanent IDs, and Marketing Operations API v2)
- Existing `OperationLog.gs`
- Master website development brief

The brief refers to an attached `appsscript.json`, but no manifest was included in the supplied attachments. OAuth scopes, runtime, time zone, and web-app execution settings therefore still require verification in Apps Script.

## Executive result

The backend is reusable and should be extended, not rebuilt. Planner, Asset, permanent IDs, generic schema/read/write services, dropdown synchronization, formula protection, optimistic concurrency, Calendar projection, and Tracker-to-Operation-Log automation already provide a strong base.

It is not yet ready to claim support for every requested page. The current generic API allowlist covers 10 sheets, while Join Tour, Team Performance, internal Comments, and any additional reporting/configuration tables are not configured. Several requested workflows also need dedicated commands rather than unrestricted cell writes.

The navigation brief lists 20 pages, although the text calls them “19 website pages.” This implementation treats every named page as required.

## Existing working functions

### Planner

- `readPlanner_` reads rows and headers.
- `writePlanner_` performs targeted writes under a script lock.
- `getPlannerDropdowns_` reads real cell and native Google Sheets Table validation rules.
- `normalizePlannerMultiSelect_` validates and stores Platform multi-select values.
- Permanent Planner IDs are assigned without replacing existing IDs.

### Asset library

- `readAssets_`, `createAsset_`, and `writeAsset_` provide search, create, and update operations.
- Asset IDs are generated and immutable on update.
- Hierarchy, filter metadata, tags, and summaries are returned to the frontend.

### Shared database API v2

- `getSheetSchema` exposes headers, dropdowns, types, editable state, ID state, and derived state.
- `readTable` provides bounded offset/limit reads.
- `writeTable` supports create and update, stable IDs, formula checks, dropdown validation, date parsing, spreadsheet-formula injection protection, and optimistic concurrency.
- `readCalendar` projects source records without creating a duplicate Calendar database.
- `apiDiagnostics` checks configured sheets and installed triggers.

### Permanent IDs

- Script-locked sequential IDs are implemented for Planner, Tracker, Operation Log, Leads, Ideas, Competitors, Competitor Activity, Team Directory, Project, and Exhibition.
- Trigger installation, counter initialization, batched backfill, and progress reporting exist.

### Operation Log

- Manual sheet edits and API Tracker writes both invoke the incident processor.
- Deadline extension, revision, returned/reopened work, and late completion are detected.
- Formula columns F and J are not overwritten.
- Existing records can be baselined without inventing historical incidents.

## Functions requiring modification

1. `doPost` needs API-v3 command routing while preserving all v2 actions.
2. `laAllowedSheet_`/configuration needs an explicit module registry that reports missing sheets rather than assuming them.
3. `laReadTable_` needs server-side filtering, sorting, ID lookup, and accurate filtered pagination metadata.
4. `laWriteTable_` needs request idempotency, record lookup by permanent ID, and a duplicate-create safeguard.
5. Schema detection needs column-level formula protection for array-formula-managed columns, not only the edited cell.
6. Relationship validation currently checks only Exhibition → Project. Other confirmed relationship columns need declarative validation.
7. `laReadCalendar_` currently projects one date per source and omits Join Tour, project start dates/milestones, exhibition operational dates, and Operation Log follow-ups.
8. Operation Log resolution should use a dedicated API command so status and resolution date remain consistent.
9. Diagnostics should report module readiness, missing headers, trigger state, formula columns, dropdown availability, and manifest/scopes.
10. API errors currently return JSON with HTTP 200 because Apps Script `ContentService` cannot set status codes. The website proxy must continue validating `ok` and translating failures into HTTP status codes.

## Missing backend functions

- Capabilities/readiness endpoint for all named modules.
- ID-based record read/update endpoint.
- Idempotent create/update requests.
- Dedicated archive command where the source sheet has an archive/status field.
- Idea → Planner conversion preserving Idea ID.
- Planner → Tracker task creation without duplicating Planner content.
- Operation Log resolution command.
- Unified dashboard summary endpoint.
- Expanded Calendar projection.
- Internal record comments CRUD (no Comments database was provided).
- Join Tour and Team Performance adapters (their schemas were not supplied).
- Meta Chats/Engagement capability checks; these cannot be enabled until the relevant Meta product, permissions, assets, and tokens are confirmed.

## Required database verification

No destructive restructuring is recommended. First verify the actual headers and validation rules of every existing tab.

Required checks:

- Confirm whether `Join Tour`, `Team Performance`, and `Comments` tabs exist.
- Confirm permanent ID header and column for every additional tab before adding it to the ID registry.
- Confirm relationship columns (Project ID, Planner Content ID, Tracker Task ID, Exhibition ID, Join Tour ID, Idea ID).
- Confirm which columns contain `ARRAYFORMULA` or other formulas.
- Confirm archive/status fields before implementing archive actions.
- Confirm whether Planner currently contains an Idea ID/reference field.

## Security readiness

Working:

- Server-to-server shared secret validation.
- Script locks around writes and ID generation.
- Formula-injection escaping for generic string writes.
- Website page permissions protect server proxy endpoints.

Still required:

- Do not expose the Apps Script secret in browser code.
- Verify the missing manifest and use only required OAuth scopes.
- Keep the web app deployed to execute as the owner and restrict direct knowledge of the URL/secret.
- Add idempotency keys for retries.
- Log command name, record ID, actor, timestamp, and result without logging secrets or Meta tokens.
- Add a dedicated authorization policy per command at the website proxy; the Apps Script shared secret alone does not identify the end user.

## Module readiness

| Module | Source | Current readiness |
|---|---|---|
| Assign to Marketing | Planner/Tracker | Existing frontend; task-link workflow needs dedicated command |
| Overview | Multiple | Summary endpoint missing |
| Projects & Campaigns | Project | Generic CRUD ready; relationships/views need frontend |
| Exhibitions & Booths | Exhibition | Generic CRUD ready; expanded dates/relationships needed |
| Join Tours | Join Tour | Sheet/schema not configured |
| Content Studio | Planner | Working; extend views/relationships incrementally |
| Calendar | Multiple | Basic projection exists; expansion required |
| Assets | Asset | Dedicated API working |
| Ideation | Ideas | Generic CRUD ready; conversion command missing |
| Task Management | Tracker | Generic CRUD and incident hook ready |
| Team Management | Team Directory/Performance | Directory ready; Performance schema missing |
| Chats | Meta | Not backend-ready; permissions/product must be confirmed |
| Comments | Comments | Internal Comments database/API missing |
| Operation Log | Operation Log | Read/update foundation ready; resolution command required |
| Leads | Leads | Generic CRUD ready |
| Competition | Competitors/Activity | Generic CRUD ready |
| Link Tracker | Website database | Existing working website module |
| Engagement | Meta | Partial Meta comments data only; capability gating required |
| Performance | Multiple/Meta | Existing Meta performance; combined marketing aggregation missing |
| Reports | Multiple | Reporting aggregation/export configuration missing |

## Integration sequence

1. Install the v3 extension and update the existing `doPost` dispatcher.
2. Run diagnostics and verify the Apps Script manifest/scopes.
3. Baseline Tracker snapshots and verify both installable triggers.
4. Connect generic CRUD pages only for modules reported ready by capabilities.
5. Add dedicated cross-tab commands and test them before enabling their UI actions.
6. Add Meta-dependent pages only after capability checks succeed.

No module should be marked complete merely because its route renders.
