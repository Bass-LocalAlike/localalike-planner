# Unified Project Management — complete software integration

## Result

The organization portfolio at `/project-management` opens the original RecordEditor, ProjectTeam, task editor, ProjectCreators and KPI components. There is no second project store or replacement Team application. Existing source IDs, URLs, files, source rows, approvals and history are retained.

The shared popup supports optional setup, Team, Tasks, Timeline, Budget, KPIs, Partners, Marketing & content, Documents and History. Disabling a section retains its records. New project categories are attached inside the same source transaction as creation. Legacy Marketing classification remains a deterministic read projection until an authorized setup change; no bulk rewrite is necessary.

Timeline supports dated milestones, owners, handover evidence and deliverables. Linked original tasks derive milestone status and refresh when the user returns to the page. Partner, client, content, artwork, campaign, advertising, document and related-program links retain canonical source references. The original creator/UGC panel remains available. Unavailable historical references are retained rather than guessed or silently reassigned.

The portfolio adds category, department, manager, member, client, partner/community, province, status, dates, budget and KPI filters. My projects includes the original team map. Original department assignments contribute to project progress and open their existing My Tasks record. Finance, Local Aroi and Local Alot reuse existing acceptance, receiving-head configuration and work hubs; the release does not invent receiving heads or grant access by naming someone in a project.

## Finance authority and calculations

Detailed project expenses extend existing `company_records` expense payloads. Budgets remain the existing budget records. Payment/credit/configuration receipts use a private coordination record in that same Finance store. Sales Invoices & Payments remains the canonical reconciled revenue source. No spreadsheet is written and no duplicate receipt/expense source is imported.

Cost details support quantity × unit price × secondary quantity, explicit VAT and withholding, VAT recoverability, planned/incurred recognition, supplier/payee, due date, responsible staff, milestone, commitment, workflow and supporting evidence. Decimal input is calculated using integer satang. Tax amounts and recoverability are explicit accounting decisions; no tax rate is inferred from the workbook.

Payments support drafts, submissions, Owner/Admin approval, multiple installments, supplier deposits/advances, staff/client advances, reimbursements, community support and credit terms. Advances and deposits are cash movements first and are allocated to approved incurred costs at settlement. Partial settlements accumulate without creating another expense or another payment. Unused advance returns and supplier refunds remain distinct linked movements. Approved payment facts are immutable; credit notes retain cost/payable adjustments and original evidence. Withholding remittance remains separate from supplier payment.

The summary separates approved budget, commitments, incurred cost, supplier/WHT liabilities, cash movements, unsettled advances, supplier credit receivable, revenue cash, contract receivable, forecast and profitability. Missing source revenue remains unknown. Actual profit requires explicitly confirmed cost completeness, recognised revenue, no remaining commitment and no unclassified approved claim or pending incurred claim. Budget totals and contract/profit details require budget-view authority; receipt details require invoice authority.

Financial writes use revision fences, exact request receipts, actor attribution and atomic source/head writes. Duplicate sources/references, overpayments, over-settlement, excess returns/refunds and stale approvals fail. The UI reports a local failure without putting other project edits behind a global retry queue. Bank-account data is not added to project payloads.

## Permissions and preservation

Organization project access is explicit. Existing Marketing permissions do not become access to other departments. Private project masking and source writes are checked against the same transaction snapshot; category creation is atomic, eliminating an unclassified visibility window. Selected-project grants remain scoped. Public/shared views do not automatically receive the new finance or internal setup payloads. Linked activities can remain visible in Marketing without granting their parent project's internal details.

No production spreadsheet import, financial reclassification, payment approval, account grant, head assignment or source-row backfill is part of this code release. The original reference workbook is untouched. Ambiguous legacy rows remain available for review. The approved migration plan still requires a complete encrypted backup/restore rehearsal and reconciliation before any future bulk financial import. Read-only audit observations are not a backup.

## Verification

- `npm run check`: full site regression suite and production build. Includes existing KPI lifecycle/budgets, task deletion/order/completion, save queues, Team, project scope, company records, assignments, private files and sharing.
- New synthetic SQLite Finance tests: exact tax/quantities, partial clearing, advance returns, installments and overpayment denial, withholding remittance, supplier credit/refund, cost versus cash/profit, permissions, original expense/history retention, exact retry and injected atomic rollback.
- New restricted-role Postgres tests: source/category creation together, exact retry, invalid-category rollback and unauthorized project mutation denial; source/property preservation.
- Browser fixture: original popup and Team map, setup save/reload, linked milestone status, client/partner/document links, real SQLite-backed Finance entry/summary, original source preservation, desktop/mobile containment and no browser exceptions.
- Existing project-scope, department acceptance, source and external-sharing tests retained.

Screenshots are retained in the chat artifact directory and `/tmp/localalike-unified-projects` during this session. No synthetic records are added to production.

## Operational setup and rollback

Receiving department heads and financial business decisions must be explicitly configured by authorized people. No data is made approved merely to fill a dashboard. Financial source evidence must remain private at its original storage provider.

Rollback the deployment to the recorded previous ready production deployment. Do not delete new payloads, audit history, payment/credit entries or source records. Older UI versions cannot safely edit typed expenses, so prefer a forward fix if new Finance records have been used. Any later import must use a separate reviewed reconciliation and restore plan.

Hosting-only exception: Bass explicitly approved existing `naraitruk1234@gmail.com` Vercel hosting/deployment access in this chat. GitHub, business records and all other Local Alike services continue to use `bass@localalike.com`.

## Progress reporting limitation

The original development-task card has not been identified. No unrelated business card was edited to simulate Update visible progress. This report is evidence, but does not claim the missing Work & history card update was completed.
