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

## Live cutover

The production provider is now Supabase, with both readiness and save gates enabled. The former Apps Script Version 40 endpoint is archived and old D1 journal writes are fenced. Canonical authenticated Studio reads and project KPI figures have been verified against the migrated runtime. The immutable archive includes all original worksheets and separate original conversation exports. Email delivery remains intentionally unavailable until a verified sender is connected; preview/draft storage does not require a Sheet. Derived Team Performance and source-guide tables have explicit read-only database projections. Reminder preparation reads its context inside one database transaction, avoiding nested pool checkouts while holding a write lock.

## UGC dependency completed

The separate UGC workbook is included in the same Local Alike dataset under UGC-prefixed table names. Its complete native archive, settings, counters, reporting token hashes/links, eligibility assessments, approvals, deliverables and Activity Log request journals are retained. All 118 physical rows across seven tables matched the import exactly; final 14 bounded source chunks were byte-equivalent after endpoint retirement. Fourteen captured calculated outputs matched the database calculator. Future scoring uses the original writer's active/effective Settings and Guidelines rules.

The exact owner-editor source matched the existing reviewed UGC 4.0 files by SHA-256. The generated UGC contract runs only against transaction-local database tables. Authenticated staff, approval/finance redaction, expected-version checks, token expiry/revocation and original request journals remain enforced. Public routes accept only the two creator-report actions. Relationship tickets use a purpose-separated server signing key derived from the existing managed AUTH_SECRET, never persisted or returned; old spreadsheet API keys are neither copied nor required. Both reciprocal relationship writes now commit in one database transaction. Fresh tickets with the original request ID replay the same intent despite changing expiry/signature.

The UGC Version 4 web-app deployment was archived through its owner interface. Both original workbooks remain backups; no original cells or media were deleted. Existing document/media and evidence-object storage remain linked at their original locations. Database migration does not mean copying binary files into database rows. The Supabase provider has no UGC Google Sheets fallback.

The owner-only, fixed-input verification endpoint exercises actual application-login Marketing and UGC writes, exact replay and conflict checks inside a transaction that is always rolled back, then confirms original records and absence of probe receipts. It does not create business records or send messages.

### Transaction-pool concurrency

Live concurrent reads exposed the postgres.js/Supavisor protocol-pipelining hang documented in upstream issue https://github.com/porsager/postgres/issues/970. Marketing (including journals), assignments and Sales clients now queue complete transactions and standalone reads per process, retaining the permit through commit/rollback. Builders remain synchronous and writes are never automatically retried. This prevents oversubscribing the small connection pools without changing the managed connection, access rules or record storage. A synthetic concurrency regression exercises FIFO, rollback release and completion beyond pool size. Do not replace this with max_pipeline: 0 alone on postgres.js 3.4.7: its transaction reservation callback is behind that pipeline gate.
