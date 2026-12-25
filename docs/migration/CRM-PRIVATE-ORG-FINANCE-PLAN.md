# Build plan: shared customers, organisations and trip finance

Status: plan, not built. Written 26 Dec 2026. Each phase below ships as its own PR, passes `npm run check`, is staged at 0% and goes live only on the owner's OK.

## Goal

1. **One record per customer, organisation, supplier or partner**, reused in every booking, quote, invoice and project. Contact details (emails, phones, LINE, addresses) live once, on that record, so a future CRM works from the same data with no copying.
2. **Organisations as customers** (company, school or university, NGO or government, travel agency) in the Private flow: billing details, a contact person, payment terms and tax.
3. **Money on each booking**: planned cost and margin at quote time, deposits and balances, refunds, fees and withholding tax, actual costs after the trip, and a closed final margin.

## What exists today (checked in code and D1, 26 Dec 2026)

**People and contact details are scattered and copied, never shared:**
- `website_profiles` (one per browser device: name, email, phone) and `website_accounts` (Google sign-in, keyed by Google id). Signing in merges a device into the account.
- Every `website_requests` and `website_orders` row carries its own copy of name, email and phone. Organisation details are free text in the request note; the corporate form has no organisation field.
- `website_travellers` keeps traveller details per paid order as JSON, with no link across orders.
- Suppliers and partners: Company › Suppliers & Communities (`company_records`, module `partners`: organisation, contact email, phone). Project expenses name the supplier as free text only.
- Marketing "Leads" (Supabase `marketing_runtime`, sheet-style): contact name, organisation, email, phone, estimated value.
- Affiliates (`promo_affiliates`), chats, surveys and Commerce orders each hold their own contact fields.
- Nowhere stores a LINE id, tax ID or address. Bookings are matched by email in one place only (claiming a booking).
- Staff (`members`, `people_profiles`) are a separate, internal directory and stay out of this plan.

**Money:**
- A website order is always one full Stripe charge. There is no deposit, balance, refund or fee on the order; the Stripe webhook ignores refunds. Staff cannot change an order's amount or payment state, by design.
- A Private quote is one total on the request (`website_requests.amount`) plus a PDF. Accepting a request creates a Project and a `project_proposals` row whose `quote_amount` and `accepted_at` columns are never used.
- **A project finance ledger already exists in D1** (`lib/projects/finance-model.ts`, stored in `company_records`): expenses with unit price, quantity, VAT, withholding, supplier, due date and Planned/Incurred, plus payments, credit notes, revenue allocation from paid website orders, and estimated and actual profit. **The cost side reuses this; no second cost system is built.**
- Finance › Invoices & Payments only reads orders and published quotes.
- KPI budgets (Marketing) are tied to KPI records and are not used here.

## Design

### 1. Shared parties (new, D1)

A *party* is anyone Local Alike deals with: a person or an organisation. Roles say how we deal with them, so one record can be a customer this year and a supplier next year.

| Table | Holds |
|---|---|
| `crm_parties` | id (permanent, `PTY-…`), kind (person / organisation), organisation type (company, school, NGO or government, agency, community, other), display name, legal name, tax ID and branch (organisations), default payment terms, status, `merged_into` (set when two records are merged; the old id keeps working), created and updated |
| `crm_contact_points` | party, channel (email, phone, LINE, address, website), value as typed, normalised value (lowercase email, phone in +66 form), label (work, billing, personal), primary flag, verified flag, marketing consent with date and source, where it came from |
| `crm_relations` | person ↔ organisation, with role (employee, booker, payer, billing contact, teacher, coordinator), from and to dates |
| `crm_roles` | party, role (customer, lead, supplier, partner, agency, affiliate), since |
| `crm_links` | party ↔ an existing record: website profile, Google account, request, order, Company partner record, Marketing lead, affiliate. Existing tables keep their data; the link says which party it belongs to |

Rules:
- **No silent merging.** Exact matches on normalised email, phone or tax ID + branch are *suggested*; staff confirm a merge. A merge sets `merged_into`, moves contact points and links, and never deletes ids.
- **Bookings keep their own copy** of name, email and phone as they were at booking time (a receipt must not change later). The party is the live record.
- Requests and orders get two new nullable columns: `party` (the person) and `org_party` (the organisation, if any). Old rows without them keep working.
- Privacy (Thailand PDPA): consent is per contact point; "forget my details" in My trips also clears that person's contact points and keeps the booking copy only as law requires. Tax ID and billing details are visible to Finance and managers only.

