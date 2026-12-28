# Products & Pricing: implementation record

The working record for the product, cost, pricing, quotation and project costing system at `/products-pricing`. Update it after every stage. Real supplier rates, prices and customer names never belong in this file, in commits or in pull requests.

## Status (28 December 2026)

| Stage | State | Evidence |
|---|---|---|
| 0 Audit and recovery | Done, one check open | Read-only production backup of 14 tables restored exactly in isolation. Comments in the FIT and DMC sheets are not checked yet |
| 1 Database | Built and tested | `lib/pricing/store.ts`, additive `pp_*` tables only |
| 2 to 13 Library, templates, products, editor, engine, matrix, simulator, quotations, projects, finance terms, approvals | Built, engine and server tested | `tests/pricing.cjs`, `tests/pricing-journeys.cjs`. **Not yet checked in a browser** |
| 14 Reports | Built, calculations tested | Linked blocks inside Marketing Direction are still to do |
| 15 Interface | Built | **Not yet checked in a browser** |
| 16 Data quality | Built and tested | Issues appear and clear when the record is fixed |
| 17 Migration | Rehearsed twice in isolation | See Reconciliation. **Not run in production** |
| 18 QA | Automated part done for Tests A to H and L | Browser part, Test J by role in the live app and Test K are still to do |
| 19 Production | Not started | |

## Decisions

- One place for costs, prices, quotations and project costing. Suppliers stay in Suppliers & Communities, customers in CRM, projects in Studio and actual spending in the Project's own expense records. Nothing is copied into a second ledger.
- All records share `pp_records`, with a full copy of every version in `pp_versions`. A stale save is refused by the version key.
- Issued quotations, confirmed estimates and approved budgets are written to `pp_snapshots`, which the database refuses to change or delete.
- A change to a rate inside a product, project or quotation stays there. The library changes only through a proposed rate that someone else approves.
- Access is owner-only until granted by name in People & Access. No role gets it automatically, Admin included. Someone who can manage roles can still grant it.
- The import never approves anything. Prices from the sheets are marked "From the sheet".

## Tables

`pp_records`, `pp_versions`, `pp_snapshots`, `pp_ledger` (where each source row went), `pp_imports`, `pp_receipts` (stops a repeated request from saving twice). They are created on first use. No existing table is changed.

## Where a cost comes from

Cost Library, then template, product, variant, and finally the quotation or project. The closest one wins and the editor shows each step. A line keeps the library cost it came from, the original rate, the reason, who changed it and when.

| When a library rate changes | What happens |
|---|---|
| Products and variants | Use the new rate from its start date, unless kept at the old one |
| Published prices | Stay. Data quality lists them for review and new prices need approval |
| Draft quotations | Show that a newer rate exists. Changed only when chosen |
| Issued or accepted quotations, bookings, closed projects | Never change |
| Budgets | Change only through a new budget version |

## Calculations

- Price before VAT = cost per person × (1 + markup). Base (DMC) price = that plus VAT, rounded up to the next 50. FIT price = base × 1.10. All four numbers are settings.
- Net sales = customer total ÷ (1 + VAT). Gross profit = net sales − cost − commission. Gross margin = gross profit ÷ net sales. Markup = profit ÷ cost.
- Withholding tax is shown as a tax credit, apart from profit. The original project sheet took it off profit, so both views are shown side by side. Finance has to confirm which one the company reports.
- An unknown cost stays unknown and gives no price. It is never counted as zero.
- A range uses its most expensive group size unless another basis is chosen, and shows each size inside it.

## Sources and reconciliation

Three Google Sheets: FIT prices, DMC prices and one project costing. They are read as Excel copies and never edited.

| Item | Result of the rehearsal |
|---|---|
| Products, variants, price lists, projects | 34, 73, 137, 1 |
| Prices recalculated here | 1,892 the same, 0 different |
| Source rows recorded | 1,356: 1,256 matched, 84 kept as notes, 16 need a decision |
| Issues to review | 28: 8 high, 13 medium, 7 low |
| Second run | Identical, nothing added twice |

Known problems in the sheets are imported as issues, not corrected: broken margin rows, two options marked for checking with the guide, one province conflict, possible duplicate products and broken references in the project sheet. Most tours have one bundled cost with no breakdown, and none was invented.

## Tests

`node tests/pricing.cjs` (23 checks) and `node tests/pricing-journeys.cjs` (10 checks) run in `npm run check`. With 1,196 synthetic records, one full price table takes about 4 ms and every data check about 0.7 seconds.

## Remaining work

1. Check every screen in a browser: light, dark, tablet and phone.
2. Check comments in the FIT and DMC sheets.
3. Full `npm run check` and `npm run check:cloudflare`, pull request, release.
4. Import in production from Settings, Import: check, run, compare, run again.
5. Live verification, then `docs/migration/CUTOVER.md` and `docs/DEVELOPER-HANDOFF.md`.
6. Linked commercial blocks in Marketing Direction, after its own release.

## Recovery

The tables are additive, so returning to the earlier Worker version removes the page and leaves every other part as it was. The records stay in D1. Take a fresh copy of the affected tables before the production import. A single record can be put back to any earlier version from its History.
