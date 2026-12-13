# Project ecosystem usability

## Result

Project Management provides visual totals for active, upcoming, completed and attention-needed projects. Icon tabs, short labels, original record links and searchable filters keep the main screen compact. Saved views retain every filter and layout choice in the signed-in user's browser. The mobile menu remains available after removing the duplicate page header.

List rows show task completion bars and readable dates. Timeline shows saved start/end durations against a shared date axis; undated or invalid-date records remain available in Unscheduled. No dates or statuses are written by these views.

The existing project popup still owns Team, content, KPIs, tasks and history. Its tabs have consistent icons. Milestones have a chronological status visualization and expandable editors. Document rows start compact. Related records support search, type and linked-only filtering without dropping hidden or unavailable saved references.

Finance starts with approved budget, incurred expense, net payments and remaining budget. Budget composition, cash movements and unsettled balances are visualized separately. Contract/profitability and calculation explanations expand on demand. Unknown amounts remain unknown. Existing exact financial calculations, approval authority and evidence requirements are preserved. Expense previews use the same amount function as the saved record. Return/refund forms omit irrelevant expense allocations from their submitted payload.

## Verification

The full repository check includes the production build, source/permission scopes, Finance decimal/approval/return/refund cases, KPI lifecycle, saving queues, team assignments and external collaboration. The expanded synthetic browser journey covers task progress, schedule-axis alignment, existing Team reuse, milestone-linked status, original source references, compact documents, expense preview, approved-budget chart, saved filters after reload, mobile navigation/containment and dark-mode rendering. The compact KPI Records browser journey is a separate regression check.

Synthetic source records are compared before and after display/filter operations. Finance fixtures use isolated SQLite only. Live verification must avoid manual business edits, approvals, uploads or queue actions; existing normal background refresh may run when a workspace opens.

## Blocker / next

The original development-task card has not been identified. Do not write development progress onto an unrelated business task. Release proof is recorded in the handoff/cutover and local task artifacts. Production verification and release receipts are added there after deployment.

Older optional KPI-budget/sharing UI fixtures have previously documented drift; they are not represented as passing in this release. No schema migration, new access grant, paid hosting change or source-data reset is required.
