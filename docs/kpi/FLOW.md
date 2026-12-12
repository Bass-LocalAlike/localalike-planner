# KPI lifecycle and financial calculation contract

This supersedes record-owned snapshot goals for explicitly configured period KPIs. The retained Apps Script migration documents describe legacy behaviour; the production website uses the generated, transaction-local Marketing contract.

## Compatibility and preservation

No bulk migration, deletion or automatic goal conversion runs. Permanent IDs, source rows, formula cells, proof files, previous approvals, historical dates and append-only KPI Updates remain unchanged. Optional record columns materialize only inside an authorized successful write. Blank financial approval on an existing entry means its retained legacy spend remains approved. No money is invented or refunded by a workflow status.

Legacy snapshots continue taking actual, target and baseline from the latest approved dated record. An admin can explicitly save a reporting-period goal in Settings. That rule owns one baseline, target and inclusive date range; snapshots then supply approved dated actuals. Prior record goals stay stored. Rule versions and audit snapshots preserve changes and reject stale editors.

## Results

- Save draft retains a draft without contributing to planned goals or results.
- Submit for review creates a pending result. Changing actual, reporting date, workflow status or source connections requires approval again.
- Approve result uses the existing editor authorization and evidence checks. Activity completion alone never approves a result.
- Planning goals remain independent of result approval: submitted unique planned activities define count/threshold goals; only approved completed activities contribute actuals.
- Counts toward KPI is independent of activity status and financial approval. Excluded, archived, cancelled and legacy Not KPIs records do not contribute to achievement.
- Archive stores a server timestamp, preserving the activity status and measurements. Active views hide it; Archived/All expose it with history and Restore. A stale restore fails without changing data.
- Connected-source approval and discrepancy review retain existing source authorization rules. Archived, draft and KPI-excluded records are not auto-refreshed.

## Budgets

Independent named project allocations are versioned entities stored in the existing transactional dataset properties, with append-only allocation audit entries. They do not require a KPI. Existing KPI budgets remain visible as legacy allocations and can be retained or shared without conversion.

Each spending record selects one allocation. Independent allocations can support finance-only records with no KPI relationship. Cross-project allocations and assignment to newly archived allocations are rejected. Record IDs deduplicate spending even when multiple KPIs are linked.

Approved active spend = Actual Spend minus Recorded Refund. Refunds cannot exceed the actual. Outstanding commitment means the unpaid amount still outstanding; users reduce it as obligations are paid. Available balance = active planned allocations minus approved active spend minus outstanding commitments. Pending/Excluded financial entries do not enter approved spend. Financial approval is editor-controlled, separate from result approval.

Cancellation does not refund money or remove its spending. Archiving a record/allocation, or archiving its sole legacy KPI budget, removes it from the active balance and retains net approved spend in the historical total. Active, historical and all-retained approved spend are distinguished. Restoring uses the original values; it does not create another expense.

Overview, Records, Budget, Trends, the server response, stored presentation calculations and shared KPI projections use the common calculation helpers. Public/share responses omit financial allocations, financial history and private financial fields. No new external capabilities or access grants are enabled.

## Verification

`tests/kpi-lifecycle-flow.mjs` covers lifecycle/financial separation, legacy compatibility, record-owned/period goals, drafts, approvals, refunds, commitments, independent allocation persistence, replay, stale edits and permissions. `tests/kpi-flow-database.mjs` verifies the restricted application role on real Postgres semantics: source/history/property writes roll back together on injected failure, retries replay exact receipts, and record values/status survive archive. Both use isolated synthetic data.

Production verification must remain read-only. Do not archive, approve, edit goals, create budgets, publish or delete live business records merely to test the release.
