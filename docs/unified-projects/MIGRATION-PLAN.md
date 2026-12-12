# Proposed migration and incremental release plan

**Approval status: approved by Bass in this chat on 13 December 2026.**

Approval reference: Bass's message, ‘approve, ensure you use the exist function useful e.g. team in project etc’. Bass requested reuse of existing useful functions, specifically project team. Backup/restore, reconciliation and acceptance gates below remain required before live backfill/import. No production migration has been run.

The user's brief explicitly says: “Do not delete, overwrite or migrate live spreadsheet records without an approved migration plan.” This plan keeps the source workbook read-only and requires approval before production classification/backfill, financial import or writer cutover. Local code, fixtures and rehearsal can proceed without altering live data.

## Architecture and ownership

- Preserve the current Next.js app, shared RecordPopup/RecordEditor, existing APIs, journals, private storage and authoritative Project rows in the existing Marketing runtime. “Marketing” in a storage namespace does not require copying or renumbering projects.
- Add a stable category registry and project metadata through additive schema/configuration changes in the existing project authority. Preserve legacy Project Type and every field position/formula. Category is independent of responsible department.
- Continue using Sales INVOICES/PAYMENTS for customer receivables and reconciled incoming cash. Do not mirror them into an outgoing-expense ledger.
- Extend the existing company budget/expense store for cost lines, outgoing payment events and allocation/settlement detail. Do not create a second generic claims application. Transition the existing expense writer to one Finance service before enabling detailed financial edits; never leave the generic claim amount and cost-line totals independently editable.
- Keep accepted assignment requests/native tasks as the execution authority. A project links an existing execution task; it does not duplicate it into Marketing and My Tasks. Status rollups read the original task's reviewed state.
- Cross-store links must use stable typed references and receipts. No transaction spans Supabase and remote D1: stage the link intent, verify both sides, then confirm; expose pending/failed reconciliation instead of claiming an atomic dual write.
- New derived display calculations run in the browser on authorised projections. Authentication, authorization, tax/amount validation, durable mutations, category administration and financial reconciliation stay on the server.

## Approved classification scope proposed

1. Preserve all 32 current project IDs/rows, not just currently visible Projects.
2. Assign only the 10 explicit legacy Marketing Project rows to stable category `marketing`. Renaming that category must not rewrite their IDs or legacy type.
3. Map the explicit Exhibition row to Exhibition & Event only after the mapping is approved; keep its existing exhibition view/URL.
4. Leave generic Project and Campaign rows in Needs classification until explicitly mapped. Do not silently label them Marketing because they are stored in Marketing's runtime.
5. Keep Join Tour and Long-Term Partnership records as related programs/partners unless an explicitly reviewed project classification is supplied. Do not hide, delete, duplicate or convert them by default.
6. Preserve name-based content links. Prepare a unique-ID crosswalk for the 191 observed name matches; hold the 2 unresolved references for review. Duplicate names must fail closed. Existing name references stay intact until all readers support the new ID relationship.

Counts are audit observations, not an approved final backfill manifest. Recompute them against the cutover snapshot and stop on unexpected changes.

## Increment 1 — project identity, category and permissions

- Admin catalog: stable ID, name, order, active/archive, revision, actor and append-only change receipt. Add/rename/reorder/archive requires trusted Owner/Admin authority. Archived categories remain readable for old projects and cannot be selected for new projects.
- Add category ID, project manager, responsible department, supporting departments, client/funder/community references and enabled sections. Do not replace original Owner or Project Type.
- Extend the existing project page to one permission-filtered Project Management dashboard; keep legacy `/studio?types=Projects`, `/studio?item=Project:…`, shared links and relevant current project routes compatible.
- Add organisation-wide project permission keys and scoped project membership, without upgrading existing `marketing.projects` grants to every department. Preserve malformed-scope denial and all external sharing allowlists.
- Marketing view becomes a filtered view over canonical projects. Other departments see only projects granted to them; a category or manager field is not itself authorization.
- Enable sections individually while retaining disabled-section data: Overview, Team, Tasks, Timeline, Budget, Deliverables/KPIs, Communities, Marketing, Documents and History. Reuse the existing panels inside the shared frame.

## Increment 2 — relationships, milestones and assignments

- Resolve people through central directory identities. Preserve original requester, actual submitter, represented department, receiver, reviewer and accepted execution link.
- Register Finance/Local Aroi/Local Alot routing with explicit receiving-head configuration before enabling assignment intake for those departments. Do not guess an email or silently route them through another department.
- Add milestone/contract-phase records and leaf task links; retain schedule grouping, raw progress, working-calendar inputs, planned/actual delivery, supporting evidence and source row identity.
- Link existing Planner, artwork/Tracker, UGC, ads, campaign, exhibition and tour records by typed ID. The same activity remains visible in Marketing and inside its parent project.
- Department completion updates the original task and project projection; financial/publishing approval tasks keep their own gates.

## Increment 3 — existing Finance extension

Proposed records within existing authorities:

