# Shared commerce: Local Aroi and Local Alot

One product, stock, pricing and order system serves both brands. A brand is configuration
(`BRANDS` in `lib/commerce/model.ts`: categories, product fields, batch tracking, public filters),
so a future brand is one more entry, not new pages.

## Where things are

| Part | Code |
|---|---|
| Model, validation, pricing, public view | `lib/commerce/model.ts` |
| Storage (D1), stock moves, orders, payments, marketplace sales | `lib/commerce/store.ts` |
| Overview figures and attention items | `lib/commerce/overview.ts` |
| Access mapping | `lib/commerce/access.ts` |
| API | `app/api/commerce/route.ts` |
| Back Office screens | `app/commerce/*` (one workspace for every page below) |
| Storefront (website preview only) | `lib/commerce/storefront.ts`, `lib/commerce/shop-data.ts`, branch in `lib/website/render.ts` |
| Tests | `tests/commerce.cjs` (engine), `tests/commerce-shop.mjs` (storefront) |
| Local preview data | `scripts/preview-fixtures/commerce.cjs` (invented records, real engine on in-memory SQLite) |

Back Office pages: Sales → Products & commerce (overview), Local Aroi products, Local Alot products
(same workspace, brand scope fixed), Inventory, Product orders, Promotions & bundles; Operations →
Product preparation. Suppliers and producers stay in the existing Operations → Suppliers & Communities.

## Tables (additive, created once by `oncePerDatabase('commerce-schema-v1')`)

`commerce_products`, `commerce_skus` (SKU uniqueness), `commerce_costs` (Finance only),
`commerce_stock` (variant × location × batch, CHECK `reserved <= on_hand` and nothing negative),
`commerce_moves` (audit: who, when, quantity, before/after, reason, location, reference),
`commerce_receipts` (idempotent writes), `commerce_orders` (UNIQUE marketplace platform + reference),
`commerce_reservations`, `commerce_links` and `commerce_link_audit` (references to Tools links only).
No existing table is changed. Rollback: stop using the pages; the tables can stay empty.

## Reliability rules (tested)

- Overselling is impossible: a reservation that would take stock below zero aborts the whole D1 batch.
- Prices and availability are recalculated on the server for every order; the browser is never trusted.
- Payment deducts stock exactly once: only a reservation still marked reserved is committed, so repeated
  or late callbacks do nothing. A mismatched amount or a lapsed hold goes to "Needs check", not to paid.
- Food batches leave first-expiring first (FEFO); expired batches are never sellable.
- A marketplace order can be recorded once; recording it never touches stock held for other orders.
- Refunds need a provider reference and never return stock automatically (returns are inspected first).
- Tour add-on price: the lowest single eligible price applies; discounts never stack; removing the trip
  restores the regular price; per-traveller and per-booking limits are enforced on the server.

## Access (existing page keys only; nobody gains access)

| Capability | Existing key |
|---|---|
| See products, stock, orders; manage products, prices, stock | `sales.pipeline` (view / edit) |
| Edit product wording, photos and website status | `marketing.website` edit (or Sales edit) |
| Stock counts and fulfilment | `operations.bookings` edit (or Sales edit) |
| Purchase costs, margins, refunds, settlements | `finance.invoices` |
| Payment details on orders | `website.bookings` or `finance.invoices` |

Operations sees first names and delivery addresses only for delivery items; full customer contact is
for Sales.

## What is deliberately not switched on

- **Online payment for products.** Product orders and stock reservations work in the engine, but the
  website does not take product payments: that needs the existing Stripe checkout extended to product
  lines, which is a payment change requiring approval. The storefront says ordering is being prepared and
  offers the approved marketplace links or contact details instead.
- **Tour add-on step in booking.** Products connect to trips and the price preview works in the editor;
  showing the add-on step to travellers depends on the payment change above.
- **Packaging QR codes.** Product reorder links must come from Tools → Links & QR (one link service,
  one QR generator). Tools links are personal today; packaging codes need business-managed product
  links there first (an association type `product` and a shared owner). The QR & tracking tab explains
  this and issues nothing. The reorder landing page itself is `/shop/product/{slug}`, works on the
  preview, and shows a useful page when the product is gone.
- **Marketplace synchronisation.** Listings are links (`sync: 'link-only'`); sales are recorded by hand.
- **Public website.** `/shop` exists only on the website preview (`/site/shop`); the public host
  returns 404 for it until the shop is approved.

## Contract asked of Tools → Links & QR (owner: Tools)

1. A business-managed link owner (the department or brand), so a printed code outlives its creator.
2. Association type `product` with `record_id = commerce product id` and optional variant id.
3. Idempotent create by `(product, variant, purpose)` so a second download never mints a new link.
4. Scan and visit counts per link; purchases stay in commerce orders (`attribution.utm_*`), so a scan or
   click is never counted as revenue.

Until that exists, `commerce_links` stays empty and no QR action is shown.
