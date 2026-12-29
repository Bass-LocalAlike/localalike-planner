# Data model

Every record table has the same columns: `id`, `year`, `scope`, `body` (JSON), `status`, `approved_rev`, `archived`, `revision`, and who created and changed it and when. The tables are made on first use, only with `CREATE ... IF NOT EXISTS`.

| Table | Holds | ID |
|---|---|---|
| `mdw_plans` | A year: title, description, lock | `PLAN-2026` |
| `mdw_sections` | Sections and subsections: key, parent, name, order | `SEC-2026-brand` |
| `mdw_components` | Type, content, layout, source; its section and dataset | `CMP-…` |
| `mdw_datasets` | Columns, rows, formulas | `DAT-…` |
| `mdw_metrics` | Measures: unit, direction, whether financial | `MET-revenue` |
| `mdw_values` | One figure: measure, period, target, actual or forecast | `VAL-2026-revenue-Y-target` |
| `mdw_media` | File details and where the file is | `MED-…` |
| `mdw_templates` | Saved components | `TPL-…` |
| `mdw_revisions` | Every version of every record | Record and revision |
| `mdw_drafts` | Unsaved work, by person and year | Person and year |
| `mdw_approvals` | Requests and decisions on one exact version | One open request for each record |
| `mdw_comments` | Comments and who resolved them | |
| `mdw_grants` | Who may do what, and where | One for each person and place |
| `mdw_audit` | Access, lock, rollover and migration events | |
| `mdw_requests` | Answers already given, to make repeats safe | Request ID |

## Requested entities that are part of another record

Reporting periods are a fixed list in `model.ts`. Component types are in `registry.ts`. Layout, sources and links to business records are fields of a component. Columns and rows are inside their dataset, each with its own ID, so moving a row does not change what a formula reads.

## Rules

- A chart keeps the ID of its dataset, never a copy. A gallery keeps the IDs of its files.
- A record cannot refer to another year, except to shared files, measures and templates.
- A section name can change. Its `key` cannot.
- A dataset holds up to 5,000 rows and 60 columns.
- Archiving hides a record and keeps it. Nothing in the interface deletes one.

## Kinds of empty

| State | Shown as |
|---|---|
| No figure | – |
| Zero | 0 |
| Does not apply | Not applicable |
| Waiting to be checked | Pending |
| Covers part of the period | The figure, marked "part period", with no percentage |
