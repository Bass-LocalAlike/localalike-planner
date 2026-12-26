# Program performance release

One read-only report across Marketing Overview, Sales journey and targets, Operations trips and Finance payments. Authority comes from website_requests, website_orders and trip_types. Reports group by program slug and travel date, never inferred travel type. Unknown types remain separate. Uncancelled paid orders count once. Review payments are separate. Amounts are only returned with Finance invoice access. Campaigns use the booking-page touch captured separately for each order or request. Verified spend excludes cancellations and reviews in CRM as well.

The additive performance_program_day table stores daily Bangkok aggregates by public slug. Creation is idempotent on first use. Explicit opt-in on trip details only. First hide ends the measured view. Idle time caps at 30 seconds per interaction and reported duration caps at one hour. Views are not unique visitors. No identity or form fields in the aggregate. Existing website anti-abuse limits apply. Reverting the Worker leaves aggregates intact.

Open work includes cross-visit attribution, linking visits to checkouts, historical retention cohorts, confirmed trip classification, cost recognition and reconciliation. Do not report verified payments as revenue. See tests/performance-fixtures.mjs and tests/crm-d1.cjs for regression coverage.
