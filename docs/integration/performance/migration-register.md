# Migration register

The app creates its tables on first use (`CREATE TABLE IF NOT EXISTS`); there is no migrations folder. Register every new table or column here before its PR merges. Only add things: no drops, no renames.

| Id | Release | Change | Owner | Rollback effect |
|---|---|---|---|---|
| M-2026-12-26-01 | PR 577 | `crm_parties`, `crm_contact_points`, `crm_relations`, `crm_links`, `crm_activities`, `crm_duplicates`, `crm_merges` | CRM | Older Worker ignores them |
| M-2026-12-26-02 | PR 578 | None (flag computed in code) | Program Master | — |
| M-2026-12-26-03 | Performance foundation PR | None (`lib/performance/metrics.ts` is pure) | Marketing analytics | — |
| M-2026-12-26-04 | Attribution PR | `ALTER TABLE website_orders ADD COLUMN attribution TEXT NOT NULL DEFAULT ''`; the same on `website_requests`. Added on first use by `ensureAttributionColumn`, once, safe under concurrent workers | Marketing + Booking & Ops | Older Worker never names the column, so it keeps working; rows it writes get `""`. Rollback is the version only; the column stays (SQLite drops columns only by rebuilding the table, which is not worth it for an empty-by-default text column) |
| M-2026-12-26-05 | Approved money rules PR | `booking_refunds(refund_id PRIMARY KEY, order_id, amount, currency, status, created, checked_at, checked_by)` plus an index on `order_id`. Made on first use by `refundTable` | Finance + CRM | Older Worker never reads it. Rows hold Stripe's refund state, upserted by refund id; no money moves |
| M-2026-12-26-06 | Approved money rules PR | `departure_cost_marks(project_id, expense_id, behaviour, people, marked_by, marked_at)` and `departure_breakeven(project_id PRIMARY KEY, price, fingerprint, confirmed_by, confirmed_at)`. Made on first use by `breakEvenTables` | Finance | Older Worker never reads them; break-even stays empty with its reason |
| M-2026-12-26-07 | Program link PR | `program_trip_links(program_slug, trip_slug PRIMARY KEY, linked_by, linked_at)` plus an index on `program_slug`. Made on first use by `linkTable` and by `moveStatements` (renames update both columns) | Program Master + Sales | Older Worker never reads it; programs show only their own key |
