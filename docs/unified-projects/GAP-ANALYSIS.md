# Unified Project Management — gap analysis

Audit date: 13 December 2026. Original audit status: staged foundation. **Bass approved the migration plan on 13 December 2026; the first portfolio/setup increment is now implemented and tested locally, not deployed.**

## Decision

Keep `marketing_runtime`'s existing `Project` records as the canonical project identities. Extend the shared `RecordEditor` / `RecordPopup`; do not create another Project Team application or copy projects into a new database. Keep Sales invoices and incoming payments authoritative for revenue, company budgets/expense claims authoritative for their approvals, and accepted assignments authoritative for execution work. Add relationships and details to those domains rather than replicating their balances.

The weakest point in a direct rollout is financial provenance: the reference workbook contains expense sources and multiple formula-generated payment views. Importing those views as independent costs would double-count expenses. Another material risk is replacing name-based Marketing content links before an explicit ID crosswalk has been reviewed.

## Verified evidence and coverage

- Work account verified as bass@localalike.com for Drive and production. Supabase used the Local Alike connector/project matching the repository's fixed database destination.
- Reference: [Project Team operating workbook](https://docs.google.com/spreadsheets/d/1zMxB1RS6jdQGH5n7jX6sBYLEIO1CVx9Z0LA6SrzsGrw/edit?gid=945145473).
- All 15 tab definitions inspected, including hidden Payment Type Setting. Header/formula/validation reads covered the first 22 rows of each tab (within actual bounds), detailed Sales/OP costs through row 341, the draft budget through row 180, schedule task columns through row 120 plus the timeline headers, Project Info/KPI through row 70 and payment settings through row 180. Source sheets were not edited.
- Repository: current popup, studio model, project scope, team/creator APIs, work feed, accepted assignment model, company finance/partner records, Sales finance reconciliation, private uploads and external sharing boundaries reviewed.
- Live database: private schema/table catalog, selected columns/definitions, category distribution, row/ID counts, relationship resolution and row security flags read. Production APIs for company budgets, expenses and partners returned empty record lists for the work account. No financial rows were imported or approved.
- Production popup inspected without changing fields or visiting the KPI source-refresh tab: **PRJ009 — CPOT Advertisement** uses Details, Team, Creators, KPIs, Tasks and History; details include Project details, Objectives & results, Budget & resources and Assignment ownership. A baseline screenshot was captured in the chat's browser audit output.
- Counts are observations from separate reads, not a transaction-consistent migration baseline. Full restored-backup proof and exhaustive financial reconciliation remain prerequisites to live migration.

See [sanitized evidence](audit-evidence.json), [field mapping](FIELD-MAPPING.md), and [migration plan](MIGRATION-PLAN.md). No bank details, payee contact values or transaction amounts are copied into these artifacts.

## Current inventory

| Area | Verified current state | Implication |
|---|---|---|
| Projects | 32 named rows, 32 unique IDs | Preserve every ID, source position, row value and revision |
| Legacy types | 10 Marketing Project; 6 Project; 1 Campaign; 1 Exhibition; 13 Join Tour; 1 Long-Term Partnership | Do not label all rows Marketing. Generic Project/Campaign need reviewed classification; tours/partnerships remain related operational entities unless explicitly promoted |
| Content | 247 stored rows, 243 named IDs | Preserve blank/unidentified rows; do not silently discard them |
| Tasks | 497 stored rows, 360 named IDs | Preserve existing tasks and source residue, not just the named subset |
| Content/project relationships | 193 assigned references: 191 match project names, none match IDs, 2 unresolved | Create an explicit crosswalk; do not rename project titles as a migration mechanism |
| Task parent types | Content, Project, Exhibition, Branding, General and blank | Keep typed relationships and unresolved legacy references visible |
| KPI | KPI Records, KPI Track and KPI Updates already exist | Reuse calculator, period rules, approvals, budgets and history |
| Sales invoices/payments | Each has a stored blank/template row; no named IDs observed | Reuse existing schema/APIs; do not count template rows as invoices/payments |
| Company budgets/expenses/partners | Existing modules/APIs returned 0 records | Their approval and directory services still form the integration foundation |
| Storage | Marketing/Sales/work in existing Supabase schemas; team maps/company records and other app state through the existing remote D1 bridge; private files use existing private storage | This is a multi-store application. Preserve domain ownership and avoid non-atomic dual writes |

## Gap analysis

| Requirement | Reuse | Missing / change needed | Priority |
|---|---|---|---|
| One project system | Existing Project IDs, studio API, shared popup, calendar | Organization-wide project projection and permission-aware dashboard | 1 |
| Configurable category | Legacy Project Type dropdown | Stable category IDs; admin-managed catalog with rename/reorder/archive, revision and history; category separate from department | 1 |
| Owner/manager/departments | Owner, team map, Team Directory, assignment provenance | Distinct manager, responsible/supporting departments and external partner links; verified account references | 1 |
| Shared conditional sections | RecordEditor, ProjectTeam, ProjectCreators, KpiPanel, Tasks, History | Section configuration; Timeline, Communities, Documents and Marketing relationship panels. Disable a section without deleting its records | 1–2 |
| Cross-department work | Accepted requests, execution links, My Tasks/team tasks, notices and follow-ups | Project-scoped links and rollups; Finance/Local Aroi/Local Alot routing is not currently registered in the six-department model | 2 |
| Timeline/milestones | Project dates, task start/deadline, sequence and calendar views | Milestone records, delivery actuals, contractual phases/instalments and working-calendar policy | 2 |
| Financial costs | Company budget/expense approvals and Sales invoice/payment services | Expense lines, two-dimensional quantities, committed versus incurred costs, outgoing payments, advance allocation/settlement and explicit reversals | 2–3 |
| Financial dashboard | KPI financial summaries, Sales reconciled revenue | Unified read projection with independent cash/profit bases, incomplete-data indicators and finance-specific access | 3 |
| Marketing integration | Planner.Project, Tracker parents, publishing, ads, UGC and KPIs | Stable-ID relationships for all categories; shared display of the same content/work, no cloned tasks | 2 |
| Communities/partners | Suppliers & Communities; Customers/Contacts; UGC creator directory | Canonical typed links to communities/products/tours/provinces; no per-project directory copies | 2 |
| Dashboard filters/views | Studio table/calendar/list, work feed and filters | Category/department/manager/client/community/province/budget/KPI filters and saved personal/department attention views | 2 |
| Documents/history | Private uploads, Drive references, journals and receipts | Project document index with source access checks and append-only migration provenance | 2 |
| External/public safety | Existing explicit sharing grants and projection whitelists | New project/finance fields must be denied by default; separate publication schema for a future public website | Release gate |

## Reference workbook findings

1. OP/Sales/draft tabs contain different forecast/approved/actual column layouts. Map by verified headers and table identity, never one global column offset.
2. Direct Payments, Credit Terms, Advances, Clear Advance, Fleet Card and Reimbursement use QUERY views of source costs. They are payment/settlement documents, not another expense ledger.
3. The original local expense tab includes unit price × quantity × secondary quantity, deposits, instalments, community support, client advances/returns, payment state and private bank/payee columns. Its original provenance must survive normalization.
4. Source forms include requester, department, receiving payee, HOD, request/pay dates, activity period and expected clearing date. Operational acceptance and Finance approval are separate decisions.
5. The schedule uses project/phase rows, resource assignments, task progress, start/end dates, working days and overdue status. Project Info/KPI includes contractual delivery phases, scheduled/actual handover, instalment proportions and penalty inputs. Those terms require explicit approved configuration, not automatic invoice creation or deductions.
6. Review flags: some payment-view QUERY conditions reference columns whose verified OP headers now represent different fields; `contains` matches can confuse similarly numbered advances; several totals reference narrower row ranges than their labels imply. These are reconciliation flags, not approved corrections. Preserve formulas/raw values and compare source rows independently before import.
7. Dates include typed dates and Thai/Buddhist-year text periods. Preserve raw values; resolve ambiguous periods before creating ISO dates. Do not reinterpret existing Marketing dates through a new locale parser.
8. Workbook tax labels/formulas are evidence of that workbook's settings, not a global tax policy. Keep tax basis/rate/amount, recoverability and rounding explicit and Finance-approved. Missing or text tax amounts are not automatically zero.

## Incremental implementation prepared

`lib/projects/category-catalog.ts` stages category administration, immutable category references, exact-request replay/CAS, conservative legacy classification and conditional section selection. `lib/projects/financial-summary.ts` stages integer-satang calculations separating approved commitments, incurred costs, cash payments, outstanding liabilities and unsettled advances. Synthetic tests cover instalments, settlement, unused-advance return and duplicate rejection.

The first approved implementation now connects categories and project setup to the existing Marketing dataset properties, receipts and audit transaction. A Project Management portfolio opens the shared RecordEditor and original ProjectTeam map; original task, creator and KPI components remain. Additional milestones, financial mutations, supplier credit notes/refunds, relationship panels and real-data migration remain future increments. See IMPLEMENTATION-1.md for exact coverage and limitations.

## Acceptance/release status

- Audit, mapping and first staged calculation/category increment: prepared; see recorded test results.
- Existing production projects and working Marketing features: unchanged.
- Live category backfill, workbook import, financial approval changes and new public exposure: not performed.
- Migration scope/runbook approved by Bass in this chat. Backup/restore proof and reconciliation remain prerequisites to live data migration.
