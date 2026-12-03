# Sales, itinerary and tour-operations migration assessment

Status: migration preparation. The dedicated Local Alike organization and Local Alike Sales project have been created. Private migration staging schema applied; no source records imported or website provider changed. This document does not claim a live data/formula audit or a completed migration.

## Decision

Treat Sales Pipeline, the booking workspace, Sales Itinerary, Operations Itinerary, Tour Operations and dependent reporting as one connected business domain. Prepare a dedicated Local Alike sales database; retain Sheets as the operational source until a rehearsed cutover passes. Keep the current website and authentication. Do not repurpose an unrelated personal/staging Supabase project without an explicit destination choice.

The storage change should not redesign navigation or remove working functions. A provider adapter behind the existing server API can preserve page contracts. Stage rollout in a separate environment, rather than sending linked production pages to independent writable sources.

## Verified current page relationships

| User-facing page / section | Current server module | Permission key | Shared records and handoff |
| --- | --- | --- | --- |
| Sales Pipeline | pipeline; legacy /api/sales-pipeline compatibility | sales.pipeline | SALES PIPELINE, CUSTOMERS, CONTACTS, SETTINGS |
| Booking workspace: Overview / Customer | pipeline | sales.pipeline | The same pipeline record, Customer ID and Primary Contact ID |
| Sales Itinerary / booking Itinerary tab | salesItinerary | sales.itinerary | ITINERARY BOARD, SALES PIPELINE, STATUS EVENTS |
| Operations Itinerary | operationsItinerary | project.operation | The same itinerary record, scoped to assigned Draft Owner for non-managers |
| Operation / booking Operations tab | operation | project.operation | TOUR OPERATIONS, TASKS & FOLLOWUPS, ITINERARY BOARD, SALES PIPELINE, STATUS EVENTS |
| Project Performance | projects | project.performance | Tours and tasks linked to the sales record |
| Project Reports | reports | project.reports | Delivery reporting over tours, tasks and sales records |
| Finance / booking Finance tab | finance | finance.invoices | INVOICES, PAYMENTS, SALES PIPELINE |
| Sales Performance / booking History tab | performance | sales.performance | SALES PIPELINE, TARGETS, STATUS EVENTS, MONTH-END SNAPSHOTS, INVOICES |
| Operations recommendations and approved actions | recommendations plus automation API | project.operation plus manager checks | Sheet recommendations plus durable application-database revisions/jobs |

A booking is currently the shared pipeline/master record, including enquiries before confirmation. Do not create a second disconnected booking identity just because its sales status changes. Sales and Operations itinerary screens are two permission-scoped views of one itinerary record, not separate itinerary databases.

## Current workflow to preserve

1. Sales owns the enquiry/pipeline record, follow-up and customer/contact links.
2. Sales creates an itinerary request using an existing Booking ID and assigns its draft owner and due dates.
3. Operations accepts, edits permitted production fields, saves document versions and submits to Sales.
4. Sales reviews, requests revisions or approves the final version. Client handover is recorded explicitly; it is not an automatic email.
5. Tour operations link Booking ID and Itinerary ID to delivery owners, dates, readiness, suppliers, guides, transport and accommodation status.
6. Delivery tasks link Booking ID and Operation ID and retain owner, due date, state and evidence.
7. Finance records linked invoices and payments; recording a payment is not authority to execute a bank transaction.
8. Reporting uses confirmation events, recorded invoices, targets and captured month-end snapshots. Missing monetary values stay unknown, not zero. Preserve captured historical facts rather than recalculating history from today's status.

Current itinerary stages: Assigned → In Progress → Draft Ready → Sent to Sales → Finalized, with Revision Requested returning work to production. Enforce the existing action/role gates, not merely the order drawn here.

## Source and integration boundaries

- lib/sales-master/server.ts calls the Apps Script Sales Master service; it currently supplies read coalescing, source identity checks and an explicit timeout.
- apps-script/SalesMasterService.gs contains allowed sheet/module sets, assigned-owner filtering, editable-field rules, stable ID checks, optimistic source versions, write locking, event history and request replay logic. Copying its rows alone would lose business behaviour.
- app/api/sales-master/route.ts derives actor/role from the session, checks module permissions and restricts allowed actions. The Supabase adapter must remain behind these gates.
- app/api/sales-pipeline/route.ts and lib/sales-master/legacy.ts are compatibility paths and must switch coherently with the master API.
- app/sales-master/use-master.ts and legacy booking saves retain original request IDs after uncertain responses. The new database must recover the same result without a second business write.
- app/api/sales-master/files/route.ts authorizes each itinerary before private file access. Existing private file storage/URLs and legacy fallback can remain; moving relational records does not require moving documents.
- lib/sales-master/automation.ts already stores approved revisions/jobs in the existing application DB and mirrors related records to Sheets. Migration must preserve approval, source-version binding, leases and completed result IDs. Do not add a second runner or regenerate jobs.
- Existing login, member overrides and selected-project restrictions remain in the current access system. A new database must not treat every signed-in user as allowed to read all sales records.