### 2. Organisations in the Private flow

- The website's corporate form gains: organisation name, type, the contact's role, and optional tax ID, branch and billing address. Submitting it finds or proposes the organisation party and links the request.
- Sales can attach, change or create the organisation on a request or booking from the booking popup.
- An organisation page shows contacts, requests, bookings, amounts paid and owed, and documents.
- Agencies: net rate or commission recorded as a project expense; option to send the quote without Local Alike branding.

### 3. Quote costing (Private and organisations)

- The quote builder adds cost lines as **planned expenses on the trip's Project** (the existing ledger), each linked to a supplier party where known.
- Markup on top gives the price. The quote stores total, planned cost and planned margin; `project_proposals.quote_amount` and `accepted_at` are finally filled.
- The quote document is addressed to the organisation (legal name, tax ID, branch, billing address), shows payment terms and an optional purchase-order number.
- Sales sees price and margin percentage; cost lines are visible to Finance, managers and the trip's Project team.

### 4. Payment plan and payment entries

- **Payment plan** per booking (`booking_instalments`): deposit and balance (or one full payment), each with amount and due date, from the organisation's default terms or the quote.
- **Payment entries** (`booking_money`), never edited, only added: payment (card or bank transfer), refund, Stripe fee, withholding tax deducted (with certificate number), write-off. A correction is a new entry.
- Card payments: each instalment is paid through its own Stripe checkout, so the existing rule (an order is one full charge that staff cannot change) still holds. Bank transfers are recorded by Finance with proof attached.
- Refunds and Stripe fees are read from Stripe (already readable) and recorded as entries; refunds themselves stay a manual Finance action in Stripe with approval.
- Finance › Invoices & Payments gains: amounts owed per organisation, due and overdue instalments, withholding certificates to collect. My trips shows the customer their schedule, what is paid and what is due.

### 5. Close and margin

- After the trip, supplier bills turn planned expenses into actual ones (existing ledger).
- Finance closes the booking: final margin locked; later changes need a credit note or a new entry.
- Sales Performance shows revenue, profit and margin per flow, per organisation type and per salesperson, and a forecast weighted by stage.

## Phases

| Phase | Delivers | Touches payments? |
|---|---|---|
| 1. Shared parties | Party, contact point, relation, role and link tables; backfill from website profiles, accounts, requests, orders and Company partners as proposals; a Customers & organisations page with merge review. Read and link only | No |
| 2. Organisations on requests | Corporate form fields, organisation on requests and bookings, organisation page, My trips shows the organisation | No |
| 3. Quote costing | Planned costs on the Project from the quote builder, markup, margin, quote addressed to the organisation | No |
| 4. Payment plan and entries | Deposits and balances, bank transfer recording, withholding, refunds and fees recorded, receivables on the Finance page, schedule in My trips | **Yes**, staged in Stripe test mode first; a real small payment checked before going live |
| 5. Close and margin | Actual costs, close and lock, profit and margin in Sales Performance | No |
| 6. CRM, later | Marketing Leads linked to parties, activity timeline, LINE as a contact channel, consent management, duplicate clean-up tools | No |

Phases 1 and 2 can be built while the decisions below are open. Phase 4 needs them.

Engineering notes:
- D1 tables are created on first use (`CREATE TABLE IF NOT EXISTS`, as the rest of the website code does). Changes are additive only: new tables and nullable columns. Rolling a release back leaves them unused.
- Tests use the in-memory D1 shim (`tests/itineraries-d1.cjs` style). No test data in production, no emails, no change to the Stripe mode.
- Every phase updates `DEVELOPER-HANDOFF.md` and `CUTOVER.md` with the release and rollback version.

## Decisions for the owner

1. **Payment terms:** one default (for example 30% deposit, balance 14 days before travel), or set per organisation?
2. **Tax invoices:** produced by the Planner, or issued by the accountant with the Planner only recording their numbers?
3. **Credit terms:** may an organisation travel before paying in full, or must every booking be paid before travel?
4. **Instalments by card:** allowed for organisations, or bank transfer only?
5. **Merging customers:** who may confirm a merge (Sales lead, any Sales staff, managers only)?
6. **Marketing Leads:** move into the shared parties in Phase 6, or keep them in Marketing and only link?
