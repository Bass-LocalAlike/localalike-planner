# CRM integration contract

Status: Priority 0 in build (branch `feat/crm-foundation`). Owner of this document and of `lib/crm/*`, `app/crm/*`, `app/api/crm/*`: the CRM assignment. Read with [CRM build plan](migration/CRM-PRIVATE-ORG-FINANCE-PLAN.md).

## Principle

The CRM **owns relationships, not transactions**. One customer record (a *party*) points at the records other services already own; it never copies a booking, payment, quote, survey or product order. Each service keeps writing its own tables exactly as before. The CRM reads them and links them to a party.

## Entity ownership

| Data | Owner (writes) | CRM role |
|---|---|---|
| Party (person or organisation), contact points, organisation relations, classifications, tags, preferences, relationship owner | **CRM** (`crm_*` tables) | Authoritative |
| CRM activities (manual notes, calls, meetings), duplicate review, merges | **CRM** | Authoritative |
| Website requests, interest, private/corporate quotes | Website / Sales journey (`website_requests`, `lib/website/requests.ts`) | Linked by `website_request` id |
| Website bookings and payment state | Booking engine + Stripe webhook (`website_orders`) | Linked by `website_order` id; read-only |
| Website sign-in and device profiles | Website identity (`website_accounts`, `website_profiles`) | Linked by Google `sub` / profile id |
| Itineraries | Itinerary (`itineraries`) | Read by booking id |
| Products, Toppings, stock | Commerce (`commerce_*`) | Linked by commerce order id (Priority 1) |
| Surveys, reviews, survey cases | Surveys (`survey_*`) | Read by `order:<id>` participant (Priority 2) |
| Points, referrals, affiliates | Promotions (`promo_*`, keyed by Google `sub`) | Read via the account link (Priority 3) |
| Tasks, follow-ups, approvals | Shared work services (`assignment_*`, `work_*`, `task_approvals`) | Linked by reference key `crm:<party id>` |
| Links & QR clicks, UTM | Links (`tracked_link*`) | Aggregate only (Priority 2) |
| Project finance, expenses | Projects (`company_records` project-finance) | Read for margin (later phase) |
| Suppliers & communities | Company `partners` module | Linkable party role `supplier` (later) |

The old Supabase Sales store is retired and empty. The CRM never reads or writes `sales_runtime` / `sales_private`.

## Shared identifiers

- Person: `CUS-` + 10 base32 characters. Organisation: `ORG-` + 10 base32 characters. Permanent: a merged record keeps its id with `merged_into` pointing at the survivor, so old links resolve.
- Links: `(entity, entity_id, role)` in `crm_links`. Entities: `website_account` (Google sub), `website_profile`, `website_request`, `website_order`, `commerce_order`. Roles: `account`, `device`, `requester`, `purchaser`.
- Work reference for tasks and follow-ups: `crm:<party id>`.

## Identity rules

1. A Google `sub` already linked → that party.
2. Else an exact normalised email (lowercase) or phone (+66 form) on a party **whose name is compatible** (same normalised name, one side blank, or same first name) → that party.
3. Same email or phone with a different name (family, colleague, assistant) → a **new** party plus a duplicate suggestion. Never merged automatically.
4. Otherwise → a new party.
5. Merging is a staff decision in the duplicate review, shows the differences first, is recorded in `crm_merges` with a snapshot and can be undone.

A booking keeps its own name, email and phone as typed; the party holds the live contact details.

## How the CRM learns about new records

No booking, checkout, payment or sign-in code is changed. The CRM **syncs on read**: when a CRM page or API is used, it links any website account, profile, request or order not yet in `crm_links` (idempotent, primary-key protected, at most every 20 seconds per Worker instance). Website enquiries therefore appear the first time anyone opens the CRM after they arrive.

## API contract

`/api/crm` (same-origin POST, JSON):
- `GET ?view=customers|organizations|duplicates&q=&page=` — paged list.
- `GET ?party=<id>` — Customer 360: party, contact points, relations, linked requests, bookings, itineraries, activity timeline, summary. Money fields only with `website.bookings` or `finance.invoices` view.
- `POST` actions: `update`, `contact.add`, `contact.remove`, `relation.add`, `relation.end`, `organization.create`, `link.move`, `activity.add`, `duplicate.dismiss`, `merge`, `merge.undo`.

## Permissions

New page key `sales.crm` (none / read / edit):
- Admin: edit. Sales head and Sales staff: edit. Marketing head and Project head: read. Others: none until granted in People & access.
- Money (spend, amounts, payment state): also needs `website.bookings` or `finance.invoices` view.
- Merging records: `sales.crm` edit and role admin or sales head.
- Customers on the website see only their own records (unchanged My trips rules); no CRM data is exposed to the website in Priority 0.

## Events (activity timeline)

Derived from owner records at read time, deduplicated by source key, never copied: request submitted, quote published, request confirmed, booking created, payment verified, trip date reached. Manual activities (call, meeting, message summary, LINE summary, note) are stored in `crm_activities` with author, outcome, next action and visibility.

## Affected files (Priority 0)

New: `lib/crm/*`, `app/api/crm/route.ts`, `app/crm/*`, `tests/crm-*.cjs`. Changed: `lib/page-permissions.ts` (new key), `app/navigation/*` (Customers & Contacts renders the CRM), `app/page.tsx` (render branch), `app/people/page-visible.ts`.

## Restrictions kept

No homepage change, no emails, LINE or SMS, no automatic merges, no test data in production, no Supabase Sales, no Vercel or DNS changes.

## Customer Performance (brief of 26 Dec 2026): not built

What already exists for it, live from PR 577:
- one customer record (`CUS-`/`ORG-`) with contact points and relations;
- a duplicate review, and merges that can be undone;
- a timeline built from requests and orders;
- money shown only to `website.bookings` or `finance.invoices` viewers.

Still needed before a Performance tab:
- Finance-approved revenue per customer: verified payments only, never unpaid value;
- attribution from Marketing;
- survey results;
- the agreed definitions of first-time, returning, retention and cohorts.

Until then, the Customer 360 money tab shows paid totals only, and no lifetime value or prediction is shown.