## Proposed shared data model

Use permanent source IDs as business keys; keep original source metadata separately. New internal keys, if useful, do not replace URLs, imported IDs or existing links.

| Record family | Required relationships / preserved information |
| --- | --- |
| Customers and contacts | Customer ID; contact-to-customer relationship after source verification; original text retained when a reference is missing |
| Opportunities / bookings | Existing pipeline ID; customer/contact references; sales owner; statuses; quoted versus approved value; confirmation evidence; follow-up; travel dates |
| Itineraries | Existing itinerary ID; Booking ID; draft owner; stage; due dates; version; brief |
| Itinerary versions and reviews | Immutable submitted document links, quotation link, actor, comments, decision and original event timestamps |
| Tour operations | Existing operation ID; Booking ID; Itinerary ID; readiness and delivery fields; recorded costs/selling with explicit unknowns |
| Tasks and follow-ups | Existing task ID; Booking ID; optional Operation ID; owner; due date; evidence and state |
| Invoices and payments | Existing IDs and links; exact monetary values; reconciliation and document state; finance-only editable fields |
| Targets and snapshots | Original month/owner/team scope; captured values and timestamps; preserve snapshot semantics |
| Events and write receipts | Permanent event/request IDs; actor; action; source revision; payload fingerprint and original confirmed result |
| Recommendation/job references | Preserve references to current approved revisions/jobs; define one execution authority before enabling a new provider |

Use decimal money, explicit date-only versus timestamp fields, and retain Bangkok interpretation where the current workflow uses it. Keep raw source snapshots for reconciliation; do not normalize away evidence or silently coerce blanks. Validate duplicate IDs, broken references and ambiguous dates before enforcing final foreign-key constraints. Quarantine exceptions for review instead of inventing matches.

## Migration sequence and acceptance gates

### A. Baseline and destination

Choose an explicitly authorized Local Alike project/environment. Inventory live headers, row IDs, formulas, validations, document links, permissions, existing automation state and unconfirmed writes. The repository copy of Apps Script is a reference, not proof of the deployed script version. Produce a private reconciliation report without committing customer data.

### B. Isolated preparation

Create a private schema and adapter in a separate environment. Start with synthetic fixtures. Retain server-derived identity; deny browser table access by default. If any Data API access is introduced, explicitly review grants and row policies against current role/ownership rules. Keep existing login rather than silently migrating accounts.

Implement the full action contract: booking.save; itinerary.request/assign/accept/save/submit/review/forward; operation.save; task.save; invoice.save; payment.save. Preserve version conflicts and idempotent request receipts in the same transaction as mutations/events. Do not expose generic unrestricted CRUD as a substitute.

### C. Read-only source comparison

After destination and data-transfer authorization, import source snapshots with a repeatable manifest and stable keys. Sheets remain authoritative. Compare counts, IDs, references, monetary totals, unknown values, itinerary stages, historical snapshots and permission-filtered outputs for every affected API. Sample visible UI results against the source. Never resolve discrepancies by dropping records or inventing values.

### D. End-to-end rehearsal

Synthetic scenarios: enquiry → itinerary request → assigned Operations acceptance → version submission → Sales revision → resubmission → final approval → recorded client handover → tour handover → delivery task → invoice/payment recording → reporting. Also test unauthorized roles, another owner's itinerary, stale revisions, duplicate IDs, invalid money/dates, upload denial, simultaneous edits, failed read, lost save acknowledgement and original-request recovery. Verify AI context and notification links still point to the exact permanent record.

### E. Controlled cutover

