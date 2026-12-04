# Free-plan operating plan

Measured 4 December 2026: Sales Supabase about 63 MB; application D1 about 2 MB. Core marketing Planner, Tracker and Project payloads total about 1.4 MB across 631 source rows. This is not an inventory of all Sheet tabs or attachments. Retained Sales source archives remain intact. No bulk cutover is authorised by these measurements alone.

Use a 300 MB planning budget per database, with review at 80% of that budget. This is an internal budget, not a provider quota. Run `node scripts/capacity/check.mjs` from the repository to read current application storage. It does not change data or schedule anything. Check Supabase database size separately using its dashboard or a read-only `SELECT pg_database_size(current_database())`; do not expose database credentials in the browser. Provider daily usage, bandwidth and concurrent demand must be checked separately before each rollout.

Current provider references (recheck before decisions):
- https://supabase.com/pricing
- https://supabase.com/docs/guides/platform/database-size
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/d1/platform/limits/

## Migration gates

1. Inventory remaining tables, row sizes, formulas, relationships, permissions and files. Preserve original IDs and an immutable export. Keep media in existing file storage; database records hold authorised references.
2. Create distinct contracts for marketing projects and company/project-team projects. Share calendar/list components, not an indiscriminate merged business schema. Personal and department views filter the same authorised records.
3. Import into isolated staging. Reconcile every ID, count, formula result and relationship. Include sales-to-itinerary-to-tour handoffs and original assignment/represented identity lineage.
4. Test read-only views and existing permissions, then enable writes for one record type with durable retry receipts. Make its authoritative source explicit; avoid competing Sheet and database writers.
5. Verify saves, reloads, concurrency, replay and rollback before expanding. Retain Sheet archives and existing journal overlays. Do not delete archives or enable paid plans automatically.

## Conversation storage

New receipts use `delta-v2`: metadata set/removed keys plus event references encoded as a retained prefix and replacement tail. First revision is based on an empty state; subsequent revisions apply to their immediately preceding revision. Existing receipt snapshots remain unchanged and replayable. Heads retain the current complete state. Events remain immutable. Thus ordinary appended messages add one event reference per receipt instead of copying every preceding reference. Edits/reorders may store a larger replacement tail. Metadata that actually changes is still retained for audit. No storage system is unlimited; monitor both database size and write usage.
