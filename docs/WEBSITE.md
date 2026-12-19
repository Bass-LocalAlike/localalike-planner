# Public website and its Planner editor

The public Local Alike website is served by this application, and its content is managed in
Planner under **Marketing › Website**. Status: built and checked locally; **not deployed, and the
`www.localalike.com` domain still points at the previous Squarespace site.**

## What is where

| Part | Location |
| --- | --- |
| Public pages (no sign-in) | `app/site/[[...path]]/route.ts` — a Route Handler, so it never enters the signed-in dashboard layout |
| Page HTML | `lib/website/render.ts` (pure string rendering, all content escaped) |
| Stylesheet | `public/site-assets/site.css` (raise `ASSET_VERSION` in `render.ts` when it changes) |
| Page scripts | `public/site-assets/language.js`, `public/site-assets/site.js` (date picker, filters without a page jump, saved details); every page works without them |
| Map | `lib/website/map.ts`, outlines in `lib/website/thailand.json` |
| My trips | `lib/website/my-trips.ts`, `lib/website/traveller.ts`, `app/api/site/requests/route.ts` |
| Content model and validation | `lib/website/model.ts` |
| Storage | `lib/website/store.ts`, table `website_content` in the existing D1 database |
| Editor API | `app/api/website/route.ts` (GET list, POST save one document) |
| Editor screen | `app/website/website-manager.tsx`, page key `marketing.website` |
| Starting content | `lib/website/seed.json`, produced by `scripts/website/import-squarespace.mjs` |

Public paths keep the previous site's addresses, plus `/map`: `/`, `/trips`, `/trips/p/<slug>`, `/update`,
`/update/<slug>` and one path per content page (`/our-story`, `/impacts`, `/service`, `/food`,
`/goods`, `/cherish-andaman`, `/thaivibes`, `/bcaw`, `/work`, `/contact`).

- On the Planner host the site is a preview at `/site/...` and is marked `noindex`.
- `proxy.ts` rewrites every page request on `www.localalike.com` and `localalike.com` to
  `/site/...`, where it is indexable and uses root-relative links. This only takes effect once
  those hostnames are pointed at this deployment.

## Content and storage

One row per document in `website_content`: `settings:main`, `trip:<slug>`, `post:<slug>`,
`page:<slug>`. The table is created on first use and, when empty, filled from the seed. Saves use
the loaded `revision` for optimistic concurrency; a stale save returns 409. There is no delete:
hide an item with **Show on the website** instead. Web addresses cannot be changed after saving.

The first read after a release also applies `CORRECTIONS` in `store.ts` (13 years on the home page and Our Story, the
Our Story captions matched to their figures, the DASTA partner). They change imported text only, never a document saved in Planner.

If storage cannot be reached, public pages fall back to the seed and are sent `no-store`, so a
visitor never sees an error page for a read. A page whose address names the language (`?lang=`) is
cached for two minutes; any other page depends on the visitor and is not shared.

Text fields use a small plain format: blank line between paragraphs, `- ` for a bullet, `## ` for
a heading, `**bold**`, `[label](https://link)`. Raw HTML is never stored or rendered.

Access: `marketing.website` is a new page key. Admin and Marketing Head receive edit through the
existing presets (every `marketing.*` key); other roles have none until granted in Roles & access.

## Known limits — decide before the domain is switched

1. **Photos are still hosted by Squarespace.** Every image address in the seed points at
   `images.squarespace-cdn.com`. Cancelling the Squarespace plan will break them. Photos must be
   copied to storage we control first; the editor currently accepts photo addresses only (no upload).
2. **Online payment is built but switched off until Stripe keys are added** (see Bookings and
   Stripe below). Until then each trip's Book button still goes to its old Squarespace product page.
3. **Articles, long page text and trip descriptions are not translated.** They stay in Thai or English as
   imported, in every language. Policy pages are in Thai and English only.
4. The old site's contact and newsletter forms were not imported. The contact page lists the
   channels instead.
5. Pages built from custom code on the old site (Impacts, Thai Vibes, BCAW, Work, Contact) were
   imported as text, photos and buttons. Their original layouts were not reproduced; review them.

## Languages

Thai, English, Korean, Vietnamese, Malay, Chinese, Japanese, Hindi and Russian. The order of choice is `?lang=`,
the visitor's saved choice (cookie `la_site_lang`, also kept in local storage as `la.site.lang`), the device language (`Accept-Language`), then English.
The header menu changes it at any time; staff can switch a language off or reword it under Languages in the
Website editor.

- `language.ts` turns Thai labels into English. `translations.ts` and `translations-more.ts` turn English
  into the other seven. In `translations-more.ts` a `#` stands for any number.
- These are rough translations that no native speaker has checked.
- A trip's own title and text in another language go in its `translations` field; without one the
  original shows.
- Text with no translation shows in English. Form values, prices and links are never translated.

Project, careers, impact and contact pages keep their translations in `translations-pages.ts`, one row per English text in the order `th, ko, vi, ms, zh, ja, hi, ru`. Editing one of these texts in Planner removes its translation until the row is changed too.

## Live chat

Visitors write through `/api/site/chat` (`public/site-assets/chat.js`); staff read and answer through `/api/website/chats`, which needs `website.bookings`. A chat belongs to the visitor's My trips cookie, so it moves with the one-use device code. The browser asks for new messages every 5 seconds while the chat is open, less often when it is quiet or closed, and not at all before a chat has started or while the tab is hidden. Limits: 1,000 characters a message, 10 messages a minute for each visitor, 60 new chats in 10 minutes for the whole site. The reply time in the chat heading comes from Website > Home & contact > Live chat; while it is empty, no time is promised.

## Map