Agree a brief sales-domain write freeze covering website saves, direct Sheet edits and existing runners. Settle/recover unconfirmed requests first. Capture the final delta; reconcile again. Switch the linked sales-domain APIs coherently to one authoritative provider. Keep related finance/reporting adapters consistent; do not leave their writes split across Sheets and Supabase. Preserve current job authority until its source bindings have been tested. Reopen writes only after read/write/permission smoke checks. No bank transfers, client emails or new automation are part of migration verification.

### F. Sheets reporting and recovery

Use one-way exports to clearly labelled reporting sheets. Keep the previous master preserved/read-only rather than permitting silent dual edits. Before new database writes, rollback can restore the former provider. After new writes, rollback requires a verified reverse delta and reconciliation; flipping a flag alone would lose new work. Retain immutable source snapshots, event receipts, files and job history throughout.

## Decisions still needed

- Destination selected: Local Alike organization `cnricrudedjhpwriqaen`, Local Alike Sales project `regbofzmeqfwmbpjjjsj`, Singapore. Dashboard creation verified; latest dashboard status remains Coming up. The current connector is a different account and returned permission denied; reconnect to the company account before database changes.
- Which direct Sheet editing/formula practices must remain during transition, and who owns each exception.
- Cutover window and business owners for Sales, Operations and Finance sign-off, after rehearsal evidence exists.

No production cutover is authorized or scheduled by this document.

## Preparation evidence — 4 December 2026

`node tests/sales-migration-audit.mjs` passes for synthetic complete snapshot structures. The read-only checker at `scripts/sales-migration/audit-snapshot.mjs` accepts `{tables:{name:{headers,rows:[{id,version,values}]}}}` and detects duplicate IDs/headers, missing source versions, missing domain tables, dangling references, cross-booking links, duplicate itinerary/operation booking links and payment transaction references. Decimal text is summed with integer minor units; blanks remain unknown. Invalid or ambiguous money is flagged, never coerced. Reports omit row values and IDs but include financial aggregates: keep both snapshots and reports under ignored `migration-private/`, never in Git. Exit 0 means these structural checks passed only, not migration approval. Live headers, formulas, dates, access scope, events, receipts and source completeness still require independent verification.

Usage: `node scripts/sales-migration/audit-snapshot.mjs migration-private/snapshot.json`. No source download, importer, database access or provider switch is performed by this tool.

## Live source baseline — initial bounded inspection

The company connector now reaches the dedicated project and reports ACTIVE_HEALTHY. Four empty private staging tables are applied via `supabase/migrations/20261203191035_sales_private_staging.sql`. These are not production business tables. No external grants or row policies; RLS default deny is intentional. SQL synthetic transaction tests rolled back and retained row counts are zero.

Source: existing Sales Master spreadsheet, metadata and first three rows of the primary sales/itinerary/operations/finance tables plus bounded ID columns. Initial ID-column inventory: 274 sales records, 297 customers, 116 contacts, 5 itineraries, 123 operations, 2 task rows, 12 target rows and 4 event rows; no invoice/payment/snapshot IDs observed. These are source row counts, not validated business totals or a complete data-quality assessment. Formula-only rows and records missing IDs require full row inspection before import. No duplicate entity IDs or missing booking references found in those sampled ID/reference columns.

Findings to preserve/resolve before validation:

- Sales Pipeline X2 (Data Quality) currently has a REF array-expansion error because existing content blocks the output below it. Preserve both formula and manual quality notes; do not overwrite the notes to clear it. Derived outputs must not be imported as trustworthy calculated data.
- Spreadsheet timezone is Etc/GMT, while existing service converts Date cells using Asia/Bangkok. Capture raw cell type/number format and compare service output before converting dates; never reinterpret serial dates blindly.
- Targets use Year + Month + Owner / Team, not a globally unique first-column ID. The audit now recognizes that composite identity. Snapshot identity also requires captured-month/as-of/source metadata; do not invent record IDs.
- Live itinerary validation includes legacy stage labels; the service normalizes them. Preserve raw values and test normalized page output.
- INVOICES contains additional finance workflow/task linkage fields beyond the editable whitelist. Preserve those derived states and history even though its current ID column is empty.
- Request/pending journals live in Apps Script properties as well as events. A Sheets-only export cannot settle uncertain writes. Preserve the existing service and recover its original requests before cutover.

Next gates remain: complete raw snapshot/formula and pending-journal audit, import/reconciliation rehearsal, full transactional action adapter and permission tests, managed server connection, preview end-to-end rehearsal, then an explicitly scheduled coherent provider cutover. No source cells, business state, pending jobs or production settings changed in this preparation step.
