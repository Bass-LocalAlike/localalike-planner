> **Current releases** start from GitHub `main` and run on [Cloudflare Workers](CLOUDFLARE.md). This supersedes the Vercel and Cloudflare Artifacts steps below.

## Audit log · 29 December 2026

Not released yet. `/audit-log` (Settings in the menu, site Admins only) lists every change signed-in staff and outside collaborators make in the back office: when, who, department at that moment, category, what was done, the record, the names of the fields sent, and whether it worked. Refused attempts are in it. The histories kept by each area stay as they are.

- **One hook:** `cloudflare/web-worker.ts` is now the web Worker's `main`. It passes every request to OpenNext's worker, returns that answer untouched, and writes the entry afterwards with `waitUntil` (`lib/audit/watch.ts`). A failure only reaches the console as `audit-log-failed`. A new API route is recorded without doing anything.
- **When you add a route that writes:** give it a category and a name in `lib/audit/routes.ts`; `node tests/audit-log.cjs` fails until you do. The same file lists what is left out: reads sent as POST, the inbox, presence and typing autosaves (one entry per ten minutes).
- **What is kept:** an allow-list in `lib/audit/event.ts`. Action name, record ID, field names, and a record's title only on routes marked `title`. Never a value, and never a title where it could be a customer's.
- **Not covered:** the public website, partners, Stripe notices, sign-in itself and the schedulers. Files sent straight to storage are recorded when the upload is completed.
- **Storage:** D1 table `audit_log`, made on first use, only ever added to. Nothing deletes old entries.
- **Rolling back:** the previous Worker version has the old entry, so a normal version rollback is enough. To keep a release but switch the log off, set `main` back to `../.open-next/worker.js`. The table stays, unused.
## Nameservers are at Cloudflare · 28 December 2026

- **Nameservers (owner):** `amber.ns.cloudflare.com` and `dax.ns.cloudflare.com` at the registry (`connect1.squarespacedns.com` and `connect2.squarespacedns.com` before). DNSSEC is on with Cloudflare's key (tag 2371), so a move back must first remove that DS record at the registrar.
- **Bare domain:** the zone held no address for `localalike.com` after the move, so new visitors could not open it. Added a proxied A record `192.0.2.1`, a placeholder that is never reached: the redirect rule "localalike.com to www" answers first, with a 301 to the same path and query on www. To undo, delete that record; the Squarespace addresses were 198.49.23.144, 198.49.23.145, 198.185.159.144 and 198.185.159.145.
- **Security and cache settings (28 December, values before in brackets):** custom rule "Block scanners looking for secrets, WordPress and PHP files" on every host except `go.localalike.com` (no rule), Smart Tiered Cache on (off), Browser Cache TTL "Respect Existing Headers" (4 hours). A real page must not have `/wp-` in its path or end in `.php` or `.sql`: the rule answers 403.
- **Left as they were:** SSL mode Full, chosen by Cloudflare; Always Use HTTPS; minimum TLS 1.2; TLS 1.3; the flood rule; the managed WAF rules; Browser integrity check; AI and search crawlers allowed; email hiding on. Bot fight mode stays off: on the free plan it cannot skip Stripe's webhook or the partner API. Pages stay uncached at the edge because the app sends `no-store`. Always Online and Crawler Hints need the owner to accept extra terms.
- **Checked:** www, www2, office, planner, go, pay and partners answer over HTTPS. MX, SPF, DMARC and the Zoho records are the same at Google's resolver as in the zone. MX still goes to Google. Not tried: sending mail, or signing in with a real account.

## For developers page, and partner sign-in for non-partners · 28 December 2026

`www.localalike.com/developers` (`lib/website/developers-page.ts`, linked in the footer) says what the partner API does and leads to the guide, sign-in and OpenAPI file on the partner site. Written in English and Thai only, like that guide; other languages read the English text. At `office.localalike.com/partner-rates` a signed-in person who is not a partner now sees which account they use and what to do, still as 403, and an Admin goes to `/programs/partners`. Who may see contract rates is unchanged.

**Question boxes and plain pages.** The planner asks with its own box, `askConfirm`, `askText` and `tell` in `components/ui/ask.tsx` (`AskHost` is in the root layout), never the browser's `confirm`, `prompt` or `alert`; `tests/no-browser-popups.cjs` refuses new ones. Cancel on a promotion's decline box now keeps it waiting; it used to decline. Partner pages, printed trip sheets, proposals and the staff site's legal pages share the website's fonts, colours and buttons (`partner.css`, `document.css`).

Released 28 December 2026, 12:19 UTC (#727), version `73db5f9c-7a40-474b-8e16-a7758503931f`; previous `de872443-0dda-4cf2-890e-b1a205a9fa7d`. No change to storage, secrets or variables. Checked at 0% and again live: 60 page loads at 1366 and 390 px. Not checked with a signed-in account.

## Website cache: saves reach every running copy · 28 December 2026

Not released yet. Measured on the live site first: Cloudflare does not keep our pages at its edge (`cf-cache-status: DYNAMIC` on every request, also with `?lang=`), so the `s-maxage` we send has no effect and every page view runs the Worker. What is kept is in each running copy's memory only.

- **A number per kept thing** in the new table `cache_versions(name, n)`, made on first use (`lib/cache-version.ts`). `changed(name)` raises it after a save; `versionOf(name)` reads it at most once every 5 seconds per running copy, one row by its key. If it cannot be read, copies keep what they have and expire by age as before.
- **Website content** (`site`): `saveDoc` raises it, so every copy reads the content again within about 5 seconds of a save instead of up to a minute. The one-minute age stays for what other screens change (group programs, trip types).
- **Promotions** (`offers`): `append` in `lib/promotions/program-store.ts` raises it. The website pages, sitemap and `llms.txt` now use `shownSite()`, which keeps prices with promotions for 30 seconds or until a promotion is saved. Before, every page view ran the promotion query.
- **Money is unchanged:** checkout, payment links, seats and the partner API still call `publicSite()`, which works promotions out from the database every time. Use `shownSite()` only where a price is shown, never where it is charged.
- A trip page that shows seats left is now `no-store`.
- **Not done:** switching on Cloudflare's cache for Worker answers. It needs a decision and a check on the live address, because pages differ by cookie and language.
- Rolling back leaves the table unused. Test: `node tests/site-cache.cjs`.
## Partner API, phase 1 · 28 December 2026

Live since 28 December 2026 (#723). Other sellers check live seats and book our trips from their own system at `https://partners.localalike.com/api/v1`, in the OCTO standard's shape. Partner pages (guide, OpenAPI file, sign-in, tokens, terms) are on the same address. Code: `lib/partner-api`; routes `app/api/v1`, `app/partner-site`, `app/api/partner-site`; back office: Program partners, API tab (Admins, like the rest of that page).

- **Address:** served through the gateway (`cloudflare/gateway/public/_worker.js`), which must list the host. `proxy.ts` serves only the partner site and API there, and serves them nowhere else. Google sign-in uses the Planner return address with state `pa-`; nothing changes at Google.
- **Tokens:** `la_test_` and `la_live_`, stored as SHA-256 and shown once. Scopes read and book, an expiry, revoke at once, or replace with a 24-hour overlap. Limits are 120 reads and 30 bookings a minute. A test token never writes a website order.
- **Two kinds of partner:** direct partners pay through Local Alike: a confirmed hold gives a Stripe link and becomes CONFIRMED only when paid, within 10 minutes. Contract partners need an Admin's approval and an active reseller agreement; their bookings confirm without payment, as payment state `contract` on `website_orders`, with the amount owed and an optional ceiling.
- **`contract` is not money received.** It holds seats and shows in Sales, Operations and departures, and stays out of revenue. Any new query on `payment` must decide what it does with it.
- **Seats:** partner holds are ordinary `website_orders` rows, taken by the same single-statement check as the website's. The website's limit of 400 orders in ten minutes neither applies to nor counts them; each partner has its own cap of open holds (10 direct, 30 contract).
- **Trips are off by default.** Switch them on under API, Trips. `channel_rules` still apply, and trips without a price or on enquiry only cannot be booked.
- **Cancelling:** a partner may cancel an unpaid booking, or a contract booking until 7 days before travel (changed under API, Trips). A paid booking becomes a request for the team. Nothing is refunded automatically.
- **New tables, made on first use:** `partner_api_accounts`, `_tokens`, `_trips`, `_settings`, `_bookings`, `_log`, `_rate`, `_sessions`, `_changes`. The request log keeps 30 days and no traveller details.
- **Before opening:** the owner reviews the API terms, which are a draft (`terms()` in `lib/partner-api/site.ts`; raise `TERMS_VERSION` when they change), and chooses the trips.
- **Rolling back** the app leaves partner bookings in `website_orders`. The older code does not know `contract`, so those bookings would stop holding seats: switch every trip off, and check departures that have contract bookings, first.
- **Later:** webhooks, statements and billing, outside marketplaces, an `api.localalike.com` address.
- **Partner site, second pass (live since 28 December 2026, 13:50 UTC, #726, version `3c11b893-8f52-4c6a-b46c-9276c0b5e543`; see `docs/migration/CUTOVER.md`):** the account page is split into a test system and a live system (`?env=test|live`); each shows only its own tokens and its own history. History has two lists, bookings and API requests, for the last 30 days, and refreshes itself every 30 seconds. The guide is a step-by-step lesson with cURL, Node.js and Python examples.
- **Where a token works from:** new column `partner_api_tokens.allow` (added on first use; empty means anywhere). It holds IP addresses or ranges, or domains, 20 at most (`lib/partner-api/allow.ts`). The caller's address is `cf-connecting-ip`; a limited token with no readable address is refused with 403. A domain is resolved through `https://cloudflare-dns.com/dns-query` and kept 5 minutes, so it only helps when the domain's DNS points at the partner server's outgoing address. A failed lookup refuses the call.
- **Partner site words and frame:** the words speak to the reader ("you", "we"), in Thai and English. The API terms were not reworded: partners have accepted that version (`TERMS_VERSION`). The tab says "Localalike for Partners"; its icon is `public/partner-assets/favicon.png`. Raise `VERSION` in `lib/partner-api/page.ts` when a file in `public/partner-assets` changes. Released 28 December 2026, 15:18 UTC (#729, #732, #733), source `f6d20d21`, version `136d9671-10b3-4459-abc9-fda45ab41cca` at 100%; previous `12adca20-1db9-4bf3-ab3c-d049f956555d` (#730). No change to secrets or variables; #729 creates a `cache_versions` table on first use. Checked at 0% and again live, signed out: 60 page loads on www at 1366 and 390 px, the partner site in Thai and English, and that the served stylesheets are the new ones. Not checked with a signed-in account: the partner account page, and how fast a saved change reaches the website.
- **Selling by link (`/sell` on the partner site):** a signed-in partner picks a trip, day and guests and gets the payment link, without a token. It uses the same `reserve` and `confirm` as the API, in the live system only, with the same trip list, seat check, hold cap and 10 minutes to pay; contract partners are confirmed at once. Rows carry token `site`.
- **Rolling back this pass:** the extra column is harmless to older code, but tokens limited to addresses would work from anywhere again.
- Tests: `node tests/partner-api.cjs`.

## Join tour availability

Trip booking panels omit draft departures and offer enquiries when no date is bookable. Seat limits, activation and checkout validation are unchanged. Previous Worker 0d9f598f-1c03-4c1e-8e01-fa5af53d2f7d.


## Website scripts

The website's Content-Security-Policy has no 'unsafe-inline' for scripts (`lib/website/csp.ts`). Put page behaviour in public/site-assets/page.js, never in a <script> or an on... attribute: the browser refuses both. The only script inside a page is RING_WAIT in lib/website/home-page.ts, allowed by its SHA-256 fingerprint; after changing it, copy the new value that tests/csp-reporting.mjs prints into `lib/website/csp.ts`. Bump page.js?v= in lib/website/render.ts when page.js changes. The back office keeps its report-only policy.

Styles follow the same rule: no style="…" attribute anywhere on the website, use a class of site.css (progress bars use progressClass). The four fixed <style> blocks (shop, payment page, trip sheet, error page) are allowed by fingerprint; tests/csp-reporting.mjs prints the value to put in STYLES after a change. JavaScript may still set element.style.

Pictures: the policy lists the usual hosts, and each page adds the hosts of the pictures on it (htmlPolicy), so an editor can still use a picture from any https address. A route that returns a website page must send htmlPolicy(html) itself; proxy.ts sends the plain policy only with files.

Fonts: public/site-assets/fonts.css is our copy of the list Google Fonts sends; the font files still come from fonts.gstatic.com. To add a family or weight, add its @font-face lines and raise ?v= in render.ts and document.css.

Scanner findings that stay on purpose: "Absence of Anti-CSRF Tokens" (website pages are cached and shared, so a token cannot be written into them; guardApi in proxy.ts refuses any change sent from another site) and "Cookie No HttpOnly Flag" for __Host-la-token on the back office (our pages must read it to repeat it in the x-la-token header; it is not a sign-in). Violation reports use report-to only. `Reporting-Endpoints` holds the full www address, and the retired `Report-To` header is no longer sent (#727). Released 28 December 2026 (#720), version `bf584cdc-3cf2-4abf-b83c-0d40b8b9f07b`; previous `95aa9be3-1194-411a-bc41-15aabab0a9b2`.

## Desktop gallery

The curved gallery on desktop and the partner, award and review rows keep moving while visible whatever the visitor does: hover, click, keyboard and reduced motion do not stop them. The gallery can be dragged; the partner, award and review rows cannot be dragged, swiped or wheeled. Partners and awards flow in opposite directions. The search bar at the bottom of the home page opens on a press only, not on hover. Only a loaded hero video gets playback controls. Run tests/website-devices.ts with tsx for seeded WebKit and Chromium checks. Previous Worker 76b4dd3f-3487-486f-9033-9a5e82390d03. The 2028 welcome closes automatically or on Skip. Phone footer controls use explicit borders and spacing.

## www is the website's main address · 27 December 2026

- **DNS (owner):** at NS1, `www` is a CNAME to `localalike-planner-gateway.pages.dev`. It was `ext-sq.squarespace.com`. The bare `localalike.com` still points to Squarespace (198.49.23.144, 198.49.23.145, 198.185.159.144 and 198.185.159.145), which sends every page to the same page on www with a 301. MX is unchanged.
- **Cloudflare zone, ready for the nameserver move:** it takes effect only when the nameservers become `amber.ns.cloudflare.com` and `dax.ns.cloudflare.com`. Values before each change are in brackets.
  - `www`: CNAME `localalike-planner-gateway.pages.dev`, proxied (`ext-sq.squarespace.com`, DNS only).
  - `localalike.com`: the four Squarespace A records, now proxied (DNS only). The redirect rule "localalike.com to www" answers before they are reached: 301 to the same path and query on www (no rule).
  - `go`, `office`, `planner` and `www2`: proxied since 25 December (DNS only). `pay` and the Stripe records stay DNS only.
  - SPF: `v=spf1 include:_spf.google.com include:zohomail.com ~all` (`v=spf1 include:_spf.google.com ~all`). Added the TXT `zmail._domainkey` and the second Zoho verification. MX still goes to Google.
  - Always Use HTTPS on (off), minimum TLS 1.2 (1.0), and the rate limit rule "Block request floods (not verified bots, Stripe or static files)": 150 requests in 10 seconds per IP, blocked for 10 seconds (no rule).
  - After the move, check www, the bare domain, www2, office, planner, go, pay, sign-in and mail. To undo the move, put the previous nameservers back: `connect1.squarespacedns.com` and `connect2.squarespacedns.com`.
- **Gateway:** `www.localalike.com` is a custom domain of the Pages project `localalike-planner-gateway`, and the gateway now also forwards www and the bare domain. Live deployment `acc11425`; rollback `9a021da1` from the Cloudflare dashboard, which takes www offline.
- **App:** `WEBSITE_ORIGIN` and `INDEXED_HOSTS` are www. `proxy.ts` sends every page of www2 and of the bare domain to the same page on www with a 301. The API and files still answer on www2 for pages opened before the move. A customer signed in on www2 keeps My trips and payment links there until signing out, because a sign-in belongs to one address; on www they sign in once more.
- **Customer sign-in:** www uses the Planner return address (state `ww-`), as www2 does (`w2-`). Nothing changes at Google.
- **Old addresses:** `lib/website/old-addresses.ts` holds the 301s from [redirects-301.csv](migration/redirects-301.csv). A real page or a renamed item at the same address wins.
- **After release:** submit https://www.localalike.com/sitemap.xml in Google Search Console.
- Live in Worker 76b4dd3f-3487-486f-9033-9a5e82390d03; 100 live checks passed on 27 December. Previous Worker 782a89b7-491a-4e9b-8866-39529c985ffa. Rolling back makes www2 the main address again and marks www noindex.

## Next 16.5.3 and package updates · 27 December 2026

Live since 27 December 2026, 14:12 UTC: PR #677, source `8ddc10b3`, Worker `localalike-planner-web` version `d0381281-490d-454e-9d1f-7454244f2f5a` at 100%. Rollback: `82aa7667-3d92-4289-92d8-b8b46b7f2cab`, which also has the security fixes below. No change to storage, secrets or variables.

- `next` and `eslint-config-next` 16.4.6 to 16.5.3, `react` and `react-dom` 19.2.6 to 19.3.1, `@opennextjs/cloudflare` 1.21.2 (it needs Next 16.5.2 or later), `wrangler` 4.177.0. Next 16.5.2 fixes published advisories that `npm audit` did not list; this app uses no Server Actions and no `next/image`, and `proxy.ts` decides no access from the query.
- The retired vinext build moved too, because `react-server-dom-webpack` 19.2.6 had a critical advisory: vinext 1.4.9, vite 8.4.6, `@vitejs/plugin-rsc` 0.5.41, `@cloudflare/vite-plugin` 1.72.4, `react-server-dom-webpack` 19.3.1. It compiles, then stops on `.openai/hosting.json`, which is not in the repository.
- `npm audit`: 33 findings (2 critical, 8 high) to 21 (none critical or high). The rest are in build tools.
- `scripts/build-cloudflare.mjs` finds the HTTP parser without relying on the bundler's one-letter names, and still stops if there is not exactly one. Miniflare 5 takes the older options through `convertV4MiniflareOptions` (`tests/meta-worker-runtime.cjs`).

## Security review: ten access and booking fixes · 27 December 2026

Live since 27 December 2026, 13:36 UTC: PR #674, source `98ff9800`, Worker `localalike-planner-web` version `86fc76b6-a246-4e10-9e52-39d705c117d4` at 100%. Rollback: `346fe5cb-3e1a-40fe-93ae-f93474dc9e3a`. Version `82aa7667-3d92-4289-92d8-b8b46b7f2cab` (PR #673) replaced it at 13:39 UTC and keeps these fixes; roll that one back to `86fc76b6`, because `346fe5cb` does not have them. One new table (`website_pay_devices`, created on first use); no other storage change, no new secret or variable.

- **Payment links:** pressing Pay no longer opens the booking to that device. `payWithLink` notes the device with its Stripe session (`rememberPayer`), and `applyPaymentEvent` ties the booking to it when that session is paid (`openForPayer`). Pressing Pay on a booking the team recorded also removes devices the old rule had let in. Bookings already paid keep the devices they have.
- **Paying again:** `lib/website/pay-seats.ts` checks the departure and the day's limit before a new payment page opens, and `replaceSession` enforces the limit in its own UPDATE. A failed or expired booking has given its seats back; one waiting for payment still holds them. The team's payment link ignores a closed departure but not a full one.
- **Unpaid bookings:** payment pages close after 35 minutes (`PAGE_MINUTES`; Stripe allows no less than 30), one customer holds at most five unpaid bookings (`tooManyOpen`), the site-wide limit is 400 in ten minutes, and it no longer applies to bookings the team records.
- **Coupons:** `holdBooking` checks uses per customer, total uses and budget in the statement that writes the use, and gives the points back when it refuses.
- **Rate limits** count an IPv6 visitor by /64 network (`lib/network-address.ts`).
- **Project finance:** `revenueSources` holds every paid booking only for someone who can allocate receipts; others get the ones the Project already counts. Costs, payments and credits need the budget or expense view.
- **Meta results:** `/api/meta/overview` needs Marketing Overview or Performance; `/api/meta/posts` also accepts Content Studio, without the spend.
- **Account status:** moving someone in or out of Inactive or Resigned follows `accessRefusal` (not yourself, not the Owner, an Admin only by the Owner or an Admin), and giving a sign-in back needs access management.
- **Access managers** cannot make themselves a department head, change an Admin's departments, or grant editing of a project (Owner and Admin only).
- **Approvals:** nobody but the Owner or an Admin approves their own request, or a step they moved to themselves. Publishing steps keep their own authority check.

- **Headers:** `X-Powered-By` is off (`next.config.ts`) and static files carry `nosniff` (`public/_headers`).
- **OWASP ZAP** (27 December, local build, empty database, no real keys): no high-risk, injection or script findings on the website, office pages or API. Routes that need Supabase, Stripe, Meta or Google were not exercised beyond their error answers.

Tests: `tests/access-escalation.cjs` (new, in `check`), `payment-links`, `promotions`, `project-finance`, `task-approvals`, `department-head-access`.

## Phone booking journey

Explore keeps advanced filters in a disclosure. Check activity links, date selection, the trip booking anchor and signed-out profile. Previous Worker 46a490ea-38b2-4033-9ebd-e443eae0dbbb.

## Phone homepage cards

Experience and province lists use the same trip tiles with single-card paging. Test province changes and narrow phone gutters. Previous Worker 3289d2dd-a940-4078-886e-f8c24c5ed218.

## Phone navigation

Five mobile tabs share one layout. Saved uses browser-local trip slugs and the current public catalog. Verify heart toggles, filter refreshes and booking clearance. Previous Worker fc42f5b7-92eb-4f63-97c9-c13fa32d6f98.

## Phone destinations

Use the province picker and swipe through results on phones. The desktop map retains its credit. Previous Worker 48afb06f-0936-4f9d-8372-323c6c0ac6d8.

## Mobile homepage

Phone layouts use a static hero and inline trip search. Check search and desktop motion after resizing. Previous Worker c8c287cc-a849-46df-a932-c87968ffeb57.

## Sales workspace

Shared headings and filters across Sales. List departures prioritize upcoming dates. Quotation search applies to the loaded page. Previous Worker 9b33f7e7-9053-42d9-a672-a1bf978bd482.

## Program partners

Owner-only reseller directory, renewal, portal link, pending booking counts and searchable program access. Existing grants and channel rules remain authoritative. Previous Worker e420f36c-2c59-4a7e-80ce-498f4c4f12a5.

## Program sidebar

The icon rail omits submenu content. Opening a program uses the existing count for progress so rows stay in place. Previous Worker e5326d74-9deb-4db7-9cc6-b10d30e41108.

## Community support

About Us and the footer link to /community-support for visits, product enquiries and project proposals. Community development stays on /service. Previous Worker eed01ff1-42e7-4b90-95e1-5973dd36a2f2.

## Journal categories

Stories and news support multiple categories in the website editor. Published categories appear under /journal/{category}, in the menu and sitemap. Existing articles use default categories until an editor chooses or clears them. No database migration. Rollback Worker 05d6b87a-4d71-4c7a-ba99-d5d9e7e8c6f0.

## Public brand shops

/food and /goods show active, published Commerce products before the published brand story. /shop/local-aroi and /shop/local-alot use the same layout. Enquiries use the website chat inbox. Marketplace links are external, with sales recorded through the existing back office. No website checkout or automatic reservations. Product links use the public origin. Rollback Worker cead58aa-e207-4317-8126-c01a2f9e9a31.

## Trip planning pages

/trips/plan/{personalized,team,proposal,corporate,csr,education,government} reuse private and corporate requests. Only recognized matching categories prefix the request note. Check desktop and mobile menu routes. Rollback Worker d3673f88-87d6-4283-bbf2-a82dd5ef9c4d.

## Compact public trips search

On /trips the title and map/group actions share a wrapping header inside the live results. Check regional search and mobile activity expansion with stylesheet v50. Previous Worker version for rollback is 88e67873-6330-4c66-9bf3-a9af7660f9ac.

## Planner dropdown and disclosure reference

Use the Program performance ChevronDown for dropdowns and text disclosures, including portal dialogs. The shared CSS mirrors its 16px box and rounded path. Preserve directional navigation and icon-only menus. Verify the nested promotion editor. Previous Worker version for rollback is 25d77f79-5520-48fc-ba43-42eabe16c6a4.

## Program popup chevrons

Use the same compact down chevron for selects and disclosures in both states. Check Bulk pricing, Booking & availability and Advanced group rules. Previous Worker version for rollback is 3a708f66-4696-4c70-a21a-cc3b392ee18f.

## Stable sidebar on route changes

The root layout retains the sidebar preference across pages. Verify the Sales navigation stays aligned between Programs, Departures and Requests in both sidebar modes. Previous Worker version for rollback is 4eb83246-e240-4abd-ae4c-e0b5c9545fbb.

## Program popup footer

Program actions now sit outside the scroll area. Check form ownership, all tabs, compact pricing and availability on desktop and mobile. Use the thin rounded down chevron for selects and disclosures throughout Planner. No data changes. Previous Worker version for rollback is e6e06777-676d-4fc6-9458-b3c3820aec84.

## Scheduled program promotions

Programs > Marketing and Marketing > Promotions & Bundles > Program promotions share the same editor. program_offer_log is additive D1 storage with version-checked writes. Booking times include both boundary minutes in Bangkok. The newest approved matching offer wins without stacking. Pricing owners and Marketing heads resolve overlaps. Existing quote rules and price floors still apply. Rollback Worker 56a83423-46c3-422e-99ae-3580d7d71932 ignores this schedule, so check active offers first. No booking migration.

## Editable group rates

Owner edits store retailSatang per band in the program JSON. Absent overrides retain the original 20% calculation. Website and checkout read the same rates. No booking migration. Before reverting to a build without override support, check for custom rates as older builds ignore them.

## Standard trip reporting calendar

Standard trips use a calendar restricted to program dates and recorded history. Other types keep the date list. No schema change. Previous Worker d448762a-9eb2-4de1-b142-22db19fa65e3.

## Program travel dates

Performance defaults to all travel dates. Standard schedules respect weekday and off-date rules. Join departures retain past and no-go dates. Private dates come from recorded activity and projects. Activity filters remain independent. No schema change. Previous Worker f3cd10a9-da72-45c5-938f-e260504d9894.

## Program source breakdown

Activity dates are inclusive Bangkok dates of page load, request creation or order creation. Paid means currently paid and not cancelled. Travel date and campaign narrow sales independently. Source comes from the submission page, using existing campaign tags or a coarse same-page fallback. No cross-visit tracking. Prior Worker dfbeb51d-11fb-4ef9-a216-ee68fb29fccc. No migration.

## Automatic program traffic

Visible page loads increment program_traffic_day by Bangkok day, slug and coarse source. First-view timestamp sets the conversion baseline per slug. No attribution to individual visitors. Privacy signals suppress counting. Reading activity is still optional and separate. Existing endpoint abuse limits apply independently. Schema created on demand. Prior Worker 7cb49784-613d-454f-b24b-f9484e299a56.

## Program performance

The popup requests only its program and explicitly linked trips. Campaign filters requests and payments. Travel date also filters departures. Visits are all-time. Missing denominators display a dash. No data migration. Prior Worker 324d3376-de82-4330-9f89-edfebbd4a0b5.

## Shared program itinerary

Sales and website trips share the timeline parser and activity markup. Sales edits one activity in place. Done returns to the timeline and Save program persists changes. The original description remains authoritative. No database migration is needed. The previous Worker version is 1f67e36c-4910-4592-b045-cbacd0209eb6.

## Optional Standard group program availability

PR #632 main 24e04cfb live 100% c9c58270-32c9-42c2-87e6-2ca57863f9b1. Previous 46ea7968-2cdc-42fc-b0c0-ac1476f9be9a ignores optional restrictions. Use confirmation before rollback if restrictions are set.
Pricing supports off dates, advance days and daily traveller caps. No data changes. Verified unchanged program records, 30 public forms and quotes, live Sales controls and calculator at 390/1440. Isolated journey tests with simulated payment passed. Hotel submissions check availability but do not reserve seats until verified.

## Weekly start days and instant checkout

PR #630 main 5bf2e527 live 100% 46ea7968-2cdc-42fc-b0c0-ac1476f9be9a. Previous a2f5047c-3328-46ea-b6b4-37c02297c87b lacks weekday checks. Set affected programs to confirmation before rollback.
Sales > Programs > Pricing now manages weekly start days. Enabled instant with all seven days for 30 published Standard programs by revision-guarded update. Verified unchanged prices and drafts. No order writes. Live checkout forms and sample quotes verified for all 30. Cloudflare checks passed. Chrome 390/1440 live Baan Laem calculator and Sales controls checked. Isolated journeys passed with simulated payments including blocked Monday and allowed Tuesday. No live charge.

## Group pricing and Standard bookings

PR #628 main 1e5fd67d deployed to localalike-planner-web 100% a2f5047c-3328-46ea-b6b4-37c02297c87b. Rollback 3380d03d-f5df-406d-a3b7-00bc93ce417e.
Sales sets trip type in Overview and booking method in Pricing. Existing Standard programs default to confirmation. Instant requires explicit selection, current rates and active payments. No backfill or changes to orders. Check availability with suppliers before enabling instant payment.
Cloudflare checks passed. Chrome 390/1440 customer submissions against isolated journey handlers with simulated Stripe passed through Sales, Operations and Finance. Verified 30 live pages and sample totals per program, all 508 displayed price bands, unchanged stored rates, and matching staff/customer Baan Laem preview. No live test sale.

## Planner navigation

PR #626 main f30d59be deployed to localalike-planner-web 100% 3380d03d-f5df-406d-a3b7-00bc93ce417e. Rollback 855642c9-56d5-46f3-b57c-d7309b60d618. No data or access changes.
Removed opacity resets, restored sidebar preferences before paint and used internal routing for Sales and partner links. Cloudflare checks passed. Synthetic Requests/Bookings frame checks passed at 390 and 1440 across three journeys. First production load had a chunk error. After refresh all five Sales tabs, partner access and return navigation passed.

## Hotel settlement and creator referrals

PR #624 eddc23c9 released to 100% on 855642c9-56d5-46f3-b57c-d7309b60d618. Previous 7d9549bd-67d7-4c77-832a-78f5e39b73ea predates guest redaction and partner restrictions. Avoid reverting without protecting guest prices and grants. Retain channel tables on rollback.

Owner sets guest-facing name before first booking, confirms availability and verifies exact contract net plus unique remittance reference. Hotel collects independently. Guest Google email links after settlement. Creator credit carries through delayed checkout. Finance review required for changed payout lists. No automatic transfers. Verified live menu, empty queue, access defaults after refreshing stale chunk. Synthetic hotel, guest, affiliate, three journeys and 390/1440 browser controls passed. No real external login, live bookings or payouts exercised.

## Sales categories and partner access

PR #621 and #622 at d5a2e7f9. Cloudflare 100% version 7d9549bd-67d7-4c77-832a-78f5e39b73ea. Pre-release rollback 53e46cfd-b190-4c90-8c1d-2c77d4593e82. Worker rollback does not undo the separately approved D1 change. Exactly 30 published rate sheets moved from private to standard with revision and dependency checks. Compared all 47 source rows, only classification differed in the audit. Preserve 508 net prices. Live filter 31 of 34 Standard, four Join with one overlap. Private requests remain available.

Cloudflare checks and simulated standard, both join paths and private through survey passed. Verified /programs/partners reseller and affiliate panels and www2 customer partner entry live. Contract rates still need an explicit grant. No real partner sign-in, charge or payout tested. No public domain switch.

## Unified Sales catalogue

PR #619 c4c073f8 deployed on Cloudflare at 100% version 53e46cfd-b190-4c90-8c1d-2c77d4593e82. Rollback 708cd5c8-e5bc-4753-9add-1f1c8c16373b. No migration. Recorded mappings group related offers. Separate revisions and server-side permission checks remain. Cloudflare checks and tests/sales-catalog.cjs passed. Live 1440 and 390 px checks included old group URL, 34 rows, Draft 2, Join tour 4, reset 34, trip to linked rate sheet switch on Pricing. No production save.

## Sales navigation and program filters

PR #616 (be654f60) unified the sidebar at 59111e89-4e8e-46ca-8733-f023d1207acb. PR #617 (c105e8b8) added catalogue filters and client navigation, deployed at 100% on 708cd5c8-e5bc-4753-9add-1f1c8c16373b. Roll back to #616 if needed. Prior to both releases 4c715142-dcfc-437d-a661-855c5fc108ac. No data migration. Cloudflare checks passed, bindings unchanged. Live laptop and mobile viewport checks covered sidebar, five tabs, Join tour filtering and group controls. A stale chunk during rollout cleared on refresh.

## Unified Sales workspace

PR #614 main 3a83cbb9 deployed at 100% to localalike-planner-web version 4c715142-dcfc-437d-a661-855c5fc108ac. Rollback 2de95a46-0d60-4ddb-9176-33a9dc3af262. No schema or permission changes. Verified five live links and all three journey filters at 390 and 1440px. Isolated checkout-to-survey suite passed including both Join paths.

## Sales pricing visibility

PR #612 main 4523f165 deployed at 100% to localalike-planner-web version 2de95a46-0d60-4ddb-9176-33a9dc3af262. Rollback 4a2bf6c1-bec8-4185-9ccf-47013671ba97. No data changes. Checked 60 live quote combinations at both 390 and 1440px.

## Group program calculator - 26 December 2026

PR #610 main 30e832f9 deployed at 100% to localalike-planner-web version 4a2bf6c1-bec8-4185-9ccf-47013671ba97. Rollback 0fa7b6df-1796-4658-b4bc-c6ddb3dd4e2c. No schema or record migration. Sales previews, private draft quotes and checkout consume bounded retail bands before any optional policy. All existing band amounts checked. Cloudflare checks passed and deployed JS matched local build.

## Opt-in group pricing · 26 December 2026

PR #608 main 2abb01d deployed 13:45 UTC to localalike-planner-web at 100% version 0fa7b6df-1796-4658-b4bc-c6ddb3dd4e2c. Runtime and 26 bindings match previous version 9c2cee04-d6ae-4e28-9fb8-42a062547a21. Before rollback protect active tiered offers and pending Join quotes, as older code ignores pricing rules. Retain website_group_quotes (additive D1 table initialized by requests).
Eligible online trips and group contracts use party size per booking. Exact dates replace default tiers. Group contract pricing applies after retail markup. Mixed traveller types use percentages. Recalculate saved minimum prices when costs change. No pricing enabled by this release.
Cloudflare checks, CI and isolated Standard, Join (interest and direct), Private and quote tests passed with simulated payments. Live controls checked on an unsaved form. Order totals, request counts, trip and program revisions unchanged. Seven draft dates still closed.


## Sales catalogue · 26 December 2026

PR #606 main 58fb931 deployed 13:26 UTC to localalike-planner-web at 100% version 9c2cee04-d6ae-4e28-9fb8-42a062547a21. Rollback 50933530-a36e-4cd5-a05d-d52bc431ea3d. Identical runtime and 26 bindings.
Sales /programs directly manages website_content trips. Sales editors can prepare hidden drafts. Existing website permissions govern live changes. Group contracts stay in tour_programs at /programs?catalog=groups and generate their own retail listings. Related offers keep separate prices and dates. Existing reporting links retained. No manual mapping or copying required.
Cloudflare checks, GitHub CI, isolated publication tests and all three journeys including both Join paths passed with simulated payments. Live editor and public date controls verified read-only. Counts unchanged for 15 trips and 32 group programs. Compared 10 departures, 13 reporting links, 3 seat switches and 15 order summaries unchanged. Seven draft dates remain closed.


## Trip Manager in Planner · 26 December 2026

PR #604 main 5208c15 deployed at 13:05 UTC to localalike-planner-web, 100% version 50933530-a36e-4cd5-a05d-d52bc431ea3d. Previous version for rollback 30fabafa-6670-40de-a865-b9a159325a7b.
Sales → Trip Manager uses Planner navigation and shared dialogs at /programs and /programs/departures. Cloudflare checks and CI passed. Verified live program task prefill, departure dialog, phone calendar and timeline. Read-only comparison matched 10 departures, 13 program links, 3 live seat settings and 15 order summaries. Seven draft dates remain closed and the 23 January departure selectable. No payment or production record changes required.


## Sales owns Join Tour departures · 26 December 2026

PR #602, main `a4992b2`, Worker `30fabafa-6670-40de-a865-b9a159325a7b` at 100% from 12:43 UTC. Rollback version `409987e3-0532-49f0-95e4-371b3311078e`. All 26 bindings and runtime settings matched.

- Sales → Trip Manager → Join tour departures (`/programs/departures`) manages dates, capacity and deadlines. Studio reads dates through the restricted calendar endpoint. Historical project references remain for compatibility. New departures get independent IDs. Do not recreate Marketing projects or bulk-cancel work from legacy tour rows.
- Checks passed locally and on GitHub. Synthetic tests covered Standard, Join via interest and direct booking, and Private. Production read-only checks confirmed the menu, Studio dates, blocked activation without capacity, and 56 clean cancellations. The earlier cancellation totals exclude legacy tours going forward.
- Compared the same 10 departures, 13 program links, 3 live-seat switches and 15 order summaries before and after. All seven draft dates stayed closed on the public trip pages. Keep Doi Tung, capacity decisions and the two pending payment exceptions on hold. No data migration or payment changes.


## Cancelled content leaves no open work · 26 December 2026

PR #600, main `711f5a2`, Worker version `409987e3-0532-49f0-95e4-371b3311078e` at 100% from 12:14 UTC; rollback `01d6ea1a-d536-41ce-80ea-213b412925e6` (PR #598). No data written by the release. Live repairs of existing cancelled items are run by Codex from Studio › Cancelled work check (dry run first, owner approval, then repair).

- **Root cause (repeated on M279):**
  - The linked tasks used to be cancelled by a second write after the record save (`/api/studio` only). If that write failed or the worker stopped, the record stayed Cancelled with tasks open and overdue, and only a toast said so.
  - **Cancel remaining tasks** queued its save in the background, then refreshed and re-enabled straight away. The editor kept showing the old open, overdue tasks until a full reload.
- **What changed:**
  - **One transaction:** the engine cancels the open linked tasks inside the same database transaction as the status change, for every caller (`lib/marketing/cancel-plan.mjs`, the `cancelsParent` branch in `lib/marketing/engine.mjs`).
    - A cancelled project also cancels the open tasks of content under it; the content keeps its status.
    - Finished, superseded and archived tasks, and tasks of other records, are never touched.
    - A duplicated task ID or a missing Cancelled status refuses the whole save.
    - Retrying the same request returns the stored receipt.
  - **Follow-up checks:** after the save, approval steps and the publishing queue are re-checked for the record and for every content item whose tasks changed (`settleCancellation` in `lib/studio/cancel-cascade.ts`). Anything unfinished is reported in the save notice and runs again when the record is read or repaired.
  - **Editor:** Complete or Cancel remaining tasks stays busy until the server confirms. The confirmed task statuses (`updatedTaskIds`, `cancelledTaskIds`) show at once through the save-queue overlay (`lib/save-queue.ts`).
  - **Cancelled work check (`/studio/cancelled`, owner only):**
    - The dry run (`GET /api/studio/cancelled`) lists cancelled items that still have open tasks, approval steps or publishing jobs, marking overdue, AI and approval tasks.
    - `?ids=` checks named items. A clean one that a screen still shows as open is a stale view.
    - Repair (`POST`) cancels exactly the task set the dry run showed (engine action `v4.cancelOpenLinkedTasks`, refused whole if anything changed), then settles approvals and queued posts and reports what is still open from a fresh read.
- **Tests:** `tests/cancel-atomic.mjs` (new, in `check`) and `tests/cancel-cascade.cjs` (rewritten).

## Departure safeguards and draft programs · 26 December 2026

Bass's approval A–H of 26 Dec. PR #598, main `2d98917`, Worker version `01d6ea1a-d536-41ce-80ea-213b412925e6` at 100% from 10:16 UTC; rollback `b0247b26-7fcb-42a1-84d5-d126eca5b431` (PR #596). The code ships the safeguards; every live configuration step stays with Codex in the Office UI.

**Departure stages** (`project_departure_stages`, additive, created in `ensureTripLinks` `project_trip_links_v2`)
- A departure is `draft`, `active` or `historical`.
- A new departure is a draft if its date is in the future, or history if the date is today or earlier. It is never active on creation.
- A departure with no stage row predates stages and counts as active. Production had 0 departures at release.
- **Make active** (`updateDeparture` `stage:'active'`) needs:
  - a future travel date;
  - a booking deadline that has not passed;
  - both maximum and minimum seats.

  An active departure cannot have a seat number cleared. Back to draft is allowed.
- **History** cannot be changed, activated or marked as going ahead. It can only be unlinked.
- **Going ahead** (`goStatus:'go'`) needs an active departure.
- `goSuggestion` returns `draft`, `historical` or `minimum_missing` instead of reporting the minimum as reached when it is not set.

**Type and date checks** (route, before anything is written)
- `checkDepartureTarget` refuses a trip that is not confirmed as `join`, so an unclassified trip like Doi Tung is refused.
- It also refuses a date that is not the start day of one of the trip's dated options (`tripOptionDays`, the same reading as checkout).
- The new `checkDeparture` action runs these checks before "Add date" creates a Studio Project. It also returns:
  - any existing departure on that date;
  - any unlinked Join Tour Project in the Project Sheet with that Departure Date.

  This lets staff link the existing Project instead of creating a duplicate. If the Sheet can't be read, Add date is refused.

**Live seats and checkout**
- `bookable`, `seatCheck` and `seatLimit` count only active departures.
- With live seats on, a draft or past departure is closed. A draft is never sold uncapped.
- With live seats off, which is every trip at release, nothing changes: what is on sale still comes only from the trip's own options.

**Screens**
- Trip editor and Project Departure panel show:
  - the stage;
  - warnings for missing seats and a deadline equal to the travel date;
  - why a draft can't be activated yet;
  - a Make active button.
- The Project popup offers confirmed join tours only.

**Draft programs** (`lib/programs/program-drafts.ts`, /programs "New draft program from a website trip", owner only)
- **What it copies:** the trip's title, place, itinerary, first cover image and the span of its option start days. Rates are left empty and nothing is invented.
- **What it writes:** an unpublished `tour_programs` row, one per source trip (`record.source = trip:<slug>`). The trip itself is not changed or linked.
- **Where an unrated program never appears:**
  - `programs()` without staff drops it, so the public list, group tour pages, partner rates and website quotes skip it even if it is marked published;
  - publishing it is refused;
  - an edit saves it unpublished.

**Tests**
- `tests/trip-project-links.cjs`, `tests/trip-links-route.cjs`, `tests/trip-live-seats.cjs` and `tests/three-flow-journey.cjs` cover stages, checks and seat behaviour.
- `tests/program-drafts.cjs` is new.

## Option dates use the start day; Apply saves ticked trips only · 26 December 2026

- `lib/website/option-dates.ts` `optionStartDay` is the one reader of a dated option label. Checkout (`model.ts` `optionDate`) and the migration review (`trip-migration.ts` `optionDay`) both call it. A range ("9-11 January 2027", "30 January - 1 February 2027") is its **start** day. Labels that are not real calendar dates, or ranges that end before they start, give nothing. Before this, the migration review suggested the range's last day (11 Jan) while bookings were on the first (9 Jan).
- "Bring existing trips onto Projects" shows a tick box for each trip it would save. Apply sends `only: [slugs]`, and the route refuses an Apply with nothing ticked (400). A trip left unticked keeps no type and is offered again next time. Bass's 26 Dec approval leaves Doi Tung Stargazing unticked.
- Tests: `tests/option-dates.mjs` covers every live label, other range forms, single dates and invalid dates. `tests/trip-migration.cjs` covers range suggestions, the selective Apply and the screen wiring.

## Program ↔ website trip link · 26 December 2026

- Until this change nothing mapped programs to trips. The 30 library programs (`tour_programs`) and the 15 website trips (`website_content` `trip:<slug>`) share no slug, and `project_trip_links` connects Projects to website trips, not to programs.
- `lib/programs/program-trip-links.ts` (pure: `checkLink`, `programKeys`, `inProgramScope`) and `program-trip-links-store.ts` (`program_trip_links`, M-2026-12-26-07). A website trip belongs to at most one program (primary key), so no booking counts under two programs. A program's own page is never linked, and nothing is inferred from names, URLs or dates.
- /programs shows "Website trips: Not linked" or the linked trips to report viewers. Link and unlink are a server action for owner, `operations.bookings` edit or `sales.pipeline` edit. The program's Performance panel then covers its key plus the linked trips' bookings, departures and visits. Choosing one trip in the panel shows that trip alone.
- Renames: `moveStatements` (kind `trip`) moves either side of the link.
- Tests: `three-flow-journey.cjs` shows a program as Not linked with no bookings. Once linked, every paid booking and the departure of the trip appear on it; a second program, a program page and unknown slugs are refused; the other program and unlinked trips stay separate; renames carry the link; unlinking clears it. `performance-panel-routes.mjs` checks the permission and the Not linked state.

## Approved money rules: refunds, net payments, add-ons, break-even · 26 December 2026

Bass approved these rules on 26 Dec 2026. Planner records only; refunds and payments are made in Stripe, never from Planner.
- Refunds: `lib/finance/refund-model.ts` (pure) and `lib/finance/refunds.ts` (`booking_refunds`, M-2026-12-26-05). `syncOrderRefunds` reads the payment's current refund list from Stripe (GET only, `readRefunds` in `lib/website/stripe-money.ts`) and upserts by refund id. Duplicates, partial and full refunds, and out-of-order or pending-then-succeeded events all settle to Stripe's state. Only succeeded refunds count, capped at the booking amount; another currency or an over-refund is reported, not subtracted. Triggers: the signed Stripe webhook (`charge.refunded`, `charge.refund.updated`, `refund.*`), and "Record refunds from Stripe" on Finance › Invoices & payments (`finance.invoices` edit, same origin). The booking's payment state never changes.
- Net payments: CRM spend, Customer 360 "Net payments" and the Customers summary (`customerValue` in `lib/crm/customer-value.ts`, money access only). They count distinct paid bookings per customer (links deduplicated), per currency, as verified payments less recorded refunds. Repeat customer means two or more paid bookings. Labelled as cash received, not accounting revenue.
- Add-ons: paid `tour-addon` commerce orders whose `website_order` is one of a departure's bookings show in their own Departure finance column, never in the booking total.
- Break-even: `lib/performance/break-even.ts` and `break-even-store.ts` (M-2026-12-26-06). Finance marks each approved Project cost as fixed or per-person (with how many people it covers) and confirms the price per person. The confirmation stores a fingerprint of the cost lines, marks and price, so any later change hides break-even until Finance confirms again. Cost lines reuse `financeSummary`'s counting and are refused if they do not add up to it. POST `/api/performance` needs `finance.expenses` edit plus the `finance.invoices` and `finance.budgets` views, from the same origin.
- Tests: `tests/approved-money-rules.mjs` (in check) covers the rules, with incomplete inputs for Standard, Join and Private. `three-flow-journey.cjs` covers the webhook, the Finance route, CRM value, add-ons and break-even end to end. `site-journey.cjs` covers the permission tiers for cost marks.

## Seat holds and departure finance (PRs 585–587) · 26 December 2026

- /sales-performance renders `app/sales-master/performance.tsx` (imported in `app/page.tsx` as `SalesPerformancePage`); the Program performance panel is there now. `tests/performance-panel-routes.mjs` follows each route to its component and fails if the panel is missing or sits in a file nothing imports.
- Seat holds: a held seat is still a `website_orders` row with `payment='pending'` (counted by `seatsFor`). With live seats on and a departure maximum, `createOrder(..., seatsMax)` inserts with `INSERT … SELECT … WHERE held + quantity <= max` in one statement and throws `SeatsFull` when nothing was stored. Checkout returns `booking=gone`; paying a join request reports the departure full and unlocks the request. `seatLimit()` in `lib/projects/trip-live-seats.ts` gives the maximum or null. Pending checkouts still stop counting only when Stripe expires the session or `cancelUnpaid` runs.
- Departure finance: `lib/performance/departure-finance.ts` (pure) and `departure-finance-store.ts` (read-only) list every `project_trip_links` Project with its paid bookings (join by trip and date, private by request), allocated `revenueLinks`, unallocated bookings, and cost and profit taken from `financeSummary`, never recomputed. Margin only when the Project's profit is final. Break-even stays null: Project expenses are not split into fixed and per-person costs, and no split is guessed. `/api/performance` includes it only with `finance.invoices`, `finance.expenses` and `finance.budgets`.

## Program performance and opt-in visits (PR 582) · 26 December 2026

- `lib/performance/report.ts` (`reportSQL`, `totals`): one read-only aggregate over `website_orders`, `website_requests` and `trip_types`, grouped by program key, travel date, flow and booking-page campaign. Paid means `payment='paid'` and not cancelled; payments in review are counted apart; a type nobody confirmed stays "Type unconfirmed". A request without a program key uses its kind, the same key its booking gets.
- `/api/performance` returns it to anyone with Sales, Operations, Marketing or Finance access; amounts only with `finance.invoices`. `app/performance/panel.tsx` shows it, collapsed, on Sales journey and targets, Marketing Overview, Operations trips and Finance payments.
- CRM: Performance tab; verified spend and lifecycle no longer count payments in review.
- Optional reading activity uses performance_program_day. Automatic counts use program_traffic_day as documented above.
- `tests/three-flow-journey.cjs` now checks the report against the three flows and against Finance's received money.
## Booking attribution (booking-page touch) · 26 December 2026

- `lib/performance/attribution.ts`: reads the utm labels of the page a booking or request form was sent from (same-site `Referer` only), cleans them to plain lower-case labels and stores compact JSON in a new `attribution` column on `website_orders` and `website_requests` (`""` = Not measured, never "direct").
- The column is added on first use by `ensureAttributionColumn` (PRAGMA check, then `ALTER TABLE … ADD COLUMN`, tolerant of a concurrent worker). Register entry M-2026-12-26-04.
- Payment checkout carries the labels through Google sign-in (packed with the choice and appended to the return address). A booking paid from a request copies the request's value. Bookings the team records by hand (payment links) stay `""`.
- Deliberately no new cookie or browser storage: the published Cookie Policy lists none for campaigns. First touch and last non-direct touch across visits need that policy change first.
- Tests: `tests/attribution.mjs` (in `npm run check`) and new assertions in `tests/site-journey.cjs` (QR checkout, forged referer, Google sign-in round trip, request form).

## Shared CRM, trip-type flag and integration docs · 26 December 2026

**CRM foundation** (PR #577)
- One customer or organisation record (`CUS-`/`ORG-` + 10 characters, permanent) in new D1 `crm_*` tables, created on first use.
- The records fill themselves by reading website sign-ins, devices, requests and orders. Throttled to once every 20 s.
- Never merges automatically: a shared email or phone with a different name becomes a "Possible duplicate". Merges keep a snapshot and can be undone.
- Opened from Sales › Customers & Contacts (`app/crm/*`, API `/api/crm`, page key `sales.crm`).
- Money is sent only to viewers with `website.bookings` or `finance.invoices`. Merging needs Sales head or admin.
- Contract: `docs/CRM-INTEGRATION.md`.

**Trip-type flag** (PR #578)
- Production `trip_types` is empty, so the Back Office showed every trip as Standard while the website lists 14 as Join Tour. That is the Chulabhorn Phatthana 9 mismatch.
- Unconfirmed types now show "Trip type not confirmed" on the Sales and Ops boards.
- The data fix is the existing audited step: Website › Trips › "Bring existing trips onto Projects" › Apply. It needs a signed-in Sales or admin user and has **not been run yet**.

**Integration docs:** `docs/integration/` holds the index, ownership, contracts for each module, release status and the Join Tours consolidation report. All six briefs (CRM, Program Master, Booking & Ops, Finance, Customer Experience, Marketing) are handled by one session, with one release process.

## Sales, Operations and Finance on the three trip flows · 25 December 2026

- **Later on 25 Dec 2026:** PRs #553–#559, #561 and #563 + #564 released one after another; then #566, #568, #571 and #573; live is `13044cef` (#573), rollback `5dbbfd02`.
- **Scheduling repair, 25 Dec 2026 (#563).** Result: the false orange "Production tasks incomplete" on 12 approved, scheduled plan posts and the false "Approve media" on 11 are gone (checked live on M305 and M308 after release). Engine: M305, the first plan-job publication, posted by its own schedule at 18:30 Bangkok, Meta postId 18379716661209245, https://www.instagram.com/p/DhXrQcGFhgg/. Read-only audit of 47 scheduled destinations before the change: 35 healthy, 12 display-only, 0 duplicates, 0 missing jobs, 0 invalidated approvals, 0 blockers. Blocker: no original development task was supplied for Update visible progress, so no business task was used for this note. Next: watch M308 (26 Dec 12:15) deliver the same way; the remaining 10 plan posts follow on their dates.
- **Sales off the old store (#564).** Copied on 25 Dec from the old store into D1: 4 itinerary requests (IDs kept) and the sales targets. The retire SQL can now run without losing them. Versions and rollbacks per PR are in `docs/migration/CUTOVER.md` under "Follow-up releases".
- **Sales menu (PR #558):** the Website manager is a Marketing category (Overview, Home & contact, Trips, Attractions, Articles, Pages: menu items opening parts of one Website page through `?view=`). Sales is grouped as Overview and Work hub; Customers (New trips & requests, Bookings, Payments, Chats, Product orders, Customers & contacts); Trip Manager (Proposals & quotations, Tour operation); Product Manager (Local Aroi, Local Alot, each with an Inventory tab). New trips & requests, Bookings and Proposals & quotations are one shared page (`app/sales/sales-desk.tsx`) with three tabs; a booking opens in a popup over the list. A request moves to Bookings by itself once it has an order. Leads is removed from menus, Marketing Overview and the permissions editor; the stored `marketing.leads` key is still parsed so saved access keeps loading. `/leads`, `/product-overview` and `/product-inventory` redirect.
- **Publishing status consistency (PR fix/schedule-status):** a post the server has approved and scheduled is never overridden by the content's own readiness (`contentSignal` in `lib/studio/content-plan.ts`), and `contentReadiness` counts Approved/Scheduled/Publishing as production done (`PRODUCTION_DONE`, `lib/studio/workflow.ts`). Calendar tones: grey pending, purple approval, orange urgent (a real gap within 24 h, with where to fix it), blue ready, blue spinning publishing, green published, red failed/overdue (10-minute scheduler grace), none when cancelled. A final approval ("Approve & schedule", `studio_publish_approvals`) that still matches the current package counts as media and destination approval on every screen (`lib/studio/publishing/final-approval.ts`, read-only `finalApprovalState` in plan-service, returned by the assets, destinations and publishing GET routes); media it did not cover keeps "Approve media". Nothing in this change creates, cancels or runs a publishing job. Audit: `node scripts/audit-publishing.cjs <folder of d1 --json exports>`. Tests: `tests/schedule-consistency.mjs`, `tests/publishing-duplicates.cjs`.
- **Booking payment link (PR #561):** Sales › "Record a booking" (`app/sales/record-booking.tsx`) saves an unpaid D1 booking priced from the trip (a different total needs a reason, kept in the staff note with who set it). The booking popup's Payment link section (`app/website/payment-link.tsx`) makes one link per booking (`website_pay_links`, `lib/website/pay-links.ts`); "New link" closes the old one. The QR opens `/pay/<32-char token>` on the website (`proxy.ts` → `app/api/site/pay`): GET only shows the booking, POST opens Stripe checkout for the stored amount, closing any older session first; the booking is tied to the device only once that payment settles (see "Security review"). The existing webhook marks it paid. Traveller details then asks someone without an account to sign in with Google (`signIn` in `lib/website/traveller-form.ts`), which moves the booking into their account. The Planner sends nothing. Needs Bookings edit access. Tests: `tests/payment-links.cjs` (in `check:cloudflare`).
- **Payment links by Sales, trip questions and the Stripe sales report (not released yet):**
  - **Form:** Sales › "New payment link" (was "Record a booking"). A website trip, or "My own trip", which Sales writes (name, date, size, total, details; stored under slug `private`). Up to 10 trips can be paid in one link. A website trip's price comes from the trip; Sales can take a discount off each trip in baht or percent. Seller and company are in D1 `staff_sales`, and each trip (price, discount, details, photos) in `staff_sale_trips` (`lib/website/staff-sales.ts`). A booking of several trips is one order under slug `private`; seat counts read its trips from `staff_sale_trips`. Saving also makes the link and puts the customer and company in Customers (`placeSale` in `lib/crm/store.ts`).
  - **Link:** `https://qt.localalike.com/<token>` (`quoteSite` in `proxy.ts`; nothing else answers on that host). `/pay/<token>` on www still works. Each press of Pay closes the older Stripe page and opens a new 35-minute one. An own trip stays payable until paid or cancelled; a website trip still closes with its travel date. After paying, Stripe returns to `www/pay/done?s=`, where `welcomePayer` opens the booking to that browser for up to an hour after the payment. The page never shows the customer's name, email or phone.
  - **Before release:** `qt.localalike.com` has no DNS record. It needs a custom domain on the Pages project `localalike-planner-gateway` and a deployment of the gateway (its host list now includes qt). Release the Worker first, then the gateway, then the domain: links made before that do not open.
  - **Seats:** Sales may sell more than the seats left. The form warns (`seatWarning` in `lib/website/pay-seats.ts`), the team note records it, and full seats never close a Sales link. Sales can also choose not to take the seats off the website (`holds=0`): those travellers still count on the departure, but not against the seats customers see. Customers on the website are still refused when a day is full.
  - **Trip questions:** Program popup › Questions (`lib/website/trip-questions.ts`, `trip-questions-store.ts`, D1 `trip_questions`). Key `*` is the default for trips without their own set. Asked on the traveller page and each traveller's own link; answers are kept with the wording that was asked, inside `website_travellers`.
  - **Stripe sales report:** Finance › Bank transfers › Sales report, for Finance and Admins only (`lib/finance/stripe-sales.ts`, `app/api/finance/stripe-sales`). Sales and refunds are copied once into D1 `stripe_sales`; `stripe_sales_sync` remembers where the copy stopped, and later reads ask Stripe only from a day before the newest line. The page copies when the last copy is over an hour old, or on the button; there is no scheduled job. Trip and seller of a payment outside the website are typed in (`stripe_sales_notes`).
  - Test: `tests/staff-sales.cjs`.
- **Released 25 Dec 2026:** PR #551, main `c4ab1845`, Worker version `522d3e20-3bc1-4228-bd31-376a8e176507` at 100%. Workers Builds candidate, staged at 0% and tested through `www2.localalike.com` with the version-override header. Pages, trip pages and auth refusals matched live; the new APIs answered 401/403 signed out. Rollback: `530915a2-5a17-42f8-be12-cbd05fa59469`.
- **Sales › Trips & requests** (`app/sales/journey-board.tsx`, `/api/sales/journey`, model `lib/website/journey-model.ts`) replaces the Sales Pipeline page. It lists Standard, Join and Private flows with one "Next" line each. "Take it" stores the owner's email in D1 (`website_requests.booking`, `website_order_links`) and never writes the Supabase Sales master. Join dates that reach their minimum publish one price to everyone waiting.
- **Operations › Tour operations, Project portfolio, Project reports** (`app/operations/trips-board.tsx`, `/api/operations/trips`) and **Finance › Invoices & Payments** (`app/finance/payments-board.tsx`, `/api/finance/payments`) read paid website bookings, their requests and linked Projects. One read lives in `lib/website/delivery.ts` and the rules in `lib/website/delivery-model.ts`. They write nothing and add no tables. Project finance receipts are paid bookings (`ORDER:<id>`).
- **Itinerary and Sales Performance run on D1** (branch feat/sales-off-old-store). Itinerary requests live in `itineraries` + `itinerary_events` (`lib/website/itineraries.ts`, rules in `itinerary-model.ts`, API `/api/itineraries?module=salesItinerary|operationsItinerary`, same Sales/Operations split and access keys as before). A booking is a website request (not withdrawn, not plain interest) or a paid website booking; one itinerary per booking. Private documents keep the `/api/sales-master/files` path, now checked against D1. Sales Performance (`/api/sales-performance`, `lib/website/sales-performance*.ts`) counts paid website bookings as wins on their payment date, published unaccepted proposals as open pipeline and cancelled bookings or withdrawn requests as lost; cost and confidence are not recorded for website bookings, so profit, margin and the weighted forecast show as unknown. Targets are in `sales_targets`; this month's pipeline is snapshotted in `sales_month_snapshots` on each read. Each page offers a one-time **Copy from the old store** while it has no records (keeps IDs; changes nothing in the old store). The old booking workspace (and the unmounted pipeline page, customer panel and quality panel only it used) is removed: bookings open in the D1 booking popup on the Sales desk, which also accepts `?booking=<order id>`. Itinerary record sharing has a D1 adapter (`sales.ITINERARY BOARD` in `lib/sharing/adapters.ts`, allowlisted fields only; issuing a share needs Sales Itinerary edit), and Company pages' sales and bookings sources read D1 through `readJourney` (`lib/website/journey.ts`, `journeySources`). Responsibilities (follow-ups and notices), request sources, the work feed and project link options read D1 through `lib/website/sales-work.ts` (`salesWork`, `salesSourceExists`, `salesCustomers`); keys keep the `sales-master:<TABLE>:<id>` form with website request, order and itinerary ids. `/api/sales-pipeline`, the old itinerary page, record form, automation panel and `lib/sales-master/legacy.ts` are removed. Nothing reads the old store any more. Its code is removed: `/api/sales-master` (data, automation, runner), `lib/sales-master/server`, the `database-*` engine, automation, quality and fresh-read modules, the one-time copy buttons (the copies were made on 25 Dec 2026), the Vercel-only `/migration-check` page, `scripts/sales-migration/` and their tests. The old store's record-sharing adapters are no longer registered. Kept: `/api/sales-master/files` (itinerary documents in R2), `lib/sales-master/model`, `journey` and `performance` (shapes and calculations used on D1 data), and `apps-script/` (the original Google Sheet backend). The Supabase `sales_runtime` and `sales_private` rows were deleted on 26 Dec 2026 with `supabase/manual/retire-sales-records-2026-12-25.sql` (all counts 0 afterwards).
- `supabase/manual/retire-sales-records-2026-12-25.sql` (the owner-approved deletion of the old Sales master rows) **was run on 26 Dec 2026** by a Supabase admin, including the optional `sales_private` import archive. Counts afterwards: `sales_runtime.records`, `write_receipts`, `sales_private.source_rows`, `source_tables`, `reconciliation_reports` and `import_runs` all 0. Schemas, tables, functions and the `localalike_sales_server` role were kept on purpose (`work_runtime.reference_snapshot` still queries `sales_runtime.records`; the role serves Marketing, Work and Sharing). The original Google Sheet and the owner's own backup are the only copies of the old data.
- **Not checked signed in.** Project receipts linked to old pipeline payments show "Source unavailable".
- **Earlier the same day:** PR #547 (join-tour date picker shows seats left), main `b2f8986`, Worker `530915a2-5a17-42f8-be12-cbd05fa59469`, staged at 0% and then 100%. Rollback: `f92837a5-63a9-4848-a859-57c5b7be0719`.

## Account pages in every language · 25 December 2026

- **Released 25 Dec 2026:** PR #540, main `5b5c543f`, Worker version `f92837a5-63a9-4848-a859-57c5b7be0719` at 100% (Workers Builds candidate, bindings and runtime identical to the version it replaced). Rollback: `4bfad3a8-7cee-4746-beaf-30531b59a593`.
- Points, rewards, missions, invites, reviews, affiliate, help, My trips, the traveller form and the booking form's coupon and points box are translated into the 36 languages other than English and Thai. Use `words(ctx)` in `lib/website/render.ts` for sentences that contain names, dates or amounts.
- `tests/site-language.mjs` fails if a full sentence on these pages stays in English or a number is lost in translation.
- **Checked live, signed out:** the account pages in 7 languages and the booking form in 4. Not checked signed in, in Safari or on a real phone. Not reviewed by native speakers. The coupon and points rejection messages from `lib/promotions/checkout.ts` are still English.

## My Approvals deadlines, 25 December 2026

PR #548, main 10f50fb, Cloudflare Worker 4bfad3a8-7cee-4746-beaf-30531b59a593 at 100%. Rollback 2231b68d-6e10-4e92-8b46-e849bb7ef83e. Approval rows prefer the linked Tracker deadline and fall back to the review due date. Verified the signed-in list after reload. No database or publishing changes.

## Trip types on shared Projects (Stages 1–5) · 24 December 2026

- **Released 24 Dec 2026:** PRs #541–#545, main `0f3addc3`, Worker version `2231b68d-6e10-4e92-8b46-e849bb7ef83e` at 100%. It's a Workers Builds candidate, staged at 0% and tested through `www2.localalike.com` with the version-override header. Its bindings, compatibility date and flags are identical to the version it replaced. Rollback: `91673420-1a51-4e11-9abf-880a21ee5c9e`.
  - **#541:** link tables. `lib/projects/trip-links-*.ts`.
  - **#542:** Operations in Website → Trips (trip type, departures, Add date) and the Departure panel in the Join Tour Project popup. `app/website/trip-departures.tsx`, `app/api/trip-links/route.ts`.
  - **#543:** Add to Sales can create a Project. `lib/projects/trip-auto.ts`. The Standard and Private switches start off.
  - **#544:** "Bring existing trips onto Projects" review. `lib/projects/trip-migration.ts`. It's a dry run until Apply, and Apply saves only the decided trip types.
  - **#545:** live seats on the trip page with a per-trip switch, off by default. `lib/projects/trip-live-seats.ts`. Checkout refuses a full or closed departure before any order.
  - **New D1 tables, created on first use:** `project_trip_links`, `project_departures`, `project_proposals`, `trip_types`, `trip_project_settings`, `trip_live_seats`. No Sheet column, formula or existing row changes. Older code ignores these tables. Keep them on rollback.
  - **Nothing changes on its own.** Every switch is off, no trip type is saved until staff press Apply, and no Projects or links are made automatically.
  - **Workers Builds didn't produce candidates for #543 and #544.** `tests/site-journey.cjs` (part of `check:cloudflare`) couldn't load the Studio server module the requests route now imports. #545 stubs it.
  - **Testing tip:** in Windows PowerShell 5.1, pass the override header to `curl.exe` from a config file (`-K`). The inline form loses its inner quotes and silently reaches the live version.
  - **Checked:** the new API answers 401 signed out (404 on the old version), a cross-site POST is refused (403), and trip pages differ from the old version by one blank line. After promotion, the API answers 401 on www2, planner and office. Not clicked through signed in, and no switch was turned on.
## Website menus in every language, account pages and search bar · 24 December 2026

- **Released 24 Dec 2026:** PR #536, main `00781348`, Worker version `91673420-1a51-4e11-9abf-880a21ee5c9e` at 100% (Workers Builds candidate, bindings identical to the version it replaced). Rollback: `e221b0e8-7b57-4456-ae39-a7ec417845b7`.
  - Main and account menu wording is in `lib/website/languages/*.json`, `translations-more.ts` and the Thai list in `language.ts`. New menu text needs all of them: `tests/site-language.mjs` fails if a menu phrase stays in English.
  - Account pages have no side menu on computers; `.member-nav` is a drop-down shown only where `.acct-panel` is not (touch, or 1080px and narrower).
  - Checked live: every menu in th, de, fr, ja, ru and ar, the search bar and the invite page. Not checked in Safari or on a real phone; translations are not reviewed by native speakers.

## Conditional auto-publishing · 24 December 2026

- **Released 24 Dec 2026:** PR #537, main `bc20ef9f`, Worker version `e221b0e8-7b57-4456-ae39-a7ec417845b7` at 100% (Workers Builds candidate, tested at 0% with the version-override header). Rollback: `eab4c2d1-cd37-4b89-b7be-0a5a1094db4f`. Scheduler Worker `localalike-planner` redeployed with `wrangler deploy` (crons unchanged) as `09fc5369-f9e3-4fcf-93a0-d7cdb9d14688`; rollback `cceeef01-2606-4728-9f17-1b32926d739a`.
  - Publishing schedule card on content Tasks tabs; Final creative & auto-publish approval (`final_publish`), with Approve & schedule recording the exact package; queueing once required tasks are done; invalidation on material changes; Missed, 24h/4h in-app notices, 20:00 Bangkok read-only Meta history check. Rules in `lib/studio/publishing/plan.ts`, server flow in `plan-service.ts`, tests in `tests/publish-plans.cjs`.
  - New D1 tables `studio_publish_approvals`, `studio_plan_state`, `studio_plan_events` are created on first use (none existed at release). The scheduler sends a signed `sweep:` body every 15 minutes (minute % 15 = 7); it skips until `studio_plan_state` exists. Health key: `scheduler:health:publish-plans`.
  - Nothing existing changes on its own. Open Final creative requests get an Upgrade request button; the 12 pending Instagram reviews were not touched. Manual posts get no schedule state or notices. AI agents cannot decide approvals.
  - Checked: new endpoints answer 401 only on the staged version, then live; unsigned sweep refused (401). Not clicked through signed in; no live post was made.
## Planner-wide popup rules · 24 December 2026

- **Released 24 Dec 2026:** PR #534, main `a837ed95`, Worker version `eab4c2d1-cd37-4b89-b7be-0a5a1094db4f` at 100% (Workers Builds candidate, tested at 0% with the version-override header). Rollback: `7e182814-1dbf-45ac-8f80-ca2eec90e3d6`.
  - Review on My Approvals and other work views opens the record popup over the page, on the approval's card (`app/studio/studio-page.tsx`), instead of navigating to `/studio`.
  - Work hub › Add › Assign work opens the shared request popup with the hub's department set; the old dialog with a second popup is gone. The request form asks for the department first, lists that department's types plus Other, and has Request / Attachments / More options tabs.
  - Menu: chevrons, stars, unread dots and project counts centre 16px from the row's right edge (22px on phones); menu rows can no longer grow wider than the menu.
  - Approval decision inside a task card: no repeated title, approver, deadline or close button, and no inner border; the card's expand control closes it.
  - Checked: staged stylesheet carries the new rules only with the override header; live serves it after promotion. Not clicked through signed in, and not checked on a real phone.
- **Released 24 Dec 2026:** PR #532, main `72f35136`, Worker version `7e182814-1dbf-45ac-8f80-ca2eec90e3d6` at 100% (Workers Builds candidate, bindings identical to the previous version, not staged at 0%). Rollback: `c530a26c-0b65-4910-bff0-fb5c90610e03`.
  - Website only, `ASSET_VERSION` 47. Partner, award and review rows keep moving under the mouse with reduced motion on. Experience cards and Services panels keep one height when the choice changes. The main menu stays open on the way down to its panel. Without the ring, the hero photographs run off both sides.
  - Checked live in Edge at 1615 and 375 wide: rows, every category, no sideways scrolling. Menus checked at 1366, 1500 (Arabic) and 1900 wide. My Trips, office, planner and `go.localalike.com/prj035survey` answer. Not checked in Safari or on a real phone.
  - Open: the text of the five main menu dropdowns is mostly English in the 29 added languages.

- **Released 24 Dec 2026:** PR #530, main `b03f012a`, Worker version `c530a26c-0b65-4910-bff0-fb5c90610e03` at 100% (Workers Builds candidate, tested at 0% with the version-override header). Rollback: `5fac1e27-6496-4420-94a0-af2d66eb4432`.
- Rules for the whole planner: a popup opens over the page you are on (no page switch), and the page behind it is blurred. Shared overlays blur through `components/ui/*` plus one rule in `app/design-system.css` that also covers custom backdrops.
- Approvals open on their own task card (`ApprovalReview inCard` in `app/studio/record-editor.tsx`). Work-list and inbox record links add `item`/`tab`/`approval` to the current URL. `syncStudioLocation` in `app/page.tsx` ignores those keys, so the page under the popup stays. `openInPlace` handles inbox links.
- Assign work is one popup: `app/assignments/assign-work-popup.tsx` (`openAssignWork(start)` fires `la-assign-work`, and the app shell mounts the popup once). `/assign-work` links open it over My Tasks.
- Projects page: Add project opens the editor in place, and a Studio view option links to `/studio?types=Projects&all=1`. In the menu, projects with no lead department count as Marketing.
## Department projects by category · 24 December 2026

- **Released 24 Dec 2026:** PR #528, main `5b1471bd`, Worker version `5fac1e27-6496-4420-94a0-af2d66eb4432` at 100% (Workers Builds candidate, tested at 0% with the version-override header). Rollback: `1ad4e0d4-f52e-4c06-9875-8b3615f04350`.
- Each department's Projects page (`/studio?types=Projects`, other departments add `&department=<name>`; `app/studio/projects-home.tsx`) shows its categories as folders or all projects as a list. A department sees projects it leads; projects with no lead department count as Marketing's.
- Categories carry an `icon` (one of `CATEGORY_ICONS` in `lib/projects/category-catalog.ts`). Catalog action `icon` is Owner/Admin only; `add` may include an icon. Page-level catalog changes use `/api/projects/categories` (`writeCategoryCatalog` in `lib/projects/store.ts`, same lock, receipts and audit as project saves; admin = `canManageRoles`).
- Marketing menu: one Projects block (All projects, key categories, then Exhibitions & booths and Join tours as category rows with counts from `GET /api/studio?mode=menu` `kinds`). Exhibitions and join tours stay their own Project Types, pages and permissions. Task Management left the menu (route kept).
- Inside a focused project, New Record offers Content and Tasks only, linked to that project.
- Project progress: the second bar is the chosen KPI only; no pax fallback for projects (`lib/studio/participants.ts`). Exhibitions keep pax.
- Not checked signed-in on screen after release.

## Member and promotions programme · 24 December 2026

- **Released 24 Dec 2026:** PR #526, main `089e3ca7`, Worker version `1ad4e0d4-f52e-4c06-9875-8b3615f04350` at 100% (Workers Builds candidate, tested at 0% through `www2.localalike.com` with the `Cloudflare-Workers-Version-Overrides` header). Rollback: `948062b1-2c57-4ae6-b07a-1fa120bd0fb2`.
- Contents: key categories in each department's menu; website mega menus, account dropdown and the Marketing Promotions page; one coupon plus points at checkout; earning points, missions and member pages; the affiliate program. Spec and rules: `docs/MEMBER-PROMOTIONS.md`. Tests: `node tests/promotions.cjs`.
- New D1 tables `promo_*` are created on first use (`oncePerDatabase`); no migration step.
- Affiliate payouts are a prepared list only. The site moves no money, stores no bank details and sends no emails.
- Not yet checked after release: the back-office Affiliates tab on screen, and a signed-in customer flow on the live site.

## People status, Work hub adding, project departments and important dates · 24 December 2026

- **Released 24 Dec 2026:** PR #524, main `70b3ce3f`, Worker version `948062b1-2c57-4ae6-b07a-1fa120bd0fb2` at 100% (Workers Builds candidate; bindings, compatibility date and flags identical to live). Rollback: `71dfe65d-cf75-4128-83c8-fb083ad54224`.
- **Checked:** `npm run check` and CI passed. `npm run check:cloudflare` passed every test; its local build step failed with the known `EPERM symlink` in a linked-`node_modules` worktree (the Workers Builds build succeeded). After promotion, `office.localalike.com` `/`, `/studio`, `/people` and `/projects` returned 200; `/api/me`, `/api/studio`, `/api/people` and `/api/studio/project-settings` returned 401 signed out; a 45-second error tail was empty. Before release, 0 of 23 `people_profiles` were Inactive or Resigned, so nobody lost access. Not checked: anything behind sign-in on production.

- **Assigned to picker** shows the chosen name. Inside task rows the trigger is no longer squashed to 30px. The list scrolls inside popups (the Popover is `modal`).
- **Account status** can be Active, On leave, Inactive or Resigned. **Inactive and Resigned remove all site access**: `lib/access.ts` `memberRow` ignores the members row when `people_profiles.data.status` is one of those. The owner is not affected. A database without `people_profiles` falls back to the plain members query. People listed only in the team directory, with no work email, now save under `team:<directory id>`. This fixes the "Choose a person." error.
- **Owner and HR** (`caps.org`) can correct a person's display name, nickname, contact number, work contact, introduction and skills: POST `/api/people` `{action:'profile'}` with `cleanProfile(...,'hr')`. The person can still change them in My profile.
- **Work hub Add** always offers Add task and Add project. Adding loads full `/api/studio` data so the editor opens in place.
- **People › Projects** lists active projects only, grouped by the project's lead department.
- **Projects:**
  - A project keeps one lead department once it has one; the server refuses to clear it.
  - Only people whose People department, or "also in" department, matches can make a department the lead. Admins can too. Everyone else can only share the project with it.
  - "Shared with departments" has no limit.
  - Categories can belong to a department. Anyone who can edit the project can type a new one: category catalog action `add`, role `Editor`. Renaming, archiving and reordering stay with the Owner and Admins.
- **Important dates and one progress highlight** (`lib/projects/important-dates.ts`):
  - Project settings gain `importantDates[]` (date, title, icon, colour; any number) and `kpiHighlight` (label, current, target, unit).
  - `/api/studio` attaches both to Project rows. Studio cards and the calendar show the dates with their icon and colour. The progress bar shows the highlight in place of the pax columns.
  - Restricted project editors may change important dates only where they can edit the timeline. They never see the highlight.
  - Join Tour details no longer list Departure Date, Booking Deadline or Min/Max/Confirmed Pax by default. Values already filled in still show under Additional details. The sheet columns are unchanged.
- **Key categories in the menu** (follow-up, branch `feat/my-work-shared-studio`, not released yet):
  - A key category is a top-level project category. A sub-category names its key category in `parent` (one level only) and takes its department. Names are unique among key categories, and among the sub-categories of one key category.
  - Project settings gain `subcategoryId`; the server refuses a sub-category that is not under the project's key category, and a sub-category chosen as the project category.
  - The sidebar lists each department's key categories under its projects ("Project categories"), with a count of the projects the person can already see: `GET /api/studio?mode=menu` uses the same `filterProjects` visibility as Studio (`lib/projects/key-categories.ts` `keyCategoryMenu`). A department's own key categories show at once; shared ones show once the department leads a project in them. Sub-categories never appear in the menu.
  - A key category opens `/studio?types=Projects&category=<id>`: the project popup lists only that category's projects, with its sub-categories as filters. Project setup has a Sub-category select where anyone who can edit the project can type a new one. New project records offer key categories only.

## Departments, people and AI as one team · 24 December 2026

- **What changed (PR #522 and the follow-up PR):**
  - Every default department is always listed, even with nobody in it. One person can belong to several departments (`otherDepartments` on the People profile); a department has at most 2 leads (`MAX_DEPARTMENT_LEADS`, enforced on save). Project people, external collaborators included, are listed under the project's department.
  - One department list: Assign work, People defaults and head acceptance name the same nine, in order (a test keeps them equal). Departments added in People & Access appear in the shared picker.
  - Tasks keep the department they were assigned under (`lib/work/task-departments.ts`, D1 `task_departments`); Work hubs read it, so a task stays with its department when the person moves. `POST /api/work/task-department` changes it (Task Tracker edit access).
  - One picker for who does or approves work (`app/studio/person-picker.tsx`): Department › Team › people with each department's AI members. Used for a task's Assigned to and every approver box (approvers: only people allowed to approve). AI task rows show the agent and the accountable person.
  - AI members are part of the team in People & Access: listed in the directory and under their department in the org chart (`lib/workforce/roster.ts`, from the same charter AI Office saves to). Each opens its settings in AI Office (`/ai-workforce?agent=<id>`).
  - Department Work hubs have one Add button: Assign work (a popup, the hub's department first), Add task (saved to the hub's department), Add project, and Add content on Marketing. Website requests and Sales links are no longer drawn on the Sales Work Hub.
  - Quieter AI task card gradient; the approval "Block the following steps" checkbox is a normal-size row.
  - Live data: departments were set for 10 People profiles (10 `people_audit` rows, actor `claude-code`); the previous values were all empty.
- **Released 24 Dec 2026:** main `01c11048`, Worker version `71dfe65d-cf75-4128-83c8-fb083ad54224` at 100% (Workers Builds candidate; bindings, compatibility date and flags identical to live). Rollback: `84af6d62-5d6e-4dab-836b-d91085608753`.
- **Checked:** `npm run check` and CI passed. After promotion, signed out: `/api/work/assign-options`, `/api/people`, `/api/approvals` and `POST /api/work/task-department` return 401; `/sign-in`, `/studio`, `/people`, `/marketing-work`, `/sales-work`, `/ai-workforce` return 200; a 75-second error tail was empty.
- **Not yet checked signed in in production:** the picker, approver boxes, Work hub Add menu and Assign work popup, AI members in People. No signed-in browser was available.
- **Not in this release:** moving the Team Directory sheet into People & Access and removing the sheet (needs the owner's confirmation of exactly what is removed); Jusmine's removal and Kunkorn's site access (awaiting confirmation).

## One task ecosystem · 23 December 2026

- **What changed (PR #520):**
  - Cancelling content or a project cancels every open linked task (ordinary, approval, AI). A cancelled project also cancels the open tasks of content under it; the content keeps its status (`lib/studio/cancel-cascade.ts`). Both cancel paths list the tasks first; the save notice reports the count. Since 26 December the tasks change in the same transaction as the record (see "Cancelled content leaves no open work").
  - Approval steps are orange, AI tasks use the AI gradient and the agent's head (`app/studio/task-kind.tsx`, `task-kinds.css`).
  - AI agents belong to the staff departments (`HOME_DEPARTMENT` in `lib/workforce/supervision.ts`); AI tasks show on their department's Work hub, and on Marketing's when linked to a marketing record.
  - Requests I sent and Approvals (`/my-approvals`) render the shared Studio page (list view, completed hidden). The classic request workspace stays reachable for incoming, drafts and details.
  - AI work returned for review becomes a shared approval step (`lib/approvals/ai-sync.ts`, approver = Marketing Lead as AI Workforce requires). Decisions go through AI Workforce first. Steps for AI work already in review are created on first read of Approvals, My tasks or the record.
  - Add step offers Task for a person (department or active project → person) and Task for AI (department → agent). New read-only `GET /api/work/assign-options`.
  - Workflow templates gain a `department` scope: members use, only that department's heads or admins save/delete (`lib/approvals/template-departments.ts`).
- **Released 23 Dec 2026:** main `cebdeaa7`, Worker version `84af6d62-5d6e-4dab-836b-d91085608753` at 100% (Workers Builds candidate; bindings, compatibility date and flags identical to live). Rollback: `80f6cd37-871e-434f-9a61-9d17c9f6b3b4`.
- **Checked:** `npm run check` and CI passed. `npm run check:cloudflare` passed every test; its local build step failed with the known `EPERM symlink` in a linked-`node_modules` worktree (the Workers Builds build succeeded).
  - Staged at 0% first, but the version override header did not reach it through office.localalike.com (the new `/api/work/assign-options` answered 404 with the header), confirming the 22 Dec note: 0% cannot be checked through the gateway.
  - After promotion, signed out: `/api/work/assign-options`, `/api/work/studio`, `/api/approvals`, `/api/workflow-templates`, `/api/workforce` return 401 on office and planner; `/sign-in`, `/my-approvals`, `/my-requests`, `/studio` return 200 (planner redirects to office); the shared bundle contains the new cancel notice text; sign-in page has no console errors; an 80-second error tail was empty.
- **Not yet checked signed in in production:** the Studio screens (Add step types, AI approval card, cancel dialogs, department templates) and the AI approval step backfill. No signed-in browser was available.

## Project collaborators can create content again · 23 December 2026

- **Problem:** a project collaborator who left Project on "Select…" when creating content was refused with "check your access". The server could not tell the project, so it skipped the project grant and fell back to page permissions.
- **Fix:**
  - New content from an account limited to exactly one project now belongs to that project (`grantWrite` in `lib/projects/grant-studio.ts`). Staff with wider access are unchanged.
  - The project page pre-fills Project on new content.
  - The content popup's empty name box is now visible without focus: placeholder "Name this content" and a dashed outline.
- **Released 23 Dec 2026:** PR #518, main `6e222e6`, Worker version `80f6cd37-871e-434f-9a61-9d17c9f6b3b4` at 100%. Rollback: `863a8628-0d61-4326-98a6-b9ceefd847c7`.
- **Checked after promotion, signed out:** pages 200, APIs 401, the live bundle contains the new placeholder, and a 75-second error tail was empty.
- **Not yet confirmed:** the PRJ035 collaborator's real retry.

## Shared approval steps and workflow templates · 23 December 2026

- **What it is:** approval is now a task type in the existing timeline. Studio Tasks has `+ Add step ▾` / `+ Insert step ▾` with Task, Approval request and From template.
- **Where it lives:** an approval is a Tracker task (Workflow Stage `Approval`) plus one D1 row in `task_approvals`, keyed by the task ID. History is in `task_approval_events`, templates in `workflow_templates`. The migration id is `task_approvals_v1` and it only adds tables.
- **How it works:**
  - Planned approvals activate exactly once, from task saves (compare-and-set). There is no polling.
  - Decisions are made only by the assigned approver, on the current revision. Requesting changes reopens only the chosen tasks and starts a new round on the same step.
  - Generic completion, cascades and group completion never decide an approval.
  - A publishing approval is completed by Save + Approve Auto-post, once per destination, and never publishes.
- **Code and tests:** `lib/approvals/*`, `app/api/approvals`, `app/api/workflow-templates`, `app/studio/approval-step.tsx`. Tests are in `tests/task-approvals.cjs`, which is part of `npm run check`.
- **Released 23 Dec 2026:**
  - PR #516 went live at 100% as Worker version `863a8628-0d61-4326-98a6-b9ceefd847c7`, from main `fc8e762`. Rollback: `41ed906b-2436-48bb-a2f0-795cc38d75eb`.
  - The candidate came from Workers Builds. Its bindings match production.
  - Checked after promotion, signed out: `/api/approvals` and `/api/workflow-templates` return 401 (they were 404 before), `/studio`, `/signin` and `/my-approvals` return 200, and a 75-second error tail was empty.
  - Not yet checked signed in in production.
  - The D1 tables are created on first use (`task_approvals_v1`).
- **Details and follow-ups:** [SHARED-TASK-APPROVALS.md](SHARED-TASK-APPROVALS.md). The My Tasks filter and the `/my-approvals` consolidation are for AI 5. Multiple approvers and other domains' adapters are still to do.

## Project access: one shared Studio, roles and publishing authority · 23 December 2026

Project collaborators (`__directProjects`) now use the same Studio as staff, limited to their project. `/studio/project` renders the shared `StudioPage`; reads and saves go through `/api/studio` (grant path in `lib/projects/grant-studio.ts`). The simplified project editor, `/api/project-editor` and `lib/projects/editor-policy.ts` are removed. Do not add a separate editor for collaborators: extend the grant path instead. See [PROJECT-FUNCTION-ACCESS.md](PROJECT-FUNCTION-ACCESS.md).

- Manage Access was redesigned: people list, roles, a per-person permissions screen, previews calculated by the server, bulk changes, a review step, conflict detection, read-back after saving and an Access history tab.
- Roles: Project Manager, Project Editor, Content Editor (default), Content Editor & Publisher, Task Editor, Contributor, Viewer, Finance & KPI Reviewer. New sensitive function: Financial records (invoices).
- Publishing authority: two per-person, per-project switches (approve media and auto-post; publish now and cancel), off by default. Existing collaborators were not given authority.
- Access duration: Until project ends (follows End Date), No expiry, or a custom date. Never extended automatically.
- Storage: D1 `project_function_access` gains `authority_json` and `duration` (created on first use, only adds data). A grant with no row acts as Project Editor with no expiry.
- Rollback: deploy the previous Worker version. Older code ignores the new columns; grants in `members` still work.
- Tests: `node tests/project-function-access.cjs` and `node tests/project-scoped-access.cjs` (`npm run test:project-scope`).
- Released 23 December 2026: PR #513, source `6bafb2f210b4918e48edc31cbd3927b6981f5874`, Worker version `41ed906b-2436-48bb-a2f0-795cc38d75eb` (Workers Builds from `main`). Rollback: `npx wrangler versions deploy ed28331a-a92d-4fc6-bb45-95a1e004ea83@100% --config cloudflare/wrangler.web.jsonc -y`. Checked at 0% with the override header and again at 100%: pages load, signed-out access and Studio APIs answer 401, `/api/project-editor` is gone (404). `www2.localalike.com/en` answers 404 on both versions; this was already the case before the release.
- PRJ035 after release (read-only D1 check): six collaborators still hold only `__directProjects:["PRJ035"]` with no Studio page access and no `project_function_access` rows, so they act as Project Editor (KPIs, budget, finance, Manage Access and publishing closed). The project owner keeps `__projectOwners` and finance read. No access was saved; the access tables are created the first time someone saves in Manage Access. One collaborator's staff role also grants `marketing.reports` read, which may show KPI figures outside the project. Review that separately.

## Back office and website addresses · 20 December 2026

Three addresses reach the same Worker (`localalike-planner-web`): `planner.localalike.com`, `office.localalike.com` (the back office) and `www2.localalike.com` (the public website at its root, not offered to search engines). DNS for localalike.com is at NS1, not Cloudflare, so a hostname cannot be attached to the Worker directly: all three are custom domains of the Pages project `localalike-planner-gateway`.

- **Gateway changed.** It used to forward only the Planner hostname and answer 404 for the rest; its source was not kept. It now forwards the three hostnames unchanged. Source: `cloudflare/gateway/public/_worker.js`. Deploy from `cloudflare/gateway` with `npx wrangler pages deploy public --project-name localalike-planner-gateway --branch main`. The service binding `PLANNER` is a project setting and is kept. Live deployment `9a021da1`; rollback: in the Cloudflare dashboard, Deployments, roll back to `2771fe4f-d5b4-4a82-a31d-d68492066ab3` (there is no command for it). This replaces the earlier instruction to leave the gateway unchanged.
- **Sign-in.** Google and Meta still know only the Planner return addresses, and `AUTH_URL` is still the Planner address. A sign-in that begins on the back office or www2 keeps its cookies there, so the Planner return address passes the answer on unchanged (`passOn` in `lib/website/hosts.ts`): a customer answer whose state begins `w2-` goes to `www2…/api/site/google`, any other answer with no sign-in cookie on the Planner address goes to the same path on the back office. The destinations are fixed. When the return addresses for the new hostnames are registered with Google and Meta, this can be removed and `AUTH_URL` moved.
- **The Planner address has moved (21 December 2026).** The owner confirmed a real staff sign-in on the back office and a real customer sign-in on www2. `proxy.ts` now sends every page of `planner.localalike.com` to the same path on `office.localalike.com`, and `/site…` on either staff address to `www2.localalike.com` without the `/site` prefix (302, not cached, so it can be undone by a release). `/api`, files and `/go/` links are not redirected: sign-in answers, Stripe notices, Meta and the schedules still call the Planner address. A customer who was signed in on the Planner address signs in once more on www2.
- PR #467 (the first step), source `e9bab5e953ac3241bf7034e1178733ba95060f9e`, Worker version `efd81f3a-b4e6-4657-b9fb-2d15ba41153d`, rollback `6c6105fd-618e-44bb-9736-1b36ee7e29d0`. Live checks passed at 0% and at 100%. Rolling back to it also removes the redirects.
- PR #468 (the redirects), source `ebaf682b29ba0e785ac5ddf178f6b7f7a46c060c`, Worker version `9fb66508-7860-4c42-ad72-db113dc7771a`, rollback `efd81f3a-b4e6-4657-b9fb-2d15ba41153d`. Live checks passed at 0% and at 100%.
- **www2 is open to search engines and AI assistants (21 December 2026, owner's request).** This replaces "not offered to search engines" above. `www2.localalike.com` is the one indexed address (`INDEXED_HOSTS` in `lib/website/hosts.ts`): its pages carry canonical links and no `noindex`, and it serves `/sitemap.xml`, `/robots.txt` and `/llms.txt` (`lib/website/crawlers.ts`). robots.txt allows every crawler and names the AI crawlers one by one, with the content signals `search=yes, ai-input=yes, ai-train=yes`; `/api/`, `/booking/` and `/my-trips` stay closed. The staff addresses still answer 404 for these files. When the main address moves here, change `INDEXED_HOSTS` and `WEBSITE_ORIGIN` together.
- **Security pass (21 December 2026, owner's request).** Three read-only reviews covered all 105 routes. No route gave data without sign-in; the fixes are below.
  - *One check for every API change* (`guardApi` in `proxy.ts`, which now also matches `/api` and `/mcp`; `tests/api-guard.mjs`). A POST, PUT, PATCH or DELETE whose Origin is another host, or that the browser marks cross-site, is refused. A request that carries cookies must also repeat the token from the cookie `__Host-la-token` in the header `x-la-token`; the script at the top of `app/layout.tsx` adds it to every same-origin `fetch`. Not asked for the token: `/api/auth/*` (Auth.js has its own), `/api/site/*` (plain forms; origin only), `/mcp`, and callers without cookies (Stripe, schedulers), which keep their own secrets. **The token is required from 24 December 2026 00:00 Bangkok** (`TOKEN_REQUIRED_FROM`), so pages opened before the release keep saving until then. A new non-browser caller that sends cookies must send the token too.
  - `/api/site/*` answers only on the website addresses (and `/api/site/google` on the old address). Wording overrides for a language are escaped and may not contain `<` or `>`. Checkout requires our own Origin.
  - Meta: a comment id must be numeric before it is used in a Graph address; post lookups are capped at 50; the post id taken from a link must look like one.
  - Marketing Operations: a module writes only to its own sheets; Calendar and Overview are read only through this route.
  - External collaboration limits count per caller (`cf-connecting-ip`), no longer one shared allowance.
  - A caller can no longer send `x-public-project-view` or `x-dashboard-return-to` itself on any hostname. HSTS, `nosniff` and a Permissions-Policy are sent; the CSP is still report-only.
  - Error pages: `app/not-found.tsx` for staff addresses, `lib/website/error-page.ts` when the website itself fails, and a wrong address on the website now gets the website's own "not found" page.
  - **Still open:** any member can read Meta post analytics; `app/chatgpt-auth.ts` would trust sign-in headers if `PLANNER_RUNTIME` were ever unset; `workers_dev` is still on; the CSP is report-only.
  - Released: PR #469 and PR #470, source `47e95b7e1fb89726dfc7823936ca305abcf2ed9a`, Worker version `1a1a7670-037c-441d-b942-ee2bb9123672` at 100%, rollback `9fb66508-7860-4c42-ad72-db113dc7771a`. Live checks passed at 0% and at 100% (the old check that expected a foreign checkout to be redirected now expects 403).
- **Security follow-up (21 December 2026, each point approved by the owner).**
  - *Per-visitor limits on the public forms* (`lib/website/rate.ts`, table `website_rate`, a hash of `cf-connecting-ip` kept for a day): chat 30 messages per 10 minutes, checkout 8 starts per 10 minutes, requests 10 per hour, adding a booking 12 tries per hour. The global caps stay. Nothing is limited where the header is absent (local runs), and a storage failure lets the visitor through. A Cloudflare rate-limit rule or Turnstile would still be stronger against many addresses at once; none was added.
  - *Traveller details*: a booking added by its number and email can be filled in once. If details are already there it shows a notice instead of the form, and neither replaces nor deletes them. The device that made the booking is unaffected.
  - *Error text*: API routes pass what they would show through `shown()` (`lib/shown-error.ts`): our own sentences are kept; database, network and runtime text is logged and replaced by a plain sentence. `/api/internal/*` and the sales runner are unchanged (machine callers).
  - *Expiry*: earlier project share links (`project_shares`) work for 90 days from the day they were made, on the shared page, the KPI view and the staff panel; **links older than that stopped working with this release** and cannot be renewed (make a new link with the record's Share action). A proposal link works for 90 days after it was last published (`website_proposal_links`); publishing again renews it; proposals published before this count from the day the request was made.
  - *My trips sign-out*: a signed-in account gets a new internal name on sign-out and everything moves to it (`retireProfile`), so a copied cookie opens nothing. This also signs the account out on its other devices.
  - `tests/studio-project-sharing.mjs` now describes the current behaviour and is part of the check, with `tests/shown-error.mjs`.
  - Released: PR #471, source `d667d638adc7e66d4105b35957e6dcc78fc659e5`, Worker version `d5838dd1-55af-4f3e-b028-66a21ccec8f7` at 100%, rollback `1a1a7670-037c-441d-b942-ee2bb9123672`. Live checks passed at 0% and at 100%. Not exercised on the live site: reaching a per-visitor limit, and a real staff save.
  - Released 21 Dec 2026: PR #472 (company address, 8px minimum gaps between controls, policy and story tab rows, `/my-trips` and `/my-trips/travellers` as the public addresses of My trips), source `75bb1325eafe57bb7f50708236b406e2a83803c0`, Worker version `6358ee87-0820-4714-aaa3-de590fd93fca` at 100%, rollback `d5838dd1-55af-4f3e-b028-66a21ccec8f7`. Live checks passed at 0% and at 100%. `/my-trips` answers `Referrer-Policy: strict-origin-when-cross-origin`. Not exercised on the live site: a real Google sign-in or Stripe payment through `/my-trips`.
  - Released 21 Dec 2026: PR #483 (partner and award rows no longer park after a click), source `0a63b0958837fd77fbb1e56a4152299455112900`, Worker version `902cdad3-1660-4778-a1fc-5467defa462d`; then PR #484 (hero ring photographs wait unseen until placed, Local Alike tab icon at `/site-assets/favicon.png`), source `80c9af5db3a0a22d128c3aee9fcb94763f97f47c`, Worker version `06cb1537-a022-476f-8aa7-83f259d97c3f` at 100%, rollback `902cdad3-1660-4778-a1fc-5467defa462d`. Live checks passed at 0% and at 100% for both.
  - Released 21 Dec 2026: PR #485 (home page scrolling rests on a section, hero photographs swipe, phone filter pills no longer covered), source `a527c01b57b9055d66f2a0293fd3b9a2ab5535c3`, Worker version `6b313f17-d02a-4e05-8409-d3c33c189050` at 100%, rollback `06cb1537-a022-476f-8aa7-83f259d97c3f`. Live checks passed at 0% and at 100%.
  - Released 22 Dec 2026: PRs #486 (content deadlines and destination scheduling), #487 (People & Access, HR management), #488 (Links & QR in Tools), #489 (Ideas whiteboard), #490 (My Trips progress line and pay again), #491 (Bologu verification file), merged in that order with both sides of each overlap kept. Main `c7e95204310f9b104bd19e9ea304139fadf6b182` matched the combined tree that passed the full `npm run check:cloudflare`. Worker version `299f1903-7763-4fda-91b8-fda06b60ea77` at 100%, rollback `6b313f17-d02a-4e05-8409-d3c33c189050`. Live checks passed at 0% (version override) and at 100%: home, My Trips, office sign-in, Links, Ideas and People pages, `go.localalike.com/prj035survey` unchanged, `/.well-known/bologu-verify.txt` on www2, office and planner. The bare `localalike.com` is still the old site, so the Bologu file is not there.
  - Released 22 Dec 2026: PRs #492 (home enquiry form tabs that keep their place, partner and award logo rows that move on computers with reduced motion on, Live/Test money on the payments tab row, aligned Home & contact editor boxes) and #493 (`ASSET_VERSION` 37, so visitors get the new `home.js`). Worker version `e127b150-4516-42e4-85f8-c0194feb0fbf` from main `20e10c93a183bd371c69451bc2237d807534344b` at 100%, rollback `299f1903-7763-4fda-91b8-fda06b60ea77`. Version `48f31db1` (PR #492 without the asset bump) was staged at 0% and never promoted. Checked at 0% and 100%: `home.js?v=37` has the new tabs, My Trips, office sign-in, the Bologu file and `go.localalike.com/prj035survey` unchanged.
  - Website languages: 29 more (ar, bg, ca, cs, da, de, el, es, et, fi, fr, he, hr, hu, id, it, lt, lv, nl, no, pl, pt, ro, sk, sl, sr, sv, tr, uk), 38 in all, one variant per language. Each new language is one file `lib/website/languages/<code>.json` (`strings` keyed by the English text, `content` in the order of `content/en.json`, `dates` for the date picker), wired in by `lib/website/translations-extra.ts`. New English or Thai text that is not in these files shows in English on those languages until it is translated. Arabic and Hebrew pages get `dir="rtl"` and Noto Sans Arabic/Hebrew; the language menu is a three-column grid. The attraction page translations are in `lib/website/languages/attractions.json` and are used only while the saved English title and excerpt still match `attraction-seed.ts`.
  - Released 22 Dec 2026: PR #494 (29 more languages) as Worker version `2a5f4055-0379-4d9b-a6a6-8a8455f4b83d` from main `20cd6c9d42eb3d3ebf783ff19036ec1c5b1a1b08`, rollback `e127b150-4516-42e4-85f8-c0194feb0fbf`. Checked live after 100%: all languages render with the right `lang` (and `dir="rtl"` for ar/he), `site.css?v=38`, 38 languages in the menu, a French browser gets French, the German attraction page, My Trips, office sign-in, llms.txt, the Bologu file and `go.localalike.com/prj035survey`. Note: the `Cloudflare-Workers-Version-Overrides` header does not reach a 0% version through the www2/office/planner gateway (it calls the Worker through a service binding), so a 0% stage cannot be checked on those hostnames. The 0% checks recorded for earlier releases saw the version that was already live.
  - Released 22 Dec 2026: PR #499 (home page scrolls natively: no settling after a stop, no trailing scroll position, map sequence 0.85 screen instead of 1.6, Services follows the map instead of passing under it, shorter reveals, phone canvas at 1.5× at most, `srcset` on impact and story photos, `ASSET_VERSION` 39) as Worker version `1866f01c-2964-4c09-a19b-e5d6e449ec1c` from main `cd25a1c256cd22fbfcaef61c9cce59328f5b82e0` (Workers Builds candidate), rollback `2a5f4055-0379-4d9b-a6a6-8a8455f4b83d`. Bindings, secrets and flags were identical to the live version. This time the version override header did reach the 0% version on www2: the same `home.js?v=39` URL returned the new file with the header and the old one without it, both as cache HITs, so the asset cache follows the active version and ignores `?v=`. Checked at 0% (override) and at 100% (no header): 55 browser checks at 11 viewport sizes from 360×800 to 1920×1080 (no sideways overflow, the page stays where it stops, the map menu and the Services tabs are on top and usable, experience, province and service switching, floating search, rotation, footer, opening a trip and Back, reduced motion, keyboard focus in the map), `/trips`, `?lang=en`, office and planner answer as before. Real iPhone Safari, Android Chrome and desktop Safari were not tested.
  - Released 22 Dec 2026: PR #501 + #502 (scheduled Facebook/Instagram publishing on Workers). Root cause of every automatic failure since the cutover (M211, M212, M206, M299; Meta 324/9004): the signed media route converted images with sharp, which cannot load on Workers, so Meta's download got 404. Now `lib/studio/publishing/jpeg.ts` converts PNG/JPEG in pure JS; the JPEG is kept as `<original>-publish-v1.jpg` bound to the approved digest; the scheduled preflight makes one image per request ('warming', receipt code 202) and validates once all are ready; recoverable Meta errors retry 3 times (2/4/8 min) after a history check. Web Worker `f3fdd594-4862-4d3d-bd7c-463874b79a19` from main `7a4812361b5a1f38199ffc348be9de69cd1f77d6` (rollback `1866f01c-2964-4c09-a19b-e5d6e449ec1c`; do not roll back except to halt activity, the old code cannot publish images). Database bridge `cceeef01-2606-4728-9f17-1b32926d739a` via `wrangler deploy` with cloudflare/wrangler.database-bridge.jsonc, crons unchanged (rollback `ef968ff2-6b8f-4e7b-a817-ff45954cb3cb`). Measured on Workers: 410-833 ms CPU per conversion against the 1000 ms limit; originals above 3000x3000 and WebP are refused at scheduling.
  - Released 22 Dec 2026, one at a time after PR #502, each tested at 0% with the version-override header then promoted: PR #496 (My Requests workspace) as `6d418511-554a-4e10-a335-47594c0eff96` from `6cb5ee4`; PR #497 (shared commerce for Local Aroi and Local Alot; Stripe product payments, the booking add-on and the public /shop page stay off until approved) as `a57a56f5-1263-4daa-b1a7-4e1454f46502` from `37e7891`; PR #498 (Surveys & Insights) as `e545b5a3-f3bc-43ee-b3e7-ea0ee259260a` from `1f41426`. Rollback chain: `a57a56f5`, `6d418511`, `f3fdd594`. No database migrations or new settings. Each branch was brought up to date with main first; the only overlaps were additive (check chain, company menu, page switch, site route, private-file prefixes `work-request` and `survey-media`, preview fixtures).
  - Released 22 Dec 2026 (customer portal, AI 7): PR #504 (My Local Alike home: next trip, needs attention, enquiries; landing view of `/my-trips`, older `?page=`/`?view=history` links still open the list) as `5ea4dacb-49a8-484b-b0c2-7eaa622dbb6e` from `49f4161` (also carries docs PR #503); PR #505 (group traveller links: the owner makes one private link per traveller on the traveller-details page, the traveller fills in only their own details at `/my-trips/travellers?join=<token>`, the owner sees names only, Remove closes the link and deletes its entry; only a SHA-256 hash is stored, new table `website_traveller_links` created on first use) as `9f55893a-0508-4014-923b-ef03a1f2b9db` from `0c0f4db`; PR #506 (removes a `no-referrer` header from the link pages, which would make browsers post with `Origin: null`; the site-wide header in `proxy.ts` already overrode it) as `b81c7b0e-6b85-4754-98ec-abc3d4b8ec8c` from `755c995`. Each was tested at 0% with the override header, then promoted. Rollback chain: `b81c7b0e` -> `9f55893a` -> `5ea4dacb` -> `e545b5a3`. Not yet checked with a real signed-in customer booking.
  - Released 22 Dec 2026 (Marketing Direction, AI 11): PR #508 as `df3ed001-6f6f-40f4-9f93-cd321e2726de` from `796d9af` (also carries docs PR #507). Marketing -> Direction at `/marketing-direction`: strategy with approval workflow and version history, audience library, content pillars with planned-versus-actual from Studio content, coverage matrix, roadmap, Needs attention, KPIs, fixed reviews and a decision log. New additive tables `md_records`, `md_versions`, `md_links` are created on first use. Access reuses existing page keys (see `docs/MARKETING-DIRECTION.md`). Team Content Ideas wait on board context in the shared Ideas engine. Tested at 0% with the override header, then promoted. Signed-out `/api/marketing-direction` returned 404 for about a minute after promotion while the version propagated, then 401 as expected. Rollback: `b81c7b0e-6b85-4754-98ec-abc3d4b8ec8c`. Not yet opened by a signed-in account on production.
  - Released 22 Dec 2026 (Marketing team boards): PR #510 as `80fede7f-b0b6-4ad4-a5d4-ece00b22392f` from `a543b27`, promoted after the 18:15–18:45 hold. The shared Ideas engine now supports team boards (owner `team:marketing`; Ideation read/edit; selected-project accounts refused). Share to Marketing makes a copy (`idea_shares`). Votes are stored in `idea_votes`, and direction/pillar/audience plans in `idea_plans`. Conversion carries the plan to content as `md_links`. Marketing Direction > Content Ideas has Pipeline, List and Boards views. New tables are additive (`idea_team_v1`). Details are in `docs/MARKETING-DIRECTION.md`. Tested at 0% with the override header, then promoted. Signed-out `/api/ideas?view=marketing` returns 401. Rollback: `df3ed001-6f6f-40f4-9f93-cd321e2726de`. Not yet used by a signed-in account on production.
  - Content deadlines (branch `feat/content-deadline-scheduling`): a content record's publishing deadline is read from its destination schedule (`lib/studio/publishing-schedule.ts`), never typed on the Tasks tab. The Tasks tab lists one milestone per destination with an Edit schedule button that opens Creative on that destination. `entries()` dates a content record by its earliest destination still owed. Production tasks are fixed by default; a row in the D1 table `studio_task_deadline_rules` (created on first use by `lib/studio/task-deadline-store.ts`, API `/api/studio/task-deadlines`) makes one relative to a publishing time, and the editor rewrites those task dates through the ordinary Tracker save when the saved schedule changes. Closed tasks are never recalculated. Cards and links open a destination with `?item=Planner:<id>&tab=Creative&dest=<destination id>`. Rollback: the table is additive and can stay; removing its rows returns every task to a fixed date.
  - Released 21 Dec 2026: PR #482 (Bank transfers says why there is no Send to bank button), source `b843a7bdf9462b62907958c0430bfbc815837e34`, Worker version `bbf6d326-8946-4731-a216-e867ac212926` at 100%, rollback `dc95492a-4457-413b-9a09-2c5104bd8f38`. Live checks passed at 0% and at 100%.
  - Released 21 Dec 2026: PR #480 (phone bottom bar with the assistant in it, Finance Bank Transfers page) and PR #481 (home card rows end on the page edge), source `d1222444cbb0bbe02894dde2753ce0721a94e43f`, Worker version `dc95492a-4457-413b-9a09-2c5104bd8f38` at 100%, rollback `daa994e8-4642-4b82-b945-2807faa04a91`. Live checks passed at 0% and at 100%.
  - Released 21 Dec 2026: PR #478 (public site rows, gallery thumbnails, My details, phone map, lighter photographs and fonts) and PR #479 (Planner sidebar in three parts, one meaning per status colour), source `94ca4246a9934eb26629d76fbb51c45c1fe6af1b`, Worker version `daa994e8-4642-4b82-b945-2807faa04a91` at 100%, rollback `1db38168-8f06-4b31-8602-41d82ca7ac4d`. Live checks passed at 0% (on the second run; the first requests after a 0% deploy can still be served by the old version) and at 100%. Not opened signed in on the live office site.
  - Released with PR #480 (Planner UX phase 3): on a phone (760px and narrower) `CompanyNavigation` shows a bottom bar: Tasks, Inbox, a round Assign work button, Ask Ari and Menu, each only when the person may open it. Ask Ari presses the existing floating launcher, which is hidden on phones while the bar offers it; the top-left menu button is hidden there too. Wider screens are unchanged. Phone agenda statuses use the same `--status-*` colours through `statusKind` in `app/studio/record-status.tsx`.
  - Released with PR #480: Finance has a Bank Transfers page (`/bank-transfers`, `BankTransfers` in `app/website/website-payments.tsx`). It is the same money view as Website > Payments and uses the same `/api/website/payments` route, so access is unchanged: the page needs `website.bookings`, and only an administrator sees Send to bank. Keys, mode and per-trip switches stay under Website.
  - Released 21 Dec 2026: PR #477 (partner and award rows keep moving, no name on hover), source `443bcda61d59372ae78ff83965655a7ff5dac34b`, Worker version `1db38168-8f06-4b31-8602-41d82ca7ac4d` at 100%, rollback `708126e6-4e39-418d-9d88-7581c44c8ff7`. Live checks passed at 0% and at 100%.
  - Planner UX programme, phases 1 and 2 (PR #479): the sidebar is in three parts (My Work, Departments, Management; `SIDEBAR_TIERS` and `SIDEBAR_SECTIONS` in `app/navigation/company-menu.ts`), and status colours have one meaning each through the `--status-*` tokens in `app/design-system.css` (blue ready, green finished, orange urgent, red overdue or stopped, grey draft, purple waiting on review or on other work). `RecordStatus` marks a wait with `is-review` and a stop with `is-stopped` without changing the tone that filters and counts read.
  - Released 21 Dec 2026: PR #476 (carrying #473 and #474), source `2823950ac687223a0718db3ed4ac3f94579ec54b`, Worker version `708126e6-4e39-418d-9d88-7581c44c8ff7` at 100%, rollback `eafc83e2-2a0a-4c23-a065-5aaa140cebd3` (PR #475, released the same day by another team member, source `47031328a08fd77def39707e3c1537dd9982fd52`). Live checks passed at 0% and at 100%, including `Cache-Control: max-age=2592000` on `/site-assets` through the gateway. Throttled-phone measurement of the live home page after release: hero photograph arrives at about 1.8s (about 21s before), layout shift 0.018. Not exercised on the live site: a signed-in read of the Money tab, a Stripe payout, a mode switch, and a real change of web address.
  - Released with PR #476 (PR #473): lighter API reads. Sales answers are reused within the 5-second shared copy and simultaneous readers share one load; Marketing reads within one request share one load; the inbox, office presence and tracked links run their `CREATE TABLE IF NOT EXISTS` once per running copy (`lib/once-per-database.ts`); four screens ask the server less often. Still open from the survey: `v4.studio` reads seven whole tables whatever `sheets` says, `kpi.*` reads the whole Marketing dataset, `/api/meta/posts` walks up to about 1,500 posts, external reviews run about six queries per review, head policies are rebuilt twice per request, tracked links aggregate every click row per list.
  - Released with PR #476 (PR #474): online payment settings (Website > Payments). Stripe keys are kept as two sets, test and live (secret, publishable, webhook signing secret; rows `stripe_test_*` and `stripe_live_*` in `website_payment_keys`), with a switch row `stripe_mode` = off, test or live. Until someone uses the switch, the mode is whichever set is complete (live first), so a deployment that only has `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET` or the earlier single pair behaves as before; saving keys writes the mode in use down first, so adding live keys never switches to live. The webhook accepts the signing secret of either set, because a payment started in one mode can finish after the switch moved and because Stripe sends each endpoint every event on the account: events for payments taken elsewhere (the earlier website, payment links) carry no `LA-` booking number and are answered 200 without touching a booking. `website_payment_off` lists trips whose online payment is switched off. The Money tab reads balance, payouts and balance transactions from Stripe on request (nothing is copied into D1 except `website_bank_transfers`: who ordered a payout from the back office). "Send to bank" creates a Stripe payout to the account's default bank account with an idempotency key; administrators only. Reading payments needs `website.bookings` view; keys, switches and payouts need an administrator with `website.bookings` edit. Not exercised against Stripe: every Stripe call in tests is a stand-in, so a first live read, a payout, and a restricted (`rk_`) key's permissions are unverified. The publishable key is stored but not used by the hosted Checkout flow.
  - Released with PR #476: website speed and editable web addresses. Speed: `scripts/site-image-variants.cjs` writes 480px and 960px copies of the photographs in `public/site-assets/community` (folders `w480`, `w960`) and lists every photograph in `lib/website/image-sizes.json`; `imageAttrs()` in `lib/website/render.ts` offers them through `srcset`. Run the script again after adding photographs there, and commit its output. On the home page only the hero photograph and the first three ring photographs are in the first request; the other ring photographs carry `data-src` and `home.js` asks for them once the hero has arrived. `public/_headers` lets browsers keep `/site-assets/*` for a month, so a changed stylesheet or script must change its `?v=` number (`ASSET_VERSION`, now 29, or the number written beside `site.js`, `language.js` and `chat.js`) and a replaced photograph needs a new file name. Measured on a throttled phone profile against a local server: hero photograph arrives at about 2.4s instead of about 21s on the live site, first load about 1.2 MB. Not measured again with PageSpeed. Photographs outside that folder (tour program photos, remote images) are unchanged. Web addresses: the Web address box of a trip, attraction, article or page (Website) and of a tour program (`/programs`) can now be edited. `saveDoc` takes `previous`; the item moves to the new id, `website_slug_moves` remembers the earlier address, and the public route answers a 404 for a moved address with a 301 to the new one. Attractions that list a renamed article and the per-trip payment switch follow the rename. Bookings keep the address they were made under; their link forwards.
- **Company address (21 December 2026, owner's decision).** 22/204 Motorway Road, Prawet, Bangkok 10250 replaces the Din Daeng office everywhere on the website (contact, footer, policies, map link). Stored settings that staff have not edited are updated on start (`lib/website/store.ts`); settings staff have edited keep what they typed.
- Home page: on phones the strip under the search bar no longer shows the next stage (the stage's own colour fills it). Asset version 27.
- Home page: the words on an impact card fade in after the card changes size, instead of re-wrapping while it moves.

Earlier the same day: PR #466 (My trips: one booking list, booking details, remove unpaid, sign out in the header), source `a1653c87b5c015fa5471846876846169c0cd9c12`, Worker version `6c6105fd-618e-44bb-9736-1b36ee7e29d0` at 100%, rollback `83142f0a-926c-475f-9543-ef0ff9e0bcd6`. Live checks passed at 0% and at 100%.

## Smooth home page movement · 20 December 2026

Live. PR #465, source `6326d7e6d50c6a0894792fc2957dc10d3886e2bc`, Worker `localalike-planner-web` version `83142f0a-926c-475f-9543-ef0ff9e0bcd6` at 100%. Rollback: version `2e0fbeca-5f73-4ece-8743-8f056d28b3a2` (PR #464). Live checks passed at 0% and again at 100%. Not tried on a real iPhone.

- `public/site-assets/home.js`: the stages follow `soft`, a scroll position that glides after the real one, so a mouse wheel notch is not one jump. Layout is read once at the start of each frame.
- Work that stalled a first frame is done ahead: province outlines are traced in idle moments (`warm`), and photos the canvas draws are opened from the file at 480px (`sketch`). Only same-origin photos can be opened this way; others are drawn as before.
- A live blur is slow to draw. The services photo and the closed impact cards now show a small soft copy on a canvas instead (`soften`). Without `createImageBitmap` the impact cards keep the CSS blur.
- The services photo shrinks into its tile by transform and `clip-path`, not by changing size.
- An impact card opens when the mouse rests on it for 170ms, not when it passes or the page scrolls under it.
- Asset version 24.

## Cancelling unpaid trips, Google sign-in policy · 20 December 2026

Live. PR #464, source `7c1ff8e33ced0e6a0da851c5f84ac660a6101003`, Worker `localalike-planner-web` version `2e0fbeca-5f73-4ece-8743-8f056d28b3a2` at 100%. Rollback: version `290d09f6-b2f2-43be-b62c-ebd92a187c24` (PR #463). Live checks passed at 0% and again at 100%. Cancelling has not been tried against the real Stripe.

- My trips offers "Cancel booking" for a trip that is not paid. `cancelTrip` in `lib/website/cancel.ts` closes the Stripe payment page first (`closeCheckoutSession`) and changes nothing unless Stripe says it is closed. A booking whose payment page was never stored can be cancelled after one day, when Stripe has closed it.
- A cancelled order has payment `expired`, handling `cancelled` and `handled_by` "Customer". If money still arrives for a cancelled order, it becomes `review` instead of `paid`, so staff see it.
- A cancelled request keeps its row; its kind becomes `cancelled-<old kind>`, which frees its place in a group departure and lets the same person ask again. Website requests shows "Cancelled by customer". A request already added to the Sales pipeline is not changed there; Sales closes it.
- Someone who added a booking with its number and email cannot cancel it.
- The version before this one shows a cancelled request as an ordinary open one, so check those requests after a rollback.
- The privacy policy has section 8, "Signing In with Google" (`#google-sign-in`), in Thai and English. It is linked beside every customer Google button. It has not had a legal review.

## New home page · 20 December 2026

Live. PR #463, source `cd3af91166e81d45d638fbbd728135b21f7b993d`, Worker `localalike-planner-web` version `290d09f6-b2f2-43be-b62c-ebd92a187c24` at 100%. Rollback: version `1d555b2d-aab4-4b86-9190-7f0ae9e9c794` (PR #462). Live checks passed at 0% and again at 100%.

`home` in `lib/website/render.ts` now returns `homeBody` from `lib/website/home-page.ts`. `/home-preview` still opens the same page, marked noindex, because the link was shared.

- The old home page markup, its experience tiles, story block, banner, destination shortcuts and other-business list are gone, and so are their fields in Website > Home & contact. The saved values stay in the settings record, so a rollback to the version before this one shows the old page as it was.
- The headline is in `hero()` in `home-page.ts`, not in settings. The former "Text under the headline" is now the description for search engines.
- There are no sample reviews. Until an article is saved under Customer reviews, that section shows photos and its title only.
- No schema, binding, variable or secret change.

## New home page preview, attractions and map menu · 20 December 2026

Live. PR #462, source `a84019857677cdc6359c659e45e0ebcf456483b9`, Worker `localalike-planner-web` version `1d555b2d-aab4-4b86-9190-7f0ae9e9c794` at 100%. Rollback: version `a5ef454f-ebb0-4574-b333-22c856eba6a7` (PR #461). Live checks passed at 0% and again at 100%.

The new home page is only a preview, at `/home-preview` (`/site/home-preview` on the Planner address), is not linked and is marked noindex. It became the home page in the release above.

- `lib/website/home-page.ts` is the markup, `public/site-assets/home.js` the movement and `home.css` the look. Without scripts, with reduced motion or on a very short screen every section is an ordinary block.
- The province name beside the map is a menu with a search (`.prov-pick`, `provincePicker` in `lib/website/attraction-pages.ts`), shared with `/map`. It lists provinces that have trips or attractions, matches Thai and English names, and stays in step with the map. No names are printed on the maps: `site.js` shows the name of the province under the mouse or reached by keyboard.
- **Attractions** are a new content type (`attraction` in `lib/website/model.ts`) for places without a trip of their own, sold as a custom tour. Each has one province, one or more categories (`lib/website/attractions.ts`), a cover photo with an optional credit, article sections, translations and optional featured articles (`posts`, article addresses; the link shows on both pages and is hidden when empty). Staff edit them under Website > Attractions. They appear on both maps, in search, at `/attractions` (filtered by region, province and category together; regions are in `lib/website/regions.ts`) and `/attractions/<slug>`.
- On first read, `lib/website/store.ts` adds `lib/website/attraction-seed.ts` (Red Lotus Lake) with `INSERT OR IGNORE`, so a later edit or hide by staff is kept. Its photo is served from Wikimedia Commons under CC BY-SA 4.0: keep the credit, or replace it with our own photo. After a rollback the old version ignores the new row.
- Search engines: every public page has a canonical address and `hreflang` per language, attraction pages carry structured data (`lib/website/seo.ts`), and `/sitemap.xml` and `/robots.txt` answer on the localalike.com hosts only (404 elsewhere).
- Website admin has new groups: Services, Impact cards and Moving photos. Until they are saved the page shows `lib/website/home-content.ts`.
- Articles can be shown under Customer reviews, Awards or Partners (`/reviews`, `/awards`, `/partners`). They stay out of the journal. A review can carry a short line about the traveller and one to five stars.
- This release also changes every website page: the header is frosted, leaves while scrolling down and returns on the first move up (end of `site.css` and `site.js`), it carries a log in icon that opens My trips, and all buttons are fully rounded.
- No schema, binding, variable or secret change.

## Floating buttons no longer cover the menu · 20 December 2026

Live. PR #461, source `a8a2bf7efacf9d946df0bc169fc958906658d77f`, Worker `localalike-planner-web` version `a5ef454f-ebb0-4574-b333-22c856eba6a7` at 100%. Rollback: version `704497f0-2dcc-48ba-84c7-16db54515218` (PR #460). No schema, binding, variable or secret change. Live checks passed at 0% and again at 100%.

## Home tile names shown once · 20 December 2026

Live. PR #460, source `914c7575c6c1efd235accd19a671c1f3aac80d77`, Worker `localalike-planner-web` version `704497f0-2dcc-48ba-84c7-16db54515218` at 100%. Rollback: version `1414fd61-cb41-41b9-bdc7-3f310ba8109d` (PR #459). No schema, binding, variable or secret change. Live checks passed at 0% and again at 100%.

## Google sign-in required for My trips and buying · 20 December 2026

Live. PR #459, source `47067dc68525fe60bc5185e9891b748de6b378af`, Worker `localalike-planner-web` version `1414fd61-cb41-41b9-bdc7-3f310ba8109d` at 100%. Rollback: version `2f74acfa-d1bd-4aca-b16c-22393fbf92f3` (PR #457). No schema, binding, variable or secret change. Checked at 0% and again at 100%: My trips and its actions are locked without an account, and a trip page shows the Google button instead of the buy button. Not checked: a real sign-in followed by a real payment on production.

## Customer Google sign-in is on · 20 December 2026

Live. PR #457, source `3df0bba9d287b7806ca4bd0d2384060aad96638b`, Worker `localalike-planner-web` version `2f74acfa-d1bd-4aca-b16c-22393fbf92f3` at 100%. Rollback: version `4974c593-985c-4ab8-8570-d6831620c842` (PR #455), where customers pay without signing in. One variable changed: `SITE_GOOGLE_SIGN_IN` is `on`. No secret, binding or schema change.

Customers sign in through the Planner's Google client and its registered return address, see `docs/migration/GOOGLE-SIGN-IN.md`. Checked at 0% and again at 100%: the sign-in starts, Google accepts it, cancelled and invented answers are refused, and staff sign-in still starts. The owner reported that signing in works. Not checked: a complete customer sign-in on production followed by a payment, and the exact Google audience setting.

## Full website translations, popup layer and floating Ari chat · 19 December 2026

Live. PR #455, source `129f460488c4037fd0684c0fd5786a358ab09a8c`, Worker `localalike-planner-web` version `4974c593-985c-4ab8-8570-d6831620c842` at 100%. Rollback: version `a65646cd-fb31-4095-a699-95fb990ac88f` (PR #453). No schema, binding, variable or secret change. On start, stored website text nobody has edited is corrected to 15 years; the previous version changes it back to 13. Checked at 0% and again at 100%. Not checked: the signed-in Planner on production and a real iPhone. Translations have not been checked by native speakers.

## Website search wording and filter buttons · 19 December 2026

Live. PR #453, source `e9331751707a2c1acbd0ef35ecb3fc3cb73f62bf`, Worker `localalike-planner-web` version `a65646cd-fb31-4095-a699-95fb990ac88f` at 100%. Rollback: version `7b9ed68e-ec4a-4ee0-9f18-3dff145c8f27` (PR #451). No schema, binding, variable or secret change. Checked at 0% and again at 100%, and viewed at phone size on production. Not checked: a real iPhone.

## Website sells experiences: pay first, questions after · 19 December 2026

Live. PR #451 (includes #448 and #450), source `03b1df69b305b8ea2ae1efad5e6f4c7b01a27310`, Worker `localalike-planner-web` version `7b9ed68e-ec4a-4ee0-9f18-3dff145c8f27` at 100%. Rollback: version `fdc747fa-387a-4c02-9373-732af2e07daa` (PR #447). No secret or binding change; one new variable, `SITE_GOOGLE_SIGN_IN`, is `off`. The D1 tables `website_travellers` and `website_accounts` are created on first use. Checked at 0% and again at 100%: fourteen public pages in nine languages, the payment form, the traveller form closed to strangers, refused foreign and forged requests, and 401 for signed-out staff APIs. Not checked: a real Stripe payment, a real Google sign-in, a signed-in Planner on production, and a real iPhone.

- Buying: option, date and people, then Stripe, then the traveller form. Stripe supplies the contact details and the webhook fills blank ones. Version `fdc747fa` does not do this, so after a rollback look up the contact of a booking with a blank name in Stripe.
- To require Google sign-in before payment, follow [Google sign-in](migration/GOOGLE-SIGN-IN.md), "Customer sign-in on the public website".
- The office address is 582/27 everywhere. Text corrections in `lib/website/store.ts` apply only to content that staff have not edited, and a rollback does not undo them.

## Phone layout for Planner, website wording · 19 December 2026

Live. PR #447, source `c19bb96ab7fd67955f4761f9f4730c0906dea02e`, Worker `localalike-planner-web` version `fdc747fa-387a-4c02-9373-732af2e07daa` at 100%. Rollback: version `ca9c9fd1-589a-4b70-b9bf-34c4b3aeed06` (PR #445). No schema, binding or secret change. Checked at 0% and again at 100%: ten public pages in nine languages, the new stylesheet, the Planner phone styles, and that signed-out staff APIs return 401. Not checked: a signed-in Planner on production, and a real iPhone.

- Phone rules for Planner live in `app/phone.css` (760px and narrower, loaded last). Tables with the `stack-table` class become labelled cards; give each new cell a `data-label`.
- Website: the breadcrumb shows in full, the footer heading over trips and goods is "ทริปและสินค้า", and the white Local Alot logo has a dark panel.

## Public website: cookie notice, partners, footer · 19 December 2026

Live. PR #445, source `6f4a15baf41bd4e9b64e88271f7546eed8049666`, Worker `localalike-planner-web` version `ca9c9fd1-589a-4b70-b9bf-34c4b3aeed06` at 100%. Rollback: version `d444bb51-613b-49ff-be59-119ce7dcfef0` (PR #443); its own correction puts "15 years" back on the home page. Checked at 0% and again at 100%. Not checked: the new reply time fields in a signed-in Planner. Each browser is asked once to confirm the cookie notice; the answer stays in its local storage (`la.cookies`). The site sets only necessary cookies, so there is nothing to decline: adding analytics or advertising cookies needs a real accept/decline choice first. Agoda is removed from the partner logos, Our Story shows the same partner logos as the home page instead of the old combined picture, Work with Us moves to the "About Local Alike" footer column, and Impacts shows the founding year 2013 (B.E. 2556); the home page and Our Story now say 13 years instead of 15. The chat heading shows a reply time that staff set under Website > Home & contact > Live chat; it is empty until they do.

## Public website: live chat, project pages, new office address · 19 December 2026

Live. PR #443, source `809ed7d7ae634150cf564ddfedaca9533e92d454`, Worker `localalike-planner-web` version `d444bb51-613b-49ff-be59-119ce7dcfef0` at 100%. Rollback: version `ced3a00f-f16a-4aba-8149-f02b2406a72b` (PR #442), which brings back the My trips form fault below. Checked at 0% and again at 100%: ten public pages in nine languages, the SDG icons, the new address, My trips, and that signed-out staff APIs return 401. Not checked live: sending a chat and answering it in a signed-in Planner.

- Live chat on every public page, answered in Planner under Website > Chats or Sales > Bookings > Website chats. It uses the existing `website.bookings` permission. Tables `website_chats` and `website_chat_messages` are created on first use. Staff see waiting chats only inside Planner; no separate notification is sent.
- My trips opens on one device at a time: a one-use code (10 minutes) moves it and signs the old device out.
- My trips forms work in browsers again. The page was served with `Referrer-Policy: no-referrer`, so browsers sent `Origin: null` and every form was refused with 403 (details, add a booking, code, sign out). It is now `same-origin`. Versions up to `ced3a00f` have this fault.
- Work with Us, Cherish Andaman, Thai Vibes, Banbat, Impacts and Contact use one layout (`lib/website/campaign.ts`) and are translated in all nine languages (`lib/website/translations-pages.ts`).
- The office address changes to 22/204 Motorway Road, Prawet, with a separate mailing address. A correction in `store.ts` updates the stored settings only if nobody has edited them.
- Impacts shows the UN's SDG icons with the link and statement the UN asks for. UN rules do not allow these icons in advertising or fundraising without written permission.

## Public website: nine languages, partner logos, impact figures · 19 December 2026

Live. PR #442, source `aae63abb9c06aafd43b4a0c98b9c9aa17494c15f`, Worker `localalike-planner-web` version `ced3a00f-f16a-4aba-8149-f02b2406a72b` at 100%. This release also put PR #440 live. Rollback: version `19261b19-0e19-4e38-a70c-51554bb5bd04` (PR #438). Finishes the nine languages (booking form, map, My trips, calendar, counts), replaces the partner logos with the supplied artwork and adds DASTA, and matches the six Our Story figures to the captions Local Alike supplied. No schema, binding or secret change. The first read after release corrects `settings:main` and `page:our-story` if nobody has edited them; a rollback keeps the corrected text.

## Public website: province map, My trips, booking form · 19 December 2026

Live. PR #438, source `c4af856b46883ff24b6d989bce6b2d3150ea6674`, Worker `localalike-planner-web` version `19261b19-0e19-4e38-a70c-51554bb5bd04` at 100%. Rollback: version `198dbe19-bb4f-46c8-bdff-e2b5c31405c5` (PR #437). Adds `/map`, a full My trips page (upcoming, history, saved details), a shorter booking form, a date picker in the site's language, story layouts for content pages, and list filters that do not move the page. Three D1 tables are created on first use: `website_order_profiles`, `website_profiles` and `website_claims`; existing tables are not changed. No binding or secret change. Reverting the Worker version is safe: older versions ignore these tables. The first read also corrected two stored documents (15 years on the home page, two swapped Our Story captions); a rollback keeps the corrected text.

Checked: at 0% with the version override and again at 100%, the home page, Our Story, map, trip list and My trips returned 200 with the new content, and `/api/me` and `/api/sales-pipeline` returned 401 unsigned. Not checked: a real Stripe payment, and anything behind sign-in on production.

 See [WEBSITE.md](WEBSITE.md) and [WEBSITE-JOURNEYS.md](WEBSITE-JOURNEYS.md).

## Steady pages while reloading, KPI combined view · 19 December 2026

Superseded by PR #438. PR #437, source `d361769931d5016a4948a4472b64249cc7d31e8e`, Worker `localalike-planner-web` version `198dbe19-bb4f-46c8-bdff-e2b5c31405c5` at 100%. Rollback: version `9db45c51-3364-412f-93bb-596f85ab5f35` (PR #436). No schema, binding or secret change.

Pages keep their rows on screen while new ones load, and the scrollbar space is always reserved, so boxes no longer jump. The KPI combined view honours the project grants a person already has; it grants nobody new access.

Checked: at 0% with the version override and again at 100%, `/`, `/site` and `/site/trips` returned 200 with the new stylesheet, and `/api/me` and `/api/sales-pipeline` returned 401 unsigned. Not checked: anything behind sign-in on production.

## Operations and milestone paging · 19 December 2026

Superseded by PR #437. PR #436, source `9cdc564`, version `9db45c51-3364-412f-93bb-596f85ab5f35`. Rollback at the time: `f604d9c8-15f8-442f-b8cc-081495ca28ba` (PR #433).

## Unified shell redesign, paged sales lists and a sales read cache · 19 December 2026

Superseded by PR #436. PR #433, source `b2a8d52e5fba8e29149f494bf03f3adec9beee1c`, Worker `localalike-planner-web` version `f604d9c8-15f8-442f-b8cc-081495ca28ba` at 100%. Rollback: version `e8affd80-f257-43d8-8234-828ae89ae62e` (source `b63db46`, PR #431). No schema, binding or secret change.

What changed: one shell and palette across the back office (light and true-black dark), full-page record editors for Website, Bookings and the pipeline record, names shown in full. Sales pipeline and Itinerary draw 20 rows per page and hold a loading card for 3 seconds on a page change (a deliberate pause; the rows are already in the browser). Sales reads share one loaded dataset per Worker instance for 5 seconds: `SALES_READ_CACHE_MS` sets it, `0` turns it off, the contract still filters per request, writes clear it, and the browser that just saved asks for fresh data for 15 seconds with `?fresh=1`.

Checked: `npm run check:cloudflare` passed on a clean checkout of the source (193 PASS lines). At 0% with the version override, `/` and `/site` returned 200 with the new stylesheet and `/api/me` and `/api/sales-pipeline` returned 401 unsigned; the same after promotion. Not checked: anything behind sign-in on production, including saves, the read cache against the real database, AI Office, and most pages on a phone.

Build note: the OpenNext build fails on Windows with `EPERM … symlink` when `node_modules` is a link to another checkout. It completes in a checkout with its own `npm ci`.

## Project editors without KPI or budget access · 17 December 2026

Release candidate. Roles & access stores explicit operational editor IDs separately from ordinary selected-project grants. Use the editor workspace link in Roles. No KPI provisioning or schema migration. Remove editor grants in Roles before reverting this release. Existing guest links have separate expirations. Test with npm run check and verify the production roster after reload.

## App opens on My Tasks; 3D office built on demand - 17 December 2026

Not deployed. Branch `fix/planner-jank`. The landing page (`/` and the logo) is now My Tasks instead of AI Office, so signing in no longer downloads and builds the 3D scene (measured before: a 0.4 to 0.9 s frozen frame each time AI Office opened). AI Office is unchanged in the menu and at `/ai-workforce`; its scene now starts only when the Office view is first shown. People who cannot view My Tasks fall through to their first permitted page, as before. Checked by type-check, navigation tests and a production build; not exercised in a signed-in browser.

## Pinned page menu, one panel at a time, 20-row list pages - 17 December 2026

Not deployed. Branch `fix/planner-jank`. A pinned page menu now takes its own column (the shell widens `--company-left`) instead of floating over the page, and the pin is remembered per browser (`la-menu-pinned`) and survives page changes; unpinned it still floats and closes on selection. Page menu preview, page search, account menu and notifications close each other through a `la-overlay` window event, so two never sit on top of each other. The Studio List view (Studio, Tasks, Work hubs, My tasks) draws 20 records per page with Previous/Next (`components/list-pager.tsx`, maths in `lib/list-pager.ts`); any filter, search, sort or date change returns to page 1. Calendar and timeline views are unchanged.

Checked: type-check, production build, `tests/list-pager.mjs`, both navigation tests, and the pinned-menu CSS rule injected into the live signed-in page (content moved clear of the menu). The React changes themselves (pin memory, panel closing, pager) have not been exercised in a signed-in browser; that needs a deployment.

## Planner stutter: cached column lookup - 17 December 2026

Not deployed. Branch `fix/planner-jank`. Measured on production (Marketing Work hub, signed in, fast desktop): every screen update took about 450 ms, including each typed character in Search, every window focus and every save-queue update. One update made about 464,000 `Array.findIndex` calls and 24.6 million `toLowerCase` calls, all from `value()` in `lib/studio/model.ts`, which rescanned the header list for every field of every record. `value()` now reads header positions from a per-header-list cache (`headerIndex`); results are unchanged, covered by `tests/studio-value-lookup.mjs`.

The improvement itself has not been measured: it needs a deployment with real data. Still open and measured the same day: opening AI Office freezes the page for roughly 0.4 to 0.9 s while the 3D scene is built, and the Work hub's first load waited about 8 s on `/api/work/studio`.
## Website bookings with Stripe - 17 December 2026

Not deployed, payments not switched on. Branch `feat/website-booking-stripe` (stacked on `feat/public-website`) adds a booking form on public trip pages, Stripe Checkout, a signed webhook at `/api/stripe/webhook`, a `website_orders` table (created on first use) and a Bookings tab under Marketing > Website. New page key `website.bookings` (Admin only by default; holds customer contact details). New managed settings, both unset: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`. Without them the site keeps showing each trip's existing booking link.

Checked by unit tests (pricing, checkout request, webhook signatures, rendering) and a production build. No request has been made to Stripe, and the order store and webhook have not run against D1 or a real Stripe event. Before taking live payments run a test-mode booking end to end; steps are in `docs/WEBSITE.md`. Rollback is removing the two settings (form disappears) or the release; the table is additive.

## Public website and Planner editor - 17 December 2026

Not deployed. Branch `feat/public-website` adds the public Local Alike website (`/site` preview on the Planner host; `www.localalike.com` and `localalike.com` map to it in `proxy.ts` once those hostnames point here) and a Marketing > Website editor for trips, articles, pages, the home page and contact details. Content lives in a new `website_content` table in the existing D1 database, created on first use and seeded from `lib/website/seed.json` (imported from the public Squarespace site). New page key `marketing.website`: Admin and Marketing Head receive edit through existing presets, nobody else until granted.

Checked locally without a database bridge, so pages were rendered from the seed fallback; the editor's load and save against D1 and the signed-in Website screen have not been exercised live. Before switching the domain: photos are still hosted on the Squarespace CDN, trip booking links still go to the Squarespace checkout, and domain switching needs the owner's authorization. See `docs/WEBSITE.md`. Rollback is removing the release; the table is additive and no existing data changes.

## Verified posting - 13 December 2026

Existing scheduled destination jobs and immediate jobs now save confirmed live links and check all persisted destinations. The last verified delivery or manual Mark Posted invokes the existing permission-checked Planner and Tracker completion workflow. The first live link for a platform stays in its Planner field. Separate account links remain in publishing receipts. A cancelled schedule leaves the destination unposted until it is delivered or removed. Retry saving progress never sends the post again.

Creative shows destination progress and grouped media controls. Test with node tests/studio-publishing.cjs and node tests/creative-layout.cjs. No Worker or data migration. Roll back to dpl_GxkbcKDA5NXzEEWKvELyqpkDswUB for previous controls. Do not resend published jobs or undo verified receipts.

## Direct account changes - 13 December 2026

Change the connected account and save directly. Ready jobs retain the same ID and Bangkok schedule. The destination and publishing target commit together after permission, approval and lease checks. Manual mode stops automatic delivery and keeps the planned time for reference. Publishing already underway remains protected.

Regression checks cover account routing, schedule preflight, denied permission, active leases, manual mode and the Creative dropdowns. No schema or Worker change. Previous release dpl_9jHdwzCAvr5AdPnayL8tApiVhL12 restores the prior controls without reverting saved account changes.

## Creative destination controls - 13 December 2026

Publish now in the Creative footer requires explicit account selection. To change a scheduled account or posting mode, confirm cancellation for that destination, edit, save, review and reschedule. Closing the editor leaves schedules intact. Destination status replaces the history gallery. Receipts and media versions remain stored. The media viewer includes a thumbnail rail and optional feedback.

Verified with npm run check and node tests/creative-layout.cjs using synthetic actions. No storage or Worker migration. Roll back the UI to dpl_FmnaBgiLNATShS85f5LrQ1XWHQKw if needed and retain the current scheduler.

## Creative layout - 13 December 2026

Creative now groups the CTA, Ads Status and backup folder. Calendar date remains editable in Overview. Saved Bangkok times, publish and cancel actions follow the active destination. Shared scheduling requires opt-in. One media strip provides upload, selection, ordering and preview. History retains older receipts. Test with node tests/creative-layout.cjs. No Worker, storage or schedule migration. Previous UI dpl_7JGjhDYNYin5hU3tBs8xFZoSMUs8. Keep the corrected publishing Worker running during any UI rollback.

## Verified Studio schedule transport - 13 December 2026

Result - PR #413 merged 7d153d4913d8d93a2c69d470cf4fc7afde964f87. Worker f255e783-45ad-4de6-9e69-550b43d91c10 and Planner dpl_7JGjhDYNYin5hU3tBs8xFZoSMUs8. Full checks and isolated workerd simulated dispatch passed. Both next-day destinations returned 200 from signed check-only calls at 20:34:48 ICT and remained ready. No live publish or replay during verification. Blocker - original development card unidentified. Next - compare next due run and confirmed receipt. The separate hourly KPI scheduler also uses unsupported redirect mode and needs separate review.

## Worker transport correction - 13 December 2026

PR #412 live on b7952da47994c542df7794b98eb65ef218d26d19, dpl_7JGjhDYNYin5hU3tBs8xFZoSMUs8. Initial Worker 127539df-d9a8-48dc-a28a-c34133a12e27 reported code zero on both upcoming preflights. Reproduced unsupported redirect error mode in workerd. Studio requests use manual mode and reject non-200 responses without following redirects. Check-only transport failures retry after two minutes. No changes to approved times, existing jobs or hourly KPI policy. Run wrangler deploy with cloudflare/wrangler.database-bridge.jsonc after checks. Do not roll back to broken dispatch except to halt activity.

## Publishing scheduler verification - 13 December 2026

PR #411 live on 79aab5b44732f2f8269e9c499cfdf5187e7a2f6e (dpl_48wMSmVdGp6HXpX9DYgRCmZnLecZ). Live Creative receipts confirmed prior delays. Old scheduler ignored HTTP errors. Next release adds signed check-only requests to the same endpoint, scheduled approver and snapshot validation, numeric HTTP diagnostics and early Inbox warnings. Install cloudflare/studio-schedule-checks.sql before updating the existing Worker, after deploying the app. Inspect studio_schedule_checks by phase, due and code. Zero indicates transport or invalid response. Checks do not submit content. Keep the original hourly and minute triggers. Worker rollback 62dceb0e-ed48-43cd-8460-299414ea8e3f. No manual replay. Original development task unavailable for progress reporting.

## Studio scheduling controls - 13 December 2026

Release candidate. Creative shows Bangkok scheduling for direct destinations, with explicit selection for existing schedules, independent receipts and per-channel overrides. Calendar preview uses saved jobs. Inbox flags failed or uncertain schedules and unconfirmed jobs after five minutes for their approver. A confirmation time records Planner verification, not Meta's exact publication timestamp. No new worker, migration or secrets. Do not replay missed posts. Synthetic checks in tests/studio-publishing.cjs cover stale edits, schedule changes, audience filtering and duplicate prevention. Last verified rollback dpl_DVA5FXb9b3iMWMwKnnkCQY1THfFw. Rolling back UI does not cancel scheduled jobs.

## Project ecosystem usability and visualization — 13 December 2026

Result: PRs #408 and #409 are deployed on exact source `e3ef02ef9a3e9817372dcf3f8470d0947fedced9`, READY deployment `dpl_DVA5FXb9b3iMWMwKnnkCQY1THfFw`. Planner and tracking aliases match with no alias error. Project Management has visual portfolio totals, task progress and a date-aligned schedule. Project sections use icon navigation, expandable milestone/document editors and searchable related records. Finance separates key figures, budget composition, cash flow and settlement balances; secondary accounting details expand on demand. Saved views retain all filters. Original Team, content, tasks, KPIs, history, IDs, permissions and exact Finance calculations remain authoritative.

Proof: full `npm run check` including production build passed on both changes. Synthetic browser tests cover schedule-axis alignment, original Team reuse, linked milestone status, canonical source preservation, expense preview, approved-budget chart, saved filters after reload, mobile menu/containment and dark rendering. Compact KPI Records regression passed. Live verification as bass@localalike.com confirmed portfolio totals/progress, schedule bars, PRJ009 — CPOT Advertisement popup navigation, existing Team/document sections, Finance unknown-budget/cash states and compact saved KPI Records. The live mobile audit caught a legacy important display rule restoring the duplicate header; PR #409 corrects it and adds the legacy-header fixture. Final live check at 390×844 confirmed one visible page heading, hidden legacy topbar, document width 390, and working company menu. Desktop viewport was restored. No observed browser errors. No manual production business save, approval, archive, upload, message or queue action was submitted; normal existing background source refresh remains enabled.

Blocker: the original development-task card remains unidentified, so Update visible progress was not written to an unrelated business task. Result/proof is retained here and in local project-usability artifacts. Older optional KPI-budget/sharing UI fixture limitations remain documented; they are not represented as passing.

Next: release complete. Refresh already-open pages. No schema migration, permission grant, paid hosting change or data reset is needed. Pre-upgrade rollback is `dpl_3fKTj9WChHPB2mLCgp3feVHXqfmd` (source `ce6597b3adb38a1faa747b05505ae27b653ce826`). Initial usability deployment `dpl_69hf6ZZsRqD1ozU66wdjVo8Lozcx` is superseded by the mobile-header correction. Rolling code back does not reverse subsequent user edits. Hosting uses Bass's approved hosting-only Vercel exception; other Local Alike services use the work account. See `docs/PROJECT-USABILITY.md`.

## Compact KPI Records — 13 December 2026

Production deployment `dpl_3fKTj9WChHPB2mLCgp3feVHXqfmd` is READY on source `ce6597b3adb38a1faa747b05505ae27b653ce826` (PRs #405 and #406). Planner and tracking aliases point to that exact release without alias errors. The shared Records component now has one filter row, overlay search, compact result/spend cards and icon actions. Source/check/reviewer details reveal on hover or keyboard focus, with explicit touch disclosure. Escape closes search and proof menus locally while retaining the project popup.

Full `npm run check` passed including the production build. Chrome checks use synthetic records inside the real Radix dialog and cover search/focus/Escape/clear, hover/touch details, original proof/history/edit controls, no presentation writes and mobile containment. Live verification as bass@localalike.com on PRJ009 — CPOT Advertisement confirmed aligned filters, compact cards, search, both Escape cases, revealed provenance and no observed browser errors. No results were manually edited, approved, archived or published during verification; normal existing background source refresh remains enabled.

KPI values, formulas, budget inclusion, approval authority, records and history are unchanged. See `docs/KPI-RECORDS-COMPACT.md` for interaction details and older optional fixture limitations. The earlier unified project deployment was `dpl_5xp4ww4i2rcu3TgF3bRSn2PmytHS`, source `11e010535a2227aabf9032255ac5f7b08162e484`; it remains the pre-layout rollback. Intermediate compact deployment `dpl_AdHAQAjMxMLmQ244L6eJ3EzQxakF` is superseded by the local Escape fix. Hosting uses Bass's explicit hosting-only Vercel exception; all other Local Alike services use the work account.

Warning: truncated output (original token count: 96509)

## Creative destination layout and video uploads

Production deployment `dpl_EhnNQSADaGHzuu6C5BX6kXicnVWG` serves source `1db66f4a0fcbd6e5a43145053cce1f1586162b08` (PR #364) on both Planner and tracking aliases. Creative includes the compact publishing plan and sticky destination selector. Destination editors include posting mode, language, brief, media and post links. Video and Reel accept private MP4 and WebM uploads up to 20 MB per file. Meta auto-publish still supports Photo and Carousel. Existing posting modes and bilingual copy are preserved.

Full repository checks passed. Live verification on M201 — Who It’s For | Mae Sa Noi confirmed separate destination editors, the video picker, the draft persisting across tabs, and the Save Changes button enabling. Verification used an unsaved draft and submitted no production uploads or posts. Rollback is `dpl_71sqZjraGXiQmMAPyRtS8ZEBxYWT`.

Total output lines: 1699

# Local Alike development handoff

## Unified Creative workspace

Production deployment `dpl_71sqZjraGXiQmMAPyRtS8ZEBxYWT` is READY on source `c93dc3e1642ae6364269a3f6b2a3680f330b0462` (PR #361), with both aliases verified. The separate Publishing tab was removed. Creative includes the shared publish date and promotion settings, plus one destination editor for posting mode, account, format, copy, graphics, approval and publishing actions. Primary record actions remain in the footer. Post links, account connections and activity remain available in Creative. Existing records and posting settings are preserved.

Full checks passed. Live verification on M201 — Who It’s For | Mae Sa Noi confirmed the consolidated tab, publish date, Call to Action, Ads Status, destination-specific graphics and copy, manual posting action and connected-account settings. No records, posts or schedules were submitted during verification. Rollback is `dpl_GZn8LC5ZxqC5wrcKwZ5grEmySM7E`.

## Shared destination draft and destination graphics

Production deployment `dpl_GZn8LC5ZxqC5wrcKwZ5grEmySM7E` is READY on source `516a3ee8b9d580767dcf0472b4908a71146ad47f` (PR #359). Planner and tracking aliases match. Creative and Publishing now share the editor draft, and the record footer saves destination edits. Drafts survive tab changes. Graphic uploads are assigned to the selected destination. Existing unassigned assets remain reusable, and original visual copy remains available inside Destinations when needed. The redundant lower editor was removed.

Full repository checks passed. Live verification on M201 — Who It’s For | Mae Sa Noi confirmed the footer enables with a destination edit, the draft survives tab switches, each channel shows its own upload control, and the duplicate editor is gone. The live test edits were discarded. No production upload, save, or post was submitted. Rollback is `dpl_9ymKiw2BK9iE5aDFJQKdNP23Fz1F`.

## Guided Manual to Auto-publish switch

Production deployment `dpl_9ymKiw2BK9iE5aDFJQKdNP23Fz1F` is READY on source `f652de778fb3dae4635f7c28aa30cb2dcbb48ee7` (PR #357), with both aliases verified. PR #356 added explicit posting mode selection for existing Facebook and Instagram destinations without splitting bilingual copy or changing the manual default. PR #357 places Save beside a mode change, removes the duplicate Auto-publish checkbox, shows approval before schedule and publish controls, and collapses account tools. Active direct publishing reviews must be resolved before changing mode.

Full checks passed. Live verification on M201 — Who It’s For | Mae Sa Noi confirmed the manual default, connected-account selection, preserved caption, nearby Save, hidden unapproved scheduling, and return to Manual after discarding. No edits or posts were submitted. Rollback for the guided UI is `dpl_9NLm32jqDbZ31Ty1wJXYhrYNohW7`. The scheduler deployment was preserved.

## Creative and Publishing destination layout and scheduler

Production deployment `dpl_BfNG4LQwbRHwzDRGw6Pfc5b5wMR5` is READY on source `2dd2d287259a8303acad5a9b9d0aa1e4aa83792e` (PR #354). Both Planner and tracking aliases returned the exact deployment without alias errors. Creative has destination controls, expanding visual copy and captions, private image upload, and an ordered swipeable preview. Publishing has a collapsible caption, per-channel posting controls, and Bangkok date and time for approved connected feed photos and carousels. Legacy destinations remain manual and retain combined Thai and English. Videos still use media links.

The existing Worker version `62dceb0e-ed48-43cd-8460-299414ea8e3f` retains the hourly Meta refresh and adds a minute trigger. It checks D1 for due approved jobs and sends a signed request to Planner only when work is due. Production `PLANNER_PUBLISH_SCHEDULER_ENABLED=true` uses the existing scheduler secret. The approval owner is re-authorized when the job runs, and the existing durable publishing lease and receipts protect against duplicate sends. Schedule post requires an explicit future time.

Validation: full repository checks and Worker dry run passed. Synthetic tests covered manual marking, unsigned and future-job rejection, revoked access and exact-once scheduled posting. Live verification on M201 — Who It’s For | Mae Sa Noi confirmed the bilingual Creative fields and image control, manual Publishing actions, collapsible caption, Backup folder, and default checked Auto-publish on an unsaved connected destination. Unsigned live scheduler request returned 401. Unsaved test edits were discarded. No live post was scheduled or published during testing.

Rollback: revert Planner to `dpl_EjDFnVeGDHiSEfbEK7NdzGgTMXuj` and Worker to `5aa3ea74-9fd9-475c-9769-6005fcd0a23b`. If rolling back the scheduler, remove its minute trigger while preserving the approved hourly trigger, turn off the production schedule flag for subsequent builds, and review pending jobs before re-enabling.

## Legacy Planner content defaults to manual posting

Production deployment `dpl_EjDFnVeGDHiSEfbEK7NdzGgTMXuj` is READY on source `3ecc78efe2cd3955770442f92cd488960cce2d08` (PR #352), with Planner and tracking aliases assigned. The existing Final URL is shown as Backup folder. Records that still use the legacy platform list show those channels as manual destinations, with the original caption and words on visuals intact and no Thai/English split. Explicitly saved destination settings take precedence. No bulk rewrite, social post or scheduler change was performed.

Full repository checks and production build passed. Live verification on M201 — Who It’s For | Mae Sa Noi confirmed manual Facebook and Instagram, the manual posting notice, the backup link, and bilingual visual copy. Rollback deployment is `dpl_AcdHWaU8bM36z1nxXBkxR8UZtTAT`.

## Per-destination publishing captions

Production deployment `dpl_AcdHWaU8bM36z1nxXBkxR8UZtTAT` is READY on source `9c908dd47de8252250f8f891e9cb9947726f563d` (PR #350). Both planner and tracking aliases match with no alias error. The unified picker supports connected and manual channels, including Other. Caption and image selection are per destination. Original caption remains accessible. Video media uses links. Prepared reviews retain their approved snapshots.

Repository checks, build and TypeScript passed. Live checks confirmed separate Facebook and Instagram captions, custom channel input and manual notice, local discard, and Creative access. No live content edit or post was submitted. Rollback deployment is `dpl_85Zff1Sna5VkAxgWA9D7pNbDdfxm`. Verify aliases and retain destination data if rolling back.

## Browser processing and background read budget

Observed release: PR348, source `dd14764c3ac29829c6d0cc77fbc434f93bd4f07e`, READY deployment `dpl_85Zff1Sna5VkAxgWA9D7pNbDdfxm`, exact SHA, planner/go aliases and no alias error. Bass requested browser-first processing after supplying a Vercel CPU warning. This is a bounded first reduction, not a claim that all server processing or the quota risk has been eliminated.

Work-calendar clients request `projection=browser` from `/api/work/studio`. The route still authenticates and obtains the permission-filtered work feed, then returns that existing feed and account identity without constructing display tables or execution overview metrics. `loadStudio` builds the same projection/summary in the browser. Existing callers without the flag keep the original response. The feed was already included in the prior projection response; no extra records or permissions are exposed. Other protected reads, source Studio workspace overview calculations, financial/approval rules and authoritative writes remain server-side. Never move authorization or secrets to the browser to avoid CPU usage.

`lib/browser-read-budget.ts` centralizes fallback intervals: Studio browser snapshot/refresh 5 minutes (was 1 minute), workforce activity 60 seconds (was 20), office layout 5 minutes (was 30 seconds), presence 15 seconds (was 5), within the unchanged 45-second presence expiry. Existing hidden-tab/in-flight guards and immediate manual/confirmed-save refresh paths remain. The tradeoff is slower automatic cross-user updates; manual refresh is immediate. Browser snapshots remain in memory for the current authenticated document, without new disk persistence or public/shared caching.

Validation: full npm run check including production build passed. New browser-processing tests prove identical projection/metrics/read-only identity, no server feed scan in browser mode, snapshot reuse, immediate forced refresh, stale refresh and record clearing on access revocation. The tests are included in the check command. Studio/Work Hub real-browser drag/confirmation/original-ID regression exercises the raw-feed response. Live read-only sign-in with bass@localalike.com confirmed My Tasks renders its calendar and counts. No live business save, email, access-grant, schema, hosting-plan or legacy deployment change. No original development task was supplied for Update visible progress; no unrelated task was used for development reporting.

Measurement limits: recent production runtime log counts showed Studio/work-calendar/notification/workforce endpoint activity, but are log-event counts, not per-route CPU attribution or total request counts. The first 1-hour query exceeded the provider retention window; the 30-minute query succeeded. No before/after Active CPU measurement, current quota percentage, recovery of consumed allowance or guarantee against pausing is established. Browser-first development preference was also saved in Bass's persistent instructions. Provider reference: https://vercel.com/docs/functions/usage-and-pricing (active computation differs from I/O waiting).

Rollback: restore prior verified deployment `dpl_C3EpNHCNeGtU3v6YAR9nReSiogET` (source `340accd3ab26470f3cd37f4a89648865d5759d33`) and verify planner/go aliases. Retain all history and security boundaries.

## Date-aligned timeline expansion

Observed release: PR346, source `340accd3ab26470f3cd37f4a89648865d5759d33`, READY deployment `dpl_C3EpNHCNeGtU3v6YAR9nReSiogET`, exact source SHA, planner/go aliases and no alias error. Prior fixes improved the card gallery's sizing but missed the intended timeline semantics. Duration-count expansion must reveal calendar bars aligned to dates, not a gallery of project cards.

`CalendarTimelineBars` now renders both initially visible and expanded active/finished duration records in the same seven-day lanes. `CalendarOverflow` accepts an expanded-content slot for these lanes while retaining the detailed hover/focus preview and existing daily disclosures. Shared bar rendering preserves clipped start/end columns, continuation arrows, source-aware record opening and drag permissions. Actual lane height still reserves space above day records. Daily Active/Finished layout and mobile agenda stay unchanged.

Validation: full npm run check including production build passed; synthetic Chrome count checks now explicitly reject card galleries for timelines and verify bar geometry against seven date columns, including partial-week and cross-week fixtures. Existing drag confirmation/original-ID regression passed. Visual review confirmed compact bars. Live read-only checks expanded active and finished timeline counts together: each bar was 22px high, each measured edge aligned with its date column, partial spans ended at the expected columns, continuation arrows remained visible, and no timeline gallery was rendered. No live business/status/date writes, schema/grants, email or legacy deployment changes. No original development task was supplied for Update visible progress; no unrelated business task was used for reporting.

Rollback: immediately prior deployment `dpl_4V5AtZjkGqbXHzWDvn21dtUpSpqU` (source `64deaf0e0d480bc089b2529efd3d2c300c916500`) has known incorrect timeline gallery semantics. Prefer pre-expansion stable deployment `dpl_WP3mDBGvdWz3s4MrLdcWb1bTtkPy` (source `3d2a882cc09b6d3f7d6bc2350f337559fa3a372f`) if a full rollback is needed. Verify planner/go aliases and preserve all history/access rules.

## Expanded calendar layout correction

Observed final release: PR343 plus PR344, source `64deaf0e0d480bc089b2529efd3d2c300c916500`, READY deployment `dpl_4V5AtZjkGqbXHzWDvn21dtUpSpqU`, exact source SHA and planner/go aliases with no alias error. PR343 first deployed source `9a689e29f4c628469c15234df2e647e2e50d5acb` as `dpl_7sAxg6UpbVcnSvAkHsiBkHiTU5zT`; live visual review then caught and corrected the milestone icon layout in PR344.

The earlier count-release interaction tests missed title compression and simultaneous Active/Finished layout failures. The shared expanded layout now stacks count groups vertically when either is expanded, constrains cards to their day/week, retains normal calendar surfaces/status colors and muted finished text, places duration dates below titles, and uses wider responsive timeline columns with wrapping titles. Expanded milestone cards reserve a small icon column beside title/status. The existing measured timeline height reserves only actual content space. A tall day naturally sets its week row height; this is expected calendar alignment, not an extra spacer.

Validation: full npm run check including production build passed for both app corrections; synthetic Chrome count tests pass across Month/Week/Timeline, long names, simultaneous Active/Finished, card containment, title width, timeline height reservation, milestone title/status alignment, hover/focus, keyboard, touch mobile, dark/reduced motion and read-only opening. Screenshots were visually reviewed after preview exit animations. Live read-only checks on the screenshot's calendar groups confirmed all expanded timeline cards contained with dates below titles; Active cards contained within their day and Finished below the complete Active region; final milestone title/status centers align. No live business record/status/date/link writes, schema/grants, email or legacy deployment changes. No original development task was supplied for Update visible progress; no unrelated task was used for development reporting.

Rollback: pre-expansion deployment `dpl_WP3mDBGvdWz3s4MrLdcWb1bTtkPy` (source `3d2a882cc09b6d3f7d6bc2350f337559fa3a372f`) is the last verified layout before the count-expansion regression. The immediate previous count release `dpl_4RQ5oXNPUZ1zFpcHWQcroDw8etot` retains the known layout defects. Verify planner/go aliases after any rollback, and preserve business history/access rules.

## Shared calendar count preview and expansion

Observed release: PR341, source `93ee4abca5992cf29ad8b1c48047ad6ea17afb8d`, deployment `dpl_4RQ5oXNPUZ1zFpcHWQcroDw8etot` READY on the exact source with planner/go aliases and no alias error. `CalendarOverflow` is the shared active/finished/timeline count disclosure in StudioCalendar, reused by native workspace, My Tasks/scoped and shared calendars across Month/Week/Timeline and mobile agenda. Hover/focus previews the matching records; click/tap or Enter/Space expands them inline; second activation or Escape collapses. Counts retain their context and chevron state. The selected day/week group is independent; finished text remains muted; opening a record retains the existing source-aware popup and permissions. `CalendarWeek` measures timeline content to reserve its actual height and prevent overlap with day records. The retained unused legacy MarketingCalendarPage is not a separate live count implementation.

Validation: full npm run check including production build passed. Synthetic real Chrome count tests cover all three modes, hover/focus versus expansion, repeated click, keyboard/Escape, timeline space reservation, touch mobile, dark/reduced motion and read-only opening with zero writes. Existing native Studio/Work Hub drag confirmation, cancel and original-ID regression tests passed. Live read-only checks confirmed timeline focus preview without expansion, timeline click expansion/collapse and exact displayed item count, active/finished day count expansion, and Escape collapse. No live record/status/date changes, schema/grants, emails or legacy deployment writes. No original development task was supplied for Update visible progress; no unrelated business task was used for development reporting.

Rollback: restore the prior verified production deployment `dpl_WP3mDBGvdWz3s4MrLdcWb1bTtkPy` (source `3d2a882cc09b6d3f7d6bc2350f337559fa3a372f`) and verify planner/go aliases before reporting success. Preserve all business history and access boundaries.

## Aligned shared task timeline and editor

Observed release: PR339, source `3d2a882cc09b6d3f7d6bc2350f337559fa3a372f`, deployment `dpl_WP3mDBGvdWz3s4MrLdcWb1bTtkPy` READY with exact source SHA, planner/go aliases and no alias error. `TaskDeadlineRow` supplies the shared compact final milestone: connected star, owner/date/status columns and accessible check/X group actions. Insertion uses a wider centered hover gap. Task edit inputs align at the bottom of each responsive row; related-record controls share one desktop row; workflow information sits beside the primary Save Changes button. Completed/cancelled timeline titles, controls and markers are muted while remaining readable and expandable.

Validation: full `npm run check` including production build passed; synthetic real-browser task timeline tests passed for project/content alignment, Priority persistence, workflow/footer placement, final milestone actions, order, mobile, dark and shared read-only. Visual review corrected status-icon text padding. Live read-only checks confirmed the compact final milestone and shared inline controls in both parent types, aligned related-record controls, workflow footer, and muted closed rows versus the active row. The live narrow viewport correctly wraps dates into two aligned rows; the desktop synthetic fixture verifies all four input boxes on one row. Project tasks with separate acceptance workflows retain disabled group actions and their explanation. No live business records, status, dates or links were changed; no schema, grants, email or legacy deployment changes. No original development task was supplied for Update visible progress; implementation notes were not put on unrelated business tasks.

Rollback: restore previously verified production deployment `dpl_8VbrbmxC8WjUFVzqMDFnjQwEai4W` (source `28602fc54f725047869abd12879334716910b713`) and verify planner/go aliases before reporting rollback complete. Preserve all existing business history and permissions.

## Compact shared task editing and final deadline

`TaskEditFields` is the single field layout for project/content inline tasks and standalone/new tasks, inside the shared RecordPopup shell. Order: editable title, Task Brief, Remarks, Priority/assignment, four date/computed fields in one desktop row, optional record type/reference in one row. No separate Details label; the eye button controls expansion. Sequence is managed through timeline drag/keyboard order, and hidden stage/sequence/derived parent fields remain stored unchanged. Date/link rows wrap on narrow screens.

A final deadline card uses the actual parent date field and appears after all timeline tasks. Its Complete/Cancel remaining tasks actions preview active tasks and use native `v4.finishTaskGroup`, checking parent/source access, Task Tracker edit permission, exact linked membership, old statuses/relationship/order, unique IDs and all writes before commit. Completed/cancelled history stays unchanged; protected steps require individual completion; parent publication/status is separate. Accepted tasks with a separate workforce lifecycle keep their own action flow. Parent saving is guarded while inline task edits are dirty. No database schema, grants, legacy Apps Script deployment or emails changed.

Validation: full npm run check/build plus Chrome task/optional editor fixtures and task-group engine tests passed. Synthetic cases cover Priority persistence and identical project/content date/link layouts, direct expansion, reorder, group completion/cancellation, stale membership, permission/protected-step denials and preservation of unrelated/history/parent data. Observed final release: PR336 plus PR337, source `28602fc54f725047869abd12879334716910b713`, READY deployment `dpl_8VbrbmxC8WjUFVzqMDFnjQwEai4W`. Live read-only checks confirmed the same editor/Priority/date/link layout in a content and a project popup, final deadline card ordering, and normal mouse focus in Task Brief without dragging. Rollback/evidence are recorded in CUTOVER.md. No original development task was supplied for Update visible progress; no unrelated business task receives implementation notes.

## Shared record and task popup

Tasks, content, projects and exhibitions use `app/studio/record-popup.tsx` for the shared frame and header; shared layout and styling remain in `popup-workspace.css`. Make popup redesigns there instead of copying task-specific shells. `RecordEditor` resolves existing linked tasks from exact original IDs into the parent's Tasks tab, scrolls/highlights the selected task with a reduced-motion fallback, and renders compact task forms inline through the eye control. Standalone tasks use the same shell and shared compact field layout, with disabled parent-only sections. Marketing source loading does not expose the intermediate source-summary screen.

Calendar task completion resolves Work Hub projections back to fresh original Tracker rows and source permissions before confirming; never write a VIEW identifier. Existing date confirmations and durable request IDs remain in use. Historical missing-parent references are preserved while unrelated task fields are edited. A missing parent means completion affects only the selected task; duplicate parents and changed relationships still fail safely. Blank parent references are optional regardless of retained task category. Explicit detach still requires prior relationship values and intent.

Validation: full `npm run check` including production build and real Chrome timeline/calendar/optional-task fixtures passed. Tests cover direct linked opening, inline editing/collapse including completed tasks, shared read-only controls, reduced motion, standalone and missing-parent edits/completion, source identity, date drag/cancel, and source access denial. All writes were synthetic. No original development task was supplied for Update visible progress; no unrelated business task was used for implementation reporting. Observed production: PR334 / `45eb62517560bfc6e253329fda75222547f32d1e` / READY deployment `dpl_6V2syQwLNH8d3EpL7TQxqq4xhAWD`. Live read-only checks confirmed direct parent opening/highlight, inline expansion within one dialog, and the standalone shared popup. Rollback and exact evidence are recorded in CUTOVER.md.


## External feedback and review workflows (Phase 5)

See `docs/EXTERNAL-COLLABORATION-PHASE5.md` for the capability matrix, workflow/security architecture, screenshots, tests and delivery limits. The shared Share interface now contains external review management; `/share` renders permission-aware decisions and feedback. My Tasks/My Requests and the existing inbox/coordinator use the same source-linked review rows. External approvals never complete source work or authorize publishing/payments. Private reference files reuse the existing Blob/D1 file layer under `external-review/`; decisions, round snapshots, comment revisions and receipts are immutable. Two additive private migrations are applied; no real review or client invitation was used in tests. Review deadlines/status and visible-material digests are separate from production status. Mail delivery remains manual copied links. Final source `a9832ab6a8fd59c14e53b9d02eb9a27bed01cd5d` is READY in `dpl_CLKoqy4PJmvddkcQXcDeg4GTrupc` with existing production aliases. Anonymous Chrome/API isolation passed; production review/decision/file counts remain zero. Guest controls follow current permissions, and review notices survive partial legacy/work inbox outages. Use the final cutover entry for observed deployment and rollback.

## Universal Share and guest experience (Phase 3)

See `docs/EXTERNAL-COLLABORATION-PHASE3.md` for the shared interface, source capability matrix, screenshots and limitations. One Share dialog/renderer is integrated across existing eligible record interfaces. Guests use `/share` with fragment tokens and restricted verified Google identity; no employee/member account is created. Invitations authorize an email and provide a link to send manually; no email sender exists. External interactions remain proposals for internal review. Private selected artwork bytes are the only newly shared file type. The additive interface indexes and daily `localalike-collaboration-retention` pg_cron job are applied, with no production grants/collaborators created during tests. Keep private RLS, source IDs, existing workflows and legacy links intact. Production source `84b3e3b8af6d487ec9ee1e6b761ba46472af6c4d` is READY in deployment `dpl_2DKzpmAVdGrbB8LR1cp1RhfXnBvT`; both activation gates are enabled. Production anonymous isolation checks passed without creating real sharing records. See the last cutover entry for verification and rollback. Turning the gates off is the immediate rollback; retain all source and collaboration journals.

## Historical external collaboration foundation (Phase 2)

See `docs/EXTERNAL-COLLABORATION.md` before extending sharing. The additive `external_collaboration_foundation` migration is applied to the existing Local Alike Supabase project; its initial control was disabled, with no real shares or collaborators. Phase 3 has now completed the UI, Google verification and credential-retention path; its current release entry supersedes the original disabled foundation state. Both activation gates remain the rollback controls. Existing Google employee authentication, source IDs/lifecycles, legacy project/KPI links and creator portals remain unchanged. External replies are append-only proposals, not internal approvals or execution commands. `workspace.sharing` is configured through existing Roles & access and supplements source edit permission. Identity disabling uses existing Owner/Admin authority. Retain all collaboration tables and journals on rollback.

This is one private GitHub codebase for ChatGPT, Claude and other development tools:
https://github.com/Bass-LocalAlike/localalike-planner

Read AGENTS.md and docs/migration/CUTOVER.md first. The production branch is main; use feature branches and pull requests for further development. Do not build a separate copy in ChatGPT Sites or another AI product.

## Runtime

- Native Next.js on the existing Vercel localalike-planner project in bass19. Canonical domain: planner.localalike.com. Public tracking: go.localalike.com.
- Existing Cloudflare Free Worker localalike-planner provides the signed D1 bridge. Database: localalike-planner-db. Keep account, Worker and database IDs in the committed target manifest; do not create duplicates.
- Private Vercel Blob stores new files. The original Site retains original uploaded files and encrypted history. A fixed-origin fallback keeps archived private file access behind the original authentication checks.
- Internal Google access requires an existing verified-email member. Explicitly invited guests may verify with Google for the separate restricted sharing session; they receive no internal role. Preserve permission overrides; signing in never creates a member.
- Sales, itineraries and tour operations use the dedicated Local Alike Supabase runtime. The Sales Sheet and its Apps Script writer are protected/read-only archives. Planner/KPI, UGC and conversation journals also use the dedicated Local Alike Supabase runtime. The original Apps Script web-app writers are archived. Do not reactivate them, restore Sheet fallbacks or overwrite newer database writes; see the final cutover entries below.

## Working locally

Use Node 24 and npm ci. npm run dev starts native Next; npm run build performs the production build and strict TypeScript check. npm start serves a built app. Commands ending in :legacy are historical Sites tooling, not the production workflow.

Local authentication/data access requires explicitly configured server-only settings in an ignored .env.local. Never copy secrets into chat or source. Use the hosting platform's authenticated environment tooling. A separate local/staging callback must be registered before using Google login on another origin; do not loosen the fixed AUTH_URL policy.

Server setting names: PLANNER_RUNTIME, AUTH_URL, AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET, PLANNER_DATABASE_BRIDGE_URL, PLANNER_DATABASE_BRIDGE_SECRET, BLOB_READ_WRITE_TOKEN, META_ENCRYPTION_KEY, PLANNER_WRITE_URL, PLANNER_WRITE_SECRET, SALES_MASTER_URL, SALES_MASTER_SECRET, SALES_STORAGE_PROVIDER, SALES_DATABASE_URL, SALES_DATABASE_DATASET, UGC_API_SECRET, TRACKING_BASE_URL, PLANNER_LEGACY_ORIGIN. Scheduler settings are documented in the cutover record. Values belong only in managed settings or ignored local files.

## Checks and deployment

Run npm run check (includes the production build before real-server tests). Tests exercise save ordering/recovery, Sales Master workflow/dropdowns, Google authentication, private upload authorization/quotas, signed data transport and archive routing. Add focused tests for meaningful changes; no broad UI rewrite is required for infrastructure work.

Merge reviewed changes into main, explicitly deploy that commit to the EXISTING Vercel project using the authenticated Vercel connector or CLI, and verify Vercel reports READY. Automatic Git deployments are not connected: the existing Vercel GitHub installation does not include this repository. A merge alone does not publish. Do not add a new GitHub app scope without the owner’s approval. GitHub is authoritative; an AI chat's memory is not a deployment record. Keep PRs, migration status and rollback instructions accurate. If the Git integration needs repair, reconnect the EXISTING Vercel project to this repository rather than creating a duplicate.

## Data and operations

The owner chose fresh integration connections after losing the original encryption key. Old ciphertext was not imported as if it could decrypt with a new key. The original Site remains an independently authenticated retained archive. Do not delete it or its credentials, objects or encrypted state. A complete independent native export of old encrypted data/objects has not been obtained.

Final complete exports of the transferable tables are outside Git, in the protected private migration directory recorded in CUTOVER.md. Every row is read back before accepting a restore. Do not blindly replay old outboxes or replace new production data with an earlier export. Database rollback requires explicit reconciliation after new writes.

Known historical KPI items awaiting source review are data-quality decisions, not permission to approve new values. Preserve pending journals and targets. Background refresh must remain approved-only and must not run two schedulers at once.

## UGC generation development — 30 November 2026

The confirmed-collaboration preview/generation slice and acceptance tests are documented in `docs/ugc-integration/GENERATION.md`. Existing Apps Script releases are Planner 36 (previous 35) and UGC 4 (previous 3), original URLs/settings preserved. UGC is missing the shared `UGC_RELATIONSHIP_SECRET`; owner private credential entry must match Planner before the signed gate allows native generation. Do not reset secrets, bypass readiness or invent a project association. Live business generation has not been run.

Signing follow-up: the owner has saved the UGC relationship signing property (minimum length confirmed), but live signed verification still fails. Read the fixed readiness explanation in the published workflow before requesting another credential change; do not assume the property is still absent. The safe diagnostic never returns arbitrary backend error text or credential values.

## Shared interface — light and dark

See `docs/DESIGN-SYSTEM.md`. Appearance is controlled by next-themes in the root layout and the header Appearance menu; semantic tokens in `app/design-system.css` serve every module. Keep body/content surfaces opaque, preserve category colors as data, and use semantic tokens for future styles. Contrast checks run in `npm run check`; exercise desktop/mobile navigation and both palettes after shared layout changes.

UGC signing was subsequently verified through the live generation preflight, which advanced to the missing-project-association check. The owner chose to leave the existing BanBat collaboration without a project. No content/task generation was performed for it. Earlier missing-signing notes describe historical states.

## Studio compact calendar — 30 November 2026

Studio now uses a compact command bar with hover-preview/click-pinned Filters, Overview and Options. Finished calendar work is grouped into accessible count popovers; active daily/timeline overflow opens in floating lists. View switching, search, detailed filters, editing, date movement, printing and permissions retain existing callbacks. Neutral calendar surfaces replace solid category/status fills, and dark finished-card/detail-panel contrast is corrected. No Apps Script or data migration is needed.

Validated with a read-only synthetic busy month, desktop and phone widths, light/dark history contrast, Month/Week/List controls and the existing detailed filter sheet. `npm run check` passes, including the new history-preservation/lane-recovery regression. Publish through the same explicit main-commit Vercel deployment process above; rollback is the preceding shared-interface release, main `0761afa951169df8780353e033321642ecd60bba`, deployment `dpl_DrQ6aQVYQqC61GHtC6iV64gtod7j`.

Studio spacing follow-up: quiet month weeks now size to their content, while reclaimed row allowance increases visible unfinished task/content titles in busy weeks. Readiness uses blue soft surfaces/edges again; urgency and blockers retain semantic amber/red/purple indicators. Category dots remain separate from workflow signals. The layout regression also covers mixed quiet/busy and uniformly busy months.

Studio visual follow-up: the calendar now uses borderless softly filled event chips, faint day/week dividers, tinted project ribbons and unboxed status icons. Blue/lavender/amber/red surfaces carry readiness/blocker/attention meaning; neutral drafts stay quiet. Timeline progress text is available in details instead of repeating across every week. No layout allocation or record behavior changes. Verified light/dark desktop and phone-width rendering; npm run check passed. Previous production rollback: `ab833e55eee1ceaead7bc0d97815564761a0b0aa` / `dpl_GiyCMkMBLxA5rEwjtJZmE24sV2CD`.

## Compact global navigation and quieter boundaries — 30 November 2026

`app/navigation/compact-chrome.css` and `CompanyNavigation` provide an icon-only desktop rail, floating section menu with hover preview / click pin, automatic dismissal after page selection, current-page dropdown and on-demand page search. The canvas always reserves only the rail; mobile uses the existing drawer/focus containment. The old persisted expanded-sidebar setting is intentionally ignored, and menu pinning is temporary. Shared semantic colors and styles reduce panel/control/table borders while retaining focus, invalid and increased-contrast states. Duplicate Studio/UGC headings and generic UGC intro text are reduced; financial/reporting explanations remain.

Validation: npm run check passed. Read-only browser checks covered desktop light/dark Studio and UGC surfaces, menu selection/dismissal, pin/unpin/outside click, keyboard entry/Escape focus restoration, Cmd-K search and phone drawer selection/scroll restoration without horizontal overflow. No records or permissions changed. Prior rollback source/deployment: `03e7c799f2b508c158a23585c6b8602f35938185` / `dpl_HrRV19m6zG8RqX3aUbU1NZ9Ldo6o`.

Calendar control corrections: tooltip portals now define their own opaque theme surface/padding and use the normal Radix arrow, avoiding transparent labels/black arrow artifacts. The native Studio view selector has a separate non-interactive chevron with reserved padding. Calendar date headers reserve 28px so the today badge clears the first timeline ribbon. Read-only browser checks confirmed a 4px date/ribbon gap, styled light/dark tooltips, view switching and no phone overflow. npm run check passed. Previous rollback: `699f022529cff349323ce92874d5049c25c04a97` / `dpl_6yYZ1Tenkdp71ynvPcubGWLdLTgx`.

### Pending publication — calendar control fixes

PR #14 / source `ac05451c241c025ae88e808c453a147e44a7ecd0` is merged and locally passes npm run check, but is NOT live. Vercel rejected deployment creation with `api-deployments-free-per-day` (402), reporting the daily limit reached and a 24-hour retry interval. No deployment was created. No existing authenticated Vercel CLI fallback is installed/linked locally. Do not create another project or change billing/access to evade the limit. Once the limit resets (or the owner explicitly resolves it), explicitly deploy the current main source to the existing project and verify READY plus the tooltip, selector and date/timeline gap. Last confirmed live release remains `699f022529cff349323ce92874d5049c25c04a97` / `dpl_6yYZ1Tenkdp71ynvPcubGWLdLTgx`.

### Pending publication — walking startup loader and list hover contrast

The full-page startup fallback now shows a small inline SVG boy walking uphill, with alternating limbs and a gentle bob. The server streams the public illustration while the existing authentication gate resolves; protected children remain gated. The same fallback stays visible during client access loading and leaves immediately after a successful authenticated payload, with no minimum delay. Failed/timeout access shows a still illustration and Retry; reduced-motion disables walking and the short shell reveal. Ordinary internal page navigation retains its existing behavior.

Studio List hover/focus overlays now use semantic theme surfaces instead of inverse category backgrounds, including readable titles, metadata, action buttons and completed status labels. Read-only browser review confirmed light/dark list focus overlays and buttons; startup loading, failure and retry-to-shell were exercised with delayed synthetic responses. npm run check passed, including production build, real-server signed/unsigned streaming access checks, and cancellation/error readiness tests. No records, permission rules or Apps Script changes. These changes are NOT live: the daily Vercel deployment quota blocker above still applies. Deploy the eventual current main once publication is available.

Startup artwork refinement (pending publication): opaque skin, hair, shirt, trousers and backpack fills prevent crossing outlines; smaller limb rotations and a gentle vertical bob replace body rocking. A clipped, repeating incline translates linearly beneath the hiker with a seamless matching tile offset. Failure and reduced-motion rules stop terrain and character together. Read-only looping preview confirmed filled artwork and animated terrain; npm run check passed. Existing Vercel quota blocker still applies.

Startup artwork supersedes the pastel round-head version: user-supplied blue/navy cartoon reference informs an angular face, blue hair/backpack, pale shirt and expressive stride. Terrain is now a single clipped smooth scrolling path rather than a filled mountain strip. Dark mode lightens leg strokes. Existing failure/reduced-motion behavior stays intact. npm run check and local animated preview passed; publication remains pending the documented quota blocker.

### Pending publication — complete hiker redraw

The prior office-like mascot is replaced from scratch with a rounded three-quarter blue-haired hiker, connected articulated limbs, fitted sage jacket, detailed boots and a strapped backpack/rolled mat. Static light/dark validation preceded animation. Offline-generated joint motion keeps fixed leg lengths and solves trail foot targets; separate elbows, subtle body/pack/hair movement and properly repeating rocks/grass support the slow uphill cycle. CSS preserves illustration aspect ratio and stops all movement for failure/reduced-motion. No animation dependency or frame-by-frame client JavaScript is added; startup/auth/routing/error logic is unchanged.

Validation: production `npm run check` (including real signed/unsigned auth and startup-readiness regressions), generated-motion reconstruction/staleness check, read-only light/dark desktop and phone previews, static/failure-equivalent stopping with no active mascot animations, and mobile bounds/aspect ratio. Reduced-motion CSS is retained and inspected; system accessibility preferences were not changed. Design/authoring notes are in DESIGN-SYSTEM.md. Publication remains pending the existing Vercel daily quota blocker; no deployment was attempted for the redraw.

### Latest publication attempt — commit identity blocked

Production deployment of tested main `dc55a83f557e5f14ff87908374018b1117da9f83` created `dpl_3xWwSdEna3wfVJvC6QTmQF345g87` but immediately entered BLOCKED before build (no build events). The dashboard explicitly reports that commit author email `bass@localalike.com` is not valid for identifying the GitHub author and points to project collaboration/team configuration. This attempt did not return the earlier daily-quota error; quota availability is not otherwise proven. Last confirmed live release is still `699f022529cff349323ce92874d5049c25c04a97` / `dpl_6yYZ1Tenkdp71ynvPcubGWLdLTgx`.

Vercel owner is `naraitruk1234-pixel`; source merges are authored by `Bass-LocalAlike`. Both are connected GitHub accounts. The user explicitly authorized using the existing `naraitruk1234-pixel` GitHub account for this release. The release-record PR will be merged through that account to provide legitimate owner attribution; application source is unchanged. Do not rewrite history, spoof authors, grant access, change billing, or repeatedly retry the unchanged deployment. No installed/linked Vercel CLI fallback was available. Resolve the legitimate account/email attribution, then create and verify a new deployment of the reviewed source.

### Published — hiker/startup, calendar controls and hover fixes

The earlier pending-publication entries above are now resolved. Production source `3d2a82636083696b2bc7580059ca4339d9d67fdf` reached READY as `dpl_Ba5Kitpm4eZp7z2TuoaQ7whN55ju` and Vercel assigned `planner.localalike.com`, `go.localalike.com` and the existing project aliases with no alias error. The application tree includes the tested complete hiker redraw at `dc55a83`; PR #20 only recorded deployment/account resolution. Release was legitimately merged through the user-authorized existing `naraitruk1234-pixel` account, resolving the rejected Bass account commit-email attribution. No accounts, access grants, billing, domains or infrastructure were added.

Live verification: existing Google sign-in with the site owner reached the new Opening workspace state, then the Studio shell and real calendar records. Month/List switching succeeded; the dark List focus overlay used rgb(43,43,47) with rgb(243,243,245) title text. Month view was restored. No browser console errors were captured, and the deployment-scoped error/fatal runtime-log query returned no matching entries during verification (this is a limited smoke check, not a long-term monitoring guarantee). The new animated hiker itself was previously reviewed in local light/dark responsive previews.

Rollback source/deployment: `699f022529cff349323ce92874d5049c25c04a97` / `dpl_6yYZ1Tenkdp71ynvPcubGWLdLTgx`. Retain the rejected `dpl_3xWwSdEna3wfVJvC6QTmQF345g87` only as a diagnostic record. This documentation follow-up does not require another deployment.

### Content-area mascot placement correction

The hiker now renders only inside the pending Studio records area, below the visible command bar and global navigation. WorkspaceOpening defaults to a quiet text-only access fallback; its content variant renders a section (not a nested main), omits the duplicate brand and says Loading records. Studio renders it only while loading without data/error. Cached records remain visible on refresh, and existing error/retry states retain precedence. No authentication/readiness behavior changes.

Validated with delayed synthetic Studio responses: toolbar/navigation remained visible with the content mascot, then the calendar replaced it without an extra delay. npm run check passed. Publish this source through the authorized existing Vercel-owner GitHub account; previous live rollback is `3d2a82636083696b2bc7580059ca4339d9d67fdf` / `dpl_Ba5Kitpm4eZp7z2TuoaQ7whN55ju`.

Content-loader placement is now LIVE: source `45c2ef33356cf71f638e574b0cb3fa5c034fc700`, deployment `dpl_7LPT3iBrqyNi9jBDAjfZH81joNnp`, READY with existing custom domains assigned and no alias error. Live authenticated reload confirmed no full-page mascot, then the hiker inside Studio below the visible toolbar with Loading records, followed by the calendar replacing it. Deployment-scoped error/fatal query returned no entries during this smoke check. No record writes. Prior rollback: `3d2a82636083696b2bc7580059ca4339d9d67fdf` / `dpl_Ba5Kitpm4eZp7z2TuoaQ7whN55ju`. This documentation follow-up requires no deployment.

## AI Workforce — implementation pending publication

Operations → AI Workforce adds role profiles, assignments stored in existing Tracker records, asynchronous messages, returned deliverables, member approval/revision and timestamped evidence. Task permissions, Team Directory accountability, permanent parent IDs, locked saves and existing Operation Log incident processing are reused. No new accounts, paid API, infrastructure, billing or Apps Script changes. See `docs/workforce/README.md` for architecture, limits and acceptance evidence.

`npm run check` passes, including workforce service transitions/replay/conflicts and real-server authentication/MCP denial tests. A synthetic local browser cycle queued a Social Media Manager assignment, recorded actual test drafting and returned a complete caption to review; desktop dark and phone layout were inspected. This is not a live scheduled run.

Unattended execution remains explicitly unverified. Native Vercel correctly ignores Sites identity headers and requires Google sessions; the connected dashboard tool currently exposes KPI refresh only. The new read/return MCP tool definitions do not establish remote OAuth authentication. Preserve this boundary. Verify a live attended assignment return after publication, then test a supported scheduled connection before claiming automation works. Do not enable paid fallbacks or alter the existing approved-only KPI scheduler.

Rollback before this feature: production source `45c2ef33356cf71f638e574b0cb3fa5c034fc700`, deployment `dpl_7LPT3iBrqyNi9jBDAjfZH81joNnp`. No database migration is required; retaining workforce Tracker records preserves deliverables when rolling back the UI.

### Published — AI Workforce and live attended acceptance

PR #24 is merged through the explicitly user-authorized existing `naraitruk1234-pixel` account. Production source `5190219f1397281d365e21cdf5de26e645c4bc11` reached READY as `dpl_EHcDWdf4LZLuArzXQ8LTRHGQVMvJ`, existing custom domains assigned, aliasError null. No infrastructure, permission, billing or Apps Script changes. Rollback remains source `45c2ef33356cf71f638e574b0cb3fa5c034fc700` / deployment `dpl_7LPT3iBrqyNi9jBDAjfZH81joNnp`.

Live existing-owner Google sign-in succeeded. A clearly marked acceptance task was created in the existing Tracker, linked to an existing project and accountable existing member, then read back. Attended ChatGPT execution recorded actual start evidence and returned finished Thai/English Facebook captions, CTA, on-image text and review notes; source refresh confirmed the returned deliverable awaiting human review. A separate asynchronous delivery message was saved and read back. No publication, owner approval, business-task completion, deadline/reminder or changes to unrelated records occurred. Live business text/private source payloads are intentionally not committed.

The supported local thread heartbeat `local-alike-ai-workforce` is ACTIVE hourly, with no paid API/credit fallback, no self-approval, no publishing and no duplicate KPI scheduler. It processes at most one queued/revision Social Media Manager assignment per run through the existing signed-in browser. Researcher/Video Editor execution remains gated until the Social Media Manager scheduled round trip is validated. A second clearly marked acceptance task is queued for the first scheduled worker; the attended setup run deliberately did not execute it.

**Unattended execution remains unverified.** The first scheduled pickup and real return have not yet been observed. Browser/computer availability, Google session validity and included plan limits remain dependencies. Direct remote MCP authentication remains unresolved; do not bypass native Google-session validation. The dashboard retains its unverified automatic-execution label. This release record is documentation only and requires no deployment.

## Studio image review — 1 December 2026

Added still-image upload/versioning, server-derived review previews/thumbnails, pinned feedback, carousel ordering, reversible removal and role-scoped graphic approval in Creative. Reuses the existing private Blob/direct-upload path and D1 bridge; first authorized use creates the additive studio_creative table. Existing Final URL, production completion and posting behavior remain. Graphic approval is separate from caption/platform/publishing approval. Full behavior, permissions, recovery, limits and deliberately inactive publishing/retention work are in docs/studio-creative/README.md. No Apps Script, secret, access grant or paid infrastructure change.

Release verification: npm run check includes real SQLite/sharp creative regression coverage; local isolated light/dark browser review used synthetic graphics only. Publish through the existing Vercel project and authorized GitHub owner identity. Record the actual deployment outcome in CUTOVER.md; a passing local build is not a live release. Previous live source 5190219f1397281d365e21cdf5de26e645c4bc11 / dpl_EHcDWdf4LZLuArzXQ8LTRHGQVMvJ.

Studio graphics review is now LIVE at production source 92ebda73e804cec2b9be2f0dec97707dcdb24207 / dpl_4GuNCRryPSQk32gw7Q26i2QDTnyi (READY, existing aliases assigned). Live authenticated Creative opened the empty Graphics review and enabled Upload images using the existing D1/private-upload configuration. No real content files were uploaded in the smoke check; full upload/review logic was exercised locally with real SQLite/sharp and synthetic objects. Direct Meta publishing and retention remain inactive. CUTOVER.md records verification boundaries and rollback. Documentation follow-up requires no deployment.

## AI marketing team setup — published

Five active roles replace the original three-role selector: Coordinator, Content & Social, Quality, Research & Strategy, Ads & Performance. P’A maps to existing member A and owns human creative work. Historical video records remain. Coordinator requests use existing directory emails via the authorized Gmail desktop connection; the site prepares drafts and records actual provider evidence, received/verified stages and source links. Quality assignments require current CI and reviewed-asset evidence. Ad launches/spend remain explicit-owner decisions. No new paid service, scope, backend mail sender, Apps Script deployment or database. See docs/workforce/README.md. Unattended execution is still unverified. The latest main publishing work is retained; do not overwrite other checkouts.

## Studio direct publishing — 1 December 2026

The next slice adds attended Facebook Page/Instagram professional feed-photo and carousel publishing in Publishing. Each destination has a separate approved caption/image selection, explicit confirmation, durable D1 receipt, processing/live-link verification and duplicate-prevention hold for ambiguous public responses. Current Studio edit + owner/admin/marketing_head + Post Today edit access is required. An explicit owner/admin Meta publishing authorization link requests the needed publishing scopes; it does not grant them automatically. Existing Page/IG allowlists and encrypted token storage remain.

Read docs/studio-creative/PUBLISHING.md for the exact human flow, signed media lifetime, image conversion/limits, leases/reconciliation, source/graphic locks and verification boundaries. Save live link is a separate expected-value write; Mark Posted waits for all destination jobs and retains the existing task rules. There is no new scheduler, auto-delete, paid service, secret, account or Apps Script deployment. Tests and UI fixtures use synthetic Meta responses; a real social post requires an explicitly selected human-approved pilot. Record actual production and access readiness after deployment in CUTOVER.md. Rollback is graphics foundation source 92ebda73e804cec2b9be2f0dec97707dcdb24207 / dpl_4GuNCRryPSQk32gw7Q26i2QDTnyi.

Direct publishing code is now LIVE at 820889e3449284de6d5d6f05ec91aa73911cde6b / dpl_Hbo7PpXBYGtctAEGu2S5X3d4pcdx (READY, existing aliases assigned). Live Publishing capability checks found that the selected destinations need publishing authorization and correctly disabled selection. The existing Meta Login for Business authorization screen was opened and left before Continue for owner consent. No scopes were accepted and no real publishing job/public post was created. After owner consent, refresh account readiness and select an explicit approved pilot; do not infer end-to-end publication from the synthetic tests or READY deployment. CUTOVER.md records rollback and the authorization boundary. Documentation follow-up requires no deployment.

Owner Meta consent is now complete. Live Publishing access refresh enables Facebook for the selected four Pages and Instagram @localalike / @local_aroi, with authorization warnings cleared. No real publishing job/public post was sent and the example content still needs uploaded/approved graphics. This supersedes the pending-consent note above; no new deployment is needed. CUTOVER.md records the readiness verification boundary.

AI marketing team release is LIVE: PR #31, production source `8b1861167eb4042a4a9f68b023f8b086746fb879`, deployment `dpl_6ZBCKyXaUZZPPJzs8Yg5oY2qZfkf`, READY with existing aliases and no alias error. Latest main Studio publishing work is included. Live authenticated page confirms the five profiles and P’A/A ownership; local browser request → received → verified → returned deliverable passed with synthetic data, light/dark and phone-width inspection, and npm run check passed including existing publishing regressions. Existing hourly local heartbeat was updated in place for the five roles, planner-directory email, real Gmail receipts/replies, bounded follow-ups, CI evidence and explicit ad-spend approval. No duplicate schedule or paid service. Unattended pickup/email/delivery remains unverified. Rollback: source `820889e3449284de6d5d6f05ec91aa73911cde6b` / deployment `dpl_Hbo7PpXBYGtctAEGu2S5X3d4pcdx`. Keep workforce task metadata when rolling back; code rollback never deletes Tracker history.

Live standing charters were saved/read back for Coordinator, Quality (current CI linked), Research & Strategy and Ads & Performance, with Bass accountable and P’A/A responsible for human creative. Existing Social T462 history is retained. Directory verification exposed a recipient conflict and missing contact; requests to those people are held pending owner-confirmed directory correction. Do not infer private recipient emails or send to a different person’s mailbox. No actual team request was sent. Shared-email recipient ambiguity now blocks preparation and receipt attribution; confirm source mappings before any send.

Owner clarification supersedes the contact hold: bass@localalike.com is the single email for all Local Alike tasks. Keep each existing planner member as named data owner, but route requests/follow-ups to that owner-confirmed shared mailbox. This is intentional central routing, not a guessed personal address. Missing personal emails/shared directory addresses do not block this approved route; ambiguous/missing names, changed ownership, deadline and uncertain-delivery gates still apply. No contact-directory records or access grants are changed.

Final team routing release: PR #33 / source `b93fef70633ccf69c29b5d9fea1720a5b07677cd` reached READY as `dpl_VXjMLxGgn3jzZMqtDZ8GdMvBTGJX`; existing aliases assigned, aliasError null. Live authenticated Coordinator role text confirms all Local Alike task emails route to bass@localalike.com, retaining named planner ownership. The owner’s central-mailbox clarification is saved/read back on the Coordinator charter and the existing hourly local workflow was updated accordingly. Earlier A/Bow contact holds are superseded; no Team Directory values, access or scopes changed. No external email was sent during setup, and unattended pickup/email remain unverified. Full npm run check and focused shared-mailbox/receipt-attribution regression pass.

Immediate rollback is source `48996929675e9437c1e367acc64c52c8f9f3938d` / `dpl_9vHDJ5xmKqopG1MgAnBpyhg5a962` (intermediate ambiguity guard); the five-role feature rollback before team changes is `820889e3449284de6d5d6f05ec91aa73911cde6b` / `dpl_Hbo7PpXBYGtctAEGu2S5X3d4pcdx`. Preserve the owner-confirmed mailbox instruction even if code is rolled back, and retain all Tracker/graphic/publishing history. This documentation-only record needs no deployment.

## Additional role profiles — awaiting owner review

Added Join-tour Manager, Marketing Project Manager, Marketing Fund Outreach, and Proposal and Fund Manager as profile cards only. Their task scopes/deliverables await the owner’s review; no standing charter, task, assignment, automated execution, email, financial authority, member account or permission is created. Existing five-role work and histories remain. The hourly worker is not expanded to execute these four pending roles.

### Published — four additional review-only workforce profiles

PR #35 / source `3a6179439ebaa37e7920a67737073c87ae5d3aa3` reached READY as `dpl_BKBB3EVPcmh4c7pz9sscumMmiD6U`; existing aliases assigned, aliasError null. Live authenticated AI Workforce confirms Join-tour Manager, Marketing Project Manager, Marketing Fund Outreach, and Proposal and Fund Manager, each awaiting owner task review. Role details explicitly authorize no assignments/execution until that review. No Tracker write, charter, email, access, account, automation activation or paid service was created. npm run check passed.

Rollback: source `b93fef70633ccf69c29b5d9fea1720a5b07677cd` / `dpl_VXjMLxGgn3jzZMqtDZ8GdMvBTGJX`. Existing workforce history/assignments are unchanged. This documentation-only release record needs no deployment.

## Independent project teams — 1 December 2026

Studio saved Project, Join-Tour and unified Exhibition records now have a Team tab: direct project roster, profile avatars, project responsibilities/contact actions, coordination tree, pointer/keyboard card movement and automatic arrangement. No task or collaboration is required, and membership grants no access. See docs/studio/PROJECT-TEAM.md for storage, permission and UI details. Existing Team Directory/UGC rights gate source options and source contact resolution; project contacts are scoped to the internal project, never public sharing. Small raster avatars are stored with the bounded roster in the existing D1 database. No new service, scheduler, email or Sheets schema/App Script change.

Initial release PR #36 / source a6be785f5a0ab14e069eabc4562f5cffd9ab655d reached READY as dpl_9Z4n44krzUMpbBR5d3thbyA3FJ8f, existing aliases assigned, no alias error. Latest additional workforce profiles are retained. Full npm run check passed after rebasing on those changes; synthetic SQLite/API and browser add/edit/arrange/drag/photo-save-reload checks passed. Live authenticated PRJ036 opens Team and loads both directories. No real roster members were inserted during verification. A layout follow-up keeps the map inside the project window; record its final deployment below. Rollback before team maps: source 3a6179439ebaa37e7920a67737073c87ae5d3aa3 / dpl_BKBB3EVPcmh4c7pz9sscumMmiD6U. Retain project_team_maps on rollback; code rollback does not delete data.

Final window-layout release: PR #38 / production source 2484a8e2135ee594bf2147531c1ce0ec875cea96 is READY as dpl_AFC9VTwdepLn7pEf1MrKAdmqCPez, existing aliases assigned and aliasError null. Live authenticated PRJ036 Team loads and the project bottom controls fit inside the visible window. Local dialog fixture verified bottom-control visibility at desktop and phone widths. npm run check passed for the layout change; subsequent rebasing preserved the other chat's documentation-only workforce release record. No real roster data was changed. Feature rollback remains 3a6179439ebaa37e7920a67737073c87ae5d3aa3 / dpl_BKBB3EVPcmh4c7pz9sscumMmiD6U; retain the additive team table. This final documentation-only record needs no deployment.

Team contact correction: project-team directory options now prefer the actual Active Members column over the formula-controlled Display Name. Live inspection found stale/swapped formula names while the permanent member rows and email cells were already correct. No Sheet formulas or contact addresses are overwritten. The existing email-derived opaque references remain unchanged; options resolve each email to its canonical member name. Regression coverage uses swapped formula names to prove contacts stay paired correctly. Full npm run check passes; production verification is recorded after release.

Contact pairing fix released: PR #40 / source 44e8bc91f3f240922bca936f84404ed246328743 is READY as dpl_85FBe4q8KJEbf8Breu5RxnvBjT1a, existing aliases assigned, aliasError null. Live authenticated Team picker selecting Bass visibly shows bass@localalike.com. No test roster member was saved and no source directory cell/formula was altered. Full checks and swapped-formula-name regression passed. Documentation follow-up needs no deployment.

Project creator separation/shared saving: Team accepts teammates/project contacts only. Creators now has direct project links independent of content/tasks/collaborations. Footer Save Changes saves Team drafts/layout, direct creator links and ordinary project edits; separate Save team was removed. New project_creator_links uses the existing D1 database with optimistic revisions, existing project edit and UGC marketing/staff boundaries. Old creator cards in Team storage are retained, hidden in Team and surfaced in Creators; exclusions support unlink without deleting history. No source records or formulas are changed. See docs/studio/PROJECT-TEAM.md. Browser fixture verified actual RecordEditor shared-save/reopen and failure retention; API/SQLite regressions cover direct links, permissions, conflicts and retained legacy links. Record the actual deployment below after verification.

Shared save/creator separation release: PR #42 / source d32feacf4db704fc8a39dadbaf4a5d17098cd93b is READY as dpl_BJZkG8j1p3bFqvToQJ1jf9hpqVVb, existing aliases assigned and aliasError null. Live PRJ035 retains Bass/photo/correct email in Team, has no Save team button, and independently loads creator choices in Creators. Selecting a creator and staging Team arrangement both enable the same footer Save Changes; those live drafts were reset without saving. Actual RecordEditor synthetic fixture verified shared persistence/reopen, drafts across tabs, failed saves remaining open and the unsaved-change save action. Full npm run check passed. No real creator link or roster modification was saved during live verification. Preserve both project team/link tables on rollback. This release record is documentation only.

## Standalone task completion and save recovery

Owner explicitly confirmed T456 should remain standalone. Existing Tracker rows with both related-record fields empty may change Status without inventing a project link; new tasks, relationship edits and broken nonempty links retain validation. The same narrow guard is applied in the editor and Planner laV4Prepare_; backend changes require updating the existing Apps Script deployment separately.

Studio background saves run read-only source validation before claiming a new processing receipt, preserving useful validation errors. Saved receipts still replay their original result. Old processing receipts can reconcile verified current editable fields without writing. Only a status-only Completed update of an existing standalone task, with its unique permanent ID, original request ID and matching expected old Status, may resume through the original v4 writer/cache/lock. Ambiguous creates and multi-step posting never replay. The original request/payload is retained; no bulk receipt clearing or new task is used to recover T456. Tests cover these boundaries plus new/broken-link rejection, status enums and expected-value conflicts. Record actual backend/application deployment and T456 readback below after release.

Recovery follow-up: legacy Related Record Type `General` with an empty reference is also standalone. Status-only existing-task validation and original-request recovery recognize it; nonempty invalid references remain blocked. Initial retry surfaced this concrete category error rather than the old uncertain-save message.

Release record (1 Dec 2026): PRs #44/#45 merged. Production application source `4417f55eeced11380755e0443d415a2bd602be78`, deployment `dpl_8aU5WjvGWYBa2k2nXTm1mLBoZAJk` READY with planner/go production aliases and no alias error. Existing Apps Script deployment advanced from version 36 through 37 to version 38; deployment ID, URL, execute-as account and access settings retained. Live source patched narrowly, preserving unrelated live code. Full `npm run check` passed after the legacy General follow-up.

Live recovery verified: original T456 background-save item now Saved; editor shows Completed. The original queued request was retried, with no replacement task or invented project relationship. Existing legacy General category and empty reference retained.

## Shared team and access directory (1 Dec 2026)

Team Management now contains Directory and Access tabs; existing /roles remains an access deep link. The email-keyed joined roster shows team profiles without granting sign-in or pages. Access managers explicitly control Allow sign-in and granular overrides; removing access retains the team profile. Role saves first ensure a unique directory identity. The explicit Match existing access profiles operation backfills existing access-only identities without changing grants, existing names, status or other profile fields. Unknown names use the known email, never a guessed name.

Assignment schemas and recipient lists use canonical Active Members plus Active status, refreshed from Team Directory; stale Display Name formulas no longer define assignment choices. Duplicate names are excluded from new assignment choices, duplicate emails block access reconciliation. Existing source IDs and formulas remain retained; only a missing single-row Display Name formula may be extended from its existing template. Apps Script dispatch/helpers must be deployed separately, preserving the current deployment URL.

Pre-release rollback: application `4417f55eeced11380755e0443d415a2bd602be78` / `dpl_8aU5WjvGWYBa2k2nXTm1mLBoZAJk`; existing Apps Script version 38. No new scopes, accounts, databases, or grants are part of this release.

Verified release: PR #47 source `879ce6564772fd669ed80bfd3aabade8f3cb7469`; production `dpl_ErHQZUUBgrhfyMfRQgXB84i1G6hA` READY with planner/go aliases and no alias error. Existing Apps Script deployment advanced 38 → 39, same URL/account/access. Live source was narrowly patched and read back exactly, preserving unrelated live code. Owner-requested roster reconciliation completed; Directory and Access both show 14 identities, including no-access profiles and the existing agency without email. Six existing access-only accounts received email-keyed source profiles; their access rows and page counts remained unchanged. The reported new member is Active, appears in Assigned To, and was successfully selected in an unsaved form; no task or notification was created. Full npm run check passed before merge.

## Coordinator-only activation — 2 December 2026

Owner approved Coordinator only, with incoming Local Alike work from any sender in bass@localalike.com, outgoing coordination only through planner tasks/notifications, evidence-based updates and recommendations for coordination gaps/opportunities. Other AI roles and social publishing remain paused pending individual review. See docs/workforce/README.md for notification privacy and delivery limits. The old multi-role heartbeat prompt must be replaced before activation; do not resume its publishing/email authority.

This feature reuses authenticated Tracker/team-directory reads and existing task writes; no new service, schema, permission grant or Apps Script release. npm run check passed, including authenticated ownership filtering and changed-update versions. Publication/live notification smoke test and saved charter/Coordinator-only heartbeat activation are pending. Previous live rollback: source 879ce6564772fd669ed80bfd3aabade8f3cb7469 / dpl_ErHQZUUBgrhfyMfRQgXB84i1G6hA. Incoming email read access was confirmed; no new email-to-task unattended cycle has been verified.

### Coordinator activation observed — 2 December 2026

PR #49 is live: production source bb9ea6978c999f33a78f6e4cc0e092603a521ce1 / dpl_A5TgyieqU8sbexvS151A4zoZHiWD reported READY, with canonical/tracking aliases assigned. The authenticated owner opened Your task updates with actual owned Tracker records. A notification navigated to its exact saved task URL. A separate isolated browser fixture verified notification → correct selected task → saved update → new unread version/readback. No synthetic live task was created and no email was sent.

T463 retains its original history and a saved/read-back OWNER APPROVED COORDINATOR-ONLY SCOPE message superseding outbound-email/multi-role authority. The local heartbeat local-alike-ai-workforce was rewritten entirely and confirmed ACTIVE hourly for Coordinator ONLY. New email intake cutoff is 2026-12-01 17:43:26 UTC (2 December 00:43:26 Bangkok); no historical bulk import. All other roles/social publishing remain paused pending individual approval. Requests and Bass decisions stay in site tasks/messages/notifications; incoming relevant email may be read from any sender. P’A/A retains creative ownership.

Mailbox access/read was tested separately. Real unattended email → planner intake → notification remains UNVERIFIED; do not replace the site’s unverified automatic execution label or claim continuous server-side execution. The desktop/session and included-plan limits remain dependencies. Task notices refresh on opening/focus, local workforce saves and every five visible minutes; read state is per user/browser, not push delivery or a read receipt. Recommendations require evidence and Bass approval before process changes. Preserve all previous source and operation logs.

PR #50 bounds the combined notice panel to the viewport and stacks its heading; npm run check passed again. Deployment b5054610216f75504b9f9b64f4f71c07303be083 / dpl_DATPXciiq1rwRXqHpykZMjfADoaH reported READY with existing canonical/tracking aliases and aliasError null. Live browser verified the bounded panel scrolls past existing save history to the task section and refresh control. A real evidence-based coordination-gap message was saved and read back on T463; a new unread notice appeared after that save. This was attended coordination, not an unattended inbox cycle. Rollback application source/deployment remains 879ce6564772fd669ed80bfd3aabade8f3cb7469 / dpl_ErHQZUUBgrhfyMfRQgXB84i1G6hA. Rolling back UI does not revoke the heartbeat: pause it separately if needed; never restore the old multi-role/outbound-email prompt. No new paid service, access, schema, domain, secret, Apps Script or KPI scheduler changes.

## Link Tracker optional associations (2 Dec 2026)

New tracking links may reference one unposted content record, one Active project record, or neither. No-Asset content is allowed; Posted/Published content and non-Active projects are omitted and rejected on new association saves. Source category/page permissions and unique permanent IDs are checked on the server. Manual URLs do not require the source backend. Existing tracked URLs, UTMs, click history and redirects remain intact.

An additive `tracked_link_associations` table stores the selected permanent record ID/type, transactionally with the link insert; legacy planner_row and association snapshots remain supported. The table is created idempotently on the existing database. No Apps Script release is required. Rollback application: source `b5054610216f75504b9f9b64f4f71c07303be083`, deployment `dpl_DATPXciiq1rwRXqHpykZMjfADoaH`; leave additive association rows intact if rolling back.

Link Tracker release verified: PR #52 source `1ec37cae04138f92c2b2c3e0b24335c87638e590`, production `dpl_Qd6kK7QJf286WK8JMaqFuRzg6hTW` READY with existing planner/go aliases and no alias error. Full npm run check passed after integrating current main. Live authenticated UI loaded content/project groups, selected an active project and switched back to No association. Existing history loaded with the same link count and sampled click totals as before release. Creation of all three variants and stale/permission rejection were verified against real isolated SQLite; no synthetic public URL or live click was created. No Apps Script, scheduler, access or secret changes.

## Link association lifecycle correction (2 Dec 2026)

Link Tracker now uses Studio’s Projects category and ongoing lifecycle, including blank legacy status as Studio does, and excluding Inactive/held/finished/cancelled projects. Tour/exhibition rows no longer appear under Projects. Local is Calling was observed as No status in Studio’s Ongoing picker; its saved source status was not changed. Content eligibility excludes terminal/completed/cancelled/archived/published statuses, legacy Thai published/cancelled labels, normalized invisible characters, source-configured completed statuses and existing FB/IG post URL evidence. Server validation uses the same choices. No-association creation stays independent of source reads. Previous literal-Active filter and cancellation omission were incomplete; these regression cases are now covered by isolated SQLite route tests.

Rollback before correction: source `1ec37cae04138f92c2b2c3e0b24335c87638e590`, deployment `dpl_Qd6kK7QJf286WK8JMaqFuRzg6hTW`. No source-record status edits, Apps Script release, access grants, schema or scheduler changes.

Lifecycle correction verified: PR #54 source `0617c03dd848fc2eee0bd0f444b29cfc58849140`, production `dpl_DRhkaAVyoBQdwjpjQgqcPJwmLCFe` READY with canonical/tracking aliases and no alias error. Full npm run check passed. A previously offered content record was confirmed Cancelled in its live editor, then absent from the corrected selector. The owner-reported missing project was present and selectable after release, matching Studio’s ongoing-project list; tour rows were absent from Projects. No live tracking URL or source-record change was created during verification.

## Link library and branded QR (2 Dec 2026)

Type-first creation offers unfinished Content, ongoing Projects, Join tours and Exhibitions (including the native Exhibition source), plus Unlinked. Category permissions and lifecycle checks apply on the server. New links have a manual title and opaque automatic lnk ID. Titles can be renamed without changing URLs or click history. The compact library groups by permanent record kind/ID; legacy planner-row groups retain snapshots and genuinely unlinked links remain Unlinked.

Creation transactionally adds tracked_link_details (title, association kind/snapshot and account-scoped request receipt) on the existing D1 database. The old association table retains content/project compatibility. Retrying the same request recovers its original link; changed payloads are rejected. Keep both additive tables on rollback. No Apps Script, permissions, infrastructure or scheduler change.

The authenticated QR route generates a rounded, branded 1200px PNG from the stored tracking URL, with black/white modules and solid/transparent background. The supplied logo is a local asset; no external QR service receives URLs. Creation opens copy/export automatically; existing links have the same share dialog. QR reads never record tracking clicks. qrcode and Sharp run server-side; jsQR is test-only.

Validation: full npm run check, focused lint, isolated SQLite create/replay/rename/group/permission tests, QR decoding for short/long URLs in all four modes at 1200/320/256px, browser fixture creation/copy/download and responsive light/dark review. Pre-release rollback is source 0617c03dd848fc2eee0bd0f444b29cfc58849140 / deployment dpl_DRhkaAVyoBQdwjpjQgqcPJwmLCFe. Publication is recorded separately after READY verification.

Live follow-up: PR #56 / source 9d72a93a49f1f360ab3d2017ef59ab3bb1e28dae deployed READY as dpl_3S8V8z5vpapbPtWbq8gX51NwzL8i with canonical/tracking aliases and no alias error. The live rounded QR rendered and downloaded, but the source picker exposed a missing optional Exhibition sheet in this workspace. The correction reads the dedicated Exhibition source independently and tolerates only that specific missing-sheet response; Project-backed exhibitions and all other authorized lists remain available. Unexpected source failures remain errors. Regression coverage includes both native exhibitions and a workspace without that sheet. No sheet is created or permission changed.

Link library release verified: PR #57 source be48f1cf92bc9221c23b6d1d7666ca252bf80397 is READY in production as dpl_8GfrTkxG44eYRyL6AUqhyGcatPZv, with planner.localalike.com/go.localalike.com aliases and aliasError null. Full npm run check and focused lint passed. Live source loading completed and the owner-reported project was present/selectable; tours appeared separately and the available Project-backed exhibition loaded despite the missing dedicated sheet. Existing library/history loaded. Live black and transparent-white branded PNGs were downloaded and independently decoded to the original stored tracking URL. Phone popup was within the viewport with no horizontal overflow. Creation/replay/rename were tested in isolated SQLite and the creation popup in a synthetic browser fixture; no live test link, title edit or source-record change was made. Rollback to the pre-redesign source 0617c03dd848fc2eee0bd0f444b29cfc58849140 / dpl_DRhkaAVyoBQdwjpjQgqcPJwmLCFe if needed, retaining additive link metadata/association tables and all new rows.


## Workforce owner controls — 2 December 2026

PR #59 / main source `402c841df8e70cbd739b806ac04026fd225c4453` deployed READY as `dpl_AqZfDSZgAQay4XnC5w29p3YNVQcR`, with canonical/tracking aliases and aliasError null. Adds a daily unanswered-question inbox with exact task-linked owner replies, owner-only persisted agent switches, per-agent assignment shortcuts and optional definition-only review. Existing Tracker, permissions, logs and optimistic request recovery remain; no new database, access, paid API or scheduler. The existing hourly desktop workflow was updated to read saved switches before pickup/consequential actions, route answers through Coordinator, apply proactive gap resolution across all projects and return definition proposals without executing underlying work.

Validation: full npm run check and focused ESLint passed, including pause enforcement, owner-only/stale/replayed switches, independent question replies/notification clearance, and definition-only Quality proposals. Live owner page loaded the answer inputs and all nine switches with four approved roles on and other roles off. Control write/readback verification is recorded below after completion. This release does not prove a new unattended agent round trip or continuous desktop availability. Pre-release code rollback: main `aa81df5ec00f6dd6985ad1646609c859df09d91e` (last code-bearing source `be48f1cf92bc9221c23b6d1d7666ca252bf80397`) / deployment `dpl_8GfrTkxG44eYRyL6AUqhyGcatPZv`. Retain all new task questions, replies and switch history; rolling code back requires aligning the existing worker prompt so saved Off controls are still respected.

Live control acceptance: Research was switched Off, acknowledged and read back Off from the source, then switched On and read back On; other role states stayed unchanged. The direct Research assignment button selected that role and expanded the correct form, exposing both optional definition review and direct queue actions. No live test task, fabricated question/reply, business deliverable, external email, ad or post was created. New reply/definition submission round trips are covered by the isolated service/server checks, not claimed as live worker execution.

## AI workspace and Coordinator command panel — 2 December 2026

The AI page now prioritizes workspace counts, pending decisions and selectable agent cards, with compact role icons, enabled/paused states, a focused task queue and progressive disclosure for ownership/execution details. Light/dark tokens, touch targets and reduced-motion/transparency/contrast alternatives remain. Existing agent switches, inbox replies, assignment/definition forms and deliverable approval actions use the same service and permissions.

A bottom-right AI command launcher opens a modeless, anchored Coordinator conversation. It selects the existing control/standing Coordinator task by default, permits switching among existing Coordinator tasks, displays actual attributed activity, and saves commands with the existing message action and current expected Remarks. A stable request body/ID is retained after uncertain saves; retry recovers the same message and other writes stay locked meanwhile. Commands are limited to the server's 3000 characters. Read-only users can inspect activity but cannot send. Enabled does not imply live presence or instant replies; no LLM/provider, paid service, new execution authority, email, scheduler, schema or Apps Script change is introduced.

Validation: focused lint and full npm run check; synthetic browser save with interrupted acknowledgement then identical replay produced one saved message, and desktop/light/dark/phone, focus, dismissal and panel bounds were reviewed. Live deployment verification is recorded after publication. Pre-release rollback: source 402c841df8e70cbd739b806ac04026fd225c4453 / deployment dpl_AqZfDSZgAQay4XnC5w29p3YNVQcR; retain all messages and saved agent controls on rollback.

AI workspace first publication: PR #61 / source 62099a66a47f3c6f4cf8eeeeb39928c4bdcd4fe0 deployed READY as dpl_CdsnWMi2xcbky34f4hNTFEx94c8e with canonical/tracking aliases and no alias error. Live page loaded actual counts and controls; the command panel opened on the existing Coordinator standing task, showed attributed source history, focused the composer and hid its launcher while open. No live command, answer or switch change was submitted. A compact follow-up folds each pending question into a summary row so a real multi-question inbox does not bury the agent workspace, retaining full text/reply controls on expansion. Chat opening now positions the thread at its latest recorded activity. Synthetic six-question expansion/reply visibility and latest-thread scroll were checked; full npm run check and focused lint passed again.

Final AI workspace release verified: PR #62 / source 4839d5a1301078b56f4cdb42eea86e4c5320c8ba deployed READY as dpl_B3gNEcWZtWqEweqTPXCZzWv4BKtv with existing planner/go aliases and no alias error. Live source loading completed; six actual pending questions rendered as collapsed rows and expansion exposed the existing reply action. At 390px width there was no horizontal overflow; the Coordinator panel fit at x8/width374, selected standing task T463, opened near the latest activity, focused the composer and hid the launcher while open. Desktop layout and close/reopen were checked. No live test message, answer, task, switch, email or publication was submitted. Command persistence/replay was verified in the synthetic browser plus the existing service/server tests, not claimed as a new unattended execution acceptance.

## Global Coordinator launcher — 2 December 2026

Coordinator chat is mounted once in the shared authorized workspace layout for members with existing Task view access, rather than only inside the AI page. Public/shared and unassigned-access surfaces do not receive it. Conversation data is fetched on opening/refreshing, using the same workforce API, edit guards, task binding and original-request recovery. Draft/session state survives normal in-app navigation. The AI workspace shares its save lock through context to avoid overlapping its own writes with an uncertain command. No new access or execution authority is granted. Validation: full npm run check; shared layout/source review and live cross-page verification recorded after publication. Rollback: application source 4839d5a1301078b56f4cdb42eea86e4c5320c8ba / dpl_B3gNEcWZtWqEweqTPXCZzWv4BKtv; retain all saved messages and controls.

Global chat verified: PR #64 / source a425374a4d656795799a76c4baef966d82521922 deployed READY as dpl_AEem4KrokmRDW6NjbXFR2hQWEwqt with canonical/tracking aliases and aliasError null. Live Link Tracker displayed and opened the Coordinator panel; its existing standing task loaded. An unsent draft survived normal page-menu navigation to Studio, where one launcher remained; the draft was cleared without submission. Navigation to AI Workforce also showed exactly one launcher. No real command or business record was written. Full npm run check, focused lint and TypeScript passed.


## Review-first AI workspace — 2 December 2026

PR #66 / source `c316b428680a39f8f42965714de200794b00d3e2` deployed READY as `dpl_55fi8VZHezDeruNieDBtLjSVCSMR`. PR #67 / source `0b7e449c4630d638427e19ca8b9e1b092d8728a0` deployed READY as `dpl_2UP4X2CrE6sREvteyJmMqMZFKfsx`. Both had canonical/tracking aliases and aliasError null. The follow-up preserves direct links to tasks without deliverables and honors reduced-motion scrolling. Pre-release rollback: main `d71dd3dbee725de12c98b476b73abffdda10aa4c` (code-bearing `a425374a4d656795799a76c4baef966d82521922`) / `dpl_AEem4KrokmRDW6NjbXFR2hQWEwqt`. Retain all saved messages, reports, controls and pending approvals on rollback.

AI home now opens on returned proposals across enabled agents. Related Research/Quality reports appear beside the proposal using exact saved parent type/ID; unrelated or separate primary deliverables retain independent reviews. Direct approval/revision targets the primary proposal, never implicitly approves supporting reports, artwork, publication or spend. Full source/history and old tests/charters remain in task tools. The Coordinator composer and compact agent switches live in the same workspace; the global panel remains elsewhere and preserves drafts while suppressed on this page, with uncertain-send recovery still accessible. Independent permitted source reads run concurrently. No paid API/service, scheduler, access grant, schema, Apps Script or business-content change.

Motion is decorative: ambient orb with pause/reduced-motion support, brief report/content transitions and pressed/save feedback. No animation or On label implies live execution. Validation: full npm run check and focused ESLint; synthetic browser→real workforce service→source readback verified primary-only approval while viewing Quality, exact question clearance, inline command saving and lost-acknowledgement replay with one saved message and matching draft clearance. Desktop dark/light and390px phone fixture reviewed; motion pause and keyboard report navigation checked. The live AI root loaded the actual saved content proposal with Research/Quality tabs, approval/revision controls, inline Coordinator input and four approved agents On/others Off. Both actual supporting reports were opened inline and the Proposal tab restored. No live approval, answer, task, switch, message, email or publication was submitted during this release verification.

Live follow-up: the final deployment also opened a retained Coordinator task link with Task tools & history expanded and the exact saved task selected. The existing hourly desktop worker received navigation guidance for the new workspace only; its schedule, role scopes and approval boundaries remain unchanged.

## Persistent AI navigation and simpler review layout — 2 December 2026

AI has a dedicated sparkle destination in the main company rail (direct navigation, existing page access), and the top bar opens the shared Coordinator chat through context. Removed AI-page suppression and duplicate inline composer; the floating launcher remains available on every authorized page. All entries open one conversation/session, preserve original request recovery and return keyboard focus to their opener. The phone panel uses the full available screen height. No permission or execution scope changed.

The AI local rail now contains Review, Questions and Team settings. Agent switches are shown only in Team settings. A compact title replaces the large greeting/orb, and proposals use normal document scrolling instead of constrained nested report/workspace scroll areas. A sticky decision bar keeps the proposal title, state and original primary-only approve/revise actions available while reading; supporting report joins, task deep links and exact question references are unchanged.

Validation: full npm run check passed, focused lint on changed AI/menu modules passed (the navigation component retains pre-existing lint findings), and synthetic browser checks covered direct AI navigation, top-bar chat opening on the AI page, nine Team switches, a long proposal with sticky actions at 64px and visible report overflow, light/dark surfaces and a 390×844 phone with no horizontal overflow and a 374×828 chat panel. No business message, approval or switch was submitted. Pre-release rollback: source 0b7e449c4630d638427e19ca8b9e1b092d8728a0 / deployment dpl_2UP4X2CrE6sREvteyJmMqMZFKfsx. Retain all records, approvals and controls on rollback. Publication/live verification follows separately.

AI navigation/layout release verified: PR #69 / source 473b7ef8f2209b397c87f820c454ded98577c4fe deployed READY as dpl_9KikE6Vt4upDpssG69d6RURGdyZ4 with existing canonical/tracking aliases and aliasError null. Live AI page had one launcher plus the top-bar shortcut and dedicated main-rail AI destination. Normal page-menu navigation to Studio retained an unsent chat draft; the direct AI icon returned to /ai-workforce. The draft was cleared without submission. Opening/closing top-bar chat restored focus to its opener. Review displayed no agent switches, Team settings exposed all nine, and viewing Quality kept the primary proposal in the decision bar; Proposal was restored. Report overflow was visible and the decision bar sticky. At390×844 the chat measured374×828 at8,8 with no horizontal overflow, and the local navigation read Review/Questions/Team. No live command, answer, approval, switch, task or external publication was submitted. Full npm run check passed; source and review business rules remain unchanged.


## Shared AI orb — 2 December 2026

One shared SVG identity now supplies the purple/cyan orb with white eyes in the company AI destination, top-bar command shortcut, AI workspace and Coordinator panel/launcher. Unique gradient IDs prevent conflicts between instances. Idle stays static; hover/press feedback is subtle, and only an actual command POST save pulses. Loading, asynchronous waiting and uncertain outcomes do not pulse. Reduced-motion disables all icon motion. Shared chat availability and original request replay are preserved.

Validation: full npm run check passed, TypeScript and focused lint passed. Synthetic browser review confirmed matching icons and static idle, actual-save animation, stopped animation after an interrupted acknowledgement, and successful original-command retry. No live business writes. Rollback: source 473b7ef8f2209b397c87f820c454ded98577c4fe / dpl_9KikE6Vt4upDpssG69d6RURGdyZ4. No data, access, worker, schema or Apps Script changes.


Shared orb release verified: PR #71 / source 7b3a62dfb4c581c65b9d56e6e147af008b965e44 deployed READY as dpl_CmxvDzaCezUp2H4NGsNJMWikM5os, canonical/tracking aliases present and aliasError null. Live AI page rendered the shared orb in the main AI rail (30px), top bar (29px), workspace and Coordinator panel/launcher; all inspected face animations were none at idle and during conversation loading. Top-bar chat opened/closed and restored focus. Studio also retained a visible chat launcher. No live command or business record was submitted.


## AI sidebar fit and duplicate-icon cleanup — 2 December 2026

Removed the top-bar Coordinator shortcut and breadcrumb orb as requested. The main company AI destination and global chat launcher remain. The desktop local rail now uses 244px with shrink-safe grid rows, wrapping role labels and dedicated switch space. Navigation labels no longer inherit badge styling; only counts do. Phone Team settings uses a two-column card grid (single column below360px), with no horizontal role carousel.

Validation: full npm run check and focused workbench lint passed. Synthetic desktop and390px phone browser review found zero clipped switches and no horizontal document overflow; all nine roles remain available. No agent switch, approval or message was submitted. Rollback: source7b3a62dfb4c581c65b9d56e6e147af008b965e44 / dpl_CmxvDzaCezUp2H4NGsNJMWikM5os. Access and saved work unchanged.


Sidebar cleanup release verified: PR #73 / source4f13d5790e2245e370d705381ceaa7a9fb7ff5fd deployed READY as dpl_CxM6iPBn8HQRUswPy3EsqjYcggoX with canonical/tracking aliases and aliasError null. Live Team settings had all nine switches, zero clipped switches and equal rail client/scroll width243px. Header shortcut and breadcrumb orb counts were zero; global chat launcher and main-menu AI destination remained. No live controls or business records were changed.


## In-place collapsible task inspector — 2 December 2026

Replaced the bottom-of-page Task tools & history section with a right-side dialog inspector, opened by the workspace Task tools button, task history links or Assign task. Selecting a task no longer scrolls the workspace to the bottom. The assignment queue collapses when a task is selected; scope, brief, returned work, activity and update form are independent disclosures. Inspector header/close stay fixed while its body scrolls. Phone uses an inset full-height sheet. Existing forms, permissions, uncertain-save retries and retained draft state remain in the parent component. Panel sits above the chat launcher to prevent overlapping controls.

Validation: full npm run check passed after final changes. Synthetic browser checked current-position opening (scrollY0), collapsed sections, independent expansion, focus returned to task opener, retained unsent update draft, assignment entry and390px phone sheet374×828 at8,8 without document overflow. No message, assignment or approval submitted. Rollback: source4f13d5790e2245e370d705381ceaa7a9fb7ff5fd / dpl_CxM6iPBn8HQRUswPy3EsqjYcggoX. Data/access/worker/App Script unchanged.


Task inspector release verified: PR #75 / source87e9110d3920b8e0b7a3ddd07de03077d3c33527 deployed READY as dpl_G5o2pLzQDJMkrXCFP2k67y5R4xBX with canonical/tracking aliases and aliasError null. Live Task tools opened a fixed right inspector at72px without scrolling (scrollY0); no bottom details section remained. Selecting actual returned proposal T470 opened with assignment queue, brief, deliverable, activity and update form collapsed. Close restored focus to the top Task tools opener. No live assignment, message, approval or other business action was submitted.


## Character identities and local living motion — 2 December 2026

Added a centralized SVG character family and presentation identities: Ari/coordinator, Milo/social, Clara/quality, Atlas/research, Max/ads, Luna/join_tour, Nova/marketing_project, Theo/fund_outreach and Sage/proposal_fund. Model IDs, stored roles, tasks, configurations and permissions are unchanged. Each uses a shared spherical gradient head with its own accessory/color; secondary props simplify at compact sizes. The main AI navigation identity, global launcher and chat share Ari. Team settings displays personal name/role, profile character, retained assignments, collapsible scope/history and assignment CTA. Collaboration groups use exact saved parent source/ID and only appear for multiple actual assigned profiles. No invented performance metrics or collaboration.

Waiting floats/breathes/blinks/looks/tilts locally using CSS, including the closed chat launcher. Shared observer pauses off-screen/hidden-document animation; reduced-motion disables animation. Animation phase is shared across mounts; header has a brief welcome response. Hover follows the local pointer without state/frame rerenders. Actual pending saves drive energy rings, saved review records drive amber approval cues, disabled controls drive sleep, confirmed approval/save acknowledgements and errors have one-shot feedback. Saved historical working states never imply current execution; a remaining review survives another task completion. Listening/speaking and audio-level visual inputs exist but no microphone/audio feature is activated or simulated. Coordinator availability reuses existing source reads; animations add no network requests, model calls or dependencies.

Validation: full npm run check, focused character/workbench/chat lint and TypeScript passed. Added activity tests for concurrent reviews, historical-vs-live work, disabled rest and real-save priority. Synthetic browser checks covered nine role identities/switches, visible main AI identity, disabled closed eyes, exact-parent collaboration, live save ring, uncertain-result return to idle and original-ID replay (two requests, one message), dark/light,390px no overflow/clipped switches, square bounds and off-screen paused animation. No live business commands, toggles, approvals or publications submitted. Rollback: source87e9110d3920b8e0b7a3ddd07de03077d3c33527 / dpl_G5o2pLzQDJMkrXCFP2k67y5R4xBX. No backend, worker, schema, Apps Script, scopes or paid-service changes.


Character release verified: PR #77 / sourcee6e7fe4a86ca2fdca5dedddd260cf250c9774936 deployed READY as dpl_8miDmDJu8YdrEAm2JjnmZjwk5EZC. Follow-up PR #78 keys dynamic profile characters to their agent ID so transient feedback cannot carry across selection; source5e3fb468e6398ebe4adfca506581643f863d246a deployed READY as dpl_Ettk9Rv2k7xcjHsUCHCtYZSimt8n. Both had canonical/tracking aliases and aliasError null. Full npm run check passed for both changes.

Live verification: all nine personal names appeared with original-role switches; Ari was idle/animated with …46509 tokens truncated… coverage checks explicit rejection of retired credentials/providers without network fallback, native actor binding/public action limits, owner-only retired endpoint handling and real HTTP fail-closed behavior. The obsolete HTTP fake-Sheet lifecycle fixture is replaced by an unreachable-source canary; native lifecycle, journal, retry and conflict suites remain in the full check. Production publication verification follows.

Retired-connection cleanup published: PR227, source f8032cc9ef1e0ff590fe7f69bbe0e6165d1e462b, READY deployment dpl_C9hW8J52p2SdDs9JsNC2h9sVbBFn. Canonical aliases are assigned with aliasError=null. Live Marketing Overview has the database description and no old workbook launch links; UGC loads without its connection form; Sales Manage targets opens the native editor with no workbook link. The authenticated rollback-only verifier passed Marketing and UGC saves/replay/conflict checks, concurrent reads and original-record preservation after this cleanup. No test changes or messages were committed to business records. Full npm run check including production build passed. Original backup files, archived source and linked supporting documents/media were retained.

## Workspace reliability audit — 5 December 2026

Removed unnecessary cross-module database reads: known read-only Studio, directory, ideas and UGC operations load only their proven dependencies. Unknown/KPI readers and every write retain the full snapshot; no access, calculation, provenance or journal rules change. Private real-record rehearsal compares full and scoped results, including public-token and signed relationship reads. Keep the FIFO database queue.

Studio coalesces forced refresh bursts into one follow-up and retains records on transient failures while clearing unauthorized sessions. UGC core reads/saves have bounded waits; uncertain writes retain their original request ID and are never automatically resent. Failed initial collaboration loads now show an accessible error and retry rather than a permanent spinner. Regression coverage includes these failure/recovery paths. Existing reminder delivery remains disabled pending a verified sender; no production business records or messages are created by the audit. Full check and publication verification are recorded below when complete.

Live read verification caught a postgres.js JSONB binding mismatch in the first scoped-read release: serialized JSON text was treated as a JSON scalar. Scope filters must bind tx.json(scope), matching existing native JSON writes. Regression now requires an array through the native JSON binder. Initial owner rollback verification passed; read correction publication and UI recheck follow.

Workspace reliability audit published: PR229 plus native JSON binding correction PR230, final code e81c8ed189794b45a0dc3f2c69205a2575c4cb51, READY dpl_54bbjPjophp9NJyPyZdmQRMwkdwW, canonical planner.localalike.com alias confirmed with aliasError=null. The first audit deployment was rolled back promptly after live reads identified the JSON scalar error; the corrected build was explicitly promoted and rechecked.

Both final full application checks/builds passed. Private real-record parity checks passed for Studio, safe table/schema reads, KPI, UGC permissions, preserved public tokens and signed relationship access. Live corrected My Tasks has personal ownership scope, records and no incomplete-source warning; department task calendar and record popup open/cancel work; UGC list and collaboration workflow load. Sales pipeline, itinerary requests, tour operations, notification inbox and calendar/list navigation were checked during the audit. Actual application-login Marketing/UGC save/replay/conflict/stale/concurrent-read verifier passed on the corrected deployment, original records unchanged, probe receipts absent. No business test changes, emails or messages committed.

An abandoned read-only BEGIN from the earlier deployment was released only after confirming its age/state/query; no write was terminated. Follow-up database inspection found zero transactions abandoned over a minute. New deployment has no fatal logs; the platform still occasionally logs Node26 TimeoutNegativeWarning on resumed timers without a reproduced request failure. Reminder sending still requires a verified delivery identity; intentional Updating pages remain unfinished, not represented as completed modules.

## Company AI supervision — staged 5 December 2026

See docs/COMPANY-AI-SUPERVISION.md for implemented changes, reused gates and explicit integration limits. Additive supervision metadata lives on the existing Coordinator control journal in Supabase. Existing identities, task IDs, visual room layout, agent switches, source provenance and approval grants are preserved. No human owner/backup is guessed and no agent is activated. Owner/Admin setup cannot grant task, project or approval access. Named questions require existing respondent source access; workload summaries and source-filtered inbox reads distinguish supervision, delivery, response and approval. Internal proposal decisions bind the saved version and do not authorise external actions. No new services, AI usage or scheduler added. Full check and live publication verification follow.

Company AI supervision rollout published: PR232, code 83a3091204c3b494017a9d890b729423a39a1a12, READY dpl_FGXZmqxuvqjN6hgaN7wA5mfcNKcd. Canonical planner.localalike.com/go.localalike.com aliases are assigned, aliasError=null. Full npm run check including production build and new isolated supervision/access/respondent tests passed.

Live owner interface verified department homes, Clara’s shared-support label, existing characters and layout, Team settings, existing-member choices, blank owner/backup defaults, working-hour/escalation fields, Work & history risk section, and Ari → Active work → Questions for me. The minimal question endpoint loaded without errors; no business question was created for a test. Browser console and new-deployment error/fatal logs were clear during verification. Supabase journal aggregates remained unchanged and no supervision record was automatically created. Persisted supervision metadata, replay/conflicts, question-only answers and lost acknowledgements were exercised in isolated fixtures; actual human selections remain pending.

Human setup required: primary owners, backups, escalation contacts and any separately authorised approval delegation. Existing switches and authority remain unchanged. Operations/Finance receive no automatic agent. Unattended pickup, exact-minute monitoring, external sending, new cross-channel matching and mutable external-file version verification are not newly enabled; see docs/COMPANY-AI-SUPERVISION.md. No new paid service, subscription, AI API usage, scheduler, external message or scheduled publication change was introduced.

## Shared loading appearance — 5 December 2026

Replaced the oversized hiking illustration in WorkspaceOpening content states with a compact blue LoaderCircle in the existing muted surface, border and rounded-control styling. Typography, spacing and semantic failure colour use the current design tokens in light/dark mode. Reduced-motion disables rotation. Authentication/loading status, failure text, action rendering, readiness and retry ownership remain with the existing callers. Both theme previews and full npm run check including production build passed; deployment verification follows.

Loading design published: PR234, code 3f825068cd1fb184f778eddc335fdbdf780f270d, READY dpl_2sZPRh2gtmYC9kQzdun3AK4CquQQ, canonical aliases assigned with aliasError=null. Live My Tasks showed the new blue loader and correct Loading records… label, without the old illustration, then loaded its personal records without alerts. Both light/dark previews and the full application check/build passed. No data, workflow, permission or save behavior changed.

## Direct single-page navigation — 5 December 2026

Assign Work, Inbox and AI Office open directly from the main rail. Sections with one permitted page also navigate directly. Their page title has no redundant dropdown; multi-page department menus remain available. Mobile single-page navigation shows labelled main sections. No record, permission or workflow changes. Regression coverage checks direct routing, multi-page menus and permission-filtered/mobile sections. Full npm run check including production build passed. Published via PR236, code 8e451ad8f75fff685ffe6c9d1dd97c0debca6b1b, READY deployment dpl_BZDnto7LVtihqqZvj8ADzz2Z1WwZ; canonical aliases assigned and aliasError=null. Live checks verified direct Assign Work/Inbox routing, no single-page title dropdown, Marketing submenu opening and dismissal when selecting Inbox. Browser error logs were clear. Mobile and permission-filtered states passed isolated regression checks.

## Marketing menu categories — 5 December 2026

Grouped Marketing pages under Work & planning, Campaigns & experiences, Content & creative, Promotion & engagement, Insights & performance and Team & activity. Categories use quiet headings within the existing scrollable menu; each existing page appears once, permitted pages only, with empty categories omitted. Routes, permissions, favourites, search, recent pages and other department menus keep their existing behavior. Full npm run check including production build passed. Published via PR238, code 6bb5c986892b186312e2852023865e159b1d3813, READY deployment dpl_4cgttNHgY63erSM7w1gBc1gnPWM9 with canonical aliases and aliasError=null. Live menu showed all six headings with each existing page, screenshot layout reviewed, Tasks navigation reached the shared Task Management workspace, and browser error logs were clear. Restricted-account and empty-category behavior passed isolated regression checks.

## My team tasks — 5 December 2026

Added /my-team-tasks under My Work, reusing Studio calendar/list and workspace.tasks access. Server-derived department membership uses existing Marketing/Sales/Project roles, with a unique Active/Away directory entry able to narrow/confirm membership. Owner/Admin require an explicit directory department; custom and selected-project-only accounts gain no department-wide membership. Inactive, duplicate or unknown directory entries fail closed. Team results contain real task types only, with existing source ACLs and original source/request identities. Accepted-request task peers can read details/history but cannot update unless already owner/receiving head; POST authority is unchanged. Missing membership is visible without guessing a department. No role, directory, task or business data was mutated. Full npm run check including production build passed. Published via PR240, code 674321916871c5b389633a1ad110a7a6807f3a51, READY deployment dpl_DihJ7VXdyf5Pw1NR2bUEftYaJMXE; canonical aliases assigned with aliasError=null. Live verification showed the My Work menu entry, actual shared Studio team route and calendar controls, honest missing-department state for the current Owner account, and unchanged personal-task loading/results. Browser error logs were clear. Positive team membership, forged-filter denial and peer read/no-write behavior were verified in isolated fixtures/SQLite APIs; no live membership or business data was changed. The current Owner needs an explicit department in Employee Directory before its team feed can populate.

## Unified work responsibilities — prepared 5 December 2026

See `docs/UNIFIED-WORK.md` for the complete architecture, test scope and limits. My Tasks still mounts shared StudioPage; personal execution/follow-up/review selectors are restricted to personal scope. Enhanced Assign Work requests have one native execution on acceptance; old requests and original-format Marketing/Sales records keep their original flows. Private follow-ups reference originals. Human review requires the designated reviewer/current submitted version. Task-scoped monitoring rights never confer department head/approval authority.

Dedicated Local Alike Supabase additive migrations `unified_work_responsibilities` and `unified_work_monitor_functions` are applied. Private RLS tables deny browser roles. Original source counts remained unchanged after verification; no test business assignments were written. The new database work-monitor job is enabled only after the matching code is READY; activation/deployment identifiers follow in CUTOVER. Keep the separate approved-only KPI scheduler unchanged. No external sends or paid AI enabled.

Rollback: previous live source `674321916871c5b389633a1ad110a7a6807f3a51`, deployment `dpl_DihJ7VXdyf5Pw1NR2bUEftYaJMXE`. Reverting code must retain all new tables/journals and later writes. Disable only the named `localalike-work-monitor` job if necessary; never remove existing KPI jobs or replay original archives. No secrets/settings change required.

Unified work initial code is READY at `13681b5aba0c38338074a387e543763d973e2dfe` / `dpl_HVw6cBaT4rAzpzRQssFnQa6tYRFi`, with all existing aliases and no alias error. Initial smoke caught omitted existing server-role grants on the new private tables. `unified_work_existing_server_access` fixed that in Supabase; role-level test coverage now verifies it. Browser roles remain denied. Live My Tasks recovered with existing records. `unified_work_monitor_schedule` enabled database-only `localalike-work-monitor` (job 1, every five minutes); prior KPI scheduler unchanged. A source follow-up records the role fix and improves personal selector switching to reuse one loaded feed.

### Unified responsibilities — final published release

Production source `d64b5b25605743a197285ac062fb56fddef9d525` / deployment `dpl_AW75gQk8jDRxBEewoscdCCMhfZqN` is READY with existing custom aliases and no alias error. PRs #242/#243 implement the feature and server-role correction. Full `npm run check`, production build, synthetic actual-Postgres/RLS tests and shared UI previews passed. Initial live My Tasks loaded existing personal records after the server-only access fix; My Requests showed the new tabs. Work-monitor cron job 1 completed its first scheduled run successfully at 23:30 UTC on 4 December (06:30 Bangkok, 5 December). Deployment-scoped error/fatal smoke query found no entries; this is a limited check, not a monitoring guarantee. Initial full feed loads depend on existing source response time; category switches reuse that feed locally.

No real assignment mutation, destructive production test, external message, paid AI, secret/billing/domain or member grant change. Original source row counts preserved. New private tables extend the existing server role only; browser roles remain denied. Keep source-specific workflow controls and bounded-query/sync limitations in UNIFIED-WORK.md. Prior rollback before this feature remains `674321916871c5b389633a1ad110a7a6807f3a51` / `dpl_DihJ7VXdyf5Pw1NR2bUEftYaJMXE`; preserve all later journals and disable only the named work monitor if rolling back. Documentation-only follow-up needs no additional deployment.

## Assignment ownership audit and repair — prepared 5 December 2026

See docs/ASSIGNMENT-OWNERSHIP.md. Historical read-only evidence and actual source IDs are in a private report outside Git, not in this repository. No historical automatic ownership backfill is proposed. Old receiver/name-only Assigned by fields do not establish an immutable original requester. Unknown values remain unknown. One existing task-like row lacks a permanent ID; do not invent or restore an ID without evidence. Missing-ID records are protected against accidental recreation; unresolved old source relationships are not relinked automatically.

Applied additive Supabase migration `assignment_ownership_journal` to the dedicated Local Alike project. Private ownership heads/events use existing server-only RLS and existing server account; browser roles denied, event deletion denied. Both tables remain empty after migration: no historical business rows were rewritten or reminders activated. Existing Marketing/Sales transaction hooks capture future creations/owner changes atomically. Manual origin corrections require admin plus current source edit access, existing account identities, reason/evidence, revision CAS and exact replay. Native origin still uses its original request/task journals and gains explicit requester declaration on drafts. Existing source IDs, formulas, KPIs and follow-up relationships are retained.

My Requests Sent by Me has an on-demand historical source section, checked under current source ACLs, without making native copies. Saved original details show ownership evidence/history and correction controls. Backwards-compatible missing requester declarations remain unknown; newer forms explicitly distinguish the requester from creator/assigner. Reverting source code must retain ownership tables/events and later writes. Prior live code/deployment: d64b5b25605743a197285ac062fb56fddef9d525 / dpl_AW75gQk8jDRxBEewoscdCCMhfZqN. No new scheduler, external sends, billing, member grants or Google writer changes.

### Ownership repair — verified production release

PR245/246 code `0dfcfeb322642bf1ed0e9ee563b8285e3be28cee` is READY as `dpl_E4Sd3HZkfGwNYHocNhLbn98bziRq`, existing aliases assigned, aliasError null. Full npm run check/build and isolated multi-user/source-transaction/RLS tests passed. Live read-only verification showed evidenced historical sender records in Sent by Me, opened the unchanged original RecordEditor, displayed retained assigning account with unknown creator/requester, and exposed the existing private follow-up controls without saving a schedule. The first-click disclosure issue found in smoke testing was fixed and verified; original/latest assignment times are distinct. Browser errors and deployment-scoped error/fatal smoke query were clear (limited smoke, not a monitoring guarantee).

After live verification the new ownership tables remained empty, native tasks/requests remained zero and original source counts were unchanged: no historical write/backfill, execution duplication, test notification or active follow-up creation. Current roster resolution flags, broken old links and one missing-ID task remain private-report review items, not guessed fixes. Private evidence/test reports live outside Git at /Users/princebass/Documents/Codex/assignment-ownership-audit-2026-12-05/. Do not commit those source records. Corrections require explicit evidence and authorised operator action. A docs-only release record needs no new deployment.

### Security fixes, sign-in page and function region (PR 256, not yet deployed)

- Next.js 16.3.4 -> 16.4.6, sharp 0.35.4 -> 0.35.6. Baseline headers in `proxy.ts` (X-Frame-Options SAMEORIGIN, nosniff, Referrer-Policy, report-only CSP; switch to enforcing after console review).
- Branded `/sign-in` replaces the default Auth.js screen (`pages.signIn`), public and noindex.
- `vercel.json` sets Vercel Functions to `sin1`. Before: functions ran in `iad1` (observed `x-vercel-id: sin1::iad1::...` on 2026-12-09) while Cloudflare D1 (served from SIN) and Supabase (ap-southeast-1) are in Singapore, so every database call crossed the Pacific. Rollback: delete `vercel.json` (or set `"regions": ["iad1"]`) and redeploy. Verify after deploy: `x-vercel-id` should read `sin1::sin1::...`.
- 2026-12-09: `kunkorn.forwork@gmail.com` added directly to D1 `members` as `admin` (id 30, permissions_json NULL = default admin) by the owner's Cloudflare login. Rollback: `DELETE FROM members WHERE email='kunkorn.forwork@gmail.com'`. Team Directory profile not yet synced.
- Released 2026-12-09: main `7cb9ba4` deployed with the Vercel CLI as `dpl_Dxns6EJ7PteoHe9J1En3Rensq6Zv` (READY, aliased to planner.localalike.com and go.localalike.com). Previous production: `dpl_CLKoqy4PJmvddkcQXcDeg4GTrupc` (rollback: promote it in Vercel). Live checks: `window.next.version` 16.4.6; `x-vercel-id` `sin1::sin1::…`; X-Frame-Options, nosniff, Referrer-Policy and report-only CSP present; `/api/auth/signin` lands on the new `/sign-in`. Vercel still has no Git connection, so merges to main do not deploy by themselves.
- Released 2026-12-09 (second release): main `b857679` (PR 258) deployed as `dpl_F3NbX3GPb2sq2rgeHe6mm97qx9KU`, READY and aliased. Previous production for rollback: `dpl_Dxns6EJ7PteoHe9J1En3Rensq6Zv`. Changes: rail hover labels removed; Sign out posts through next-auth without the confirmation page; member role/permission lookups are shared for 5 seconds per server instance (`lib/access.ts`, cleared by the Roles API), so a permission change made on another instance can take up to 5 seconds to apply. Unauthenticated probe of every `/api` route on production (GET and POST `{}`) returned only 400/401/403/404/405/503 with no data.
- Released 2026-12-09 (third release): main `986e875` (PRs 259 and 260) deployed as `dpl_AioePi1VymNAnvZP7A8HwWzhvqxL`, READY and aliased. Previous production for rollback: `dpl_F3NbX3GPb2sq2rgeHe6mm97qx9KU`. PR 259: the 3D office starts at a lower resolution and shadow size and steps quality down when frames stay under 25 fps; panels over the 3D room and the floating AI button no longer use `backdrop-filter`; an unused scroll listener in `app/page.tsx` is removed; the office loading line no longer sits under the team rail. Frame rate was not measured before release. PR 260: lockfile-only advisory patches (jspdf, dompurify, cross-spawn, fast-uri, source-map-js, baseline-browser-mapping). Still open in `npm audit`: zod 3, directly and through `@vercel/blob`; needs a major upgrade.
- Released 2026-12-09 (fourth release): main `de8d461` (PR 261) deployed as `dpl_3ar7GwwSFfciZUMC76E4nczD72ER`, READY and aliased. Previous production for rollback: `dpl_AioePi1VymNAnvZP7A8HwWzhvqxL`. zod upgraded 3.25.76 -> 4.6.7 with an `overrides.zod` entry; `npm audit --omit=dev` reports 0 vulnerabilities.
- Supabase project `regbofzmeqfwmbpjjjsj` settings changed 2026-12-09 on the owner's instruction: database SSL enforcement turned on, Auth sign-ups disabled. Read-only audit the same day: RLS on all 54 tables in 6 schemas, no grants or schema usage for `anon`/`authenticated`/`service_role`, no schemas exposed through the Data API, no storage buckets, 0 auth users. To undo: set SSL enforcement off and `disable_signup` false in the project settings.
- Released 2026-12-09 (fifth release): main `c980404` (PR 262) deployed as `dpl_B4mPBux5RCDAQsZnH6Xpzdwtw7KC`, READY and aliased. Previous production for rollback: `dpl_3ar7GwwSFfciZUMC76E4nczD72ER`. The rail highlights only the open section while a menu is open; the AI character icons no longer loop idle animations (state and hover animations still play); page switches run inside `startTransition`. Frame rate was not measured before release.


## KPI source links and proof files — 10 December 2026

PR #264 application source `69f841020eb203ad98e76278c4f1a6b426464624` is READY in `dpl_G9VqFTSpM3M9dtLHvcepKy7L1YS6`, with all existing production aliases and no alias error. KPI record source URLs are explicitly editable through Edit source & record; separate proof files reuse protected direct uploads and existing metadata. No new schema, service, Google connection or live KPI data edit was introduced. Formats: PDF, JPEG/PNG/WebP, DOCX/XLSX/PPTX; existing size/signature/quota checks apply.

Full regression/Next.js 16.4.6 build, isolated SQLite upload/replay tests, project/record access tests and actual React/Chrome source edit checks passed. Anonymous production proof reads return 403/private-no-store and KPI upload reservation is denied before storage; no production file was uploaded. Scoped error/fatal logs were empty in the observed five-minute window. Authenticated production transfer was not tested. Rollback is prior production `dpl_B4mPBux5RCDAQsZnH6Xpzdwtw7KC`; retain file metadata/objects when rolling back. Implementation and limitations: `docs/KPI-SOURCE-PROOF.md`.


## KPI record card layout — 10 December 2026

Removed two duplicate card-body proof renderers and replaced them with one top-row Proof control. Editing a record hides that control and retains the single editable proof section. Proof links show file-type icons; the menu closes on Escape or outside click. Source links, verification/review, workflow status, edit/history/archive permissions and recovery actions retain their existing handlers. Metadata and audit details use compact responsive rows; narrow screens wrap instead of truncating information. No records, uploaded objects, schemas, source bindings or approval rules are changed. Synthetic browser checks cover one proof control/editor, source editing, attachment icons and mobile overflow; npm run check includes the production build. Deployment status is recorded separately after provider verification.

Observed release: PR #266 merged as `50d4e58a6094a7a4fa4d444df0f237d97c9d9803`, deployed explicitly to existing Vercel project as `dpl_DGLUReRttQNywZ3bJMW4PHprKRvy`. Provider reports READY with all existing aliases and no alias error. Anonymous proof read returns 403; deployment-scoped error/fatal scan returned no matching logs. Full checks and synthetic browser tests passed. No authenticated production record mutation was used. Code rollback: `dpl_G9VqFTSpM3M9dtLHvcepKy7L1YS6`; retain all uploaded files and current data.


## Shared Studio interface and inherited Share defaults — 10 December 2026

See `docs/SHARED-STUDIO-VIEWS.md`. Legacy project links and newer Studio guest records reuse the real Studio calendar/list components. New Share defaults capture the current view and authorized record selection; optional settings are collapsed and editable. The private additive `external_shared_view_settings` migration is applied to Local Alike Supabase; RLS remains enabled and anon/authenticated table reads remain denied. Existing links, tokens, permissions and original records are retained; no production grant or invitation was created during testing. Full regression/build and isolated browser sharing/review/legacy-link tests passed. New shares retain the existing 30-record maximum; broader selections require narrower filters. Deployment verification follows separately. Rollback application: `dpl_DGLUReRttQNywZ3bJMW4PHprKRvy`; retain the additive column and all source/collaboration/file journals.

Observed release: PR #268 (`f4f5b02a6f393c2e210e8d3ef4e17392c09e3b00`) and the Entire project range label follow-up PR #269 (`273c2ea4ebbc3f6bf688c059e7b698efb804d3fb`) are deployed. Final deployment `dpl_EZgx1KxKJmc5Zi4pkenHcHh3uPWR` reports READY with all existing aliases and no alias error; the preceding shared-interface deployment is `dpl_9ohHj4fgwH7FQ8MjGicWTRp2DZyJ`. Full regression/build and synthetic Chrome sharing/review/legacy-link journeys passed. Live anonymous sharing management is denied (403), invalid legacy links return 404, the guest shell is served (200), and the final deployment-scoped error/fatal scan returned no matching logs. No real production grant, invitation, source mutation or file upload was used in verification. Original code rollback remains `dpl_DGLUReRttQNywZ3bJMW4PHprKRvy`; retain all settings, source records, audit history and files.


## Full filtered Studio sharing in batches — 10 December 2026

The former 30-record total cap is superseded by automatic bounded batches for selection checks, preview, private staged creation, review lookup and guest loading. `external_sharing_batches` is applied on Local Alike Supabase; existing grants default to published=true, and creation receipts are private/RLS-protected. No production shares or source mutations were used for tests. See `docs/SHARING-BATCHES.md`, especially the requirement to revoke unpublished drafts before rolling back to older code without the publication gate. Source IDs, recipients/roles, permissions, existing URLs and saved-view behavior are retained. Tests cover 137-record isolation/recovery and a 97-record real browser share with a lost acknowledgment; final deployment verification follows separately. Previous production: `dpl_EZgx1KxKJmc5Zi4pkenHcHh3uPWR`.

Observed release: PR #271 merged as `badb06a407c80e52d9f66899aa73f8ba17c2f9bf` and deployed explicitly as `dpl_4WM8fuefUDW9D3pdJZDNyn2g4gi8`. Provider reports READY with all existing aliases and no alias error. Full regression/build, the 137-record isolated permission/recovery suite and 97-record Chrome lost-acknowledgment journey passed. Live guest shell returned 200, anonymous batch creation was denied, invalid shared tokens were denied, and the deployment-scoped error/fatal scan had no matching logs at verification time. No real production share, invitation, source record edit or file upload was used in tests. Receipts table RLS is on and anon/authenticated reads are denied. For rollback to `dpl_EZgx1KxKJmc5Zi4pkenHcHh3uPWR`, first revoke unpublished drafts as documented in SHARING-BATCHES.md; do not delete journals, original records or existing published links.


## Signed-in sharing investigation — 10 December 2026

Production signed-in describe requests are returning 503 despite earlier synthetic and anonymous checks passing. Do not treat those checks as authenticated production verification. Batch receipts lacked their server-only RLS policy; the additive external_sharing_batch_server_policy migration now supplies it, retaining anon/authenticated denial and all existing links/records. The 137-record integration now runs under localalike_sales_server rather than superuser. Sharing failures log only error name/code (no request, token, SQL values or record payload); explicit activation gate failures are distinguished. Actual signed-in failure diagnosis remains in progress.


## Sharing JSON parameter repair — 10 December 2026

The signed-in production describe failure is PostgreSQL 22023: jsonb_to_recordset received a non-array. Production postgres.js infers JSONB parameter OIDs and JSON-serializes already stringified values, unlike the previous PGlite test wrapper. Sharing, batched creation and review SQL now cast serialized JSON through text before JSONB, preserving the existing wire values without double encoding. Isolated sharing, management, batch, review and browser fixtures now use the actual installed postgres.js serializers; an explicit regression reproduces the old non-array failure. Prior batch server-only policy repair remains applied. Existing records/tokens/roles are unchanged; no production share was created in testing. Deployment and signed-in verification follow. Previous diagnostic deployment: dpl_8sPAkJLnvDTFwLNAADPgGhNE3nqN.


Observed JSON repair release: PR #274 merged as `854959493a0aed524f21f816cd1db6ca46931557`; explicit production deployment `dpl_BGbLkwGtKLTFZMtLfP3dnZ8cmSh1` reports READY with canonical aliases and no alias error. Full npm run check (including production build) passed on final code, as did the actual-driver serializer security suites, restricted-role 137-record batch test, Google-invitation draft/revoke checks and 97-record Chrome lost-ack/review/file/mobile journey. Earlier concurrent UI test collided with build CSS cleanup; sequential rerun passed. PostgreSQL logs correlated the prior authenticated describe error to `cannot call jsonb_to_recordset on a non-array` (22023). No real production grants, source edits, invitations or file uploads were created by verification. Post-release native Chrome verification could not complete: CUA reported concurrent app changes and then noWindowsAvailable; do not claim a successful signed-in production Share dialog check. Existing open pages retain their previous Retry Share error until retried/reloaded. Rollback application: diagnostic deployment dpl_8sPAkJLnvDTFwLNAADPgGhNE3nqN (retains batching publication gate but has known JSON failure); retain all journals and the server-only receipts policy.


## Unified shared Studio project popup — 10 December 2026

See SHARED-STUDIO-VIEWS.md. Old and modern shared pages now reuse the actual Studio RecordEditor project popup and embed KpiPanel in its tabs. Inherited popup/detail/KPI section and current filtered selection are preserved with priority-safe capture. Guest tabs use only original token permissions or explicit grant projections; employee/creator management and internal ownership/follow-ups do not mount. Related KPI metadata is emitted only between explicitly granted sources; changed-version snapshots are not reattached to new live parents. No schema migration or real production share is needed. Final checks, browser validation and deployment observation follow. Previous production/rollback: dpl_BGbLkwGtKLTFZMtLfP3dnZ8cmSh1. Preserve all records, links and journals.


Observed popup release: PR #276 merged as `05ed5fe7d79152450bf3e158db3001fd3ade319c`; explicit deployment `dpl_DKTUzQT7VNXjPZbvGYzmHLVxnZp4` is READY with all existing aliases and no alias error. Final npm run check/build passed, plus the actual-driver restricted-role relation suite and Chrome journeys for a 67-record project collection (65 KPI results), cross-batch preview, inherited sections/filters and the retained 97-record lost-ack journey. Light/dark mobile/desktop were inspected. Added lint rule/count comparison was zero for the changed core components; pre-existing lint debt remains.

Live CUA verification opened the existing PRJ009 shared link after release: project click renders Studio RecordEditor with Details/Team/Creators/KPIs/Tasks/History; Team/Creators remain disabled under the shared policy, project fields/status remain read-only, linked tasks retain their disabled workflow controls, and KPI Overview/Records stay embedded. The KPI shortcut also opens that same project popup. DOM inspection confirmed one project workspace, one embedded KPI panel and zero separate KPI dialogs; browser console errors were zero. Existing signed-in KPI permissions remain in effect (no new role or access granted). No production share or manual source edit was created. Anonymous sharing administration remains 403 and invalid guest tokens 404, both private/no-store. Provider runtime still reports the pre-existing Node TimeoutNegativeWarning on some database-backed endpoints; do not describe runtime logs as empty. Rollback: dpl_BGbLkwGtKLTFZMtLfP3dnZ8cmSh1; no database migration to undo. Keep every token, original record, receipt and audit journal.


## Compact shared project workspace — 10 December 2026

The same RecordEditor now uses one responsive metadata row, tighter navigation and aligned fields. Date text entry remains available through Date options; existing raw dates are unchanged. Project narrative columns retain their source names and values while displaying KPI Summary / Result Summary. Assignment ownership moves into the internal Details subtab and private follow-up into Tasks; neither mounts for guests. The project Budget (THB) is a read-only summary of its existing saved envelope, not a newly invented sum or an automatic reconciliation with KPI budgets. View structure opens KPIs → Budget, filtering the existing budget KPI model; shared projections and original KPI permissions still apply. The header folder shortcut appears only when its existing authorized URL is present. Team title/actions are on the board toolbar, cards are compact, and the person inspector scrolls independently. System people use retained photos/initials and do not require uploads; manual contacts retain optional photos. Team revision checks, coordinates and save rules are unchanged. No schema, source values, links or grants were changed.

Validation: full npm run check including production build passed. The isolated Chrome journey passed old/modern shared popups, inherited filters, 67-record collection and 97-record retry, budget-only navigation, retained provisional date drafts, team save/keyboard movement and desktop/mobile/light/dark layout. Browser errors were zero. Core component lint rule/count comparison added zero messages; baseline lint debt remains. Observed deployment follows separately. Previous production/rollback: dpl_DKTUzQT7VNXjPZbvGYzmHLVxnZp4.


Observed compact workspace release: PR #278 merged as `b9584d5a5ff151baaf3d184ee009e77c8db4eaff`; exact production deployment `dpl_C19qPp1R6mWuvbo5B4dGbuJ1x7HQ` reports READY with planner/go and all existing aliases, no alias error. Full regression/build and final isolated Chrome journey passed. Live CUA on the existing project link confirmed one Studio popup, one metadata row, read-only project title/status, no private ownership/follow-up, and embedded KPIs → Budget selection. The existing project has no matching budget KPI in that view, so the empty state is shown; no goals or financial rows were fabricated. Browser console errors were zero. Provider logs retain the pre-existing Node 26 TimeoutNegativeWarning on /api/kpi; it did not prevent the checked page from loading. No production shares, source edits, grants or uploads were created. Internal team editing and budget navigation were exercised with synthetic records; no claim of a production team save. Rollback application: dpl_DKTUzQT7VNXjPZbvGYzmHLVxnZp4. No migration to reverse; retain all data, URLs and audit journals.


## Creator rows and fixed KPI record controls — 10 December 2026

Project Creators now uses one compact search/selection/link toolbar plus Add new creator through the existing CreatorEditor registration route. The saved creator ID is selected after refreshing directory choices; refresh retains the original project revision and unsaved link IDs. Registration does not automatically save the project relationship. Rows align creator name, publication progress, Unlink and Create content; content/collaboration details remain expandable. Progress counts linked content whose status is Posted/Published/Completed/Done, without creating approvals or changing workflow state; unavailable connections are labelled unavailable. Existing creator and content capabilities remain authoritative; guest Creator tabs remain unavailable.

Studio KPI Records separates fixed search/refresh/new-record/filter controls from scrolling results. Smaller metadata, metric comparison after the percentage, and one source/status row reduce card height. Missing source links or unavailable proof controls are disabled and muted; permission checks and live proof loading remain unchanged. In-flight edit/history/review/create controls disable while busy. Record calculations, saved/source differences, verification, history, pagination and source writes are unchanged. No schema or production data change. Full npm run check/build passed. Final isolated Chrome tests passed creator registration with existing request IDs, preservation of unsaved selections, link/unlink save revisions, publication progress, fixed record controls during scroll, search, compact metric placement, disabled missing links, old/new sharing and 67/97-record journeys, desktop/mobile/light/dark, and zero browser errors. Changed component lint rule/count comparison added zero messages; existing lint debt remains. Observed deployment follows. Previous production/rollback: dpl_C19qPp1R6mWuvbo5B4dGbuJ1x7HQ.


Observed creator/KPI layout release: PR #280 merged as `8677bfbb45b983379d336f6aab8bdbab7d0fc8cd`; exact deployment `dpl_EFSg1sjFCfdN4LmdqFQuNZcRLyfD` reports READY, all existing canonical aliases, no alias error. Full check/build and final isolated Chrome journey passed; creator register/link/unlink saved expected revisions without losing pending IDs, and KPI filters stayed fixed during result scroll. Mobile/light/dark visuals were inspected. Live CUA verified the new toolbar on PRJ009 and aligned creator rows/progress/scrolling on PRJ035; parent Save stayed disabled without changes and browser errors were zero. No live creator registration, link/unlink, source save, share or upload was performed. KPI record actions/layout were tested with synthetic data; live KPI mutation paths were not invoked. The deployment-scoped error/fatal scan had no matching logs at verification time; the earlier runtime TimeoutNegativeWarning remains a known separate issue rather than a resolved claim. Rollback application: dpl_C19qPp1R6mWuvbo5B4dGbuJ1x7HQ. No schema migration; retain all records, URLs, permissions and journals.


## Task timeline and insertion — 10 December 2026

Studio linked tasks share one compact numbered timeline across Project, legacy Exhibition and Content popups, including the same project editor opened from My Tasks. Completed rows collapse; unfinished rows retain expandable details, owner/deadline/status and view/complete/unlink controls. Solid connectors follow completed stages; ready/blocked stages use dashed connectors. The plus between rows appears on hover or keyboard focus and stays visible for touch/mobile. It opens a new linked task with adjacent anchors; the server checks those anchors and re-spaces Sequence in the same transaction as creation. Stale positions and re-spacing that would change existing parallel dependencies fail without partial writes. Unlink retains the task ID, data and history. Shared task views remain read-only.

Completing a source Tracker task completes earlier ordinary steps only when the existing stage/sequence defines an order. Completing a Project completes directly linked ordinary Tracker tasks. Cancelled tasks remain cancelled; unknown ordering does not invent predecessors or completion dates. Required approval, verification, review, publishing, rights and finance stages must be completed explicitly; an outstanding protected step rejects the whole cascade. Native work approval/review workflows and publication/financial actions are unchanged. Task edit authority is server-derived. Root writes, related status/order writes, audit, ownership and receipts commit atomically under the existing marketing dataset lock; exact retries retain their receipt. Simultaneous order/relationship edits must be saved before completion.

The source contract accepts only guarded unlinkTask clearing of the two relationship fields, with original-value checks. Regenerated migrated contract only; no Apps Script deployment. New-task database verification also exposed double JSON serialization in ownership inserts; explicit text-to-jsonb casts preserve object payloads with the installed driver. No historical ownership rewrite, migration, new grants, production source edits or test tasks.

Validation: full npm run check including production build passed; source engine tests cover cascading, protected steps, unknown order, cancelled/duplicate IDs, Content/Project scope, first/middle/last insertion, stale anchors and parallel dependencies. Isolated real Postgres tests cover receipt replay/conflict, forced transactional rollback and new-task ownership serialization. Real Chrome tests cover hover/focus, actual queued exact-position save, cascade isolation, desktop/mobile/dark and shared disabling with zero browser errors. Changed component lint adds zero messages relative to main; existing lint debt remains. Screenshots are local test artifacts at /tmp/localalike-task-timeline. Previous production/rollback: dpl_EFSg1sjFCfdN4LmdqFQuNZcRLyfD. Observed deployment follows separately.


Observed task timeline release: PR #282 merged as `7f60fa9e30abdc877c5ca626b7d1847c608f3d49`; exact deployment `dpl_5rfS4oikHipyrtRvqxwUTZLdKj28` reports READY with planner/go and all retained aliases, no alias error. Full check/build, task Chrome journey and complete sharing Chrome regression passed. Live read-only CUA on PRJ035 confirmed five source tasks in the new numbered timeline, six insertion gaps, completed compact styling, expandable unfinished tasks, disabled unchanged Save and a plus becoming visible on keyboard focus. Existing missing workflow order is labelled rather than guessed. Browser errors were zero, and the deployment-scoped error/fatal scan had no matching logs at verification time. No production task creation, completion, unlink, source edit, share, grant or upload was performed. Exact-position creation and cascading saves were verified with synthetic source records and isolated real Postgres. Rollback application: dpl_EFSg1sjFCfdN4LmdqFQuNZcRLyfD; retain all tasks, Sequence values, relationships, ownership, receipts and audit history. No schema migration to reverse. The earlier provider runtime TimeoutNegativeWarning remains a separate known issue; this release does not claim to resolve it.


## Timeline order defaults and task controls — 10 December 2026

This supersedes the previous missing-order/parallel-stage behavior at the owner's explicit request: visible timeline order is now workflow order. Positive Sequence values sort first; missing/tied values use retained source row order, exactly as the existing timeline. Stage labels remain descriptive and protected approval/publishing/finance markers remain authoritative, but stages no longer secretly override visible task order. No automatic backfill or source mutation occurs on read. Completing a later source task uses this same order for earlier ordinary tasks; explicit approval/verification/publishing requirements still block automatic completion.

Cards support drag reordering and Alt+Up/Down keyboard movement instead of separate Move earlier/Move later buttons. Reordering sends the full visible ID/Sequence snapshot, validates the current parent membership/order, and atomically re-spaces Sequence under the existing marketing dataset lock. Stale snapshots, duplicated IDs and cross-parent payloads fail without partial writes. Insertion retains deterministic order even with missing/tied Sequence values. Assignee and deadline edit directly on each card through the existing source write/queue, schema options, original-value checks and permission gates; provisional date text remains text. My-task numbers use blue (#0066cc) with white numbers, with the matching selector corrected. Other people's numbers remain neutral.

Tasks now contains Linked tasks and My follow-up subtabs in both Project and Content. Linked tasks is the default; existing follow-up deep links still open My follow-up. Follow-up mounts only when first selected, retains its private existing source/API and draft behavior, and never mounts for shared viewers. Shared task controls remain read-only with no reorder, inline edit, insertion or private subtab. Parent popup headers and other sections retain their existing separate designs.

Validation: full npm run check including production build passed. Source and real Postgres tests cover timeline-default completion, missing/tied sequences, drag membership/CAS, transactional rollback and existing protected actions. Real Chrome tests exercise mouse drag, keyboard movement, inline assignee/deadline saves, blue markers, insertion, completion, private subtabs, both Content/Project, mobile/dark and shared disabling. Changed component lint adds zero messages versus main; existing lint debt remains. The sharing browser regression waits for the opening dialog transition before measuring a fixed toolbar to avoid animation-only false failures. No live source writes, test tasks, approvals, grants or uploads. Previous production/rollback: dpl_5rfS4oikHipyrtRvqxwUTZLdKj28. Observed deployment follows.


## Task card alignment refinement — 10 December 2026

Task cards use a shared grid for assignee, deadline, status and action icons, reserving the unlink action column on completed/read-only rows so fields do not shift sideways. Field bottom edges align. Narrow layouts put owner/date on the first control row, status/actions on the second, without horizontal overflow; overdue text stays clear of the controls. The same task component/styles serve Content and Project. Workflow order, source permissions and saves are unchanged from the preceding release.

Validation: full npm run check including build passed again. Chrome tests passed the actual drag, keyboard, inline saves, completion and sharing restrictions plus measured field alignment and matching completed/unfinished column positions; Content/Project desktop and mobile/dark visuals were inspected. No production source mutations or schema changes. Observed release follows separately.


Observed timeline/default controls release: PR #284 merged as `d3f53c50c51ebc1e8dd7445286240702c1aff31f`, deployment `dpl_H7bb3oLW2SRTUgUvHAQRwk1BHcVT` reached READY with retained aliases. The owner's subsequent alignment refinement shipped through PR #285 as `f2a2c7a0e30fb509492d4037997039fefe7fc0fd`; final exact production deployment `dpl_GG1a79fdEJdm8xFGx62Kx8VCLxd7` is READY with planner/go and all existing aliases, no alias error. Full check/build passed for both changes; isolated real source/Postgres and Chrome save/order/permission tests passed, as did the complete sharing regression. Live read-only CUA verified PRJ009's blue own-task numbers, Ready/Waiting states without setup prompts, editable controls sharing identical bottom edges and x columns, private follow-up subtab loading, and disabled unchanged Save. M139's Content Tasks uses the same subtabs, aligned completed rows and draggable cards; the owner's number is blue and another assignee's number neutral. Browser errors were zero. No live task/source saves, reorders, completion, follow-up schedule changes, approvals, grants or uploads were performed. Synthetic tests cover those writes. Rollback before this workflow behavior: dpl_5rfS4oikHipyrtRvqxwUTZLdKj28. For layout-only rollback use dpl_H7bb3oLW2SRTUgUvHAQRwk1BHcVT. Retain all source rows, IDs, Sequence values, ownership and receipts; no schema migration to reverse. Existing provider runtime deprecation/TimeoutNegativeWarning issues remain separate from this release.


## Reliable live task dragging — 10 December 2026

The owner's Work Hub drag failure exposed two gaps in the original coverage: dropping between cards was not handled, and native HTML drag feedback could include the dialog instead of just the card. Linked task dragging now uses controlled pointer capture with a six-pixel activation threshold, a card-only floating preview, live position changes and interruptible 180 ms layout motion. Reduced-motion preferences skip animation. Desktop dragging starts on non-interactive card areas; touch dragging uses the numbered handle so normal touch scrolling still works. Existing Alt+arrow keyboard movement remains. Inputs, selects, buttons and disclosure controls remain independently usable.

The dragged node keeps its DOM identity while CSS order previews positions, avoiding native drag cancellation during layout changes. The final order is committed through the existing guarded atomic source operation on release. Escape/pointer cancellation restores source order without a write; pointer events stay inside the popup. Pending reorder jobs now project Sequence values into the shared Studio queue overlay, so a released card does not jump back while the server confirms. Failed/stopped jobs retain existing rollback behavior. No backend permission, identity, workflow/protected-action or schema changes.

Validation: full npm run check including production build passed. Chrome now drives real pointer press/move/release through the actual WorkRecordDialog/useStudio path with a surrounding calendar-event probe. It verifies a card-only preview, visual order changes before any source write, Escape cancellation, gap drop save, zero calendar drag leakage and persisted order after reload. Existing direct-card/keyboard/inline-save/insertion/completion/Content/Project/mobile/shared checks pass. Queue tests verify pending order projection, immutable cached data and rollback on failure. Component lint has no added messages relative to main. All write tests use synthetic records; no production task was reordered or edited. Previous production/rollback: dpl_GG1a79fdEJdm8xFGx62Kx8VCLxd7. Observed deployment follows.


Observed controlled drag release: PR #287 merged as `ec38f455cb0a1512dc036139aefa525593824f9d`; exact deployment `dpl_6a9PBjuAth6qr8qd5ES8UW9kUZxx` is READY with planner/go and all existing aliases, no alias error. Full npm run check/build and final real-pointer Work Hub journey passed; visual preview before writes, card-only ghost, Escape/no-write cancellation, committed gap drop and reload persistence are covered using synthetic records. Complete sharing Chrome regression also passed. Live read-only CUA opened PRJ009 from Marketing Work Hub and confirmed both task cards use the new reorderable pointer surface, native draggable=false, grab cursor, numbered touch handles and unchanged disabled Save; browser errors were zero. No live drag/drop or source task mutation was performed. Reload an already-open production tab to replace the previous client code. Rollback application: dpl_GG1a79fdEJdm8xFGx62Kx8VCLxd7. Retain all task Sequence values, IDs, source data, ownership, receipts and journals; no migration to reverse. Earlier provider/runtime warnings are separate and are not claimed resolved.


## KPI budgets and record spending — 10 December 2026

See `docs/KPI-BUDGETS.md`. KPIs now have optional dedicated/shared THB allocations; records have optional planned amounts, actual spend and one allocation. Record editing previews available budget and remaining after saving, replacing the prior amount. Separate conditional budget meters and a project allocation/spending overview reuse existing KPI controls and styling. Shared allocation/record IDs count once; actual spend remains after production cancellation until explicitly corrected. KPI achievement is independent. Existing saved project envelope is retained and labelled as a reference.

Budget writes use existing editor/admin source permissions, CAS, history and replay-safe transactions. Optional columns materialize only on successful budget writes; blank additions preserve legacy record versions. Private budgets are omitted from public-link record responses. Source/share visibility remains authoritative; restricted scopes show visible allocations only. No payment/accounting integration or Google Sheets/Apps Script deployment.

Validation: full check/build plus synthetic database/calculation and real Chrome budget journeys cover persistence, stale writes, receipts, role/relationship/precision restrictions, source deduplication by record ID, shared sibling refresh, private projections, replacement previews with no writes, save/reload persistence and mobile overflow. Screenshots remain local test artifacts. No production budget or performance data was created or changed during testing. Previous application rollback: `dpl_6a9PBjuAth6qr8qd5ES8UW9kUZxx` (`ec38f455cb0a1512dc036139aefa525593824f9d`). Retain additive budget columns/values, source IDs and journals on application rollback. Observed release is recorded separately after deployment.


Observed KPI budget release: PR #289 merged as `406091ca4dba8ad28d3313361024b3e86bdf8458`; exact deployment `dpl_CU6Tc6uLiyPkSFTJNdoETju5L8n2` is READY with planner/go and retained aliases, no alias error. Full check/build, budget database/server-projection tests, lint for new budget surfaces, and Chrome budget save/reload/mobile checks passed. The complete sharing browser regression also passed after its synthetic fixture was updated from the retired budget-named KPI list to the new allocation overview; viewers have no Edit budget control. Production Studio returned 200 and unauthenticated KPI API returned 401. No authenticated live budget write or performance/source change was performed. Existing Node 26 TimeoutNegativeWarning messages still appear in provider stderr and are not claimed fixed. Rollback application: `dpl_6a9PBjuAth6qr8qd5ES8UW9kUZxx`; preserve budget values/columns, source identities and audit/receipt journals. Refresh existing tabs for the new client.


## Parent completion and confirmed progress — 10 December 2026

The reported M275 mismatch was real source data: the parent was Posted while T495 remained Pending Review. List/general Mark Posted bypassed the content-only task helper. All Planner posting and Project completion writes now converge on the atomic database completion plan, with existing task edit permission, root/task CAS, validation, receipts and protected-action boundaries. Ordinary production/review tasks complete with the parent; cancelled history and creator post-publication performance/rights work remain separate. Project parent completion allows ordinary review stages without executing pricing, publishing, payment or approval actions. Explicit approvals/verification/payment/rights/native protected actions still block automatic completion.

The editor offers Complete remaining tasks on already closed parents with unfinished applicable tasks. No reads perform repairs. Confirmed source responses retain completed task IDs/status in the outbox; cached scopes update parent and children together and refresh afterward. Pending saves do not show a completed parent before source confirmation. Cancelled tasks do not dilute active production progress. Published is recognised as terminal alongside Posted.

Tests cover generic/list posting, direct Project completion, posted-parent reconciliation, sibling isolation, source CAS/task permissions, protected follow-ups, cancellation history, real Postgres parent-failure rollback/replay, retained confirmed cache overlays and the actual editor/outbox/browser repair journey. No approvals, publishing destinations, budget values or finance state are changed by task completion. Application rollback before release: `dpl_CU6Tc6uLiyPkSFTJNdoETju5L8n2` (`406091ca4dba8ad28d3313361024b3e86bdf8458`). Preserve source task statuses and journals on rollback. Observed release/live repairs are recorded separately.


Observed parent completion release: PR #291 merged as `36984d9c48d50fcabc42945b9f7c3799a61e7de6`; exact deployment `dpl_Eff6wrYKZyydh2NFM9APr5LCe7XN` is READY with retained planner/go aliases and no alias error. Full check/build, real Postgres rollback/replay, confirmed-cache tests, actual parent-repair Chrome journey and full timeline browser regression passed.

The owner-authorized historical reconciliation was then performed through the normal signed-in Studio UI/outbox, using Complete remaining tasks for M275, PRJ003 and PRJ019. No SQL write, permission change, task deletion or direct approval/publication/payment action was used. Ten previously unfinished linked Tracker rows completed; existing completed work stayed intact. Read-back confirmed M275 remains Posted with 1/1 completed, PRJ003 remains Completed with 1/1 completed, and PRJ019 remains Completed with 35/35 completed, all with zero unfinished linked tasks. Reloaded UI showed M275 production progress 100%; PRJ019's 35 task status controls were Completed and browser errors were empty. Background saves reported All changes saved. Existing provider Node 26 warnings are outside this change. Rollback application is `dpl_CU6Tc6uLiyPkSFTJNdoETju5L8n2`; retain the reconciled task statuses and all source/audit/receipt history.


## KPI record editing layout — 10 December 2026

The record editor now has a distinct muted surface, aligned responsive form grid and an inline searchable Related KPIs checklist beside Record Name. Desktop rows group measurement/status/type/category, then channel/unit/target/baseline/result, then reporting date/source/proof files. Narrow layouts stack controls while keeping target/baseline paired. Proof uploads reuse the existing storage/access/size/retry behavior in a compact inline field. Share and Close panel moved to the same sticky record footer as Save result. Measurement guidance is progressively disclosed, and the redundant budget explanation paragraph was removed. Existing permissions, retained drafts/requests, source-review rules, record IDs, budget calculations and save operations remain unchanged.

Validation: full npm run check/build passed. The real Chrome budget/editor journey measures matching control rows, distinct edit background, footer action placement, searchable checklist mouse/Space/Escape behavior, save/reload persistence and mobile overflow. Production design tokens are loaded in that fixture for desktop/mobile/dark visual inspection. Changed form/budget/proof components lint cleanly. Tests use synthetic records; no live edits or uploads. Previous application/rollback: `dpl_Eff6wrYKZyydh2NFM9APr5LCe7XN`. Observed deployment follows.


Observed record editor release: PR #293 merged as `eb5c3dbebaecb93165e4cf672f22287205f58c61`; exact production deployment `dpl_2aYz9Zia1X18PdPpjuTiX5rtXEd2` is READY with retained planner/go aliases and no alias error. Full check/build, final budget/editor Chrome save/reload/mobile/dark checks and complete sharing Chrome regression passed. Live read-only verification opened PRJ009 record KPC0001 and confirmed equal 44px control heights, matching row alignment, distinct edit surface, searchable Related KPIs checkbox dropdown and Share/Close panel/Save result together in the record footer. The panel was closed without saving, selecting links or uploading files. Refresh existing tabs for the updated client. Rollback application: `dpl_Eff6wrYKZyydh2NFM9APr5LCe7XN`; retain all source data, budget values, IDs and journals.


## Inline KPI editing and budget setup — 10 December 2026

KPI edit/create and archive confirmation now expand within the KPI dashboard rather than replacing its navigation. Existing KPI rows contain their own editor; Budget opens the same editor in Allocation breakdown. Budget includes Set budget allocations and Add KPI budget controls with a KPI picker, including KPIs without existing allocations. Planned project totals remain the sum of dedicated allocations, with shared allocations counted once. Existing editor/admin permissions, CAS, retained drafts/request IDs, background saves and financial/source rules are unchanged. KPI actions are direct labelled icon buttons for records, edit, history and archive/restore. The editor uses the record editor's muted surface, aligned controls and sticky Share/Close/Save footer.

Validation: full npm run check passed; final production build and synthetic Chrome journey verify inline placement with navigation retained, draft recovery after close, definition save, setting allocation from Budget, persisted totals after reload, mobile overflow and dark-mode surfaces. Existing record budget/save/reload/checklist tests also pass. Live verification and exact deployment are recorded after release. Previous application rollback: dpl_2aYz9Zia1X18PdPpjuTiX5rtXEd2. No live KPI values or budget amounts were changed by testing.

## Manual KPI refresh errors — 10 December 2026

PR #295, source `e7aeec00ecaae1b99fc2a9b0b38edd9a5d440c32`, deployed READY to existing production in `dpl_4AbhoEjL5oKiq2bgJZaGtaL5De8T`; planner/go/origin aliases confirmed. Manual unsupported metrics (including Numeric Posts) are excluded before Meta reads and refresh batching; neutral manual guidance replaces obsolete retry errors. Pending journals and supported metric failures remain recoverable. Saved values, proofs, approval history and discrepancy review are retained.

Validation: isolated `npm run check` passed including build and regression coverage for zero manual provider reads/writes, mixed batches, genuine errors and pending recovery. Reloaded live PRJ009 Records: KPC0003 and KPC0007 show manual guidance without unsupported-metric retry; KPC0004 still shows Please Verify and saved 13,044 versus source 10,509. No result/proof/approval edits were made for verification. Rollback is previous production `dpl_2aYz9Zia1X18PdPpjuTiX5rtXEd2`; no migration or environment changes.


Observed inline KPI release: PR #296 merged as `2c4a76fe72e7e6ba77433e7142839603842b2f13`; exact production deployment `dpl_12AE53uSQL35UQL5PYk63eu46oGW` is READY with planner/go and all retained aliases, no alias error. Full check/build and integrated synthetic Chrome editing/budget journeys passed; complete sharing regression also passed. Live read-only CUA verified PRJ009 Facebook Followers opens within its Overview row with labelled direct icons, 44px aligned fields and Share/Close/Save footer. Budget's empty allocation view shows Set budget allocations and Add KPI budget; choosing Facebook Followers opens the editor inside Allocation breakdown. No Save was clicked, no amounts or definitions were edited, no upload was performed, and browser errors were empty. Refresh existing tabs for the new client. Rollback application before this feature: `dpl_2aYz9Zia1X18PdPpjuTiX5rtXEd2`; retain all source/budget values, IDs and journals.


## Record metadata and pinned editor actions — 10 December 2026

Manual metric guidance is condensed into the existing metadata row, with full explanatory text on hover. Source errors and discrepancy review remain separate and actionable. The record Budget & spending block now uses a normal section header, consistent padding, aligned three-column fields and a separated project balance. Record actions are rendered into a bottom dock outside the scrolling results; native form association keeps Save/Submit and keyboard submission attached to the original guarded form. The dock uses a translucent blurred surface with an opaque reduced-transparency fallback, and remains above parent dialog actions. Permissions, save/retry identity, proof uploads and budget calculations are unchanged.

Validation: full npm run check/build passed. Synthetic Chrome checks verify the dock remains at the same position while record results scroll, Save remains visible, budget controls share row alignment and 44px height, backdrop blur is applied, mobile overflow is absent, and existing save/reload/draft/checklist/inline KPI journeys pass. Changed budget/form components lint cleanly. Tests use synthetic records and no live financial or KPI values are changed. Previous application rollback: dpl_12AE53uSQL35UQL5PYk63eu46oGW. Observed release follows.


Observed record layout release: PR #299 merged as `82212d595dfe2105d14147653e230cef2d1d27dc`; exact production deployment `dpl_CGwCd2g1yDzw1ipXgsViL9d5hSZ1` is READY with planner/go and all retained aliases, no alias error. Full check/build, dock/alignment/save/reload/mobile Chrome checks and the complete sharing Chrome regression passed. Live read-only PRJ009 KPC0001 verification confirmed source/manual/date/approval metadata on one row, a regular Budget & spending heading, all three budget controls aligned at 44px height, and the bottom action dock at the same position before/after scrolling to actual spend. Computed backdrop blur is 18px; browser errors were empty. No field values, results, links, budgets or proofs were saved/uploaded during live verification. Refresh existing tabs for the new client. Previous rollback application: `dpl_12AE53uSQL35UQL5PYk63eu46oGW`; preserve all source values, IDs and journals.


## Editor-contained sticky actions — 10 December 2026

Owner clarification: action bars belong to the bottom of each editor box, remain visible while scrolling through that box, and leave view with it; they must not be globally docked to the project popup. Both KPI definitions and records now render their action bar into a local sticky child of their own editor section. The bars stop at the editor border with no padding gap beneath them, and use a translucent 20px backdrop blur with an opaque reduced-transparency fallback. KPI Budget (THB) is now a regular section with an internal heading, removing the floating fieldset legend. KPI forms remain inline in Overview and Budget.

Validation: full npm run check/build passed, and the synthetic Chrome journey verifies both footer bars remain within their editor bounds, finish flush with their own bottom border, and release as the editor scrolls away. Actual popup-shaped desktop/mobile screenshots confirm subsequent KPI rows can be viewed without a persistent editor action bar. Existing save/reload, original retry/draft handling, budget totals, record fields and checklist tests pass. KPI form lint clean. No permissions, source values, budget calculations or save operations changed. Previous application rollback: dpl_CGwCd2g1yDzw1ipXgsViL9d5hSZ1. Observed deployment follows.


Observed editor-contained actions release: PR #301 merged as `598122b57845f09d89dafa0d89d78795f14ae777`; exact deployment `dpl_5ydwEKuiYHrp4GnkV8A9nwGGPHEm` is READY with planner/go and all retained aliases, no alias error. Full check/build, editor-boundary/save/reload/mobile Chrome checks and complete sharing regression passed. Live read-only PRJ009 verification confirmed KPI footer is inside its own editor and remains at the scroll boundary while the box extends below view; moving to the following KPI moved the footer up to its own editor bottom (within 1px), rather than keeping it at the popup footer. Budget heading is inside its section. Record footer is also inside its own editor, retaining native form association. Both use 20px backdrop blur; browser errors were empty. No live form values, definitions, budgets, results or proofs were changed/saved/uploaded. Refresh existing tabs for the new client. Rollback application: dpl_CGwCd2g1yDzw1ipXgsViL9d5hSZ1; retain all source values, IDs and journals.


## Popup design consistency — 11 December 2026

Project, content and task editing workspaces now share authoritative popup dimensions, title/metadata hierarchy, primary/secondary tab styling, spacing, muted body surfaces, white cards, control typography and footer sizing. Content uses title-first metadata and the same label-only main tab pattern as projects. Its Cancel control follows the existing unsaved-change close guard. Assignment ownership is moved into the content Overview scroll area, outside the content form; task ownership/follow-up panels also live inside their scroll area rather than below footer actions. Existing permission and audited-correction boundaries remain unchanged. KPI summary wording is shorter while calculations remain unchanged.

The remaining editor-action gap was scroll-area bottom padding. When an editor is open, Overview and Records remove that padding so sticky actions reach the actual scrollport edge, while still releasing at their own editor's bottom border. The internal Budget headings, blur and native record form association remain intact.

Validation: full npm run check and final production build passed. Real Chrome timeline/content/project tests compare popup width/height, title font, tab size, background and save-button height across project and content; verify ownership is above footer/outside the form; and cover mobile/dark visuals, task insertion/save/drag/completion and guest read-only behavior. KPI Chrome tests assert zero sticky-bar gap against actual scrollport edges as well as box-boundary release, budget/save/reload and mobile behavior. Complete sharing Chrome regression passed. No live records, budgets, production statuses or ownership metadata were changed by testing. Previous application rollback: dpl_5ydwEKuiYHrp4GnkV8A9nwGGPHEm. Observed deployment follows.


Observed shared popup design release: PR #303 merged as `fea27704f21cfb288de101c9f541b93fa1ccc172`; production deployment `dpl_AAo3pYV4P2KHkKEt7d3J75Dy96HV` reached READY with planner/go and retained aliases, no alias error. The following compact-navigation change builds on this exact application.

## Compact joined popup navigation — 11 December 2026

Project main tabs and their active Details/KPI/Tasks submenu now appear as one continuous rounded surface with a horizontal divider and no inter-row gap. Main tab size remains consistent with content popups; the submenu is tighter. Views without a submenu keep a normal single-row shape, including shared Tasks. Routes, two separate accessible navigation landmarks, tab actions and permissions are preserved.

Validation: full npm run check and final production build passed. Chrome tests measure zero gap, matching left edges/widths and the divider on Details, KPI and Tasks navigation, while retaining project/content geometry/type comparisons, responsive/dark checks and task save/drag/completion. KPI budget/editor and complete sharing browser regressions passed. No live source data changed. Previous rollback: dpl_AAo3pYV4P2KHkKEt7d3J75Dy96HV. Observed release follows.


## Compact orange budget rows — 11 December 2026

KPI Overview budget rows now use compact amount, progress bar and percentage layout with remaining/overspend context. Budget meters use orange tracks/fills; achievement stays blue, and overspend retains its red warning. Dedicated/shared allocation math, permissions and saved data are unchanged. Desktop/mobile Chrome checks assert the compact row alignment, orange fill, no overflow, plus existing box-contained sticky actions and save/reload behavior. Full npm run check passed.

Budget snapshot consistency: Budget previously retained a fresh records-response KPI snapshot locally while Overview retained its older parent snapshot. Budget now publishes its canonical loaded KPIs to the parent, invalidating older in-flight parent loads. Shared/public projections retain their existing read-only boundaries. Chrome regression changes a fixture allocation from 20,000 to 35,000 outside the parent snapshot, opens Budget, then confirms Overview displays 35,000 without reload; save/reload and subsequent 24,000 edit are also checked. No live budget is rewritten.


## Aligned budget and achievement columns — 11 December 2026

Overview budget rows reuse the parent KPI grid through subgrid so their amount and progress columns align exactly with achievement. Remaining/overspend context sits at the right in the actions column. Medium/mobile layouts keep matching bar edges while stacking content as needed. Chrome checks compare exact left edges and widths, budget refresh consistency, mobile overflow and box-contained editor actions. Full npm run check and final build passed. PR304 merged as d06a31946033d898367b3cf505e3d7399b930d4d; final production release will include this alignment follow-up.

Observed production release: PR305 merged as `87d137273197559e7d8e1938dd3fbe2656622a13`; deployment `dpl_FS6DUJZ6TTPhefB9MeursCZdBZX1` reached READY for that exact SHA with planner/go and retained aliases, no alias error. Read-only live Chrome verification confirmed zero difference in budget/achievement bar left edges and widths, orange budget fill, zero navigation-row gap, and matching saved allocation in Budget and Overview after switching tabs. No live values were changed. Dark live screenshot reviewed. Application rollback remains `dpl_AAo3pYV4P2KHkKEt7d3J75Dy96HV`.


## Task navigation scroll boundaries — 11 December 2026

Root cause: project task subnavigation was inside the scrolling task body, so it could slide underneath the fixed primary navigation; content rendered the same submenu as a separate block in its scroll area. Split task navigation from task content and render it above the scroll boundary in both workspaces. Content Tasks now shares the joined rounded menu/divider treatment. Removed the old task-body gradient workaround. Standalone task View linked record action moves beside completion in the footer; the body retains its linked-parent context. Existing open/unsaved-change behavior and access checks remain.

Validation: full npm run check (including production build) and Chrome timeline/content/project/mobile/dark/shared tests passed. New checks confirm subnavigation is outside both scroll containers and retains its screen position while scrolling, content menu/submenu have matching edges with zero gap, and the linked-record action is in the task footer rather than the body. Synthetic fixture data only; no live records changed. Previous application rollback: dpl_FS6DUJZ6TTPhefB9MeursCZdBZX1. Observed release follows.

Observed task-navigation release: PR307 merged as `5642ea81050b6c4534a257946ba1e9e534a53ad5`; production deployment `dpl_CMTi3wPUQERLJ93enjJFDTspgXkc` reached READY for that exact SHA with planner/go and retained aliases, no alias error. Read-only live project scroll check confirmed submenu outside the body and unchanged screen Y after task-list scroll; live content menu had zero gap and identical edges/width; live standalone task linked-record action was inside the footer and outside the scroll body. Dark live content/task screenshots reviewed. No live records changed. Rollback: dpl_FS6DUJZ6TTPhefB9MeursCZdBZX1.


## Consistent budget source colors and chart explanation — 11 December 2026

Allocation strip segments and their budget meters now share an identity-based source color across Budget, KPI Overview, record cards and record editor previews. Shared KPIs resolve to their dedicated source; ambiguous or unallocated records do not invent a source. Source colors depend on project/source IDs, not labels, filtering or display order. Source markers and named tooltips preserve identification beyond color; overspend retains its red warning. No numeric aggregation, saved budgets, record dates or access behavior changes.

Spending-over-time help now explains actual spend grouped by reporting date, cumulative totals, replacement on editing, and shared-record deduplication. This remains a current-record projection, not an expense-entry journal; editing an amount does not append a historical transaction.

Validation: full npm run check, final build and Chrome budget/editor suite passed. Checks compare source colors across allocation segment, budget meter, Overview and record preview; distinct-source fixture and shared/ambiguous-source identity tests passed, alongside save/reload, numerical budgets, aligned bars and mobile behavior. No live records changed. Rollback: dpl_CMTi3wPUQERLJ93enjJFDTspgXkc. Observed release follows.

Observed source-color release: PR309 merged as `2a7bb7bf4ebbc48a8f7f68e1467ec8aff5f6187d`; deployment `dpl_6vDQUeKt6trSKNsu4FBtouhC8QDE` READY for the exact SHA, planner/go and retained aliases, no alias error. Read-only live verification found four distinct allocation source colors matching Overview, shared siblings and a linked record source marker. Chart explanation visible. No live writes.

## Budget summary design and allocation spacing — 11 December 2026

Three equal summary cards use subtle planned/amber spending/green available surfaces, consistent borders and values, helper text and balanced sizing. Unset balance stays neutral; overspending remains a warning. Scoped selectors override generic four-card KPI achievement styling that previously left unused space and misleading green spending emphasis. The allocation section header has a defined bottom gap so Add KPI budget does not sit against the segmented bar.

Validation: full npm run check passed, final production build passed, Chrome budget suite verifies three equal-width/equal-height cards and at least 18px clearance below the allocation header, as well as color synchronization, budget saves, mobile overflow and editor actions. Initial overlapping build/check run caused a test-server readiness failure; serial full rerun passed. No live data changed. Rollback: dpl_6vDQUeKt6trSKNsu4FBtouhC8QDE. Observed release follows.

Observed budget-summary release: PR310 merged as `32b252b4252d43ee49fbab180e3dac3cdfd41c59`; production deployment `dpl_2EiZikyJDysuADdScR4sAFyQjanc` READY for that exact SHA with planner/go and retained aliases, no alias error. Read-only live dark-popup check confirmed three equal summary-card widths/heights, distinct subtle card surfaces, and 20px separation between the allocation header/button and segmented bar. Source-color mapping and chart explanation from PR309 remain present. No live data changed. Rollback: dpl_6vDQUeKt6trSKNsu4FBtouhC8QDE.


## Single-line Overview budget amounts — 11 December 2026

Compact Overview budget rows omit the redundant Budget used label while retaining shared-budget source names and accessible progress labels. Amounts use one THB prefix for the spent/planned pair, fixed two-decimal values and a nonwrapping compact line. The desktop result column reserves enough space for typical amounts; source colors and shared-grid bar alignment remain. Regular Budget and record meter labels/currency formats are unchanged. No numeric or saved-data changes.

Validation: full npm run check and final production build passed. Chrome budget suite checks single currency prefix, one-line amount height, removed redundant labels, exact bar alignment, source-color consistency, budget save/reload, editor actions and mobile overflow. Desktop screenshot reviewed. Rollback: dpl_2EiZikyJDysuADdScR4sAFyQjanc. Observed release follows.

Compact amount follow-up: live PR312 deployment dpl_AYCMgPPxzbJQia1tjWQ5z5jFoeW1 reached READY at c35a08baae170f0b36ce6181b1c719cfed1a83e2 and showed one currency prefix, a single line, no redundant label and exact bar edges. Its dedicated amount became the first child after label removal, exposing the regular meter first-child flex spacing. A scoped block-layout override now keeps numerator/slash/denominator adjacent. Full npm run check including build and Chrome suite passed, with a dedicated amount adjacency assertion. No live data changed. Final observed release follows.

Observed final compact-amount release: PR313 merged as `4c1a43043b9ed6e559d4cbb94757a89c4bfe362f`; deployment `dpl_EgCtNxQUCW6PUaitu7RfhH4rg86Y` READY for that exact SHA with planner/go and retained aliases, no alias error. Read-only live Overview check confirmed one THB prefix, single-line amount height, zero gap between numerator/denominator spans, absent redundant label and zero difference in budget/achievement bar left edges and widths. No live data changed. Previous full dashboard rollback: dpl_2EiZikyJDysuADdScR4sAFyQjanc.


## Workforce journal revision repair — 11 December 2026

Office Send update rejected current tasks as stale even after refresh. The migrated journal uses Postgres bigint revisions, returned as strings by postgres.js, while the journal CAS compared against numbers. The restricted journal adapter now normalizes safe nonnegative revisions at its read boundary and rejects invalid/unsafe values. Existing CAS, receipts, original task IDs, history, access and approval rules remain intact. Regression covers string/number/bigint and unsafe values; journal replay/stale/history tests and full check/build pass before release. No schema or source-record mutation is needed.

The existing Local Alike AI Workforce automation now requires all nine roles to save concise original-task office evidence for real work batches: action/result, proof, blocker and next owner/action/check. It preserves four daily checks and uses changed evidence/checkpoints and delta summaries; no fake/idle activity or duplicate notices. This instruction update is not proof of future execution. Production deployment and actual office save verification follow below.

Observed journal repair: PR #315 merged b32b56b4a950c41e228b91e4a57301c6f99b3e47; production dpl_2TaUBZEx2e35M33xtBv7rzYz8e3T reached READY. Normal signed-in Office Send update on original T463 now succeeded after the earlier reproducible refresh/stale error. Fresh server-loaded Messages and activity increased 28→29 and the saved full record contains shared policy, proof, blocker and next action. Work & history → History → original Team Coordinator task exposes that record. This was a real configuration audit entry, not synthetic business work; no agent live session or business completion was created. Existing automation remains ACTIVE at 09/13/16/20 Bangkok. Rollback application: dpl_EgCtNxQUCW6PUaitu7RfhH4rg86Y; retain journal events/receipts and source rows.


## AI Office work/history workflow — 11 December 2026

Removed the redundant team-work heading/explanatory block. Work cards show agent name, full saved profile role, labeled completion/update timestamp (Bangkok), and assigned date in record details. Missing timestamps stay explicit. Recent records sort first. Completed-today styling requires an actual saved completed lifecycle timestamp (or completion event for an explicitly completed legacy source status); approvals and future timestamps do not count. Existing work groups, questions, heartbeat truthfulness, IDs and authority remain unchanged.

User clarified Continue Assign means a UI button, not creating actual assignments. Work/history header opens the existing assignment form; historical cards offer Assign next task with the same agent preselected. Existing canEdit/locked gates apply; no task is created until the user submits the form. Mobile actions fit their card. No live assignment or automation changes.

Validation: full npm run check including build; lifecycle tests cover Bangkok midnight, future/approval/missing-date exclusion. Chrome work-history fixture verifies role/date display, today badge, open/assign callbacks, read-only action exclusion, mobile overflow and dark/light screenshots. No live records changed. Rollback: dpl_2TaUBZEx2e35M33xtBv7rzYz8e3T. Observed release follows.

Office assignment eligibility follow-up: retained Video archive history no longer offers new-assignment actions, matching the existing form restriction. Its records remain readable. Full npm run check and Chrome suite passed, including archive-role action exclusion and read-only behavior. Live browser verification encountered a separate Google sign-in configuration error and is being investigated; no access grants or auth protections were changed.

Observed Office workflow release: PR317 merged as `3d38a5a96392e98c740d5e9e78181ae0cd975b6e`; archive-role follow-up PR318 merged as `486eede2f799c4fbf9ef11e9fcb250f82c5a1389`. Final production deployment `dpl_8Vii7htNxVQXeB4XETg2SPhAcyqJ` reached READY for the exact final SHA with planner/go and retained aliases, no alias error. Fresh live Office session verified removed introduction, role/date metadata and recent-first history; Continue assigning opened the existing expanded assignment form, and a history-card Assign next task opened the same form with that agent selected. Both forms were closed without submission. Dark responsive live screenshot reviewed. Completed-today, date-boundary, archive and read-only rules were verified with synthetic fixtures; no completion was invented in production.

The first live sign-in attempt hit Auth.js InvalidCheck (state value could not be parsed) on the previous journal-repair deployment. A fresh Office session subsequently loaded and the live UI flow passed. No auth settings, access grants or safeguards were modified. No actual assignments, automation changes or business writes were made. Rollback: dpl_2TaUBZEx2e35M33xtBv7rzYz8e3T.


## Follow-up assignment context — 11 December 2026

Assign next task now passes the selected source task ID, resolves it from the current permitted task list, and prepares an editable new assignment with the same agent, permitted project/content link, source reference, previous brief, saved outcome/deliverable and next action. The current CI reference carries for quality work. Generic Continue assigning opens a clean draft. Dates, accountable member, execution/approval state and receipts are not inherited; existing assignment submission and access checks remain authoritative. No task is created by opening the form.

Validation: full npm run check passed; focused draft tests cover exact parent source/ID matching, unavailable parent exclusion, source context, length limits and exclusion of execution state. Chrome history fixture confirms source-task ID propagation, archive-role restrictions, read-only behavior and responsive layout. Final build and observed production release follow. Rollback: dpl_8Vii7htNxVQXeB4XETg2SPhAcyqJ.


Observed follow-up-context release: PR320 merged as `fef2b5408a86b3eb22d33096f3bcf1996d8ac016`. Production deployment `dpl_Drg6y3GvxGRa3sqB2oqsGXj5SCps` reached READY for that exact SHA; planner/go and retained aliases attached with no alias error. Final production build passed. Live history-card Assign next task verified selected project, follow-up title, source reference, previous brief and saved outcome, editable context notice and blank dates. Generic Continue assigning then verified clean title, brief, parent and no follow-up notice. Both dialogs closed without submission; no assignments, business records or automation settings were changed. Rollback: `dpl_8Vii7htNxVQXeB4XETg2SPhAcyqJ`.


## Roles team-save actor fix — 11 December 2026

Roles POST authenticated the manager but omitted actorEmail and requestId from v4.ensureTeamMember, causing the database actor guard to reject access saves before membership persistence. Add server-authenticated actorEmail and per-operation request IDs to team ensure/sync and project KPI access writes. Move the existing same-origin fence ahead of directory sync. Keep role validation, owner protection, scoped permissions, existing membership logic and backend actor checks intact.

Validation: full npm run check including production build passed. Extended synthetic SQLite/API project-scope tests cover authenticated attribution despite forged client actor, bounded operation IDs, general teammate save, directory sync, cross-origin sync denial and existing unauthorized/cross-project restrictions. No real member or access grant was created or changed. Rollback: dpl_Drg6y3GvxGRa3sqB2oqsGXj5SCps. Observed deployment follows.


Observed team-access save release: PR322 merged as `f41fc7ff9607cc6e0e1a19e7c85566dcfae21e19`. Production deployment `dpl_Jk9ZvXoBzUyuhXNJGeMiAu6WqJ3S` reached READY for that exact SHA with no alias error. Full checks/build and synthetic API save tests passed. No live save was submitted because this would modify real access; the user can refresh Roles & access and retry their intended save. Rollback: `dpl_Drg6y3GvxGRa3sqB2oqsGXj5SCps`.


## Question response conflict and recovery — 11 December 2026

Questions previously showed generic unconfirmed-save text while the actual cause was outside the card. Compact conversation refresh was restricted to the Office scene, leaving Questions stale during other saved work. Refresh all visible Office workspace views with existing read-order/access safeguards. Return explicit 409 for stale expected task revisions, refresh the current snapshot while retaining the draft, and show scoped server/network errors beside the exact question. Uncertain network/server saves expose Retry original save using the retained command/request ID; confirmed saves clear matching drafts and retry controls. No automatic answer submission or stale-write bypass. Original historical content remains unchanged.

Validation: full npm run check and final production build passed. Journal test asserts stale conflicts carry 409 and retains lost-ack replay coverage. Chrome synthetic question test verifies exact inline cause, draft preservation, original-retry event and confirmed-only clearing. Production read-only inspection found the referenced question still open and concurrent journal updates; no answer was resubmitted and no email/message was sent. Rollback: dpl_Jk9ZvXoBzUyuhXNJGeMiAu6WqJ3S. Observed release follows.


Observed question-save recovery release: PR324 merged as `6f3c45bb50b4a54f571781c08ae1721e32f2d920`; deployment `dpl_29ubjPwBeWJnk4Twq8Cn9rTWRrLP` reached READY for the exact SHA with planner/go and retained aliases and no alias error. Full checks/final build and synthetic Chrome recovery flow passed. No live answer was submitted, no original task/history was modified and no outbound communication was sent. The exact prior failed HTTP response was unavailable; production reads verified an open unanswered question and concurrent saved conversation updates, so stale refresh and error visibility were repaired without claiming a confirmed historical error code. Rollback: `dpl_Jk9ZvXoBzUyuhXNJGeMiAu6WqJ3S`.


## Studio calendar drag across source and hub views — 11 December 2026

Shared Studio calendar accepts rescheduling from Marketing Work Hub and personal/team projections while keeping projections read-only. Projected Marketing records resolve their original source ID, current schema and permissions on drop; date confirmation uses original values and the existing durable Studio save queue. VIEW IDs never become write IDs. Original Studio Month/Week/Timeline behavior remains shared. Ranges preserve duration and projected Start/End markers map to actual source date fields. Formula/read-only and unsupported source/review/follow-up entries remain protected.

Native execution-task drag opens the existing task editor with a proposed deadline and expanded assignment terms. Only the server-authorized original assigner/receiving head can save it; existing revision, receipt, approval and pending-retry behavior is preserved. Proposal applies once and never overwrites a later confirmed date. No business date changes occur on drag alone.

Validation: full final npm run check/build passed. Added unit checks for projection reference boundaries, unsupported/review exclusions, duration and real milestone mapping. Chrome synthetic test exercises actual Studio and Hub drag/drop, confirm/cancel, original-ID payload, source edit denial, native deadline proposal, confirmed save and native management denial. No production business dates changed. Rollback: dpl_29ubjPwBeWJnk4Twq8Cn9rTWRrLP. Observed release follows.


Observed Studio calendar drag release: PR326 merged as `accb39b37458170191e7b7e736a880572e2d31ef`; production deployment `dpl_F52PLuHCVvcmnsQw9utfWAU44nqa` reached READY for the exact SHA, no alias error. Live Marketing Work Hub loaded with enabled draggable targets; temporary verification tab closed. Full source-save and protected/native deadline flows were exercised only in synthetic Chrome fixtures, with no live date changes. Rollback: `dpl_29ubjPwBeWJnk4Twq8Cn9rTWRrLP`.


## Hub hover workflow warning correction — 11 December 2026

Calendar hover WorkflowNotice now excludes Work key projections, matching existing recordPresentation handling. A read-only Work Hub projection lacks original workflow/parent context and must not claim Linked record unavailable or infer task sequence. Original Studio task records retain genuine relationship warnings and workflow details. Read-only production inspection confirmed the screenshot's related content exists; no task links or data were changed.

Validation: full npm run check including build passed. Render regression tests assert projected hover markup excludes false missing-link messages while original source markup retains missing-parent warnings. Rollback: dpl_F52PLuHCVvcmnsQw9utfWAU44nqa. Observed release follows.


## Shared task relationship resolution — 11 December 2026

Extended the Hub hover correction into shared task workflow resolution. General/Branding tasks with no parent are standalone, not broken links. Exact saved relationship type/ID whitespace and case normalize for lookup only; saved evidence is not rewritten. Studio GET computes relationship context before project/date slicing and returns states only for returned task IDs, so scoped or unloaded context is not labelled missing. Missing source tables are not proof of missing records; duplicate parent IDs have a distinct warning. Real unresolved references remain visible and are never remapped by title. Original dependency order and milestone/date behavior retain tests.

Validation: full npm run check/build passed. Added shared cases for standalone, exact links, missing source context, filtered parent context, real orphan and duplicate parent records; existing workflow ordering, monthly parent retention, milestone, print and projected-hover suites passed. Read-only production audit found valid links, standalone tasks and unresolved legacy references; no business IDs, records, permissions or links were changed. The preceding hover-only release PR328 (`d2a5281de6e17945a78f51d7b098d8ad90bcbf14`, deployment `dpl_7z4S8Nh1YR3qMdmZKwVuWKUCvi4q`) reached READY; this shared fix extends it. Rollback: dpl_7z4S8Nh1YR3qMdmZKwVuWKUCvi4q. Observed release follows.


Observed shared task-link release: PR329 merged as `2e14a483728272a6ab0b7beee34804ca0e2e7e3c`; deployment `dpl_DrF3b2ZuViXVxiSrCDNHQ5H9YQ34` reached READY for the exact SHA with planner/go and retained aliases, no alias error. Full checks/build and shared link/date/workflow tests passed. No production records were rewritten. Valid/standalone/unloaded-context cases are corrected centrally; unresolved historical references are retained for explicit source reconciliation rather than guessed relinking. Rollback: `dpl_7z4S8Nh1YR3qMdmZKwVuWKUCvi4q`.


## Visible workforce progress — 11 December 2026

Work & history now opens on Latest updates. Explicit saved progress renders Result, Blocker and Next directly on each task card, with titled IDs and original saved timestamps. A compact Update visible progress form saves an attributed message and structured summary through the existing authenticated, optimistic journal writer. It does not change task status, approvals, source deadlines or completion. Latest structured progress overrides stale question next-action text for display; prior notes remain unchanged. Standing duties with real progress remain visible without creating duplicate tasks or fake activity. Ordinary notes without a summary do not erase the last verified summary. Regression covers persistence, newest-summary selection, unchanged approval/lifecycle and empty-duty suppression. Release verification follows.


## Optional related records for Studio tasks — 11 December 2026

Related records are optional by default for Tracker tasks, not a status-only exception. New blank-link tasks and existing blank/General/Branding standalone tasks can save briefs, dates and other permitted fields, and complete through the existing completion boundary. Editor offers No linked record (standalone task) and retains legacy standalone category selection. Selecting a concrete linked type still requires a valid unique target. Existing linked tasks can only become standalone through explicit standaloneTask intent with expected prior relationship values; unrelated edits never silently discard a link. Source contracts and generated production Marketing contract are synchronized; legacy Apps Script copies are not deployed by this release.

Shared link presentation treats blank-type/blank-reference tasks as standalone only when actual relationship columns are present, while incomplete projections remain unloaded context. No existing business task was edited or relinked.

Validation: full npm run check/build passed. Browser fixture verifies new and existing standalone editor saves and explicit linked-to-standalone payload. Production database engine fixtures verify creation, brief/date edits, completion without unrelated cascade and guarded unlink. Contract tests retain malformed/broken-link, stale values, protected fields and permanent-ID safeguards. Rollback: dpl_DrF3b2ZuViXVxiSrCDNHQ5H9YQ34. Observed release follows. No development task was supplied for a visible-progress update; the screenshot's business task was not used for implementation reporting.


Observed optional task-link release: PR332 merged as `2b2d043da425ffe00bc6f8059a71b75e390fc9fe`; deployment `dpl_6z7uzCFzCbr5A8uhBG17W6LdCqGm` reached READY for the exact SHA with planner/go and retained aliases, no alias error. Live editor for the reported standalone task displayed its saved General category as standalone and offered No linked record (standalone task). Verification tab closed without a save. Full create/edit/complete and explicit-detach saves were tested only on synthetic fixtures. No production task, date, link, approval or completion state was changed. Rollback: `dpl_DrF3b2ZuViXVxiSrCDNHQ5H9YQ34`.

## Studio screenshot feedback release

Production deployment `dpl_CsYdEbeg2XWMxsYFZfHbrmLroK9J` is READY on source `a35bfee93483b9d31a376719b24268b9ccad9fd3` (PR #367). Planner and tracking aliases resolve to this deployment. Full npm run check passed, including build and contrast checks.

Live browser verification on M201 — Who It’s For | Mae Sa Noi confirmed Ready to Post, editable overview fields, readiness and next action together, Creators tab, Ownership disclosure, inline backup link, one manual post-link input, footer save controls, collapsed creative sections, and the destination selector flush below the workspace navigation while scrolling. Existing saved destinations remain Manual. Verification submitted no records or social posts. Uses existing site tokens. Rollback is `dpl_9g91eYJqwhwCJg5dTDxY7tqiWuB7`.

## Studio disclosure polish

Production `dpl_5jF2tMvqkGiR5aR6CWvMMtQhJSxy` is READY on `2a4d69da61489b2b782902b9d66b17a48de477fa` (PR #369), serving Planner and tracking aliases. Full npm run check passed. Live Chrome verification on M201 — Who It’s For | Mae Sa Noi confirmed compact one-row readiness, inline backup link, concise next action, disclosures beside Workspace, single-click assignment ownership with loaded evidence, one visible Words on visuals heading, expanded divider removal, site chevrons, and separate hidden remove controls per destination. No content edits were submitted. Rollback is `dpl_CsYdEbeg2XWMxsYFZfHbrmLroK9J`.

## Published Studio media retention

Production deployment `dpl_QGJikiBLMFibPsVVWc5tZt4634ca` is READY on `566e1f2a60d5ec35cb1ee0dc56715817f7d17259`, with Planner and tracking aliases verified. PRs #371–373 add retention, due candidate selection and scheduler retry isolation. Full npm run check passed, including the new SQLite retention regression. Production PLANNER_META_SCHEDULER_ENABLED was verified true through managed environment readback.

The existing authenticated Meta scheduler runs cleanup. After all saved destinations have confirmed publication timestamps at least 24 hours old, cleanup atomically detaches the exact creative and destination revisions, then deletes app originals/previews/thumbnails using a retry journal. Active/uncertain/unpublished destinations and older receipts without publication timestamps retain media. Manual Mark Posted records timestamps for future cleanup. Drive backups and platform posts are preserved. Studio shows a retention notice after detachment. No 24-hour production deletion has yet elapsed during verification. Rollback is `dpl_5jF2tMvqkGiR5aR6CWvMMtQhJSxy`; already deleted files require the retained backup.

## Shared Marketing task presentation

Production `dpl_3NBn3jkvGRR7S6w6RENyF4hasQeY` is READY on `f396e2544c5db02703268d053cc71487179d2419` (PR #375), with Planner/tracking aliases verified. TaskCard and TaskSectionTabs in app/studio/task-presentation.tsx now serve standalone tasks and expanded linked tasks. TaskEditFields remains the single field layout. Standalone navigation has working Task details and My follow-up and standard footer actions. Parent navigation retains its context-specific sections.

Full npm run check passed. Live Chrome verification covered T453 — Review National Geographic Traveller UK advertising proposal, its follow-up tab, and expanded T435 — Check cutoff bookings and escalate to the Tour team if below minimum within PRJ023 — Mae Sa Noi – Dong Seng Sacred Forest (25 Dec). No records were changed. Rollback is `dpl_QGJikiBLMFibPsVVWc5tZt4634ca`.

## Shared task layout alignment

Production `dpl_DjGd6FKRNu62YJFxVzcX2xGmrAtW` is READY on `43174d17065447a99725dd8b32772f809270e94c` (PRs #377–378), with Planner/tracking aliases verified. Shared task forms use balanced desktop brief/remarks columns, consistent control heights, aligned helper labels, grouped dates and relationships, and date options inside controls. Standalone status uses the record header, task tabs align to the header/body inset, and footer secondary/primary actions form left/right groups. Narrow screens retain stacked text fields.

Full npm run check passed. Live Chrome screenshots on T453 — Review National Geographic Traveller UK advertising proposal verified the inset tab bar, desktop columns, field alignment, header status and grouped footer after refresh. Verification submitted no record changes. Rollback is `dpl_3NBn3jkvGRR7S6w6RENyF4hasQeY`.

## Work Hub consistency and content-only Studio

Result: PRs #380–381 are deployed as `6f31bcda21998840524e1d19198b01a104cf2185` on READY deployment `dpl_Ev11V2JuKEdkRTeiU6qFsCjYdXW8`. Planner/tracking aliases were verified on this release. Work Hub projections retain the original computed presentation, production-task totals and participant summaries. Status filters and overview readiness use those same values. Original statuses and source write identities are preserved; follow-up/review status stays independent.

Studio shows only content and tasks with explicit saved Content relationships. Its filters, overview and export scope follow this boundary. Marketing Work Hub remains the broader view. Shared calendars default to Week when no explicit saved mode exists, show all active items in Week, retain one-line timeline titles, prioritize task progress, optionally show customer counts/percentages, and place expanded finished controls beneath their records. Content hover previews read saved Auto-publish/Manual posting settings on demand. Shared task popup alignment remains in the common components.

Proof: full npm run check and final production build passed, including synthetic regressions for computed readiness, task totals, participant summaries, independent follow-up status, content-only scope, and matching filter/overview values. Live Chrome checks under bass@localalike.com covered Marketing Work Hub, Studio, My Tasks, Projects & Campaigns, Join Tours, original linked-task popups and a narrow-screen layout. The reported content preview showed Ready to Post, its actual linked production progress and Auto-publish. Final overview Ready to Post count matched the rendered filtered list. Customer labels fit after compact sizing; expanded finished controls appeared below their records. No browser console errors were observed on the checked views. Shared/external access boundaries were exercised by automated tests, not by creating a new live share. Verification submitted no business data, approvals, dates, task states, publishing settings or social posts.

Blocker: no original development-task card was identified in this chat, so no unrelated business card was used for Update visible progress. Release proof is retained here and in the cutover record.

Next: no remaining release steps. Comprehensive rollback before these changes is `dpl_DjGd6FKRNu62YJFxVzcX2xGmrAtW`; intermediate release is `dpl_BzSJAnmrkxGPk7VDRfPiJMNqg3uv`.

## Popup task deletion and comfortable work layouts

Result: PRs #383–386 are deployed as `e8b37802d2483fe34cd36236f7441ebe5497ce36` on READY deployment `dpl_5PCbhZbMGNvDWHArs8pgwMKF7bcL`. Planner and tracking aliases were verified on the exact release. Popup removal is now a confirmed permanent task deletion, not an unlink into a standalone task. The authenticated route requires task edit access and rejects mixed operations; the database compares the complete source snapshot, clears the permanent task record slot without shifting neighbours, reserves the ID high-water mark, and replays the existing transaction receipt on retry. Separate historical audit/conversation records remain retained. No source schema or access grants changed.

Design: shared Week timeline and daily cards use comfortable heights and spacing while keeping active records visible. Timeline cards were verified at 32px. List uses aligned Date, Status, Title/ID, Type, Owner and Progress/actions columns, removes duplicate categories, and places permanent IDs beside titles. Finished rows stay compact until hover/focus. Hover preserves the information and replaces only the progress area with actions; the ordinary three task actions fit on one line without changing the normal row height. Coloured-row secondary text keeps its contrast. Touch layouts retain visible actions.

Proof: full npm run check passed on the final source, including production build and restricted-role Postgres deletion regressions for permission denial, exact snapshot/stale rejection, atomic rollback, receipt replay, source disappearance, stable neighbouring identities/positions, and reserved deleted IDs. Live Chrome review covered Marketing Work Hub Week/List and Executive Work Hub List under the work session. Final task hover kept its title/ID, Type and Owner visible; the three buttons shared one line within the 76px row. Finished expansion and the delete control were checked on original records. The native permanent-delete confirmation was opened and dismissed; the task remained present. Verification submitted no task deletion or business record edits. No console errors were observed in the final checked view.

Blocker: the original development-task card remains unidentified, so no unrelated business card was used for Update visible progress. Result and proof are retained in this handoff and the cutover record.

Next: release work is complete. Comprehensive code rollback is `dpl_Ev11V2JuKEdkRTeiU6qFsCjYdXW8`. Rolling code back does not restore tasks users have already permanently deleted.


## Readable actions and consistent timeline metrics

Result: PRs #388–390 are deployed on exact source `0eba337aa603a03d1f846d34709b9cbb823d6957`, READY deployment `dpl_2cyXEvMxXJkuCA26WhJf3z4DNi7p`. Planner and tracking aliases resolve to this release. Shared List actions use opaque primary and secondary surfaces with clear text contrast on neutral and coloured rows. Week task/customer metrics share font size, weight, line height, colour, track thickness and baseline. Equal metric slots prevent customer percentages from clipping.

Proof: full npm run check passed for each source change. Live Chrome verification covered the Executive Work Hub light/coloured task action rows and Marketing Work Hub Week. Final visible task/customer labels both measured 11px, weight 500 and line-height 14px; paired tracks measured 3px at identical vertical positions. Customer labels fit fully (92px text/92px available), with the combined metric slot at 260px. Verification changed no business records or posting settings.

Blocker: the original development-task card remains unidentified; no unrelated card was used for Update visible progress. Release proof is retained here and in the cutover record.

Next: release complete. Comprehensive rollback before this contrast/typography batch is `dpl_5PCbhZbMGNvDWHArs8pgwMKF7bcL`.


## Unified KPI lifecycle and project budgets

Result: PR #392 is deployed on exact source `9aef1c7592d4d6b5066c523c4bb4caa0dad5494d`, READY deployment `dpl_EJycskd1x4NTqLbhZ8snbWAbrxAj`. Planner and tracking aliases were verified. Record archive/restore, activity status, KPI inclusion, result approval and financial approval are separate. Drafts do not contribute to goals/results; submitted plans define goals while only approved results count. Record edits affecting actual/date/status/source require approval. Archives retain original activity status, values, proof and append-only history, with an explicit restore action.

Cumulative KPIs can explicitly adopt a versioned reporting-period baseline/target/date range in Settings; legacy snapshot goals stay unchanged until configured. Independent named project allocations support finance-only records; existing KPI budgets remain as legacy allocations. Active balances deduct approved net spending and outstanding commitments. Refunds are explicit, pending spending stays separate, and archived spending remains in historical/all-retained totals. Shared KPI projection uses the common calculator without expanding field grants or enabling external access. See docs/kpi/FLOW.md.

Proof: full npm run check passed on committed source, including production build. Additional restricted-role Postgres verification exercised allocation and history persistence, exact receipt replay, stale edits, permissions, injected record/history/property rollback and retained request-hash compatibility. Local Chrome verification saved a synthetic allocation and spending record, checked refund/commitment balances, archived a synthetic record, confirmed historical totals, saved/reloaded period dates, and checked narrow layouts without horizontal overflow. Production checks were read-only: the KPI dashboard loaded without observed console errors; authenticated record responses exposed the new editable fields and allocation/history lists; inactive KPIs had no active budget; follower growth matched the recorded baseline and target. No production business edits, approvals, archives, financial changes or social publishing were submitted during verification.

Blocker: the original development-task card remains unidentified, so no unrelated card was used for Update visible progress. Existing mixed legacy follower inputs can still produce negative growth under their saved Sum rule; source values, approvals and historical dates were preserved rather than reclassified or corrected without record-level reconciliation.

Next: software release complete. Configure period goals/independent allocations explicitly when adopting them; review legacy mixed total/gain records before changing their rule. Comprehensive code rollback is `dpl_2cyXEvMxXJkuCA26WhJf3z4DNi7p` (source `0eba337aa603a03d1f846d34709b9cbb823d6957`). Rolling code back does not undo subsequent user edits or allocation/history entries.


## Pending KPI result clarity

Result: PR #394 is deployed on exact source `4cc295c5b1458290148622343dd0ca4ee4ae5aff`, READY deployment `dpl_4SRsCF2m6AYhPspR4qESBsLAQwhj`, with Planner/tracking aliases verified. Pending saved results now show Awaiting approval in Overview with a separate pending value/count. Records explain Not counted and omit achievement bars until the result is eligible and approved. Draft, archive, exclusion, completion and period gates remain separate. Existing approved totals stay authoritative; legacy spending copy does not claim a new approval.

Proof: full npm run check and the final production build passed. Calculation regressions cover pending-value visibility, no premature achievement, retained approved values and draft/excluded/archive isolation. Local Chrome reproduced the reported mismatch and verified matching Records/Overview messages. Read-only production verification confirmed that the reported follower value remains saved and pending, Overview says Awaiting approval, and the pending value is shown separately from the empty approved total. Live Overview rendered the same explanation without observed console errors. No result, date, budget, inclusion, archive or approval was changed during verification.

Blocker: the original development-task card remains unidentified; no unrelated card was used for Update visible progress. Proof is retained here and in the cutover record.

Next: release complete. Approvals remain an explicit business action after evidence review. Rollback is `dpl_EJycskd1x4NTqLbhZ8snbWAbrxAj` (source `9aef1c7592d4d6b5066c523c4bb4caa0dad5494d`).


## Background save isolation — 13 December 2026

Result: PR #396 is deployed on exact source `4ffe9d7ca9340385862b08d8308ba469267e5a00`, READY deployment `dpl_ArtX4qj9Y8UBEbSwhTBfMm6Ui15N`. Planner and tracking aliases match with no alias error. The browser outbox runs up to three independent records concurrently under one cross-tab owner. New jobs wake a waiting worker. Same-record ordering, failed predecessor barriers, original request IDs, compare-and-set/version chaining and archived-record checks remain intact. Studio manual refresh no longer stops because another record has a pending save. Durable background saves no longer block page navigation. Inbox dependencies say “Waiting on this record” and explain that other records can save.

Proof: full `npm run check` and the final production build passed. Regression checks cover slow/late independent work, concurrency limits, same-record successors, cross-tab ownership, exact retries, reload recovery and durable navigation. Chrome synthetic HTTP testing showed an independent record saved while another was still saving and its successor remained queued; navigation succeeded with proposals retained. Read-only production verification under bass@localalike.com confirmed the workspace loads, the new dependency copy appears, existing failed/queued/stopped proposals remain available, and no browser errors were observed. No live test save, retry, stop, approval or archive was submitted.

Blocker: existing record conflicts and archived-record edits intentionally still require review on the affected records; this release does not overwrite them or discard proposals. The original development-task card remains unidentified, so Update visible progress was not written to an unrelated business task. Release proof is retained here and in the cutover record.

Next: release complete. Refresh already-open pages to load the new worker. Rollback is `dpl_4SRsCF2m6AYhPspR4qESBsLAQwhj` (source `4cc295c5b1458290148622343dd0ca4ee4ae5aff`). No database migration or queue reset is needed. Rolling code back does not undo subsequent user edits.


## Stopped saves in collapsed history — 13 December 2026

Result: PR #398 is deployed on source `cefe9b085c5884af432ebee7e9d6f33890143e91`, READY deployment `dpl_BDvQNHHgRftBhynjHZjhp6o1Smmy`; Planner/tracking aliases match with no alias error. Only queued, saving and failed saves appear in the active Inbox. Stopped saves share collapsed Save history with saved receipts, retain proposed changes and record links, and no longer count as pending. History avoids an all-saved claim and stopped errors are not active alerts.

Proof: full npm run check and final production build passed. Render verification covered active failures, retained stopped proposals and collapsed history. Read-only Chrome production verification confirmed zero stopped entries in the active list, history collapsed initially, and an older stopped entry with its proposal available after expanding older history. No browser errors were observed. No queue retry/stop or business mutation was submitted.

Blocker: the original development-task card remains unidentified, so Update visible progress was not written to an unrelated business task. Same-record failure barriers remain unchanged in this release; Bass has separately reported that a newly queued verification is still blocked, requiring a follow-up.

Next: display change released; address fresh version-checked actions behind old failures separately. Rollback: `dpl_ArtX4qj9Y8UBEbSwhTBfMm6Ui15N` (source `4ffe9d7ca9340385862b08d8308ba469267e5a00`). No data migration or queue clearing.


## Version-checked KPI queue recovery — 13 December 2026

Result: PR #400 is deployed on exact source `62d79b1dbf71b24827b3ee857168d41af0fdfc02`, READY deployment `dpl_6G4Czmftub3zkcqfhHto6NTNvpay`; Planner/tracking aliases match with no alias error. KPI record update/verification requests carrying their own expected version may pass an earlier failed request for the same record and endpoint. Unsent and in-flight predecessors remain ordered; unversioned and other-domain writes retain their existing dependency barrier. The worker and Inbox use the same dependency check. Retained queued actions receive the correction on reload without clearing the outbox.

A successful action after an earlier failure does not silently rebase subsequent verification onto a new version. Each such action must pass its originally reviewed version at the server. Existing atomic version, permission, archive and incomplete-request guards remain unchanged. Failed proposals and original request IDs remain intact; this release does not manufacture an approval or hide genuine failures.

Proof: full npm run check and final production build passed. Regressions cover fresh/current actions passing failures, stale version rejection, retained proposals, reload recovery, same-record in-flight ordering, unversioned barriers and no verification rebase across a conflict. Chrome synthetic HTTP testing reproduced an earlier failed edit, saved current verification on that record, then rejected stale verification. Read-only production service verification confirmed the affected follower record remains available with a version and was still unverified at the time of checking. QA submitted no production approval, retry, queue stop or business mutation; live worker execution was exercised synthetically so previously queued user decisions were not triggered merely by opening a QA workspace.

Blocker: the original development-task card remains unidentified, so Update visible progress was not written to an unrelated business task. A retained action whose reviewed version is stale will correctly fail and requires review of the current record; it will no longer wait indefinitely behind an earlier failed version-checked action.

Next: release complete. Refresh already-open pages to run the corrected worker. Rollback: `dpl_BDvQNHHgRftBhynjHZjhp6o1Smmy` (source `cefe9b085c5884af432ebee7e9d6f33890143e91`). No queue reset or data migration.


## Expandable popups and floating agent head — 13 December 2026

Result: PR #402 is deployed on exact source `0365ff73d286da7bd8f7ee9433dfc979192a56e2`, READY deployment `dpl_9Ahkx8FxPWAhjBY8835mng2KLwpv`. Planner and tracking aliases match with no alias error. Shared app dialogs, confirmation dialogs, sheets and the Inbox include expand/restore controls. Expansion resizes the existing popup with 16px desktop and 8px mobile margins; drafts and scroll containers remain mounted. Layered important geometry overrides legacy workspace size caps. AI chat uses an icon-only agent head, with pointer dragging, an interruptible edge snap, all four edges, stored browser position, safe-area/visual viewport bounds, reduced-motion support and Alt+arrow keyboard docking. Dragging the head neither opens chat nor dismisses an underlying dialog; tapping opens chat. Chat actions and record permissions are unchanged.

Proof: full npm run check, docking regressions and final production build passed. Chrome synthetic UI verification covered retained draft text through expand/restore, confirmations, sheets, dragging over an open popup, tap after drag, keyboard docking, reload position and responsive sizing. Final exact shared record frame measured 1480×829 in a 1512×861 viewport; mobile measured 374×828 in 390×844 with no horizontal overflow. Read-only production checks confirmed a visible 60×60 agent head without the old banner text, live Inbox expansion at x/y 16 with 1480×829 size, contained scrolling, restore, and no observed browser errors. No QA record save, approval, upload, message or queue action was submitted. Temporary viewport overrides were reset.

Blocker: the original development-task card remains unidentified, so Update visible progress was not written to an unrelated business task. Release proof is retained here and in the cutover record.

Next: release complete. Refresh already-open pages to load the controls. Position is a browser display preference only; no data migration is required. Rollback is `dpl_6G4Czmftub3zkcqfhHto6NTNvpay` (source `62d79b1dbf71b24827b3ee857168d41af0fdfc02`).

### Cloudflare project permissions

Production uses the Pages gateway and the OpenNext web Worker in cloudflare/wrangler.web.jsonc. Leave scheduler, DNS and gateway unchanged. Build with npm run build:cloudflare, upload a version with keep-vars, verify bindings and test at zero traffic before promotion. Verify the editor chunk on the custom hostname after propagation.

Direct project editors have durable membership metadata independent of temporary shares. Keep directProjects separate from standard project scope. Read-only project finance requires both matching project scope and explicit __projectFinanceRead metadata. Never replace this with department finance permissions. Check project-scoped-access, sharing, publishing and linked records before rollout. Restore previous grants before rolling back to a version without the policy.

Project ownership requires a server-managed __projectOwners entry intersected with selected projects and project edit rights. Direct restrictions take priority. Owner access covers project operations, project KPI management and that project's financial records, including approval controls. Company receipt allocation and site roles remain separately authorized. Removing project edit or scope through Roles removes the matching ownership metadata. Test with node tests/project-owner.mjs.

### Project Teams workspace

/project-management uses the existing StudioPage, header, views, filters, picker and RecordEditor. Keep changes in those shared components. The Project department parameter narrows authorized Studio data before dates, summaries and export. Marketing and exhibition categories stay separate. For legacy rows without a department, lib/projects/department.ts lists the matching categories. No records are migrated or deleted. Run npm run test:unified-project-ui and verify the workspace and picker after deployment.

### Marketing Website overview
Cloudflare Worker 482d2cd0-3db5-4680-8e00-f77c50b193a5 replaced b9250300-b52c-44e1-aff8-20bd4907b32f. Gateway unchanged. No schema migration. Website inventory uses saved published flags and revision zero indicates seed content. Request and proposal states join on booking IDs after permission checks. Run node tests/site-journey.cjs and npm run check. Production reload showed 32 published items. Use previous Worker version for rollback. Reconcile this local branch with GitHub before another release.

### Website sales handoff
Cloudflare Worker 35f29915-278a-48eb-9d67-8101cd5e7d48 replaced 482d2cd0-3db5-4680-8e00-f77c50b193a5. Keep website_order_links on rollback. Sales staff and heads inherit website booking access up to their pipeline access unless independently restricted. Sales Work Hub and Proposals share the request inbox. Sales Bookings includes website orders. Acceptance creates a pipeline record with a stable request ID. Winning, itinerary and finance actions retain their own approval and evidence requirements. Run node tests/site-journey.cjs and npm run test:sales-database. No live payments or customer mutations tested.

Cloudflare 1581558f-489b-48fa-859c-63de6517c36a adds the Sales website inbox alongside the existing calendar. Rollback is 35f29915-278a-48eb-9d67-8101cd5e7d48. The website journey test now follows one booking through Operations and Finance.

### Shared Studio for assigned projects

Release 6d421bd uses /studio/project with the existing Studio page, record dialogs and scoped editor API. Keep /project-editor as a bookmark redirect. Preserve server-side membership, field and version checks. Recheck unrelated-project denial, KPI and finance denial for restricted users, and normal staff Studio after changes.

### Studio schedules and owner controls

Cloudflare main 3f2504b. Site owners entering /studio/project go to full Studio. Project owners have a Project controls link alongside operational Studio. The signed-in project API still checks every grant. Planned time is per destination, separate from a publish job. An approved job takes precedence for calendar display. Studio derives distinct Bangkok dates before date filtering. Preserve the approval gate and private upload checks. Create & continue waits for the save receipt to obtain a permanent record ID. Workers reuse the original private image for previews. Test with tests/studio-plan.cjs and tests/studio-creative.cjs.

### 2026-12-18 Studio live verification
Cloudflare main 390352e, Worker e921a2d9-4848-4d15-b257-ad73a03a42c3 at 100%. Prior Worker 8e028525-47e2-4900-a64d-b13a3e4726fe had broken private reads. Pre-batch rollback b7930a40-c88e-4cea-9ead-24d4b28e94ef also rejects email defaults. No schema changes. Keep the Worker-specific Blob SDK fetch replacement ahead of server aliases. Full check:cloudflare passed. M302 — QA Studio FB IG 1812 — DO NOT PUBLISH verified two manual dates, selective overdue alerts and two private PNGs after reload. Cleared dates and verified zero publishing jobs. Keep unscheduled.

### Studio calendar times
Cloudflare main 7deee95, Worker 5ecbb5b2-82c3-405c-9284-602732733068 verified at 100%. Rollback e921a2d9-4848-4d15-b257-ad73a03a42c3. No data changes. Live Dec 13 finished card showed both saved times at 18:30 Bangkok. Pending automatic schedules turn orange within 24 hours.

### Studio save recovery
Cloudflare main 4a7b206 Worker 3c2a3780-b6bd-4971-aaea-c8abc744e880 at 100%, rollback 5ecbb5b2-82c3-405c-9284-602732733068. No migration. Keep for review preserves blocked proposals locally as retained stopped entries. Live title change and restoration confirmed in Save history. No publication.

Result — Studio auto-post readiness deployed on Cloudflare 805cd1b / 3085d0b1-a367-4a64-b54d-a15fc9e7c792 at 100%. Full checks passed. M231 — Who It’s For | Mae Sa Noi showed Needs Approval and Save + approve auto-post. No post approved or sent.
Blocker — Instagram shows Unavailable account. Original development card link unavailable.
Next — Verify connection before scheduling. Record visible progress once the original card is identified.
Rollback Worker 3c2a3780-b6bd-4971-aaea-c8abc744e880.

## Partner agreements and transfer reconciliation

Office /programs/partners?view=rates is owner-only. Standard preserves tour_programs net rates. Preferred shares overrides, Custom keys them by primary reseller email. An unset service/band uses the program net. Sales must confirm the guest-facing name in Resellers before booking. Office /partner-rates uses verified Google accounts. Team rights depend on active parent grants. Only give Presenter access to viewers who must never see costs. Organisation discounts affect the client total only. Quotes below net require Sales review.

Use the existing transfer flow. Confirm availability, record client collection and report the bank reference. Verify actual receipt and exact net independently before confirming. Only receipt verification creates a paid website order for the guest email. Partner tables are additive, created on first use. Before rollback to 411bb5ec-0b31-42e7-9d56-b88cd0fd5679 suspend new partner requests if nonstandard terms have been enabled, since the previous release only reads default rates. Test without external charges with PARTNER_BROWSER=1 node tests/site-journey.cjs.

## Program partner editor

Programs → Partners lists active resellers. A saved program_partner_net price takes precedence over the organisation plan for that service and group band. Clear the cell and save to restore inheritance. The partner promotion remains organisation-wide. Disabling sales on an unrestricted program creates an explicit channel list and retains current approved affiliates. New accounts then require selection. Reverting to 7bea8652-d024-4546-b7bb-2efc65d467a6 ignores the overrides, so reconcile any active exceptions before reverting. Run the SQLite journey and PARTNER_BROWSER checks.

### Reseller program editor

Reseller access → Manage loads group programs on demand. Saving a row uses the program Partners writer and existing channel_rules and program_partner_net records. Reload other open tabs after saving. No migration. Previous Worker 92304de3-05c0-404f-8c71-ea1ed4297f76. Regression coverage in tests/site-journey.cjs.

## Annual Marketing Direction · 28 December 2026

Source 8c7d07df, Worker 790e38e0-13bf-4860-82e0-23324857c0a1 verified at 100%. Previous b9f446f2-0a87-4027-beb1-fa0a41af700b. Same bindings and runtime. Strategy now scopes by period and renders visual description sections. See docs/MARKETING-DIRECTION.md. No migration.

### Annual Marketing Direction dashboards

Owner-only Dashboard uses year-specific, versioned snapshots. Import a matching annual JSON file or edit sections and images in place. Review source discrepancies before using targets. Changes to the original documents require a fresh import. Reload each year and verify figures and source imagery after saving. Roll back the web Worker to 4257beeb-41ac-4af7-8f3d-1154e98785b9 if needed. Leave dashboard revisions intact.

### Reusable annual reporting

Dashboard uses 13 standard topics. Edit annual figures in full units, leaving unavailable values blank. Compare years uses the selected baseline and keeps actuals separate from targets. Zero baselines have no relative change. Use individual media files for galleries. Retain historical snapshots. Prior Worker ddc94c58-c591-4cd3-a3f6-d2c598339eb8 lacks the new chart types so avoid saving newer records with the previous editor.

### Annual comparison editor

Choose a basis and baseline in Compare years. Each pair shares a scale. Save one cell at a time. Clearing removes the value and preserves zero as a valid entry. A revision check protects against concurrent changes and the editor reads back the saved year. Run node tests/marketing-annual-comparison.cjs to test isolation. Previous web version 53692a92-a080-4cb8-b4db-fbb8780dfe8b uses the same storage.

### Section editing

Open an item or section in the annual plan. Preview changes before saving the section. Single photos and groups share a gallery block. The editor preserves earlier media references on reorder. Do not use older editors to save gallery revisions. Prior Worker 4c2d8603-7aa9-46a4-a8b2-cf05042cd0de.

## Dates, Admin rights, kept reads and frames · 28 December 2026

- **Dates.** Every back-office date box is `components/ui/date-input.tsx` (`DateInput`, also behind `Input type="date"`). It shows and accepts DD/MM/YYYY on every device; the value handed to the code is still `yyyy-mm-dd`. `tests/date-text.mjs` fails if a screen goes back to a plain `<input type="date">`.
- **Admin.** `permissionsFor` gives an Admin edit on every page, whatever was stored on the account earlier. KPI and Creator partnerships keep their own lists, so `marketingCall` checks the site role and passes `siteAdmin`; the engine adds the person for that call only and never saves it. Accounts limited to chosen projects stay limited. Products & Pricing and the actions once reserved for the Owner followed later the same day: see the next section.
- **Kept reads.** `lib/shared-cache.mjs`: lifetimes differ by up to a fifth so copies never expire together, and simultaneous requests for one missing value share one read. The website content uses it (about a minute). Marketing tables are kept in memory against `datasets.updated_at`: each request asks for that time and reads the tables again only when it moved. A manual SQL change that does not move `updated_at` shows after at most about six minutes. There is no Redis. Never keep a person's rights, payments or seats this way.
- **Frames.** The rules at the end of `app/design-system.css` keep title, tabs and body on one margin, leave room for the focus outline, and centre empty lists (`list-empty`).
- No migration, setting or new service. Rollback is the previous web Worker version.

## Admin is the highest level · 28 December 2026

The user decided on 28 December 2026 that there is no level above Admin, and confirmed it for all six Admins of that day.

- **Rule.** Use `isAdmin(email)` from `lib/access.ts` for anything only the top level may do. Never compare an address with `OWNER_EMAIL` or a role with `'owner'` to give more than an Admin has. `tests/admin-highest.cjs` checks this with the real access code.
- **What Admins gained.** Products & Pricing with costs, margins, approvals and the sheet import; the annual plan with its access list; deciding on promotions; tour program partner rates; publishing public reviews; Meta settings and keys; links without a creator; AI Workforce decisions; and evaluating full sponsorships.
- **The main account.** `OWNER_EMAIL` is an Admin that nobody can remove, limit or change, so the company cannot lock itself out. Inside the code its role is still named `owner`; people see "Admin".
- **Who does not count.** An Admin limited to chosen projects, someone marked Inactive or Resigned, and an AI agent signed in for an Admin.
- **Still one account only.** Ideas that sit on no board (they are other people's private notes) and two migration checks. AI Workforce notices still go to the main account, so six people are not notified about the same work; an Admin can act on that work from the page.

### Auto-post with no production tasks

A verified empty task list permits auto-post approval and scheduling. Open production tasks, unavailable data and blocking approvals still stop posting. General readiness labels retain their old meaning. No migration. Previous Worker bc223df8-743e-404c-ab73-6dd7c37a8dc2. See tests/studio-publishing.cjs.

### Project auto-post permissions

See docs/PROJECT-FUNCTION-ACCESS.md. Verify project previews and compare ready job IDs, revisions and dates across release. Roll back by restoring only changed grants from access history with a revision check and returning to the previous web Worker version. Keep publishing history and jobs intact. No schema migration.

### Journal articles · bilingual editions
Website Articles reuses the original slug, revision and section editor. Optional thaiCopy holds the Thai title, summary and sections. Existing articles without it use their prior translation behavior. Deploy db/journal-photos.sql before referencing private journal images. The office photo route requires website view access unless the exact image is referenced in a published post. Keep unapproved drafts hidden. Verify image permissions before publishing. Test both languages with tests/site-journey.cjs.
