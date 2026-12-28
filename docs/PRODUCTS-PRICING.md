# Products & Pricing: implementation record

The working record for the product, cost, pricing, quotation and project costing system at `/products-pricing`. Update it after every stage. Real supplier rates, prices and customer names never belong in this file, in commits or in pull requests.

## Status (28 December 2026)

| Stage | State | Evidence |
|---|---|---|
| 0 Audit and recovery | Done | Read-only production backup of 14 tables restored exactly in isolation. The three sheets hold no comments |
| 1 Database | Built and tested | `lib/pricing/store.ts`, additive `pp_*` tables only |
| 2 to 13 Library, templates, products, editor, engine, matrix, simulator, quotations, projects, finance terms, approvals | Built, tested and used in a browser | `tests/pricing.cjs`, `tests/pricing-journeys.cjs`, and the browser checks below |
| 14 Reports | Built and tested | Every figure opens its meaning, calculation, inputs and records. Three linked blocks show live figures inside Marketing Direction |
| 15 Interface | Built and checked | Saved views, bulk editing, column choice. Light, dark, 375, 768 and 1,568 pixels wide |
| 16 Data quality | Built and tested | Issues appear and clear when the record is fixed |
| 17 Migration | Done in production, 28 December 2026 | Loaded directly into D1 from the app's own import, after the same file was proven on an empty copy. Every row read back identical: 273 records, 273 first versions, 1,356 ledger rows, 1 import. Nothing was approved. See Reconciliation |
| 18 QA | Tests A to I and L done on invented data | Test J: signed out and Admin checked live, other roles with test accounts only. Test K: other Back Office pages answered and the earlier marketing records are unchanged |
| 19 Production | Released, 28 December 2026 | PR #715. Every tab was opened with live data as an Admin, and an unsaved cost change recalculated all group sizes. Read back afterwards: all rows identical |

## Decisions

- One place for costs, prices, quotations and project costing. Suppliers stay in Suppliers & Communities, customers in CRM, projects in Studio and actual spending in the Project's own expense records. Nothing is copied into a second ledger.
- All records share `pp_records`, with a full copy of every version in `pp_versions`. A stale save is refused by the version key.
- Issued quotations, confirmed estimates and approved budgets are written to `pp_snapshots`, which the database refuses to change or delete.
- A change to a rate inside a product, project or quotation stays there. The library changes only through a proposed rate that someone else approves.
- Admins have every pricing page. Every other role gets one only when it is granted by name in People & Access.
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

## Tour programs

- Everything about a program's prices is edited in the program popup (`/programs?at=…`, Pricing). **Selling prices** holds services, group sizes, contract dates, partner net, markup and retail. **Costs and calculation** holds the same cost editor, pricing rules, group sizes, price publishing and approval as Products & Pricing (`PricingProvider embedded`), on the same records.
- Each service may point to one costing: `variants[i].pricingId` in the `tour_programs` record. There is no new table. A person confirms the link. Suggestions compare partner net with DMC prices; a similar name alone never suggests one. `retail()` leaves the id out, so the website and partners never receive it.
- The DMC price can fill partner net and the FIT price can fill retail, each with its own button. Only a price list in use (approved or from the sheet) can be used. New costs must be published and approved first. A range such as 4-6 uses the highest price of the sizes inside it, and none when a size has no price.
- Filling changes the draft only. The website changes on **Save program**, by an Admin or the Owner, with the program's revision check.
- FIT is DMC + 10% and the program default is partner net + 20%, so using FIT usually lowers retail. The popup shows the average change before it is applied.
- Services and group sizes: `lib/programs/services.ts` checks them in the popup and again on the server. Saved services keep their order, because the website and pay links refer to a service by its place. Agreed partner prices (`partner_prices`, `program_partner_net`) follow a renamed service or size in the same batch; those of a removed one are written to `partner_log` and deleted. They also follow a new web address.

## Tests

`node tests/pricing.cjs` (23 checks) and `node tests/pricing-journeys.cjs` (10 checks) run in `npm run check`. With 1,196 synthetic records, one full price table takes about 4 ms and every data check about 0.7 seconds.

### Browser checks (28 December 2026, Chrome, invented data)

| Check | Result |
|---|---|
| Change travellers in a quotation | Price, profit, margin and the customer copy change at once |
| Close with a change | Asks first. Discard puts the saved value back |
| Save, then reload | The saved value is there |
| Two people save the same quotation | The second save is refused and what they typed stays |
| Connection lost while saving | A message, nothing lost, and the next save works |
| Leave the cost editor without saving | The change is offered again on return |
| Change a rate in a variant | Before and after for all 11 group sizes, then two price lists wait for approval. The old prices stay in use |
| Approve a new library rate | Leaves the waiting list |
| Change one detail on two costs | Both saved |
| Compare two options and save | Listed in the Simulator |

Not checked: Safari, Firefox, a real phone and a screen reader.

Saved views are kept on each device.

- `node tests/program-services.cjs`: services, group sizes, partner prices that follow, and the costing link. `/preview/program` in `scripts/preview-app.cjs` shows the popup with invented data.

## Remaining work

1. A first real quotation, approval, booking and actual spending. These were tested with invented data only.
2. A look at the live screens by someone who is not an Admin, and real rates in the Cost Library.
3. 16 source rows need a decision from the team.
4. Finance has to confirm which margin the company reports: before or after withholding tax.

## Recovery

The tables are additive, so returning to the earlier Worker version removes the page and leaves every other part as it was. The records stay in D1. Take a fresh copy of the affected tables before the production import. A single record can be put back to any earlier version from its History.