| Record | Canonical purpose | Identity / invariant |
|---|---|---|
| Approved budget revision | Project allocation authority | Existing company budget; explicit Finance approval and version |
| Cost commitment | Approved/reserved future cost | Stable ID + project + original source; no duplication as actual expense |
| Expense line | Incurred/recognised cost and recipient payable | Existing expense claim link + stable line ID; original row provenance; price/quantities/units, tax snapshot and documents |
| Outgoing payment | Cash movement evidence | Stable receipt/transaction reference, amount/date/method/workflow; one payment may allocate across cost lines |
| Allocation / clearing | Applies an existing payment/advance to a liability | Unique event; sums cannot exceed available payment or remaining payable; not another expense or cash movement |
| Advance return | Return of unused advance cash | References original advance; cannot return already allocated cash |
| Credit note / reversal | Corrects incurred cost or a settled supplier obligation | Explicit linked compensating event; no deletion or status rewriting |
| Revenue relationship | Maps canonical Sales booking/invoice/payment to project | Explicit allocation; a source receipt cannot be counted in full in multiple projects |
| Private payee/evidence reference | Sensitive payment details | Finance-specific authorization, private storage, redacted projections |

- Monetary persistence uses integer minor units or exact decimals with documented scale/rounding. No floating-point amounts in authoritative writes.
- Keep separate approved budget, commitments, incurred expenses, payment cash, remaining liabilities and unsettled advances.
- Advances/deposits affect cash when paid, expenses when the underlying cost is recognised, and allocations when settled. Reimbursement applies payment to an existing cost. Do not add all three as expenses.
- Tax basis/amount/recoverability and withholding remittance require Finance-approved policy and explicit fields. Do not infer accounting treatment from source workbook labels, minus signs or empty cells.
- Cash flow is reconciled incoming cash minus outgoing cash net of returns. Profit uses recognised revenue and cost; actual profit stays unavailable until accounting completeness is confirmed. Contract gross receivable, recognised revenue and cash received are separate quantities.
- Supplier refunds/credit notes and reversals require full mutation/reconciliation coverage before activation. The staged calculator currently covers unused advance returns, not every supplier refund case.

## Backup, rehearsal and cutover

1. Obtain approval of this scope and classification plan. Record any narrower approved subset.
2. Prepare encrypted, access-controlled backups of Marketing/Sales datasets, schemas, properties, source rows, all journals/receipts, relevant work-runtime tasks/links and the remote D1 company/team/permission/file-reference state. Preserve the original workbook and its revision metadata. Do not commit dumps, bank details, credentials or live financial rows.
3. Verify backup completeness with per-table row/ID counts, definition hashes, relationship counts and blob reference inventory. Restore to an isolated local/rehearsal environment and prove reads, history and replay before claiming the backup is usable. Existing historical audit files are not a verified current backup.
4. Build a deterministic import manifest: source workbook/tab/row, source fingerprint, destination identity, field mapping, alias rows, unresolved references, tax/date exceptions and expected totals. QUERY output tabs are aliases, not new expense sources. Copied sheets require explicit deduplication decisions.
5. Rehearse on anonymized data including a Marketing project and a representative funded Project Team project. Compare raw amounts, commitments, recognised costs, cash, allocations, instalment balances, advance balances and document permissions independently of worksheet summary formulas.
6. Before cutover, agree a short write window covering every affected writer and settle/recover pending requests with their original keys. Record final source digests. Recompute the manifest; stop on differences or unresolved financial inconsistencies.
7. Apply additive changes in transactions within each existing authority. Append fields/configuration; do not renumber IDs, delete old columns, overwrite histories, auto-approve amounts or modify live spreadsheet rows. Use expected revisions/request receipts for backfills and imports.
8. Enable the new read projection first, compare old/new views under actual permitted roles, then move affected writes through one authoritative service. Keep unfinished cross-store link intents visible and retryable.
9. Verify Marketing tasks/content/KPIs/artwork/UGC/uploads/sharing, Project Team milestones, accepted assignments/My Tasks, finance UI/API/database denials, public-token redaction and desktop/mobile behavior. Reopen writes only after the scoped acceptance checks pass.

## Rollback

- Record the exact pre-release deployment, configuration versions, manifests and backup hashes at cutover. Current audit baseline code release is `0365ff73d286da7bd8f7ee9433dfc979192a56e2` / `dpl_9Ahkx8FxPWAhjBY8835mng2KLwpv`; re-check before release because the site remains active.
- Prefer disabling the new projection/writer flag and restoring compatible old readers while retaining additive fields and append-only financial events.
- Never blindly restore an old database over new user work. Reconcile post-cutover receipts and use compensating events for financial changes. Roll code back independently of data.
- Roll back new access grants immediately if a projection or finance scope exposes data, without deleting the evidence/history.

## Release gates and remaining evidence

| Gate | Current status |
|---|---|
| Source/account/repository/database audit | Completed with documented coverage/limits |
| Gap analysis and field mapping | Prepared |
| Staged category/calculation tests | Prepared; see test evidence |
| Approved live migration plan | Approved by Bass in this chat on 13 December 2026 |
| Complete backup + restored-backup proof | Not performed |
| Admin category API/UI/persistence | Implemented and tested locally; not deployed |
| Unified dashboard/shared sections | Portfolio/setup and existing team/task/creator/KPI reuse implemented locally; additional panels remain |
| Full financial mutations and permissions | Not implemented in this increment |
| Source reconciliation and representative full migration | Not performed |
| Production deployment / live classification | Not performed |

No source-sheet migration, financial approval, bank transaction, email, public access expansion or paid infrastructure change is authorized by executing a rehearsal alone.
