# Finance: integration

Owner: Finance assignment.

## Authoritative today

- **Verified payment:** the Stripe webhook outcome on `website_orders` (paid, or review for a mismatch). Nothing else marks money received.
- **Invoices & Payments page:** `PaymentsBoard`, read-only, at `/api/finance/payments` (`finance.invoices`). It shows payments received, payments awaiting, and paid bookings with no Project.
- **Bank Transfers:** Stripe balance and payouts (`lib/website/stripe-money.ts`), logged in `website_bank_transfers`.
- **Project finance ledger:** `PROJECT-FINANCE-V1` in `company_records` (`lib/projects/finance-model.ts`).
  - It holds expenses, advances, advance returns, supplier refunds, tax remittance, credit notes and revenue links.
  - Actual profit stays empty until costs are complete.
  - Approving payments needs Owner or Admin.
- **Expenses & Reimbursements:** `company_records` module `expenses`. Submitting one needs a receipt URL.
- **Permissions:** `finance.budgets`, `finance.expenses`, `finance.invoices`. There is no finance role preset.

## Rules kept

- No second ledger.
- Withholding and VAT are recorded as amounts only. Rates, document numbering and approval limits are **not invented**; they wait for Finance or accountant confirmation.
- No refunds or bank transfers are started by code under test.

## Gaps (not built)

- Invoice, receipt and tax-invoice documents with numbering. Disabled until the rules are confirmed.
- A customer refund record.
- Deposit and balance schedules.
- A handover-eligibility service for Booking.
- Per-departure and per-program profitability.
- The duplicate older model `financial-summary.ts`.

## Shared Booking, Operations and Financial Performance (brief of 26 Dec 2026)

Not built. What it needs first:
- one Finance calculation service: verified payments from `website_orders` (paid via the signed webhook) and costs from `PROJECT-FINANCE-V1`;
- a cost line per departure (fixed, per participant, per booking) linked to the existing ledger;
- documented allocation, tax and recognition rules, which must come from the business, not be invented.

Until then, the Performance tab must show "Not available" for revenue recognition, net profit and break-even. Never derive these from unpaid booking value.