`/map` draws the 77 provinces; those with published trips are links, and `?province=<id>` lists that
province's trips with a Book link. A trip's province is read from its region, then its place, then a
`Province:` line in its description, then its title. A trip none of these match is missing from the
map but still in the trip list; `tests/site-language.mjs` checks that every starting trip has one.

The outlines come from [svg-maps](https://github.com/VictorCazanave/svg-maps) `@svg-maps/thailand`
2.0.0 (CC BY 4.0), simplified by `scripts/website/build-thailand-map.mjs`. Keep the credit on the page.

## Long lists

Every website list shows 20 rows at a time (`LIST_PAGE_SIZE` in `lib/list-pager.ts`).

- Public trips and articles use `?page=`; filters and language stay in the page links. Published
  content is read once and cached for a minute, so paging there costs no extra database reads.
- The Website page, Bookings and website requests ask the server for one page. Filtering, search and
  counts run in D1 (`listDocs`, `pageOrders`). A document's full text loads only when it is opened.
- `components/use-server-page.ts` keeps the current rows on screen until the next page arrives,
  drops replies that were overtaken, and waits until typing stops before searching.
- If group programs cannot be read, the public site keeps the last ones it had and tries again in
  about five seconds instead of hiding them for a minute.

## Bookings and Stripe

A trip page shows a payment form when the trip's **How people book** is "Pay on the website",
Stripe is configured, storage is reachable, and the trip has a priced option that has not passed.
Otherwise it shows the trip's booking link (or only the enquiry buttons).

| Part | Location |
| --- | --- |
| Form submit (public) | `app/api/site/checkout/route.ts` — recomputes the price from stored trip content, saves a `pending` order, redirects to Stripe Checkout |
| Stripe webhook (public, signed) | `app/api/stripe/webhook/route.ts` |
| Stripe calls | `lib/website/stripe.ts` (fetch only, no SDK) |
| Orders | `lib/website/orders.ts`, table `website_orders`, created on first use |
| Staff list | Marketing › Website › **Bookings** tab, `app/api/website/orders/route.ts` |

Rules worth knowing:

- The amount is never taken from the browser. `quoteBooking` in `lib/website/model.ts` works it
  out from the option price and guest count (1 to 20). Currency is THB.
- An order becomes `paid` only from a signed webhook whose amount, currency and Checkout Session
  match the stored order. A mismatch is stored as `review` and flagged to staff, not marked paid.
  The thank-you page does not mark anything paid.
- Staff can change only the follow-up status and a team note. Refunds are made in the Stripe
  dashboard; nothing here refunds a customer.
- Bookings contain customer contact details, so they have their own page key, `website.bookings`.
  Only Admin has it by default; grant it in Roles & access. The tab sits inside the Website page,
  so a person also needs `marketing.website` to reach it.
- At most 40 unpaid checkouts can be started in any ten minutes across all visitors.

### Switching payments on (owner steps, not done)

1. In Stripe, create the webhook endpoint `https://<site host>/api/stripe/webhook` for the events
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `checkout.session.async_payment_failed` and `checkout.session.expired`.
2. An administrator (a role that can manage roles, with edit access to `website.bookings`) opens
   the Bookings tab, pastes the secret key and the webhook signing secret into the setup panel and
   saves. Use test-mode keys first. Never commit keys or paste them into chat.
3. In Stripe › Settings › Payment methods, turn on PromptPay, cards and any other method wanted.
   Test and live mode have separate settings. The Bookings tab lists what is on.
4. Make one test booking with a Stripe test card and one with PromptPay (Stripe's test QR code opens
   a page to approve or fail it). Confirm both appear as Paid in the Bookings tab.

### Payment methods

Checkout requests do not name payment methods, so Stripe offers whatever is switched on in its
dashboard and fits a THB payment. Adding a method needs no code change. Stripe's documentation
(checked 19 December 2026) lists PromptPay for Thai businesses in THB, from 10 to 999,999.99 THB.
Its Alipay, WeChat Pay and GrabPay pages do not list Thai businesses or THB. Do not add
`payment_method_types`, manual capture or `setup_future_usage`: they would remove methods such as
PromptPay. Refunding a PromptPay payment may need the customer's bank account number, which
Stripe asks them for by email.

How the keys are held (`lib/website/payment-keys.ts`, `app/api/website/payments/route.ts`):

- Saved keys go to the D1 table `website_payment_keys`, encrypted with `encryptValue`
  (`lib/secure-value.ts`, key `META_ENCRYPTION_KEY`), with who saved them and when. If that
  encryption key is missing, saving answers 503 and nothing is stored.
- The route is write-only. Responses and the Bookings list carry only each key's state (missing,
  malformed, test, live) and whether it came from Planner or the deployment, never a value.
- A secret key is checked against Stripe (`GET /v1/balance`) before it is stored; a key Stripe
  rejects is refused.
- A key entered in Planner takes precedence over the deployment settings `STRIPE_SECRET_KEY` and
  `STRIPE_WEBHOOK_SECRET`, which still work when nothing has been entered. "Remove keys entered
  here" deletes the stored rows.
- Keys are cached for 30 seconds per running copy of the app, so a change can take that long to
  reach every visitor and the webhook.

Not built: seat limits per departure, confirmation emails from us (Stripe sends its own receipt
if enabled in the Stripe account), refunds from Planner, deposits, discount codes.

## Re-importing

`node scripts/website/import-squarespace.mjs` rewrites `lib/website/seed.json` from the public
Squarespace pages. It does not touch content already saved in Planner; the seed is only used for
an empty table and as the read fallback.

## Checks

`node tests/run-typescript-test.cjs tests/website-content.mjs` (part of `npm run check`) validates
the seed, link and image rules, escaping, draft hiding and that every seeded page renders.
