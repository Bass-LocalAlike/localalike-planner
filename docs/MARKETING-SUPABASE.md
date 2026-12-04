# Marketing Supabase cutover

The dedicated Local Alike project stores the complete source archive and the active Marketing dataset. Activation requires MARKETING_STORAGE_PROVIDER=supabase plus the private marketing_runtime.datasets live readiness and writes gates. Before activation, the existing source remains live. With this provider selected, database failures fail closed: no fallback write or read to Google Sheets.

## Data and authority

The full bounded native export covers every original worksheet, including backups, unused/partial physical rows, entered/effective/display values, formulas and validation metadata. Compressed chunks and checksums are retained in marketing_private; the application login cannot read or modify that archive. Active records keep their permanent IDs, row positions, headers and values in marketing_runtime. Unidentified or unresolved historical rows are retained without invented identities or remapped parents. Original business documents/media remain linked; a record migration does not copy or delete those files.

The exact deployed business contract was exported through the owner editor and retained under apps-script/marketing-contract. The generated transaction-local adapter never connects to Google or executes Sheet triggers. It keeps field protections, relationships, dropdowns, per-project KPI approval/access settings, ID counters, receipt properties and Operation Log transitions. Application page/account/project permissions remain in their original routes. No browser/anonymous database access is granted.

Writes lock the dataset, validate original expected values and commit rows, property journals, receipts and audit together. Request IDs are bound to authenticated actors and canonical payloads. Exact replay returns the committed result; changed-payload or stale writes fail. Workforce metadata/event references and historical receipts are separate from the immutable Remarks baseline. Their Supabase transaction adapter serializes task journal mutations. D1 remains the account/role and unrelated app-service store; it is no longer the conversation writer after this provider is selected.

## Calculations and reminders

Planner project links, directory/active-project spill lists, task ownership/deadline/parent projections, Operation Log assignee/delay outputs and Team Performance metrics are computed locally. Formula spill blockage no longer controls those relations. KPI measured outputs use the existing website shared calculation engine and its verification/record-target rules; invalid configurations remain explicit instead of becoming zero. Legacy formulas and errors stay in the immutable archive.

Reminder previews/drafts and send history use Supabase. A send requires an explicitly configured verified delivery connection (MARKETING_REMINDER_DELIVERY_URL and secret), a fresh actor-bound draft, unchanged task, actual assigner and an explicit click. Outbox state is durable before delivery; unknown sends cannot be retried automatically. The old deployed Apps Script had neither the reminder handler nor send-mail scope, so no working sender was available to migrate. No email is sent by migration or tests. Connecting an actual sender is separate from moving records; do not report delivery enabled until its identity is configured and verified.

## Validation and release gates

Private artifacts live only under ignored migration-private/marketing/2026-12-05. Native archive capture covered all metadata-bounded chunks. Initial Supabase reconciliation checked every active physical row with exact jsonb equality. Conversation imports verify each head's original Remarks base hash and every referenced event hash. The real-data offline rehearsal checks Studio counts, original source immutability, safe reads and KPI calculated outputs. Synthetic checks cover deadline incidents, missing-baseline initialization, protected fields, stale writes and reminder sender/replay boundaries.

Before activation: freeze the old API and D1 journal writer, repeat the source modified-time/row reconciliation and final journal export, establish current task baselines without creating historical incidents, and record exact release/deployment IDs. After activation: verify canonical authenticated Studio/My Tasks, specialist reads, draft previews and a reversible/no-change save; retain original request receipts. Never revive the old writer or roll back to a build that ignores Supabase without reconciling newer writes first.
