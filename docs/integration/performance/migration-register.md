# Migration register

The app creates its tables on first use (`CREATE TABLE IF NOT EXISTS`); there is no migrations folder. Register every new table or column here before its PR merges. Only add things: no drops, no renames.

| Id | Release | Change | Owner | Rollback effect |
|---|---|---|---|---|
| M-2026-12-26-01 | PR 577 | `crm_parties`, `crm_contact_points`, `crm_relations`, `crm_links`, `crm_activities`, `crm_duplicates`, `crm_merges` | CRM | Older Worker ignores them |
| M-2026-12-26-02 | PR 578 | None (flag computed in code) | Program Master | — |
| M-2026-12-26-03 | Performance foundation PR | None (`lib/performance/metrics.ts` is pure) | Marketing analytics | — |
| M-2026-12-26-04 | Attribution PR | `ALTER TABLE website_orders ADD COLUMN attribution TEXT NOT NULL DEFAULT ''`; the same on `website_requests`. Added on first use by `ensureAttributionColumn`, once, safe under concurrent workers | Marketing + Booking & Ops | Older Worker never names the column, so it keeps working; rows it writes get `""`. Rollback is the version only; the column stays (SQLite drops columns only by rebuilding the table, which is not worth it for an empty-by-default text column) |
| Reserved | — | Departure cost lines | Finance | Pending business rules |
