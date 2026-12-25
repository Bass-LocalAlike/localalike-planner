# Migration register

The app creates its tables on first use (`CREATE TABLE IF NOT EXISTS`); there is no migrations folder. Register every new table or column here before its PR merges. Only add things: no drops, no renames.

| Id | Release | Change | Owner | Rollback effect |
|---|---|---|---|---|
| M-2026-12-26-01 | PR 577 | `crm_parties`, `crm_contact_points`, `crm_relations`, `crm_links`, `crm_activities`, `crm_duplicates`, `crm_merges` | CRM | Older Worker ignores them |
| M-2026-12-26-02 | PR 578 | None (flag computed in code) | Program Master | — |
| M-2026-12-26-03 | Performance foundation PR | None (`lib/performance/metrics.ts` is pure) | Marketing analytics | — |
| Reserved | — | Attribution columns on `website_requests` and `website_orders` | Marketing + Booking & Ops | Pending design |
| Reserved | — | Departure cost lines | Finance | Pending business rules |
