# Marketing attribution: integration

Owner: Marketing assignment.

## Existing services (unchanged)

- Studio: calendar, creative, Meta publishing, receipts.
- Marketing Direction.
- Ideas.
- Links & QR: `tracked_link*`, served by `app/go/[slug]`.
- Surveys: `survey_*`.
- KPI budget: `lib/kpi/budget.ts`.

## Known gap

UTM and tracking-link references stop at the website visit. They are **not** stored on `website_requests` or `website_orders`, so no booking can be attributed to a campaign yet.

Planned additive fix:
1. Carry the tracked-link slug and UTM through checkout, storing them as new nullable columns on the request and order.
2. Read attribution from verified orders only.
3. Report three separately labelled models: first-touch, last non-direct and assisted. Never sum them together.

## Rules kept

- Nothing published, scheduled or changed in Studio.
- No Meta calls added.
- No ads or budgets touched.
- No tracking script added to the homepage.
- Public reviews need Bass's approval.
