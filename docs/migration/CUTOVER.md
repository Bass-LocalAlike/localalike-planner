> **Current releases** start from GitHub `main` and run on [Cloudflare Workers](../CLOUDFLARE.md). This supersedes the Vercel and Cloudflare Artifacts steps below.

## Equal action buttons in the back office · 2 January 2027

PR #770, by the owner's order. Released as Worker version `1eb89ad2-c910-4cee-aa1f-ad8890d83ae4` from main `3df18e88fdc75addaaf4a6d11acfd4a3044286e8`. Rollback: `npx wrangler versions deploy "74c3b478-69af-4583-92d8-7214e5cdf209@100%" --config cloudflare/wrangler.web.jsonc` (PR #772). No gateway, database, secret or variable change.

- **Contents:** buttons in the same view share a size. Only `app/design-system.css` changed.
- **Checked before the merge:** related style tests, 100 back office pages with made-up data at two widths (no page errors, sideways scrolling, clipped or overlapping buttons), and the GitHub check.
- **Checked at 0%:** 23 public pages matched the version before, staff APIs refuse signed-out visitors, unsigned and forged Stripe webhooks are refused, and the back office serves the new stylesheet. A candidate takes a short while to reach every location: the first run was answered by the old version and was repeated.
- **Checked after 100%:** public pages and refusals as before, and a short live tail of 44 events showed no exceptions.
- **Not checked:** the live back office signed in.
- **Known:** on phones, `Record refunds from Stripe` on Invoices & payments sits close to the button's edges.

## Dead code removed · 2 January 2027

PR #772, by the owner's order. Released as Worker version `74c3b478-69af-4583-92d8-7214e5cdf209` from main `80937f69978568fc6c681e9578726bf9d42f304c`. Rollback: `npx wrangler versions deploy "2e7c54d9-b579-437a-b5d2-f7b6fd81b3ea@100%" --config cloudflare/wrangler.web.jsonc` (PR #771). No gateway, database, secret or variable change.

- **Contents:** 57 files nothing used and uncalled helpers removed, and one copy kept of helpers that were written twice. No behaviour change is intended.
- **Checked before the merge:** the full check on `2b948ed2`, 207 steps with the production build; `google-auth-server` and `workforce-server` failed beside the build and passed alone. 100 back office pages with made-up data matched the version before at two widths, and so did the payment page in 21 cases. The GitHub check passed.
- **Checked at 0%:** 23 public pages matched the version before apart from Cloudflare's own random values, staff APIs refuse signed-out visitors, and Stripe webhooks without a valid signature are refused.
- **Checked after 100%:** the same addresses answer as at 0%, the booking form opens on desktop and phone, and a short live tail of 38 events showed no exceptions.
- **Not checked:** the live back office signed in, a real payment, and real Meta calls.

## Back office tidy · 31 December 2026

PR #769, by the owner's order. Released as Worker version `15340ef1-eeee-47b5-b3ea-ff862ddc6681` from main `ae2230cd4c9573c91a633f645cd3c05dd1f5883d`. Rollback: `npx wrangler versions deploy "f5b815a8-c434-43e3-a11e-07a7153e5545@100%" --config cloudflare/wrangler.web.jsonc`. No gateway, database, secret or variable change.

- **Contents:** one button and tab shape, fewer frames and edge stripes, plainer wording, phone fixes, and separate colours for Won and Pipeline in Sales Performance.
- **Checked before the merge:** the full check on `c9e8f223` (`google-auth-server` and `workforce-server` failed beside the build and passed alone), related tests on the later phone styles, and the GitHub check.
- **Checked at 0% and after 100%:** 22 public, partner and back office addresses answered as before, staff APIs refuse signed-out visitors, and the back office serves the new styles. Binding names match the version before.
- **Not checked:** the live back office signed in.

## Small alignment fixes in the back office · 31 December 2026

PR #767, by the owner's order. Released as Worker version `f5b815a8-c434-43e3-a11e-07a7153e5545` from main `d6b76d85602b5b4be7f3b31f6aac48fcde5beec2`. Rollback: `npx wrangler versions deploy "0b5021b4-dd1a-4483-a357-e9a563e75755@100%" --config cloudflare/wrangler.web.jsonc`. No gateway, database, secret or variable change.

- **Contents:** count chips on tabs, the Website trips header row, clipped statuses, AI Office tools clear of the tabs, the shared button red on Direction and Surveys, and dates as DD/MM/YYYY.
- **Checked before the merge:** the full check on `0c491862`, 207 steps with the production build; `google-auth-server` and `workforce-server` failed beside the build and passed alone. The later colour-only commit `bd696e20` got its related tests, and the GitHub check passed on it.
- **Checked at 0% and after 100%:** 23 public pages matched the version before apart from Cloudflare's own random values, staff APIs answer 401 signed out, and the back office serves the new styles.
- **Not checked:** the live back office signed in. A short live tail returned nothing, and it was not confirmed that it had connected.

## Payment links by Sales · 31 December 2026

PR #765, by the owner's order. Released as Worker version `0b5021b4-dd1a-4483-a357-e9a563e75755` from main `e5532c939aad68ce0eff5ef4e484de1990bd4b20`. Rollback: `npx wrangler versions deploy "c2626485-45a3-48a3-b2cb-38972a0810ae@100%" --config cloudflare/wrangler.web.jsonc`. No secret or variable change; new D1 tables are made on first use (`staff_sales`, `staff_sale_trips`, `trip_questions`, `stripe_sales`, `stripe_sales_sync`, `stripe_sales_notes`).

- **Gateway:** deployment `1d90a175`, which also forwards `qt.localalike.com`. Previous `2bc253d0-aa40-4611-aff1-2f87784d3c58`.
- **Address:** `qt.localalike.com` was added on 31 December as a custom domain of the Pages project `localalike-planner-gateway`, with one new DNS record (CNAME `qt` to `localalike-planner-gateway.pages.dev`; there was none before). A link that does not exist answers 410, APIs answer 404 there, and other pages go to www. To undo, remove the custom domain and that record; payment links on it then stop opening.
- **Contents:** payment links for up to ten trips with discounts, seat warnings and the choice to leave website seats alone; questions per trip; the Stripe sales report. See "Payment links by Sales" in `docs/DEVELOPER-HANDOFF.md`.
- **Journal fonts:** the version replaced was built from `ff57a5c2`, which is not on GitHub. Its `journal-fonts.css` was copied from the live site into this release. Its content security policy also allowed one more inline style (`sha256-VBX/czTMssaFIX/4/i5PhS+MagCNgGCzw/U+JbHPyBg=`); no page checked uses it, so it was left out.
- **Checked before the merge:** the full check, 207 steps with the production build; `google-auth-server` and `workforce-server` failed beside the build and passed alone. The GitHub check was still queued at release.
- **Checked at 0% and after 100%:** 23 public pages matched the version before apart from Cloudflare's own random values, new staff APIs answer 401 signed out, unsigned Stripe webhooks are refused, and every other address answers as before the gateway change. A live tail of about a minute showed no errors.
- **Not checked:** the live back office signed in, and a real Stripe payment through a Sales link.

## Work toolbar and phone rows · 29 December 2026

PR #682, by the owner's order. Released as Worker version `f3cbf508-56f9-4c43-9ef0-bd0131fdfd74` from main `e36555dc16cdaf942afb8368808483a36da9b0d0`; `ASSET_VERSION` 76, no database, secret or variable change. Rollback: `npx wrangler versions deploy "22c37cc3-dc6d-476a-a2b3-e78eae3c629e@100%" --config cloudflare/wrangler.web.jsonc`.

- **Contents:** back-office styling only: the My Tasks and Studio toolbar no longer overlaps in narrower windows, and Budgets, Marketing Tracks and the website editor fill their rows on phones.
- **Checked before the merge**, on the current main with made-up data: My Tasks at seven widths from 375 to 1440px, with the side panel open at five of them and closed at five; Budgets and Marketing Tracks at 375px.
- **Checked at 0% and after 100%:** the office stylesheets hold the new toolbar rule (the previous version did not), and the website, partner site and signed-out office answer as before. A 60-second live tail showed no exceptions.
- **Not checked:** the live back office signed in, and the website editor on a phone after merging the current main.
## Join tour sign-in and fairer request limits · 29 December 2026

PR #749, by the owner's order. Released as Worker version `22c37cc3-dc6d-476a-a2b3-e78eae3c629e` from main `c9ad23b93651702ac101fba042021ed5a3f81ffd`; `ASSET_VERSION` 76, no database, secret or variable change. Rollback: `npx wrangler versions deploy "1cac0ef9-a4cc-466a-b551-5f3a42ce4d8d@100%" --config cloudflare/wrangler.web.jsonc` (it holds the current signing key).

- **Contents:** "Show your interest" on a join tour needs a Google account; the hourly request limit counts the sender, not the typed email; wrong booking numbers count against the person trying.
- **Checked at 0% and after 100%:** a signed-out join request for a trip that does not exist goes to Google (the previous version answered 400), adding a booking still asks for sign-in, and home, trips, a trip page, My trips, the privacy policy and signed-out office answer as before. After 100%, 8 answers in a row came from the new version, and a 70-second live tail showed no exceptions.
- **Not checked:** a join request finished with a real Google account. No live trip had a minimum above one when this was checked before the release.
- **Known:** a signed-in account can still enter a large group size, which counts towards the minimum.
## Audit log · 29 December 2026

PR #748, released by the owner's order as Worker version `2b0dfffa-ee72-4a5b-8f40-24c7351589f0` from main `ee7d9eb2499b44e4a9e6da3273790d14f6fa1dcf`. Rollback: `npx wrangler versions deploy "a0fb4b10-9950-495a-afa6-c06807d7eb24@100%" --config cloudflare/wrangler.web.jsonc`. It changes the Worker entry to `cloudflare/web-worker.ts`.

- **Checked at 0% and after 100%:** the smoke script of the previous release passed. At 0%, `/api/audit-log` refused signed-out calls and a forged session cookie with 401 and a write with 405. After 100%, 15 answers in a row came from the new version, and a 55-second live tail showed no exceptions and no `audit-log-failed`.
- **Not checked:** the page opened by a signed-in Admin, and a row written by a real change. The table `audit_log` is made by the first one.
- **Open:** how long rows are kept is the owner's decision; nothing deletes them today.

## Access rules, My trips countdown and Thai line breaks · 29 December 2026

PRs #739 to #747, by the owner's standing order to release once the fixes were done and checked. Released as Worker version `a0fb4b10-9950-495a-afa6-c06807d7eb24` from main `1a72fb492f5699c56991b73c8a2727b5eb930fe1`; `ASSET_VERSION` 76. Rollback: `npx wrangler versions deploy "b234c33a-62f8-4aea-a1c6-52eb13c3c677@100%" --config cloudflare/wrangler.web.jsonc`.

- **Contents:** access rules decided after the API review (#745, see its description), time left to pay and a steady photo on My trips (#746), Thai lines broken only between words (#747), and the earlier API fixes (#739 to #744).
- **Checked at 0%** with the version header: 16 website pages in Thai and English, 3 trip pages, `site.css` and `site.js`; 9 staff APIs refuse signed-out calls and forged identity headers with 401; 3 scheduler routes refuse unsigned calls; a malformed external token gets 400. The same script passed after 100%, and 15 answers in a row came from the new version. An 85-second live tail showed no exceptions.
- **Not checked:** the changed back-office screens signed in, and Safari or Firefox for the Thai line breaks.
- **Not done:** `workers_dev: false` is in the config only (rollback value `true`); it takes effect with `wrangler triggers deploy`. `PLANNER_SCHEDULER_NONCE=required` is not set, so scheduler calls without a nonce are still accepted.

**Scheduler Worker missing (working again since 29 December 2026, 11:16 Bangkok).** After this release `localalike-planner` was found not to exist on the account (Cloudflare error 10007). Its last hourly receipt in `portable_scheduler_receipts` is 28 December 2026, 12:01 UTC, before this release. Who removed it is not known. Until it is back, unpaid bookings are not cancelled after 10 minutes, scheduled Facebook and Instagram posts are not sent, and the hourly Meta refresh does not run.

By the owner's order the Worker was deployed again on 29 December 2026 as version `61384c6a-53ea-4139-bd94-ba8a18e0c5eb`. The owner then stored a new `PLANNER_PUBLISH_SIGNING_KEY` in both Workers, which made scheduler version `0247a701-7a55-45d0-b876-179268c71546` and web version `1cac0ef9-a4cc-466a-b551-5f3a42ce4d8d` (the audit log release with the new key, now the live one). Older web versions hold the old key: after a rollback to one of them, store a new key in both Workers again. Checked live: `payment-expiry` and `studio-publish` answer 200, and the two posts due at 10:00 were published at 11:19 (Facebook) and 11:20 (Instagram). The hourly refresh had not come round yet. `studio-publish` logs "This socket has been closed" as an unhandled rejection while it still succeeds; the cause is not known.

## Powered by Stripe badge in the website footer · 29 December 2026

PR #738, by the owner's order: Stripe's own white "Powered by Stripe" badge on the last line of the public website footer, linking to stripe.com. The picture is `public/site-assets/powered-by-stripe-white.svg`, served from our own address; `ASSET_VERSION` 72. Released as Worker version `b234c33a-62f8-4aea-a1c6-52eb13c3c677` from main `d8e5de224ce0806cd5b00fcb5d441fdf31c3d421`; rollback `d4c111de-4e6c-4c88-bd6d-bf66551a0164`.

Checked at 0% with the version header (quoted `\"` from PowerShell): home, trips, contact, our story, My trips, developers and the Thai home page each answer 200 with one badge and `site.css?v=72`; office sign-in and the partner site answer 200. After 100%: the contact page shows the badge eight times in a row, the served `site.css` holds the new rule and the served picture is the file on main. Not looked at in a browser on the live site; the layout was looked at before the merge at 1366 and 375 wide.

## New Bologu verification code · 29 December 2026

PR #737 replaced the one line in `public/.well-known/bologu-verify.txt` with the new code Bologu issued. Released by the owner's order as Worker version `d4c111de-4e6c-4c88-bd6d-bf66551a0164` from main `ed98f46b717533bf4ea299c10107701bc10f940d`; rollback `136d9671-10b3-4459-abc9-fda45ab41cca`.

The 0% test of this release did not reach the new version: the version header was sent without its quotation marks, which PowerShell 5.1 drops unless they are written `\"`, so those answers came from the live version. The change is one static file, and it was checked after 100%: `https://www.localalike.com/.well-known/bologu-verify.txt` returns the new code eight times in a row, and `https://localalike.com/...` reaches it through the 301.

## Unused subdomains are redirected · 29 December 2026

By the owner's order, nine names that were being looked up but had no DNS record now answer and send visitors on. Cloudflare zone `localalike.com`, done in the dashboard on 28 December 2026 between 20:25 and 20:40 UTC, partly by the owner:

- **DNS:** one proxied `A` record each, content `192.0.2.1` (a placeholder, the same as the bare domain; no server is behind it), for `travel`, `thai-vibes`, `cherish-rep`, `engage`, `catalog`, `marketplace`, `admin`, `backoffice` and `mail`. Before: no record. Mail delivery is not touched: the `MX` record is unchanged.
- **Redirect rules**, after "localalike.com to www", each a host list with a fixed target, path and query dropped:
  - "Old subdomains to www": `travel`, `thai-vibes`, `cherish-rep`, `engage`, `catalog`, `marketplace` → `https://www.localalike.com/`, 301.
  - "admin and backoffice to office": `admin`, `backoffice` → `https://office.localalike.com/`, 301.
  - "mail": `mail` → `https://mail.zoho.com/`, 302.
- **To go back:** delete the three rules and the nine `A` records. Browsers that followed a 301 remember it.
- **Adding or removing a name:** a name needs both its `A` record and a place in a rule. With a record but no rule it shows Cloudflare error 522, as `backoffice` did for a few minutes while the rules were being edited.

Checked with `curl -I` over HTTP and HTTPS: all nine names answer with the target above; `localalike.com`, `www` and `office` answer as before. Left alone: the mail-only names (`default._bimi`, `_dmarc.www`, `selector2._domainkey.planner`), which are not websites.

## HSTS for the whole zone · 29 December 2026

Cloudflare, zone `localalike.com`, SSL/TLS → Edge Certificates → HTTP Strict Transport Security, switched on by the owner's order on 28 December 2026, 20:05 UTC: max-age 12 months, include subdomains on, preload off, No-Sniff on. The owner then changed it in the dashboard to max-age 6 months with preload on; on 29 December 2026 every host sends `max-age=15552000; includeSubDomains; preload`, and Cloudflare's value replaces the one the app sends. The preload list only takes a max-age of a year or more, so the domain is not on it and nobody has submitted it. Before: off (the app sent the header itself on `www`, `office`, `partners`, `planner` and `www2`; the bare domain and `go` sent none). To go back: Change HSTS Settings → switch it off; browsers that have seen the header keep HTTPS for up to a year, so every web subdomain must keep a valid certificate. No code or Worker change. SSL mode is Full (strict).

Checked with `curl -I`: `localalike.com`, `go`, `www`, `office`, `partners`, `planner` and `www2` each send one `Strict-Transport-Security: max-age=31536000; includeSubDomains` and one `nosniff`; `localalike.com` answers 301 to `https://www.localalike.com/` with the path and query kept. `pay` is Stripe's and sends its own. Web subdomains in DNS that day: `www`, `www2`, `office`, `partners`, `planner`, `go`, `pay`. Do not switch on preload without the owner's word: leaving the preload list takes months.

## Partner site words, trip page lines and faster content updates · 28 December 2026

Released 28 December 2026, 15:18 UTC (#729, #732, #733), source `f6d20d21`, version `136d9671-10b3-4459-abc9-fda45ab41cca` at 100%; previous `12adca20-1db9-4bf3-ab3c-d049f956555d` (#730). No change to secrets or variables; #729 creates a `cache_versions` table on first use. Checked at 0% and again live, signed out: 60 page loads on www at 1366 and 390 px, the partner site in Thai and English, and that the served stylesheets are the new ones. Not checked with a signed-in account: the partner account page, and how fast a saved change reaches the website.

For about 15 seconds after each change of version, some answers still come from the previous one. Wait until the new version answers every time before judging a check.

## Partner site, second pass · 28 December 2026

Released 28 December 2026, 13:50 UTC (#726), source `2c3e17c0`, Worker `localalike-planner-web` version `3c11b893-8f52-4c6a-b46c-9276c0b5e543` at 100%; previous `73db5f9c-7a40-474b-8e16-a7758503931f` (#727). Roll back with `npx wrangler versions deploy "73db5f9c-7a40-474b-8e16-a7758503931f@100%" --config cloudflare/wrangler.web.jsonc`; tokens limited to addresses would then work from anywhere again. New column `partner_api_tokens.allow`, added on first use; no secret, variable, DNS or gateway change. Checked at 0% and again live, read-only and signed out: 20 addresses on partners, www, office and planner compared with the version before, 20 checks of the partner pages in Thai and English (new markup, one heading, nothing inline, script policy, API refuses without a token, selling page closed to a signed-out visitor, language switch refuses an outside address), and the home page, guide and sign-in page viewed at 1366 and 390 px. Not checked: anything signed in (account, tokens, history, address limits, selling by link), since that needs a real account, token or booking. Seen and left alone: Cloudflare's analytics script is refused by the partner pages' script policy, as before this release.

## Program prices and costs in one popup · 28 December 2026

PR #730, source `0de2d0a0`, Worker `localalike-planner-web` version `12adca20-1db9-4bf3-ab3c-d049f956555d` at 100%, checked at 0% first; previous `3c11b893-8f52-4c6a-b46c-9276c0b5e543` (#726). Bindings and runtime unchanged, no database change. Read-only checks when signed out: website pages answer 200, the pricing API refuses the visitor, no costing link or net price in public pages. Not checked with a signed-in account; no real program was saved.

`ASSET_VERSION` went from 69 to 71 in the release after this one (#732, #733): `site.css?v=69` was opened during the check before the release, so Cloudflare kept the old stylesheet under that address. Never open an asset address with the new number before the version is at 100%.
## Developers page, question boxes and plain pages · 28 December 2026

Released 28 December 2026, 12:19 UTC (#727), version `73db5f9c-7a40-474b-8e16-a7758503931f`; previous `de872443-0dda-4cf2-890e-b1a205a9fa7d`. No change to storage, secrets or variables. Checked at 0% and again live: 60 page loads at 1366 and 390 px. Not checked with a signed-in account.

## Nameservers are at Cloudflare · 28 December 2026

- **Nameservers (owner):** `amber.ns.cloudflare.com` and `dax.ns.cloudflare.com` at the registry (`connect1.squarespacedns.com` and `connect2.squarespacedns.com` before). DNSSEC is on with Cloudflare's key (tag 2371), so a move back must first remove that DS record at the registrar.
- **Bare domain:** the zone held no address for `localalike.com` after the move, so new visitors could not open it. Added a proxied A record `192.0.2.1`, a placeholder that is never reached: the redirect rule "localalike.com to www" answers first, with a 301 to the same path and query on www. To undo, delete that record; the Squarespace addresses were 198.49.23.144, 198.49.23.145, 198.185.159.144 and 198.185.159.145.
- **Security and cache settings (28 December, values before in brackets):** custom rule "Block scanners looking for secrets, WordPress and PHP files" on every host except `go.localalike.com` (no rule), Smart Tiered Cache on (off), Browser Cache TTL "Respect Existing Headers" (4 hours). A real page must not have `/wp-` in its path or end in `.php` or `.sql`: the rule answers 403.
- **Left as they were:** SSL mode Full, chosen by Cloudflare; Always Use HTTPS; minimum TLS 1.2; TLS 1.3; the flood rule; the managed WAF rules; Browser integrity check; AI and search crawlers allowed; email hiding on. Bot fight mode stays off: on the free plan it cannot skip Stripe's webhook or the partner API. Pages stay uncached at the edge because the app sends `no-store`. Always Online and Crawler Hints need the owner to accept extra terms.
- **Checked:** www, www2, office, planner, go, pay and partners answer over HTTPS. MX, SPF, DMARC and the Zoho records are the same at Google's resolver as in the zone. MX still goes to Google. Not tried: sending mail, or signing in with a real account.

## Partner API, phase 1 · 28 December 2026

PR #723, source `fbf05ca8`, Worker `localalike-planner-web` version `de872443-0dda-4cf2-890e-b1a205a9fa7d` at 100% since 11:01 UTC, checked at 0% first. Previous Worker `d3130223-9a83-4570-b35a-3fc8b24b72e9` (#722). Then the gateway, which now also forwards `partners.localalike.com`: deployment `2bc253d0-aa40-4611-aff1-2f87784d3c58`, previous `acc11425-3047-4810-a18e-f6b3872cad18`. No DNS, secret or scheduler change.

Read-only live checks passed: partner home, guide, sign-in and terms in Thai and English at 1366 and 390 px, the OpenAPI file, a missing or wrong token refused, Planner pages and private APIs not served there, the API and partner pages not served on www or office, and 54 page views of the website. Not checked live: Google sign-in on the partner site, a partner's account or token, a booking or a payment. No trip is switched on, so nothing can be booked yet.

To roll back, first switch every trip off and check departures with contract bookings, because the older code does not know the `contract` payment state. Then restore the previous Worker, and the previous gateway to close the address.

## Admin is the highest level · 28 December 2026

PR #722, source `b272c7c1`, Worker `localalike-planner-web` version `d3130223-9a83-4570-b35a-3fc8b24b72e9` at 100%, previous `bf584cdc-3cf2-4abf-b83c-0d40b8b9f07b` (#720). The user approved this for the six Admins of that day. Every full Admin now has what only the main account had, pricing and the annual plan included; see DEVELOPER-HANDOFF. Bindings and runtime unchanged. Live checks when signed out: the pricing page opens without any prices or costs in it, private APIs refuse the visitor, and the public website answers 200. Later the same day a real Admin account opened every tab of Products & Pricing and every section of both annual plans without errors, and all rows still matched the load. Other roles were tested with test accounts only. No data, DNS or secret change. To undo it, return to the previous version.

## Website styles, pictures, fonts and HSTS · 28 December 2026

PR #720, source `79206f26`, Worker `localalike-planner-web` version `bf584cdc-3cf2-4abf-b83c-0d40b8b9f07b` at 100% since 10:10 UTC, checked at 0% first. Previous Worker `95aa9be3-1194-411a-bc41-15aabab0a9b2`. Read-only live checks passed: security headers on 14 addresses, 54 page views at 1366 and 390 px with no policy violation, broken picture or missing font, private APIs refused when signed out, the old address and go.localalike.com still forwarding. Signed-in member pages and an open payment link were not opened live. No DNS, gateway, secret, schema or data change.

## Annual plan and pricing data loaded · 28 December 2026

Data only, no release. At the user's request both loads were written straight to D1 `localalike-planner-db` with `wrangler d1 execute --file`, one all-or-nothing file each, made by running the app's own move and import on a restored copy. Each file was proven on a second clean copy first, refuses to run twice, and was read back row by row: all identical. New rows only, in `mdw_*` and the new `pp_*` tables; the earlier dashboards and pictures are unchanged. Restore points just before: `00000425-00000eff-0000514f-25d2ba48805919fd1f6c4d1b12cd13f7` (annual plan) and `00000425-00000f05-0000514f-b479631d3893b2de0b6ed18ae339b9d6` (pricing). A restore returns the whole database, so later work would be lost: ask first.

## Annual plan and Products & Pricing · 28 December 2026

PRs #714 and #716, source `af48ebca`, Worker version `f9a4171a-cbb7-4ccc-8050-4f4cb4ec85d0`, previous `b1cd485d-2125-45d3-8a65-d28b3f8a66fe`. Then PR #715, source `8f0bcc92`, version `79e8f2c8-89af-4e5f-8442-e65c2fad7c3a`, previous `f9a4171a`. Bindings and runtime unchanged both times. Pages answered 200, private APIs refused signed-out visitors, the public website was unaffected. Tables are additive and created on first use. No DNS or secret change.

## Home motion, script rules, dates, Admin rights and kept reads · 28 December 2026

PRs #717 and #718, source `2bd39161`, Worker `localalike-planner-web` version `95aa9be3-1194-411a-bc41-15aabab0a9b2` at 100% since about 09:20 UTC, checked at 0% first. Previous Worker `79e8f2c8-89af-4e5f-8442-e65c2fad7c3a`. Read-only live checks passed: pages, script policy, private APIs refused when signed out, the home rows moving in opposite directions at 1366 and 390 px. Signed-in back-office screens were checked with synthetic data only. No DNS, gateway, secret, schema or data change.

## Next 16.5.3 · 27 December 2026

PR #677, source `8ddc10b3`, Worker `localalike-planner-web` version `d0381281-490d-454e-9d1f-7454244f2f5a` at 100% since 14:12 UTC. Previous Worker `82aa7667-3d92-4289-92d8-b8b46b7f2cab`. 71 read-only live checks passed. For a few seconds after the switch some script files answered 404 while the version spread; eight later rounds had none. My Tasks, Studio, Website and Sales performance opened with live data in a signed-in browser. No payment was made.

## Security review fixes · 27 December 2026

PR #674, source `98ff9800`, Worker `localalike-planner-web` version `86fc76b6-a246-4e10-9e52-39d705c117d4` at 100% since 13:36 UTC. Previous Worker `346fe5cb-3e1a-40fe-93ae-f93474dc9e3a`; rolling back needs no data change (the new table `website_pay_devices` is ignored). 36 read-only live checks passed: website pages, trips, price previews, sign-in, and private API refusals. No payment was made on the live site. Version `82aa7667-3d92-4289-92d8-b8b46b7f2cab` (PR #673) replaced it at 13:39 UTC and keeps these fixes; roll that one back to `86fc76b6`, because `346fe5cb` does not have them.

## Join tour availability

Trip booking panels omit draft departures and offer enquiries when no date is bookable. Seat limits, activation and checkout validation are unchanged. Previous Worker 0d9f598f-1c03-4c1e-8e01-fa5af53d2f7d.


## Desktop gallery

Desktop reduced motion keeps the curved gallery still. Only a loaded hero video gets playback controls. On phones the partner and award rows move while visible unless reduced motion is on. Run tests/website-devices.ts with tsx for seeded WebKit and Chromium checks. Previous Worker 76b4dd3f-3487-486f-9033-9a5e82390d03. The 2028 welcome closes automatically or on Skip. Phone footer controls use explicit borders and spacing.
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
- **Old addresses:** `lib/website/old-addresses.ts` holds the 301s from [redirects-301.csv](redirects-301.csv). A real page or a renamed item at the same address wins.
- **After release:** submit https://www.localalike.com/sitemap.xml in Google Search Console.
- Live in Worker 76b4dd3f-3487-486f-9033-9a5e82390d03; 100 live checks passed on 27 December. Previous Worker 782a89b7-491a-4e9b-8866-39529c985ffa. Rolling back makes www2 the main address again and marks www noindex.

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


## Releases · 26 December 2026

The same procedure as below: candidate staged at 0%, compared with live, then promoted. No DNS, binding, secret or access change.

| PR | Change | Version | Previous (rollback) |
|---|---|---|---|
| #577 | Shared CRM foundation: Sales › Customers & Contacts, `/api/crm`, D1 `crm_*` tables created on first use (main `b92ee5d`). Comparison: only `/api/crm` changed (404 → 403 when signed out); homepage HTML identical. Live 04:41 Bangkok | `3ef18aed-c6ce-4b3f-8bc6-5659978cb7c6` | `13044cef-a537-49a7-9e4c-ec5088dd6509` |
| #578 | "Trip type not confirmed" flag on the Sales and Ops boards; `docs/integration/` (main `b2510bd`). Comparison: no differences; homepage HTML identical. Live 04:52 Bangkok | `fcf0119d-f854-4463-9ac5-831304a65509` | `3ef18aed-c6ce-4b3f-8bc6-5659978cb7c6` |
| #581 | Booking attribution: utm labels of the page a booking or request is sent from, stored in a new `attribution` column on `website_orders` and `website_requests` (added on first use, M-2026-12-26-04; main `55e29de`). Comparison: 25 endpoints same status; normalized HTML identical, including a trip page opened with utm labels (no cookie set). Live 12:57 Bangkok. Both columns confirmed in production at 13:20; the 15 earlier bookings read `""` (Not measured) | `501de6e9-759b-49fd-930a-c6ecfa41c512` | `fcf0119d-f854-4463-9ac5-831304a65509` |
| #582 | Program performance panel (Sales, Marketing, Operations, Finance; money only with Finance access), CRM Performance tab, payment reviews no longer counted as paid in CRM, opt-in trip page visit statistics (`/api/site/program-visit`, D1 `performance_program_day` created on first opt-in), stylesheet version 49 (main `d15f86d`). Comparison: new endpoints only on the candidate (`/api/performance` 401 signed out; visit counter 403 for another site or `Sec-GPC`, 400 without opt-in; no real visit sent); homepage, trips, My trips HTML identical apart from the stylesheet version; trip pages differ only by the opt-in line. Live 13:14 Bangkok | `5228c30e-2a18-4aed-b85e-f0b7b9262c29` | `501de6e9-759b-49fd-930a-c6ecfa41c512` |
| #585 | Program performance panel on the real Sales performance screen (`app/sales-master/performance.tsx`; #582 had put it on an unused file, now removed). Regression test `tests/performance-panel-routes.mjs` (main `c020bb1`). Comparison: 30 endpoints same status; normalized HTML identical. Live 13:32 Bangkok | `9d36d595-cf2e-4e97-9ba7-7fea5470f237` | `5228c30e-2a18-4aed-b85e-f0b7b9262c29` |
| #586 | Join-tour seat holds made safe: with live seats on and a maximum, the booking insert checks seats in the same statement, so two customers cannot both take the last seat; paying for a join request is checked too. No schema change (main `7e6da83`). Comparison: 30 endpoints same status; normalized HTML identical. Live 13:37 Bangkok | `32c27884-c63e-4488-9ff0-0dec155b444c` | `9d36d595-cf2e-4e97-9ba7-7fea5470f237` |
| #587 | Performance › Departure finance: each trip Project next to its paid bookings, allocated revenue, unallocated bookings and the Project's own cost and profit; read-only, Finance invoices + expenses + budgets only. No schema change (main `d24fd1c`). Comparison: 30 endpoints same status; normalized HTML identical. Live 13:47 Bangkok | `66513407-df15-4c36-a0d5-f2d053f8a4e1` | `32c27884-c63e-4488-9ff0-0dec155b444c` |
| #589 | Program performance (with Departure finance for Finance) on Operations › Bookings & Departures: the shared company module `bookings` in `CompanyWorkspace`; no permission change (main `0ac7bcc`). Comparison: 30 endpoints same status; normalized HTML identical. Live 14:02 Bangkok | `fd69e479-1941-4efa-be71-c24b1f29c014` | `66513407-df15-4c36-a0d5-f2d053f8a4e1` |
| #591 | Shared entries: trip type review (Apply) above the Trips list in Website for `workspace.projects` edit; Program performance scoped to each program on /programs; read-only Sales trip link on Standard/Private Projects in Studio (main `eaced22`). Comparison: 30 endpoints same status; normalized public HTML identical, sign-in differs only in webpack chunk ids. Live 14:39 Bangkok | `e23eec9a-d947-40e1-b436-408bb2b21cf2` | `fd69e479-1941-4efa-be71-c24b1f29c014` |
| #592 + #593 | Approved money rules (Bass, 26 Dec): refunds recorded from Stripe against the original booking (idempotent by refund id, no refund initiated); CRM repeat customers and lifetime value as net payments per currency; paid add-ons beside departure totals; break-even only from Finance's confirmed fixed/per-person marks and price. #592's build failed in `check:cloudflare` (`payment-modes.cjs` lacked a `server-only` stub); #593 added it, and nothing was released in between (main `16bd088`). Comparison: 30 endpoints same status; normalized public HTML identical; new POST routes 401/400 signed out. Live 15:00 Bangkok | `13419189-f466-45f9-a5db-63db05794ad0` | `e23eec9a-d947-40e1-b436-408bb2b21cf2` |
| #594 | Explicit program-to-website-trip link (`program_trip_links`): /programs shows Not linked until someone with `operations.bookings` or `sales.pipeline` edit links a trip. Each trip belongs to one program, and the program's Performance covers its key plus linked trips (main `9489397`). Comparison: 30 endpoints same status; normalized public HTML identical. No link exists in production yet. Live 15:14 Bangkok | `ffd9f339-044b-400b-9275-b7a8fc009687` | `13419189-f466-45f9-a5db-63db05794ad0` |
| #598 | Departure safeguards and draft programs (Bass A–H): departures start as drafts (future) or history (past), never active; Make active needs a future date, open deadline and both seat numbers; go needs active; history never changes; missing minimum shown as missing. Departures refused for trips not confirmed Join and dates that are not a dated option; Add date checks Studio for an existing Join Tour Project first. Draft programs from a website trip with rates held, never listed, quoted or published without rates (main `2d98917`). Bindings and runtime identical to the previous version (27 entries). Public site 200 on 6 pages; 30 group tours still listed. No data written by the release; all configuration left to Codex. Live 17:16 Bangkok | `01d6ea1a-d536-41ce-80ea-213b412925e6` | `b0247b26-7fcb-42a1-84d5-d126eca5b431` |
| #600 | Cancelling content or a project cancels its open linked tasks (ordinary, approval, AI) in the same transaction as the status change, for every caller. A cancelled project includes content under it. Finished, superseded and unrelated tasks are kept. Approval steps and queued posts are settled after the save, and anything unfinished is reported. Complete/Cancel remaining tasks waits for the server before refreshing. New owner-only Cancelled work check (/studio/cancelled): dry run, named-item stale check, exact-set repair (main `711f5a2`). Bindings and runtime identical to the previous version (27 entries). Signed out: new API GET/POST 401, page 200, /api/studio 401, public site 200. No data written by the release; live repairs left to Codex. Live 19:14 Bangkok | `409987e3-0532-49f0-95e4-371b3311078e` | `01d6ea1a-d536-41ce-80ea-213b412925e6` |
| #596 | Option dates use the start day everywhere: one reader (`lib/website/option-dates.ts`) for checkout and the migration review, so "9-11 January 2027" is 9 January in both; invalid dates give nothing. "Bring existing trips onto Projects" has a tick box per trip, and Apply saves only ticked trips (an empty selection is refused), so Doi Tung can stay unclassified (main `b6f7a2d`). Comparison: 30 endpoints same status; normalized public HTML identical on 9 pages. No data written by the release. Live 16:07 Bangkok | `b0247b26-7fcb-42a1-84d5-d126eca5b431` | `ffd9f339-044b-400b-9275-b7a8fc009687` |
| #670 | Website cookie card narrowed from 540px to 360px (smaller padding and text, button at the bottom right) so it no longer spans two-thirds of a window about 820px wide; phone layout (760px and below) unchanged; stylesheet version 57 (main `2f46b8f`). Released on top of the live `0a7e598d` (main `50b4b9d`), with only this commit between them. Bindings and runtime identical (26 entries). Live check: `site.css?v=57`, card 360px at 822px, 351px on a 375px phone. Live 19:24 Bangkok, 27 Dec | `0d9f598f-1c03-4c1e-8e01-fa5af53d2f7d` | `0a7e598d-7f8d-48b9-b535-09b709b7e096` |
| #673 | Trip page with no dates to book ("No dates available to book") links to a new "Open to book now" section: up to four other trips bookable or requestable today, same region first. Trips with live seats on and no open departure (`closedLiveSeatTrips`) are never suggested; the list is read only when the page has nothing open, and a read problem suggests nothing (usual same-area section). Stylesheet version 58 (main `0e644a5`). Released on top of the live `86fc76b6` (#674, main `98ff9800`), with only this commit between them. Bindings and runtime identical (26 entries). Live check: `site.css?v=58`; CP12 shows the box, the link and 4 open trips (Doi Tung, Mae Sa Noi, two Chiang Rai private tours); Mae Sa Noi, CP9 and Doi Tung have open dates and show the booking form unchanged. No data written. Live 20:39 Bangkok, 27 Dec | `82aa7667-3d92-4289-92d8-b8b46b7f2cab` | `86fc76b6-a246-4e10-9e52-39d705c117d4` |
| #679 | Website cookie notice made a full-width two-line bar (heading, then sentence and policy link; button on the right): 72px tall on desktop, 84px on a phone (was 103px); the chat button moves above it at every width. Replaces the 360px card of #670, which wrapped to three lines over the homepage hero. Stylesheet version 59 (main `5aee707`). Released on top of the live `d0381281` (#677, main `8ddc10b`); only docs and this commit between them. Bindings and runtime identical (26 entries). Live check after edge propagation (about a minute): `site.css?v=59`, bar 795x72 at 850px with search dock and chat above it. Live 21:38 Bangkok, 27 Dec | `e9b9412b-1906-4709-85b4-3f0d9d6229e8` | `d0381281-490d-454e-9d1f-7454244f2f5a` |
| #681 | Website security (ImmuniWeb findings): website hosts and the My trips / payment-link pages now send an enforced `Content-Security-Policy` (Google Fonts, https media, `upgrade-insecure-requests` added; the back office keeps report-only); `la_site_lang` gets `Secure` on https (`language.js?v=8`); the proxy answers 403 to addresses carrying obvious attacks (script tags, `javascript:`, onerror/onload, `../`, `/etc/passwd`, UNION SELECT, `' or '1'='1`), an interim measure until the zone WAF can be switched on (nameservers still NS1, www is a CNAME to `localalike-planner-gateway.pages.dev`). Main `0a2a078`, on top of the live `e9b9412b` with only docs between. Bindings and runtime identical. Live check: home, trips, a trip page, My trips, cookie policy 200 with the enforced CSP; fonts loaded, 0 broken images out of 173 on the homepage; attack addresses 403; office sign-in still report-only. Live 22:05 Bangkok, 27 Dec | `0cd3276a-fbd4-4721-82cd-786bff0e1519` | `e9b9412b-1906-4709-85b4-3f0d9d6229e8` |
| #685 | Hotfix to #681: checkout, repay and payment-link forms post to us and 303 to Stripe Checkout on our own domain `pay.localalike.com` (CNAME `hosted-checkout.stripecdn.com`); with the CSP enforced, `form-action` listed only `checkout.stripe.com`, so the browser could block the move to payment between the #681 release and this one. Both policies now list `pay.localalike.com`; tests/address-block.mjs pins it. Main `6184b3b`. Bindings and runtime identical. Live header checked. 27 Dec | `752103a9-21a0-4012-aa80-7df1e8fb2ac2` | `0cd3276a-fbd4-4721-82cd-786bff0e1519` |
| #684 | `/.well-known/security.txt` (contact pai@localalike.com, chosen by Bass; **expires 2027-12-27, renew before**); Twitter cards plus `og:site_name`/`og:url` on every website page, and `og:image`/`twitter:image` made full addresses (they were relative); HSTS `includeSubDomains`; website-only `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-site`, `Cross-Origin-Embedder-Policy: credentialless` (back office unchanged). Main `9ddc55b`. Bindings and runtime identical. Live check: headers present, security.txt 200, homepage crossOriginIsolated with fonts loaded and 0 broken of 173 images, map renders. 27 Dec | `88f56b13-a6e0-4e3f-ae6d-0976223cdc38` | `752103a9-21a0-4012-aa80-7df1e8fb2ac2` |
| #686 | Search Console duplicates (another session's change, released on Bass's go-ahead): filter and search links on Trips and Map carry `rel="nofollow"`, activity search keeps its chip across languages, trips are listed for search engines only in the languages their programme is written in, attraction filter links lose the doubled `&amp;amp;`, six old 404 addresses redirect. Main `4556d97`, on top of the live `88f56b13` with only docs between. Bindings and runtime identical. Live check: Trips, a trip page and Map 200, 29 nofollow links on Trips, no `&amp;amp;`, CSP and COOP still present. 27 Dec | `b59274a7-2305-4490-9e5c-ee7d7ec5de53` | `88f56b13-a6e0-4e3f-ae6d-0976223cdc38` |
| #690 | Remaining ImmuniWeb findings: website CSP gains `report-uri /api/site/csp-report` + `report-to csp` with `Reporting-Endpoints` and `Report-To` headers (the endpoint logs one line per report, no query strings, stores nothing); a `Content-Security-Policy-Report-Only` copy without inline scripts is watched; enforced `media-src 'self' blob:` and `connect-src` narrowed to self plus the two picture hosts; `la_site_lang` now set by the server (`/api/site/lang`) as HttpOnly, Secure, SameSite=Lax, and `language.js?v=9` no longer uses `document.cookie`. Released on Bass's go-ahead on top of the live `e6f02463` (#689, another session's release of main `ff8080d`). Main `f43ead1`. Bindings and runtime identical. Live check: headers present, report and language endpoints 204, cookie not visible to page scripts, a chosen language persists on pages without `?lang=`, no blocked loads; one console error from `upgrade-insecure-requests` in the report-only copy, fixed in #692. 27 Dec | `a2e43dd4-6e4c-4f72-82b3-1a1ddc8087cb` | `e6f02463-820e-429b-a5d6-92007f97dd88` |
| #692 | Follow-up to #690: `upgrade-insecure-requests` removed from the website's report-only policy (browsers ignored it there with a console error on every page); the enforced policy keeps it. Released on Bass's go-ahead on top of the live `a2e43dd4` with only docs between. Main `1cda705`. Bindings and runtime identical. Live check: no CSP console messages on Trips, enforced policy unchanged, 0 broken images. 28 Dec | `34ed3772-2665-47be-b391-7d512e279a68` | `a2e43dd4-6e4c-4f72-82b3-1a1ddc8087cb` |
| #696 | Trip-page bookings must be paid within 10 minutes: the scheduler Worker `localalike-planner` (cron `* * * * *`) POSTs a signed `/api/internal/payment-expiry` (own HMAC key derived from `PLANNER_PUBLISH_SIGNING_KEY`); bookings unpaid 10 min to 2 h after creation have their Stripe page closed, then are cancelled (`handled_by` "System: not paid within 10 minutes", coupon/points released). Paid at the last moment is left for the webhook; Stripe unanswered is retried. Pay again is refused after 10 minutes; Stripe pay page states the rule. Staff payment links and team-confirmed requests are not timed. Homepage: in reduced-motion (still-ring) mode the hero arc turns slowly, pausing on hover, focus and off screen; asset version 61. Main `03a5fc1`. Web: shipped inside another session's release `ef2c206e` (main `99d82c1`, #697-#699 on top), whose rollback is that session's to record. Scheduler: deployed with `wrangler deploy` 27 Dec 17:50 UTC as `35327681-ccc5-49a4-8177-8733ca02839c` (rollback `09fc5369-f9e3-4fcf-93a0-d7cdb9d14688`). Live check: one scheduler call per minute answered 200; route refuses unsigned (400); D1 read: 0 bookings overdue and open; arc turning on www with prefers-reduced-motion. 28 Dec | `ef2c206e-c318-4300-affc-fdf9ef504922` | (other session) |

Live after these: `409987e3` (then `01d6ea1a`, `b0247b26`, `ffd9f339`, `13419189`, `e23eec9a`, `fd69e479`, `66513407`, `32c27884`, `9d36d595`, `5228c30e`). Production has no trip Projects, departures or paid bookings yet (read 26 Dec), so Departure finance is empty until staff link Projects. Rolling back past #581 leaves the `attribution` columns in place; older versions never name them. Production `trip_types` is still empty; the approved types (14, Doi Tung left unticked) and 10 program links are saved by Codex in the signed-in Office UI (Website › Trips › Apply with ticks; /programs › Link), not by a release or a direct database write.

## Follow-up releases · 25 December 2026

Each was a Workers Builds candidate, staged at 0%, compared with live through `www2.localalike.com` using the version-override header, then promoted. None changed DNS, access, bindings or schema. Roll back to the previous version with `npx wrangler versions deploy "<previous>@100%" --config cloudflare/wrangler.web.jsonc`.

| PR | Change | Version | Previous (rollback) |
|---|---|---|---|
| #553 | Three-flow journey fixes | `9a787168` | `522d3e20` |
| #554 | One publishing status everywhere; Tasks tab merge; progress on completed charters | `96096d90` | `9a787168` |
| #555 | One schedule card, inside the content deadline | `a2fcd408` | `96096d90` |
| #556 | Overview readiness for scheduled posts; status for content without destinations (main `28fb65a`) | `3de35ac0-a436-4afb-8706-d35f4c69b11d` | `a2fcd408-ed48-4c01-b455-8d389d453643` |
| #557 | Projects page: one shared page per department, folder popup, category changes in place (main `cbe57fa`) | `e76dff49-b455-4aa4-8b2c-02c655ddf3bb` | `3de35ac0-a436-4afb-8706-d35f4c69b11d` |
| #558 | Sales menu by how the team works; Website under Marketing; one shared Sales page; Leads removed (main `81596c7`) | `564c25fe-717f-4221-a407-c13b77316b62` | `e76dff49-b455-4aa4-8b2c-02c655ddf3bb` |
| #559 | Booking popup styled inside the popup (main `46198d7`) | `dcf5540e-8286-4ea8-92eb-5850ed65f4cc` | `564c25fe-717f-4221-a407-c13b77316b62` |
| #561 | Record a booking by hand; customer payment link and QR (`/pay/<token>`, new D1 table `website_pay_links`, created on first use) (main `bbe22a1`) | `ab546c6c-5e1f-417d-ad54-4911908e7dc4` | `dcf5540e-8286-4ea8-92eb-5850ed65f4cc` |
| #563 + #564 | One publishing status everywhere and final approval recognised for media (main `c6d14f7`); Itinerary and Sales Performance on D1, back in the menus (main `71aebaa`; new D1 tables `itineraries`, `itinerary_events`, `sales_targets`, `sales_month_snapshots`, created on first use). One candidate, released after M305 published naturally (Instagram 18:30 Bangkok, postId 18379716661209245) | `14b5f141-ea34-4a3b-8b01-4b7014a58479` | `ab546c6c-5e1f-417d-ad54-4911908e7dc4` |
| #566 | Booking workspace off the retired Sales store: old workspace and its unmounted pipeline page removed; the D1 booking popup also opens from `?booking=<order id>` (main `c7584d0`) | `cc88fbaa-be3c-4a2c-bc3a-74e33f0d2a39` | `14b5f141-ea34-4a3b-8b01-4b7014a58479` |
| #568 | Itinerary record sharing on D1 (`sales.ITINERARY BOARD` adapter, allowlisted fields; Share button back on the itinerary popup) and Company sales/bookings sources from D1 via `readJourney` (main `5bbe3b3`). 0% comparison: no differences. Live check: Share panel opens on a D1 itinerary (nothing issued); Overview sales source lists D1 trips; bookings source empty because no D1 order is paid yet | `c3008a4b-3f47-4268-97bc-b7e14627e28d` | `cc88fbaa-be3c-4a2c-bc3a-74e33f0d2a39` |
| #571 | Responsibilities, request sources, work feed and project link options read D1 (`lib/website/sales-work.ts`); `/api/sales-pipeline` and unused old Sales UI removed (main `a6ec2e7`). 0% comparison: no differences. Live check: every work source ready; Sales work items are D1 requests and orders | `5dbbfd02-5f64-43cb-a021-d921ecda1bbd` | `c3008a4b-3f47-4268-97bc-b7e14627e28d` |
| #573 | Retired Sales store code removed: `/api/sales-master` data/automation/runner routes, old server and database engine, copy-from-old-store buttons, `/migration-check`, `scripts/sales-migration` (main `f1e8f37`). 0% comparison: no differences. Live check: Itinerary (4 requests) and Sales Performance load from D1, `/api/sales-master` returns 404, work sources ready. Supabase `sales_runtime` and `sales_private` rows deleted on 26 Dec 2026 (see below) | `13044cef-a537-49a7-9e4c-ec5088dd6509` | `5dbbfd02-5f64-43cb-a021-d921ecda1bbd` |

Live after these: `13044cef` (PR #573); before it `5dbbfd02` (PR #571), then `c3008a4b` (PR #568), then `cc88fbaa` (PR #566), then `14b5f141` (PRs #563 + #564). Rolling back #568 only removes itinerary sharing and points Company sources at the old store again; nothing in D1 changes. Rolling back leaves `website_pay_links` and the four Sales tables in D1 unused; open pay links then return 404, and Itinerary and Sales Performance read the old store again (the 4 itinerary requests and the targets copied on 25 Dec stay in D1).

Old Sales data deleted in Supabase on 26 Dec 2026 (owner-approved; owner's own backup and the original Google Sheet remain): `supabase/manual/retire-sales-records-2026-12-25.sql` was run by a Supabase admin, including the optional `sales_private` import archive. Counts afterwards, read back on 26 Dec: `sales_runtime.records` 0, `sales_runtime.write_receipts` 0, `sales_private.source_rows` 0, `source_tables` 0, `reconciliation_reports` 0, `import_runs` 0. Rows only: schemas, tables, functions, grants and the `localalike_sales_server` role are unchanged. There is no rollback for the data. Rolling the Worker back to before #568–#573 would now show empty old-store pages rather than the old records.

Publishing jobs across the #563 release: 73 before and after, same IDs, same scheduled times; the only status change is M305 ready → published by its own schedule. No job was created, cancelled, retried or rescheduled.

## Sales, Operations and Finance on the three trip flows · 25 December 2026

PR #551 went live as Worker version `522d3e20-3bc1-4228-bd31-376a8e176507` (Workers Builds candidate) from main `c4ab18450fb971280e0243eb05a66a312ccd5e5e`, after testing at 0% through `www2.localalike.com`. Rollback: `npx wrangler versions deploy "530915a2-5a17-42f8-be12-cbd05fa59469@100%" --config cloudflare/wrangler.web.jsonc`. No DNS, access, binding or schema changes. The Planner no longer writes the Supabase Sales master. The manual deletion script `supabase/manual/retire-sales-records-2026-12-25.sql` was run on 26 Dec 2026 (all counts 0 afterwards).

## Join-tour date seats · 25 December 2026

PR #547 went live as Worker version `530915a2-5a17-42f8-be12-cbd05fa59469` (Workers Builds candidate) from main `b2f8986`, after testing at 0%. Rollback: `npx wrangler versions deploy "f92837a5-63a9-4848-a859-57c5b7be0719@100%" --config cloudflare/wrangler.web.jsonc`. No DNS, access, database or binding changes.

## Account pages in every language · 25 December 2026

PR #540 went live as Worker version `f92837a5-63a9-4848-a859-57c5b7be0719` (Workers Builds candidate) from main `5b5c543f62b0d8de4c27f2a2efa81d071a9688a3`, straight to 100%. Rollback: `npx wrangler versions deploy "4bfad3a8-7cee-4746-beaf-30531b59a593@100%" --config cloudflare/wrangler.web.jsonc`. No DNS, access, database or binding changes.

## My Approvals deadlines, 25 December 2026

PR #548, main 10f50fb, Cloudflare Worker 4bfad3a8-7cee-4746-beaf-30531b59a593 at 100%. Rollback 2231b68d-6e10-4e92-8b46-e849bb7ef83e. Approval rows prefer the linked Tracker deadline and fall back to the review due date. Verified the signed-in list after reload. No database or publishing changes.

## Trip types on shared Projects (Stages 1–5) · 24 December 2026

PRs #541–#545 went live as Worker version `2231b68d-6e10-4e92-8b46-e849bb7ef83e` (Workers Builds candidate) from main `0f3addc373422c4a1c1d4f0231657e018de330fc`, after testing at 0%. Rollback: `npx wrangler versions deploy "91673420-1a51-4e11-9abf-880a21ee5c9e@100%" --config cloudflare/wrangler.web.jsonc`. There are new D1 tables, created on first use; keep them on rollback. No DNS, access or Sheet changes. Every new switch starts off.
## Website menus in every language, account pages and search bar · 24 December 2026

PR #536 went live as Worker version `91673420-1a51-4e11-9abf-880a21ee5c9e` (Workers Builds candidate) from main `007813488b910731208f8bd330178fef91278f60`, straight to 100%. Rollback: `npx wrangler versions deploy "e221b0e8-7b57-4456-ae39-a7ec417845b7@100%" --config cloudflare/wrangler.web.jsonc`. No database, DNS or access changes.

## Conditional auto-publishing · 24 December 2026

PR #537 went live as Worker version `e221b0e8-7b57-4456-ae39-a7ec417845b7` (Workers Builds candidate) from main `bc20ef9fd382e7b86cf01ba2862af7bcb13924e4`: 0% with an override-header check, then 100%. Rollback: `npx wrangler versions deploy "eab4c2d1-cd37-4b89-b7be-0a5a1094db4f@100%" --config cloudflare/wrangler.web.jsonc`. Scheduler Worker `localalike-planner` deployed as `09fc5369-f9e3-4fcf-93a0-d7cdb9d14688` (crons unchanged); rollback `npx wrangler versions deploy "cceeef01-2606-4728-9f17-1b32926d739a@100%" --config cloudflare/wrangler.database-bridge.jsonc`. New D1 tables are created on first use; no migration was run.

## Planner-wide popup rules · 24 December 2026

PR #534 went live as Worker version `eab4c2d1-cd37-4b89-b7be-0a5a1094db4f` (Workers Builds candidate) from main `a837ed95d954d641e5df326b343f7f226566a026`: 0% with an override-header check, then 100%. Rollback: `npx wrangler versions deploy "7e182814-1dbf-45ac-8f80-ca2eec90e3d6@100%" --config cloudflare/wrangler.web.jsonc`.

PR #532 (website only) went live as Worker version `7e182814-1dbf-45ac-8f80-ca2eec90e3d6` (Workers Builds candidate) from main `72f35136a24786e05f708b0149bb1534efcdd06e` at 100%. Rollback: `npx wrangler versions deploy "c530a26c-0b65-4910-bff0-fb5c90610e03@100%" --config cloudflare/wrangler.web.jsonc`. No DNS, gateway, secret, data or permission change.

PR #530 went live as Worker version `c530a26c-0b65-4910-bff0-fb5c90610e03` (Workers Builds candidate) from main `b03f012a74e27710196206dbe1ae519698efdad4`: 0% with an override-header check (new stylesheet served only with the header), then 100%. Rollback: `npx wrangler versions deploy "5fac1e27-6496-4420-94a0-af2d66eb4432@100%" --config cloudflare/wrangler.web.jsonc`. Front-end only: no DNS, gateway, secret, data or permission change.
## Department projects by category · 24 December 2026

PR #528 went live as Worker version `5fac1e27-6496-4420-94a0-af2d66eb4432` (Workers Builds candidate) from main `5b1471bdc9d0fd454cd1b4f63562eedbf3799925`: 0% with an override-header check, then 100%. Rollback: `npx wrangler versions deploy "1ad4e0d4-f52e-4c06-9875-8b3615f04350@100%" --config cloudflare/wrangler.web.jsonc`. No DNS, gateway or secret changed. Category icons are stored in the existing project settings catalog; a rollback ignores them.

## Member and promotions programme · 24 December 2026

PR #526 went live as Worker version `1ad4e0d4-f52e-4c06-9875-8b3615f04350` (Workers Builds candidate) from main `089e3ca7ec10aebf4ae06c910c4faa868443eb95`: 0% with a check through `www2.localalike.com` using the version-override header, then 100%. Rollback: `npx wrangler versions deploy "948062b1-2c57-4ae6-b07a-1fa120bd0fb2@100%" --config cloudflare/wrangler.web.jsonc`. No DNS, gateway or secret changed. New D1 tables (`promo_*`) are created on first use; a rollback leaves them in place, unused.

## Website in 38 languages · 22 December 2026

PR #494 went live as Worker version `2a5f4055-0379-4d9b-a6a6-8a8455f4b83d` from main `20cd6c9d42eb3d3ebf783ff19036ec1c5b1a1b08`, checked live after 100%. Rollback: `npx wrangler versions deploy "e127b150-4516-42e4-85f8-c0194feb0fbf@100%" --config cloudflare/wrangler.web.jsonc`. No DNS, gateway or secret changed. A 0% stage cannot be checked through the gateway hostnames; see docs/DEVELOPER-HANDOFF.md.

## Website forms, logo rows and payments row · 22 December 2026

PRs #492 and #493 went live as Worker version `e127b150-4516-42e4-85f8-c0194feb0fbf` from main `20e10c93a183bd371c69451bc2237d807534344b` (0% with a live check, then 100%). Rollback: `npx wrangler versions deploy "299f1903-7763-4fda-91b8-fda06b60ea77@100%" --config cloudflare/wrangler.web.jsonc`. No DNS, gateway or secret changed.

## Six pull requests released together · 22 December 2026

PRs #486–#491 went live as Worker version `299f1903-7763-4fda-91b8-fda06b60ea77` from main `c7e95204310f9b104bd19e9ea304139fadf6b182` (0% with a live check, then 100%). Rollback: `npx wrangler versions deploy "6b313f17-d02a-4e05-8409-d3c33c189050@100%" --config cloudflare/wrangler.web.jsonc`. No DNS, gateway or secret changed. Details in `docs/DEVELOPER-HANDOFF.md`.

## Gateway forwards three hostnames · 20 December 2026

The Pages gateway `localalike-planner-gateway` was replaced so that `office.localalike.com` and `www2.localalike.com` reach the web Worker as well as `planner.localalike.com`. Source is now in `cloudflare/gateway/public/_worker.js`. Live deployment `9a021da1`; rollback to `2771fe4f-d5b4-4a82-a31d-d68492066ab3` from the Cloudflare dashboard. DNS, scheduler, bindings and `AUTH_URL` are unchanged. Details: "Back office and website addresses" in docs/DEVELOPER-HANDOFF.md.

## Project editors without KPI or budget access · 17 December 2026

Release candidate. Roles & access stores explicit operational editor IDs separately from ordinary selected-project grants. Use the editor workspace link in Roles. No KPI provisioning or schema migration. Remove editor grants in Roles before reverting this release. Existing guest links have separate expirations. Test with npm run check and verify the production roster after reload.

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

Warning: truncated output (original token count: 92709)

## Creative destination layout and video uploads

Production deployment `dpl_EhnNQSADaGHzuu6C5BX6kXicnVWG` serves source `1db66f4a0fcbd6e5a43145053cce1f1586162b08` (PR #364) on both Planner and tracking aliases. Creative includes the compact publishing plan and sticky destination selector. Destination editors include posting mode, language, brief, media and post links. Video and Reel accept private MP4 and WebM uploads up to 20 MB per file. Meta auto-publish still supports Photo and Carousel. Existing posting modes and bilingual copy are preserved.

Full repository checks passed. Live verification on M201 — Who It’s For | Mae Sa Noi confirmed separate destination editors, the video picker, the draft persisting across tabs, and the Save Changes button enabling. Verification used an unsaved draft and submitted no production uploads or posts. Rollback is `dpl_71sqZjraGXiQmMAPyRtS8ZEBxYWT`.

Total output lines: 1669

# Production cutover record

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

Owner authorization: 30 November 2026 — finish migration, move the domain to the new version, and support continued development from any coding assistant using this repository. No paid service is authorized.

Status: domains switched; owner live login, tracking redirect, retained PDF and hourly replacement verified. Final release closes temporary migration tools. Do not infer completion from this document until its observed results below are updated.

## Destinations and rollback

- Vercel: bass19 / localalike-planner / prj_bdNd6lasiYO38ojWREiKwERSL5ms.
- Canonical domain: planner.localalike.com. Tracking domain: go.localalike.com.
- Verified provider-issued CNAME target for both: 7e0fb4f273aa9a7d.vercel-dns-017.com.
- Previous planner/go records: CNAME custom-domains.chatgpt.site, TTL four hours. Preserve unrelated website, email, MX and verification records.
- planner-origin.localalike.com is a fixed Vercel origin used to keep cached tracking requests on the new database while DNS changes propagate. DNS CNAME is configured and HTTPS verified. It is not a separate application/database.
- Original Site: https://content-command-center.bass107894.chatgpt.site. Version 177/source a8c182d743daeade963c138ab843c40cc3c86fb6 remains the pre-migration rollback version.
- Archive compatibility version 180/source ef6448b19dd78861d322ed7b877df797a7d21054 preserves authenticated reads/MCP, blocks ordinary API editing and forwards cached planner/tracking GETs to the new origin. The owner-only migration export page performs a read-only approval export. No original encryption key or objects were changed. Original data is still retained there.

Do not simply revert DNS after new production writes: freeze the new writer, preserve both data sets, reconcile writes, then deliberately restore the original source/archive setting and traffic. Code rollback does not roll back D1, Sheets or Blob.

## Verification and retained data

- Sales Master shared Apps Script updated in place from deployment version 3 to version 4. Deployment ID/URL and secret unchanged. The exact original demo request recovered and TEST RECORD notes were restored/read back.
- Exact-size 20 MB private PDF upload/download SHA-256 matched; anonymous app access returned 403. The retained object was attached to the approved demo through the canonical planner domain and read back without another upload. A late read failure was repaired by finishing record authorization before opening the Blob stream; route regression tests cover authorization ordering and mismatched metadata. UGC staff evidence reads use metadata-only authorization before opening their stream.
- Live owner plus nine-member permission matrix matches the original exactly. Canonical Google login was tested for the owner and the existing project_staff account; the staff account was denied the roles administration API. Independent sign-in for every employee has not been performed.
- All complete transferable source tables were exported after the archive editing freeze and matched target reads: members 9; idea_boards 4; idea_positions 7; idea_scenes 2; project_shares 3; tracked_links 21; tracked_link_clicks 1161; idea_conversions/sales_action_revisions/sales_action_jobs/ugc_deliverable_drafts/ugc_record_links zero. Private exports: /Users/princebass/Documents/Codex/migrations/localalike-planner-2026-11-28/private/final-cutover.
- The new click sequence starts beyond 1,000,000 to prevent collision with any retained old-source IDs during transition. Existing permanent IDs remain unchanged.
- The original encryption key is unavailable. The owner approved fresh connections plus retention of the old Site/history/files. This is not a claim that encrypted state or original objects were copied losslessly into the new services.
- Local Alike, Local Aroi, CPOT and บ้านแม่สา Facebook Pages are connected; Instagram localalike and local_aroi returned actual media/insights. Master, Planner and UGC reads pass; Planner returned 240 items.

## Automation

The original hourly approved Meta refresh is Automation_3a127041c0708191bb6708e2ba7a063b, project PRJ009. Existing calls were exercised to remaining=0. Five retained old sync requests require source review: KPC0002, KPC0018, KPC0022, KPC0024, KPC0035. Do not automatically approve changed sources or delete these journals.

Five explicitly approved, non-pending matching bindings were restored with the owner-only migration endpoint; no Sheet values changed. A signed live run returned PRJ009, remaining=0. The original schedule was paused and confirmed is_enabled=false through Sites before deploying the existing Cloudflare Worker with cron 0 * * * *. Worker version 5aa3ea74-9fd9-475c-9769-6005fcd0a23b is enabled. Two concurrent schedulers are prohibited.

## Observed completion

Planner and go CNAME records now use the exact provider target above with TTL30minutes. System DNS resolves both to Vercel; HTTPS planner returns the app sign-in redirect. The initial cached browser connection reached the original server; a subsequent real Google owner sign-in completed on planner.localalike.com and opened the new application. All effective owner/member permissions match the original. Google’s existing client now has the canonical callback and the exact ten existing members in its test-user list.

The closing release includes the UGC stream-order repair and MIGRATION_TOOLS_ENABLED=false. Both the owner migration page and snapshot-write endpoint require that flag and are disabled. See the Vercel production deployment record for the latest release SHA; the manifest records the last individually verified functional release. The protected archive, original files and encrypted history remain retained. The 5 MB creator upload was policy/quota tested but not live tested against the one real collaboration; no creator notifications were sent. No new access grants or paid services were enabled.

### Studio interface follow-up — 30 November 2026

Compact Studio calendar changes are presentation-only: floating command menus, finished-history counts, bounded active calendar lanes and theme contrast fixes. No backend, domain, secret, scheduler or Apps Script changes. Previous production rollback: `0761afa951169df8780353e033321642ecd60bba` / `dpl_DrQ6aQVYQqC61GHtC6iV64gtod7j`. Follow the handoff for explicit main deployment and live verification.

Studio soft-calendar follow-up is CSS-only: soft workflow chips and tinted ribbons replace outlines; dividers are subdued. No infrastructure, backend or Apps Script changes. Rollback source/deployment: `ab833e55eee1ceaead7bc0d97815564761a0b0aa` / `dpl_GiyCMkMBLxA5rEwjtJZmE24sV2CD`.

Global navigation/border follow-up changes presentation only: icon rail, floating dismissible page menus, on-demand search and softer shared surfaces. No domain, backend, secret, scheduler or Apps Script changes. Previous source/deployment rollback: `03e7c799f2b508c158a23585c6b8602f35938185` / `dpl_HrRV19m6zG8RqX3aUbU1NZ9Ldo6o`.

Pending calendar-control release: PR #14 source `ac05451c241c025ae88e808c453a147e44a7ecd0` is merged/tested but publication was refused by Vercel daily deployment quota (`api-deployments-free-per-day`, 402). No deployment ID was created; live stays `699f022529cff349323ce92874d5049c25c04a97` / `dpl_6yYZ1Tenkdp71ynvPcubGWLdLTgx`. Resume explicit deployment to the existing project after the quota resets or owner resolves it; never bypass it with duplicate infrastructure.

Pending startup/hover follow-up: inline walking-boy full-page fallback streams ahead of the unchanged authentication gate and remains until client access is ready; failure exposes Retry and reduced-motion stays still. Studio List hover/focus now follows the selected theme with readable controls/statuses. Production build/checks and read-only light/dark previews passed. No infrastructure, records or Apps Script changes. Publication remains pending the existing daily Vercel quota; last live source/deployment remains unchanged above.

Startup artwork refinement (pending publication): opaque skin, hair, shirt, trousers and backpack fills prevent crossing outlines; smaller limb rotations and a gentle vertical bob replace body rocking. A clipped, repeating incline translates linearly beneath the hiker with a seamless matching tile offset. Failure and reduced-motion rules stop terrain and character together. Read-only looping preview confirmed filled artwork and animated terrain; npm run check passed. Existing Vercel quota blocker still applies.

Startup artwork supersedes the pastel round-head version: user-supplied blue/navy cartoon reference informs an angular face, blue hair/backpack, pale shirt and expressive stride. Terrain is now a single clipped smooth scrolling path rather than a filled mountain strip. Dark mode lightens leg strokes. Existing failure/reduced-motion behavior stays intact. npm run check and local animated preview passed; publication remains pending the documented quota blocker.

Pending complete mascot redraw: WorkspaceOpening and its styles now contain the new outdoor character and offline-generated articulated hiking loop. All readiness/auth/error/routing behavior is preserved. No new dependency, backend, records, domain or Apps Script changes. npm run check and light/dark responsive/static previews validated; see DESIGN-SYSTEM.md for regeneration. Existing Vercel quota blocker still applies, and this source change is not proof of live publication.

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

### Published — AI Workforce

Existing Vercel project production source `5190219f1397281d365e21cdf5de26e645c4bc11` / deployment `dpl_EHcDWdf4LZLuArzXQ8LTRHGQVMvJ` is READY with existing aliases and no alias error. PR #24 was merged through the user-authorized existing Vercel-owner GitHub account. No infrastructure/billing/access/Apps Script change or data migration. Reused Tracker/Team Directory/permissions/Operation Log processing.

Live attended task assignment → real bilingual caption return → asynchronous delivery update → source readback passed. Work remains for human review; no social publication or business-status completion. Hourly local workforce heartbeat is configured, and a separate acceptance task awaits its first run. Scheduled unattended execution and direct remote MCP authentication are still unverified; retain the visible unverified status. See DEVELOPER-HANDOFF.md and docs/workforce/README.md. Rollback: source `45c2ef33356cf71f638e574b0cb3fa5c034fc700` / deployment `dpl_7LPT3iBrqyNi9jBDAjfZH81joNnp`. This record requires no deployment.

### Published — Studio graphics upload and review, 1 December 2026

PR #26 / production source 92ebda73e804cec2b9be2f0dec97707dcdb24207 is READY as dpl_4GuNCRryPSQk32gw7Q26i2QDTnyi. Existing planner.localalike.com, go.localalike.com and project aliases are assigned without alias error. Merged and deployed through the existing user-authorized naraitruk1234-pixel identity. No new account, service, secret, scope, billing, domain or Apps Script deployment.

The release extends existing private Blob uploads with kind=studio and server-derived still-image previews/thumbnails. Creative adds ordered graphics, immutable replacement versions, pinned version feedback, resolve/reopen, reversible removal/restoration and role-scoped graphic approval. First authorized use creates the additive studio_creative D1 table; existing Planner/KPI Sheets and source record values are not migrated or overwritten. See docs/studio-creative/README.md for exact limits and separation of graphic approval from captions/publishing.

Verification: npm run check passes, including production build and the real SQLite/sharp creative regression. Local isolated browser checks covered light/dark layout, ordering, pinned feedback, approval and removal/restoration with synthetic images. Live authenticated Studio opened saved content M130 → Creative; Graphics loaded its empty review state and Upload images was enabled, confirming the new route/D1 schema and configured private upload path. Browser error log had no captured entries in this bounded check. No live campaign assets or synthetic business records were created for testing; a real production Blob upload has not been exercised by this release verification.

Direct Meta publishing, platform-specific publish jobs, video/Reels, automatic Drive archival and five-day deletion remain inactive. Existing Final URL/Drive links and content/task posting semantics are unchanged. Retain all originals and review metadata. Interrupted attachment can be recovered during the current review session; unfinished/uncertain uploads remain charged and must be reconciled rather than deleted or blindly repeated.

Rollback application source/deployment: 5190219f1397281d365e21cdf5de26e645c4bc11 / dpl_EHcDWdf4LZLuArzXQ8LTRHGQVMvJ. Code rollback does not delete the additive review table or Blob files; preserve new review data. This documentation-only release record needs no deployment.

### Published — attended FB/IG feed publishing, 1 December 2026

PR #28 / application source 820889e3449284de6d5d6f05ec91aa73911cde6b is READY as dpl_Hbo7PpXBYGtctAEGu2S5X3d4pcdx. Existing planner.localalike.com, go.localalike.com and project aliases are assigned without alias error. Release used the existing authorized Vercel-owner GitHub identity. No new paid service, account, secret, domain, scheduler or Apps Script deployment.

Studio Publishing now has per-destination caption/image review, explicit publication confirmation, signed approved-media ingestion, resumable attended steps, live receipt verification, safe link saving and duplicate-prevention holds. Existing D1 stores the additive studio_publishing table/index; active source/graphic edits and whole-content Mark Posted are gated appropriately. See docs/studio-creative/PUBLISHING.md for permissions, exact limits, ambiguous-response recovery and retained files.

Verification: npm run check passes with real SQLite/sharp publishing tests and synthetic Meta responses. Isolated browser tests verified review performs no public write, explicit confirmation, independent FB/IG state, simulated carousel completion and dark phone-width layout without horizontal overflow. Live authenticated Studio M130 → Publishing loaded the real connected accounts and owner publishing controls; all selected Page/IG destinations reported Needs authorization and stayed disabled. A bounded browser error-log check returned no captured entries. No real content files, publishing jobs or public social posts were created in the live smoke check.

Opened the new Authorize Meta publishing link to the existing Facebook Login for Business flow and stopped before Continue. The explicit scope request contains pages_show_list, pages_read_engagement, pages_manage_posts, instagram_basic and instagram_content_publish. Owner consent remains pending; no grant, App Review bypass, permission configuration, credential rotation or Page selection was accepted by the agent. Once the owner completes Meta approval, return to Publishing and refresh access before selecting an approved real pilot. If the OAuth state expires, reopen Authorize Meta publishing. A READY code release is not proof of a real Meta publication.

Scheduling, videos/Reels/Stories and automatic five-day deletion remain inactive. Originals, thumbnails and review history remain retained. Rollback application source/deployment: 92ebda73e804cec2b9be2f0dec97707dcdb24207 / dpl_4GuNCRryPSQk32gw7Q26i2QDTnyi. Preserve publishing receipts/leases and assets across a code rollback; never replay an uncertain public write. This documentation-only record requires no deployment.

### Owner completed Meta publishing authorization

Owner returned after completing the Meta consent flow on 1 December 2026. The callback reached Connections with the connected confirmation. Refreshed the live Studio Publishing capability check: Facebook selection is enabled for all four selected Pages, and Instagram selection is enabled for @localalike and @local_aroi. No Needs authorization warnings remain. This resolves the pending owner-consent note above; there is no deployment or credential configuration change in this follow-up.

No publishing destination was selected, publishing job created, content/asset changed, or public social post sent in this verification. The example content still requires uploaded/approved graphics before its publishing review can proceed. Live token/account-readiness verification is complete; a real Meta publication remains untested until an explicitly selected human-approved pilot. Preserve that distinction.

### Published — AI marketing team and Coordinator requests

PR #31 / production source `8b1861167eb4042a4a9f68b023f8b086746fb879` is READY as `dpl_6ZBCKyXaUZZPPJzs8Yg5oY2qZfkf`; existing canonical/tracking aliases assigned, aliasError null. Released through the existing authorized naraitruk1234-pixel account. Existing Studio publishing release is retained. No infrastructure, database, scope, billing, secret or Apps Script change.

Five active roles, P’A/A human creative ownership, current-directory Coordinator email preparation/evidence and received/verified stages, CI/asset quality reports, and ad-spend approval boundaries reuse Tracker and permissions. Existing hourly desktop heartbeat updated, no duplicate scheduler. Live page confirms five role cards; synthetic local browser request/verification/return and full npm run check pass. No actual team request or ad spend was sent during setup. Unattended execution/email remain unverified and visibly labelled. See docs/workforce/README.md.

Rollback: `820889e3449284de6d5d6f05ec91aa73911cde6b` / `dpl_Hbo7PpXBYGtctAEGu2S5X3d4pcdx`. Retain Tracker messages, provider receipts and all existing graphic/publishing records. Documentation follow-up requires no deployment.

Live setup readback: four standing specialist/Coordinator charters saved; current CI attached to Quality, existing Social duty preserved. A conflicting/missing directory contact blocks the affected requests. User clarification requested; no guessed address or external email. The existing desktop workflow must honor this hold and recheck current mappings.

The owner subsequently confirmed one central mailbox, bass@localalike.com, for all Local Alike task emails. This supersedes the earlier mapping hold. Coordinator keeps the named existing planner data owner while routing to the confirmed shared mailbox; no private contact correction, new scope or account was needed.

Final team routing release: PR #33 / source `b93fef70633ccf69c29b5d9fea1720a5b07677cd` reached READY as `dpl_VXjMLxGgn3jzZMqtDZ8GdMvBTGJX`; existing aliases assigned, aliasError null. Live authenticated Coordinator role text confirms all Local Alike task emails route to bass@localalike.com, retaining named planner ownership. The owner’s central-mailbox clarification is saved/read back on the Coordinator charter and the existing hourly local workflow was updated accordingly. Earlier A/Bow contact holds are superseded; no Team Directory values, access or scopes changed. No external email was sent during setup, and unattended pickup/email remain unverified. Full npm run check and focused shared-mailbox/receipt-attribution regression pass.

Immediate rollback is source `48996929675e9437c1e367acc64c52c8f9f3938d` / `dpl_9vHDJ5xmKqopG1MgAnBpyhg5a962` (intermediate ambiguity guard); the five-role feature rollback before team changes is `820889e3449284de6d5d6f05ec91aa73911cde6b` / `dpl_Hbo7PpXBYGtctAEGu2S5X3d4pcdx`. Preserve the owner-confirmed mailbox instruction even if code is rolled back, and retain all Tracker/graphic/publishing history. This documentation-only record needs no deployment.

### Published — four additional review-only workforce profiles

PR #35 / source `3a6179439ebaa37e7920a67737073c87ae5d3aa3` reached READY as `dpl_BKBB3EVPcmh4c7pz9sscumMmiD6U`; existing aliases assigned, aliasError null. Live authenticated AI Workforce confirms Join-tour Manager, Marketing Project Manager, Marketing Fund Outreach, and Proposal and Fund Manager, each awaiting owner task review. Role details explicitly authorize no assignments/execution until that review. No Tracker write, charter, email, access, account, automation activation or paid service was created. npm run check passed.

Rollback: source `b93fef70633ccf69c29b5d9fea1720a5b07677cd` / `dpl_VXjMLxGgn3jzZMqtDZ8GdMvBTGJX`. Existing workforce history/assignments are unchanged. This documentation-only release record needs no deployment.

### Independent project team maps — 1 December 2026

PR #36 / source a6be785f5a0ab14e069eabc4562f5cffd9ab655d is READY as dpl_9Z4n44krzUMpbBR5d3thbyA3FJ8f; canonical and tracking aliases assigned, aliasError null. Team roster and coordination layout use additive project_team_maps in the existing D1 database, independent of tasks and creator collaborations. Profile images are small raster avatars, retained privately with the roster. No new scopes, account, paid service, scheduler, email, source formula or Apps Script deployment. Project membership grants no permissions; source directory contacts are resolved with current viewer rights and excluded from public project shares.

Full npm run check passed with the latest workforce-profile changes included. Synthetic API/SQLite checks cover auth/write boundaries, cycles, opaque references, redaction, conflicts and body limits; browser fixture checks cover drag/keyboard movement, arrange, coordination links, photo save/reload, light/dark and phone layouts. Live PRJ036 Team opens and both source directory lists load. No real person was added or task created in production. See docs/studio/PROJECT-TEAM.md. Layout follow-up deployment is recorded below when verified.

Rollback before this feature: source 3a6179439ebaa37e7920a67737073c87ae5d3aa3 / dpl_BKBB3EVPcmh4c7pz9sscumMmiD6U. Preserve project_team_maps, Tracker, graphics, publishing records and shared-mailbox routing during rollback.

Final team-map layout release: PR #38 / source 2484a8e2135ee594bf2147531c1ce0ec875cea96 reached READY as dpl_AFC9VTwdepLn7pEf1MrKAdmqCPez, existing aliases assigned, aliasError null. Live authenticated project Team panel loads with bottom controls visible; local dialog fixture also verifies narrow-screen controls. Full checks passed for the layout source; only the other chat's documentation record was added during rebase. No real roster writes, contact messages or public sharing changes were made. Retain the team table on rollback to pre-feature 3a6179439ebaa37e7920a67737073c87ae5d3aa3 / dpl_BKBB3EVPcmh4c7pz9sscumMmiD6U. This documentation-only update does not require deployment.

Team contact-name pairing correction: the project roster now reads canonical Active Members names; formula Display Name is a legacy fallback only when the canonical column is absent. Live directory inspection confirmed the saved member email was correct but a stale calculated name made the Team picker pair it with another member. No Sheets, formulas, permissions or existing roster identities are edited. Full checks and a swapped-name regression pass. Pre-fix application rollback is source 2484a8e2135ee594bf2147531c1ce0ec875cea96 / dpl_AFC9VTwdepLn7pEf1MrKAdmqCPez; that version retains the pairing bug.

Verified contact pairing release: PR #40 / source 44e8bc91f3f240922bca936f84404ed246328743, READY deployment dpl_85FBe4q8KJEbf8Breu5RxnvBjT1a, existing aliases assigned and aliasError null. Live Team picker Bass now visibly resolves to bass@localalike.com. No real roster, source cells, formulas, permissions or messages changed during verification. Checks and swapped-name regression passed. This release record is documentation only.

Project roster/creator update: direct project_creator_links is additive in existing D1; Team cards and Creators links are separate. One project-footer Save Changes covers both plus ordinary fields. Existing legacy Team creator data is retained and shown under Creators; no tasks/content/collaborations are created. Existing project/UGC permissions, source save queue and public share allowlists remain. No service/account, scheduler, email or Apps Script deployment added. Pre-change rollback is application source 44e8bc91f3f240922bca936f84404ed246328743 / dpl_85FBe4q8KJEbf8Breu5RxnvBjT1a. Retain project_team_maps and project_creator_links when rolling back.

Verified separate creator links/shared footer save: PR #42 / production source d32feacf4db704fc8a39dadbaf4a5d17098cd93b reached READY as dpl_BJZkG8j1p3bFqvToQJ1jf9hpqVVb, existing aliases assigned, aliasError null. Live PRJ035 retains its Team member and avatar/email; Save team is absent. Both creator selection and Team layout edits activate footer Save Changes. Live drafts were reset and no actual roster/creator record was changed; persistence/failure/readback were verified with the actual editor and synthetic API fixture. Full checks and direct-link/legacy preservation regressions pass. No new public sharing, access grant, task, content, collaboration or message. Documentation follow-up needs no deployment.

Standalone-task/save recovery change: owner confirmed T456 stays standalone. Existing unlinked Tracker rows may change status; new/broken links remain guarded. Narrow recovery retains the original request ID/payload, source unique-ID validation, script lock/cache and expected old status; uncertain creates and multi-step posts cannot replay. Validation occurs before new receipt claims, and old applied edits can be reconciled by readback. No journal/receipt deletion or task duplication. Backend rollback before the change is existing Planner deployment version 36, deployment ID/URL unchanged. Application rollback before the change is d32feacf4db704fc8a39dadbaf4a5d17098cd93b / dpl_BJZkG8j1p3bFqvToQJ1jf9hpqVVb. Preserve save receipts, Creator links, Team and all source history.

Recovery follow-up: legacy Related Record Type `General` with an empty reference is also standalone. Status-only existing-task validation and original-request recovery recognize it; nonempty invalid references remain blocked. Initial retry surfaced this concrete category error rather than the old uncertain-save message.

Release record (1 Dec 2026): PRs #44/#45 merged. Production application source `4417f55eeced11380755e0443d415a2bd602be78`, deployment `dpl_8aU5WjvGWYBa2k2nXTm1mLBoZAJk` READY with planner/go production aliases and no alias error. Existing Apps Script deployment advanced from version 36 through 37 to version 38; deployment ID, URL, execute-as account and access settings retained. Live source patched narrowly, preserving unrelated live code. Full `npm run check` passed after the legacy General follow-up.

Live recovery verified: original T456 background-save item now Saved; editor shows Completed. The original queued request was retried, with no replacement task or invented project relationship. Existing legacy General category and empty reference retained.

## Shared team and access directory (1 Dec 2026)

Team Management now contains Directory and Access tabs; existing /roles remains an access deep link. The email-keyed joined roster shows team profiles without granting sign-in or pages. Access managers explicitly control Allow sign-in and granular overrides; removing access retains the team profile. Role saves first ensure a unique directory identity. The explicit Match existing access profiles operation backfills existing access-only identities without changing grants, existing names, status or other profile fields. Unknown names use the known email, never a guessed name.

Assignment schemas and recipient lists use canonical Active Members plus Active status, refreshed from Team Directory; stale Display Name formulas no longer define assignment choices. Duplicate names are excluded from new assignment choices, duplicate emails block access reconciliation. Existing source IDs and formulas remain retained; only a missing single-row Display Name formula may be extended from its existing template. Apps Script dispatch/helpers must be deployed separately, preserving the current deployment URL.

Pre-release rollback: application `4417f55eeced11380755e0443d415a2bd602be78` / `dpl_8aU5WjvGWYBa2k2nXTm1mLBoZAJk`; existing Apps Script version 38. No new scopes, accounts, databases, or grants are part of this release.

Verified release: PR #47 source `879ce6564772fd669ed80bfd3aabade8f3cb7469`; production `dpl_ErHQZUUBgrhfyMfRQgXB84i1G6hA` READY with planner/go aliases and no alias error. Existing Apps Script deployment advanced 38 → 39, same URL/account/access. Live source was narrowly patched and read back exactly, preserving unrelated live code. Owner-requested roster reconciliation completed; Directory and Access both show 14 identities, including no-access profiles and the existing agency without email. Six existing access-only accounts received email-keyed source profiles; their access rows and page counts remained unchanged. The reported new member is Active, appears in Assigned To, and was successfully selected in an unsaved form; no task or notification was created. Full npm run check passed before merge.

### Coordinator-only scope — 2 December 2026, pending release

Planner tasks/notifications replace outgoing Coordinator email; incoming Local Alike work in bass@localalike.com is approved for triage and internal next steps. All other roles remain paused. No infrastructure, paid API/credits, permission or Apps Script changes. Rollback before release: 879ce6564772fd669ed80bfd3aabade8f3cb7469 / dpl_ErHQZUUBgrhfyMfRQgXB84i1G6hA. See the handoff for activation and verification state.

### Coordinator notifications live; Coordinator-only heartbeat enabled

PR #49 source bb9ea6978c999f33a78f6e4cc0e092603a521ce1 / dpl_A5TgyieqU8sbexvS151A4zoZHiWD READY with existing aliases. Live owner task notices and exact task URL navigation observed; isolated update/unread/readback cycle passed. T463 approved scope saved/read back. Existing local heartbeat rewritten to Coordinator only and ACTIVE hourly, new-email cutoff 2026-12-01 17:43:26 UTC. All other AI roles/publishing paused. Incoming inbox read works separately; full unattended email intake remains unverified. No outbound email was sent. See the handoff for delivery limits, rollback and the PR #50 viewport follow-up.

PR #50 viewport follow-up is READY: b5054610216f75504b9f9b64f4f71c07303be083 / dpl_DATPXciiq1rwRXqHpykZMjfADoaH, existing aliases assigned and aliasError null. This source also retains the Coordinator-only role text and private notifications.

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

Live verification: all nine personal names appeared with original-role switches; Ari was idle/animated with no energy ring while chat was closed, saved-review agents showed approval, disabled agents slept, and main-menu AI character was visible. Milo's exact-project group showed actual Atlas/Milo/Clara assignments under PRJ037. Final deployment switched to Clara's profile with approval state and the three linked roles. Studio retained Ari's animated global launcher. Chat opened/closed with Ari header; no business command, approval, assignment, switch or external publication was submitted. Voice/listening states remain visual inputs only until real audio events exist.


## Interactive office and agent conversations — 3 December 2026

AI Workforce now opens on Office, with the complete team rail always available beside Office/Review/Questions/Team. A local generated panoramic room asset under public/ai-office overlays the existing SVG characters, a pearl-purple Bass/You leader, labelled desks and meeting table. Click a desk/team member to approach; the leader follows an interruptible path around the table, then opens that agent's shallow bottom chat. Arrow-key floor navigation, quiet mode, reduced motion and a phone pan-to-agent camera are supported. Roleplay greetings are decorative UI, not generated replies or evidence of work. Native office movement/ambient animation starts no model/network jobs.

The existing global command component is profile-aware: conversations are filtered by existing assignment profile, with separate unsent text/selected task per agent. No task means no send; another agent's stale target cannot route a message. Existing request IDs, optimistic remarks and uncertain-save recovery remain intact. Pending uncertain sends prevent recipient switching. A confirmed office send closes the conversation and clears the greeting; source replies remain asynchronous recorded task events. Closing an uncertain dock exposes Resume original save. The dock height is observed through a callback ref so error states reserve space without covering the default room; history expands explicitly above the dock. Global chat remains accessible outside Office.

Meeting table prepares a project/participants/agenda draft for Ari using existing permitted parent records and enabled roles. Characters gather visually; preparing does not write or create autonomous conversations. Only the existing Send action saves the agenda to Ari's task, with scope/approval boundaries unchanged. No publishing, spend, role activation or access is granted by a meeting. Existing unsent Ari text is preserved when adding an agenda; over-length drafts require shortening before send.

Validation: full npm run check, focused office/chat/workbench lint, TypeScript and new office tests passed. Tests cover all desk-pair table avoidance and role-safe conversation selection/no-task behaviour. Synthetic browser checked desk and rail approaches, separate Milo/Atlas drafts, exact Milo task routing, pending-recipient lock, close/resume/original-ID recovery (two requests/one message), confirmed-send closure, nine-member rail across Review, meeting preparation without sending, dark/light surfaces, phone pan/left rail, no horizontal document overflow, quiet mode, history expansion and error dock geometry (phone room bottom573px, dock top624px). Preview fixture substitutes a plain image only for Next Image's framework environment; deployment uses the actual Next Image component. No live business message, toggle, approval, assignment or meeting was sent. Rollback before release: code source5e3fb468e6398ebe4adfca506581643f863d246a / dpl_Ettk9Rv2k7xcjHsUCHCtYZSimt8n (docs maincd2f36f1318928e667cda500445e4f56c80825e4). No backend/schema, Apps Script, worker, credentials, paid-service or permissions changes.


Office release verified: PR #80 / source `3e2392df0a1bc9909b0bef701a18635b6dfb373d` deployed READY as `dpl_EfqPau9ZLcznkwkRC4P57mNbHuiz`. First-load polish PR #81 / source `65e193c17c7c098642fd8f64d540b875a003a7bb` deployed READY as `dpl_5xtKHL5cAyQSx8jafsx5Wo1RtUKK`. Both deployments included planner.localalike.com and tracking aliases with aliasError null. The room now holds a unified loading state until artwork is ready, with retry on failure. Final full npm run check passed.

Live final verification: room is-ready, local panorama natural width 1915px, all nine team members/desks and Bass visible. Walking to Milo opened the correct Milo composer; room bottom582.6px and dock top667px confirmed no room overlap. Initial live release also verified real task selection and meeting editor project/participant options, closed without writing. No live business messages, meetings, assignments, approvals or switches submitted. Synthetic desktop/phone, reduced-motion/quiet, drafts, meeting preparation and same-request save recovery checks are recorded above. Meeting preparation stages an editable Ari agenda; replies remain existing asynchronous task records.


## Real 3D office — 3 December 2026

Replaced the flat background office with a lazy-loaded Three.js scene: procedural rounded room/furniture, physical lighting and shadows, nine custom 3D agent characters and a Bass leader. Room/actors are meshes, not image planes; the former generated panorama is retained but is no longer loaded by Office. Camera supports bounded orbit/zoom/reset. DOM name buttons project from the live camera and provide accessible agent selection; the persistent team rail is a second stable target. Arrow keys move on the floor. All animation is decorative and triggers no model calls or autonomous execution.

Office fills the application workspace. Team, navigation and small controls float at its edges; scene bounds reserve the rail, top controls and measured chat height. Expanded chat history participates in dock layout instead of covering people. Phone keeps all nine team members in a compact rail and fits the whole room, with manual zoom available. Other workspace views retain existing layouts and global chat.

Bounded A* routes with sampled line-of-sight simplification avoid the table and desk footprints, including interrupted leader movement and agents gathering/returning for a meeting. The existing agenda preparation, real project/task recipients, authorization, draft preservation, original-request retry and asynchronous replies remain unchanged. Meetings prepare an editable Ari agenda; only Send writes. Disabled agents rest. Quiet/reduced-motion removes body/eye motion and snaps floor movement; hidden-document rendering pauses; idle rendering is capped, pixel ratio bounded and geometries/materials/controls/observers disposed on exit. WebGL failure/context loss presents a retry, never a flat-room fallback.

Validation: complete npm run check, focused lint/TypeScript and all workstation-pair route clearance tests. Synthetic browser verified real canvas with no background-image element, 3D agent walking, role-correct Milo task/chat, gathering Milo/Atlas with a project agenda, interrupted acknowledgement then original-request recovery, confirmed-send dock closure and meeting reset. Phone width390 matched document scroll width390; room bottom679px was above chat top705px; all nine rail members present. No live business command, assignment, approval, role switch or meeting was submitted. Before release rollback: source65e193c17c7c098642fd8f64d540b875a003a7bb / dpl_5xtKHL5cAyQSx8jafsx5Wo1RtUKK (docs main039e282f4811fd4982689f80c7d318440ed77d5f). No backend/schema, paid services, credentials or permissions changes.


3D office release verified: PR #83 / source9dd770e424c26919bc34473fa2ab702399aaad5d deployed READY as dpl_3tV1auWDB9LvbNUnHKNt6YeUot5v, with planner.localalike.com, go.localalike.com and other canonical aliases; aliasError null. Live Office rendered one WebGL canvas, ten projected character labels (nine agents plus Bass), nine team-rail members and zero panorama/background-image elements. Milo approach opened the correct role header; the live scene bottom663.2px remained above the chat top685.2px. Existing Ari task options/history read back, without submitting a message. Expanded history clearance was verified synthetically (room bottom511px, dock top533px), quiet control toggled and leaving Office removed its canvas and quiet body class while retaining nine team members. All live actions were view-only; no business writes or role changes. Full release npm run check, standalone TypeScript and focused ESLint passed.


## Spend evidence and workforce scope repair — 3 December 2026

PR #85 / production source `6ca503fe6f8b3df39a9f3aae7984b44fcb6832e6` deployed explicitly to existing Vercel bass19/localalike-planner as `dpl_96dCgdck6ShAb1M4aK3X2RUFue4h`. Verified READY, exact source metadata, canonical planner/tracking aliases and aliasError null. The merge tree is identical to checked PR head `cf21eeab086c946ca3d967c65817e0f0fcc27daa`; full npm run check and standalone TypeScript passed.

Aggregate Meta spend now distinguishes verified zero from failed/incomplete/mixed-currency evidence; unavailable totals stay null and the dashboard labels availability/coverage and currency. Four newer role descriptions now reflect capabilities while retaining saved-scope/on-off/approval boundaries. No agent switch, business record, permissions, ad-management action, provider integration, scheduler, Worker, Apps Script, credential or billing changes. Deployment readiness is not an end-to-end ad-stop/file-sync/booking reconciliation claim.

Rollback before this repair: source `9dd770e424c26919bc34473fa2ab702399aaad5d`, deployment `dpl_3tV1auWDB9LvbNUnHKNt6YeUot5v`. Preserve live data and journals; rollback does not restore or rewrite business records.


## Borderless living office refinement — 3 December 2026

Office now uses a seamless themed ground and a camera fit to furniture/character bounds, removing walls, the raised slab and floor perimeter. Wider workstation spacing, a smaller floating team rail/top chrome and measured chat safe area use more of the page. Both scene materials/lighting and portal controls follow resolved System/Light/Dark mode; floor is not tone-mapped so it blends into the surrounding surface. Monitor fronts/keyboard sides face seated users. Meeting chair fronts point inward. Custom characters are larger and matte, with rounded capsule arms, breathing/blinking, blended seating height, footfalls and hand-attached cosmetic tea sipping. No bitmap room is used.

Footprints now include table, every desk, workstation chair, all ten meeting/user seats, plants, tea cabinet and board. Expanded clearance accounts for the larger character body. Each actor may enter only its own chair/assigned seat; A* routes and sampled shortcuts clear the other furniture. Agents/leader pause and replan around occupied actor space rather than pass through one another; interrupted routes start at current positions. Only chosen participants gather, occupy distinct seats and return to their own chairs. Conversations open immediately on selection while the cosmetic walk proceeds. Meeting remains an editable agenda for Ari, not a fabricated live discussion or worker invocation.

A pure status adapter derives actual saved review/question counts, blocked reasons, exact target task IDs, dated waiting tiers and overdue dates. Small attention bubbles open the existing selected task tools/review flow. Historical state=working is explicitly labelled as recorded work with no live execution confirmation; it does not animate typing. Current save state is labelled Saving your command. Idle tea/rest is cosmetic. Role working/thinking pose inputs exist but are not manufactured without live activity evidence. No fake speech, automatic collaboration visits, performance improvement reactions or background execution was introduced. New deliverable identifiers can trigger one subtle completion response after initial load. Existing permissions, task IDs, charters, API writes, approvals and original-request recovery are retained.

Validation: all workstation-pair paths plus every agent/meeting-seat/return route sampled against expanded furniture footprints; evidence-backed status regressions for historical working, paused/saving, reviews, blockers and actual deadlines. Synthetic browser reviewed borderless light/dark scenes, direct real-task attention bubble, immediate Milo conversation, participant gathering/return, quiet mode and phone390px (no horizontal overflow; nine rail members; scene bottom683px above chat top705px). No live business messages, switches, assignments, approvals or meetings submitted. Current backend has no live execution/meeting-speaker/collaboration-presence stream; those animations remain inactive rather than inventing operational activity. Prior rollback: source6ca503fe6f8b3df39a9f3aae7984b44fcb6832e6 / dpl_96dCgdck6ShAb1M4aK3X2RUFue4h; docs main7f43713. No backend/schema, permissions, paid services, credentials, Worker or Apps Script changes.


Borderless office release verified: PR #87 merged as cccfa6cc9819ef3f26372211d81abb1fa52126f5 and explicitly deployed READY as dpl_3vfCHgeK7dw3WHH5F6Jpu9QMDiPd. Canonical planner/tracking aliases were present with aliasError null. Full npm run check, standalone TypeScript and focused lint passed. Live view showed a seamless dark surface (rgb25,28,35), one canvas, ten character labels and all nine team members. Light appearance also rendered the room/materials and floating controls consistently, then the original Dark preference was restored. In live Milo chat, scene bottom719.2px remained above dock top741.2px; no business message was entered or sent. Visual checks confirmed no wall/slab border, user-facing monitor/keyboard orientation, inward-facing meeting chairs, larger matte characters and saved attention counts. Synthetic room/seat/status/task-bubble, phone and meeting checks are recorded above. No worker execution, speech or autonomous collaboration was inferred from this UI release.


## Worker-reported live office activity — 3 December 2026

The office now uses a server-timed, reporter-bound three-minute execution lease stored in existing workforce task metadata. Working/thinking requires a genuinely working task and a fresh heartbeat; saved historical working state never produces a live work pose. Questions/reviews and blockers use actual task records. Ask, block, submit, approve and revise end the live session. Expired sessions, closed meeting joins, failed activity reads and on/off generation changes cannot remain live. Activity reads refresh every20 seconds while Office is visible; source errors fail closed. No new provider, schema, credentials, permissions or background executor was added.

Marketing Lead can open a one-hour recorded meeting invitation on an existing Coordinator task, with enabled invitees and an agenda. Only agents that report participation against that exact open invitation move to fixed table seats; invitations alone do not simulate attendance. Closing/expiry invalidates joins and returns attendees. There is no fabricated speaker stream or autonomous conversation.

Executor protocol: after starting actual authorised work, start live activity with working/thinking; confirm still active between real tool steps (target45 seconds), and end before idle/handoff/exit. A meeting phase requires actual participation and the matching invitation/task ID. Never renew presence from an idle browser, merely checking queues, or an on-switch. Native authenticated MCP return tools expose the same activity actions; signed-in desktop workers can use Task tools > Live activity reporting. Existing request IDs, optimistic remarks checks and bounded heartbeat receipts preserve uncertain-save recovery without growing permanent history on every pulse.

Validation: complete npm run check including production build; focused type/lint; service regressions cover expiry, reporter/session fencing, replay, bounded receipts, off/on invalidation, owner-only meetings, invitation matching and automatic end on questions. Synthetic UI verified Start/Confirm changes Atlas to Thinking, time advance changes it to Activity unknown, and recorded invitations display0 joined without manufactured attendance. A fresh synthetic invitation then confirmed only Atlas: the label changed to In meeting, he walked to his assigned table seat, unconfirmed Milo stayed at his workstation, and closing the meeting changed Atlas to Activity unknown. No browser errors were observed. All synthetic writes were local fixtures; no live business task, approval, switch or meeting was invented for testing.

Pre-release rollback: source cccfa6cc9819ef3f26372211d81abb1fa52126f5 / dpl_3vfCHgeK7dw3WHH5F6Jpu9QMDiPd (documentation main cbb075fbc9913f29d13e524311c51acfbeabd20c). Deployment evidence and existing worker prompt update are recorded after release. New heartbeats begin on actual worker pickup; this change does not prove unattended execution or retroactively certify old work.


Live activity release verified: PR #89 merged as d144e2aa6275abbc346fe41dedd9d68653e3740e and explicitly deployed to the existing Vercel project as dpl_PnfuqtW19X2Auzkwa5h92tdtGR9s. READY, aliasError null; canonical planner.localalike.com and go.localalike.com aliases confirmed. Merge tree matches checked feature head ceaa1bc3e4e22fab49d4cd5ab152e538c86c6f7c. Full npm run check, standalone TypeScript and focused changed-workforce lint passed; unchanged MCP route retains its prior explicit-any lint warning.

Production read-only QA showed actual saved waiting/review counts, Available for roles without current work, ten scene labels, nine team members and zero browser errors. Existing T473 reporting panel correctly showed No active execution session despite historical Work started. No live Start/Confirm, business message, switch, approval or meeting was submitted. Synthetic UI verified the actual service reporting and table participation/return flow separately.

The pre-existing local heartbeat local-alike-ai-workforce was updated through the Codex automation tool after production became READY. Fresh configuration readback verified the original prompt was preserved verbatim with only the live-reporting protocol appended; id/name/kind/ACTIVE status/hourly recurrence/target thread remained identical. No duplicate worker or schedule. Reporting applies on the next genuinely executing pickup; no real scheduled heartbeat has been observed under the new protocol in this release verification. This is worker-reported presence with expiry, not evidence of nine independent always-running model processes.


## Overnight AI workspace pass 1 — 3 December 2026

Unified floating team rail and tab bar geometry across Office, reviews, questions and team settings using a shared themed shell. Central content scrolls within safe bounds above the same shallow chat location. Review choices wrap into a compact grid, and question rows expand on demand. Answer drafts survive tab switching. Root now opens AI Workforce; redundant Home navigation is removed while existing permission gates and old overview implementation remain retained. Characters use a softer glossy material, subtle ambient looking/stretching and Clara glasses mo…42709 tokens truncated…or me. The minimal question endpoint loaded without errors; no business question was created for a test. Browser console and new-deployment error/fatal logs were clear during verification. Supabase journal aggregates remained unchanged and no supervision record was automatically created. Persisted supervision metadata, replay/conflicts, question-only answers and lost acknowledgements were exercised in isolated fixtures; actual human selections remain pending.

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

### Unified responsibilities — additive database preparation, 5 December 2026

Applied `unified_work_responsibilities` and `unified_work_monitor_functions` to dedicated Local Alike Supabase `regbofzmeqfwmbpjjjsj`. New private work_refs/followups/duty receipts/events/notices, reviewer/direct-recipient routing columns and monitoring functions only. Verified RLS enabled, anon/authenticated SELECT denied, and successful monitor execution. Native request/task counts remain zero; existing live Marketing 2,194 and Sales 2,860 source rows unchanged. No real business assignments or evidence uploads used for testing. Application release and named job activation are recorded below once verified.

Rollback source `674321916871c5b389633a1ad110a7a6807f3a51` / `dpl_DihJ7VXdyf5Pw1NR2bUEftYaJMXE`. Retain additive schema and all journals even on code rollback. Work monitor is independent of the existing KPI scheduler; disabling it must target its exact job name only. See `docs/UNIFIED-WORK.md` for permissions, sync, test and bounded-query limits.

Initial unified release `13681b5aba0c38338074a387e543763d973e2dfe` is READY as `dpl_HVw6cBaT4rAzpzRQssFnQa6tYRFi`; existing aliases assigned, aliasError null. Live smoke detected missing existing-server-role privileges on new private responsibility tables (migration-owner tests had missed this). Applied `unified_work_existing_server_access`, preserving anon/authenticated denial, and confirmed personal task feed recovery. Added a server-role regression test. This is the existing backend identity, not a new user/role/browser grant. `unified_work_monitor_schedule` enabled pg_cron job 1 `localalike-work-monitor`, `*/5 * * * *`, SQL only, no external sends. Existing KPI job infrastructure unchanged. No destructive production test, real assignment edit or evidence upload performed.

### Unified responsibilities — final READY and scheduled verification

Source `d64b5b25605743a197285ac062fb56fddef9d525` / deployment `dpl_AW75gQk8jDRxBEewoscdCCMhfZqN` is READY, existing aliases including planner.localalike.com and go.localalike.com assigned, aliasError null. Full checks/build and isolated actual-Postgres multi-user/privacy tests passed. Live task-feed recovery and request tabs verified read-only. The private existing server-role correction is recorded above and in server-access.sql; browser roles remain denied. The final category selector reuses one personal feed instead of refetching sources per switch.

`localalike-work-monitor` job 1 first scheduled run succeeded 2026-12-04 23:30:00 UTC. Deployment-scoped error/fatal smoke query returned no entries. No external sends, real task mutations, evidence uploads, new users/member grants or paid services. Initial source-load latency, polling (no Realtime), paginated/bounded reads and source-specific legacy workflow controls are documented limitations. Prior rollback remains the pre-feature deployment above; never discard new journals. Docs-only release record requires no publication.

### Assignment ownership — additive preparation, 5 December 2026

Applied `assignment_ownership_journal` on Local Alike `regbofzmeqfwmbpjjjsj`: private ownership_records/ownership_events only, with source keys/revisions/indexes and existing-server-only RLS/grants. Verified browser read denial and no server DELETE grant; no historical rows inserted. Existing live source counts remained unchanged, and native task count remained zero. No historical ownership, original IDs or relationships were corrected automatically. The dry-run evidence report is private and outside Git. See ASSIGNMENT-OWNERSHIP.md for mapping, entry points, tests and limitations.

Rollback before this release: d64b5b25605743a197285ac062fb56fddef9d525 / dpl_AW75gQk8jDRxBEewoscdCCMhfZqN. Retain ledger tables and all later events when reverting code. Existing follow-up monitor and KPI scheduler are unchanged; do not disable either as part of this additive release.

### Ownership repair — published and verified

Final code `0dfcfeb322642bf1ed0e9ee563b8285e3be28cee` / deployment `dpl_E4Sd3HZkfGwNYHocNhLbn98bziRq` READY, canonical aliases and no alias error. Full checks passed. Read-only live source-sender discovery, unchanged original details, unknown origin labels and private follow-up controls verified. First-click disclosure fix verified after publication. No browser errors; deployment-scoped error/fatal query returned no entries during smoke.

Post-verification ownership_records/events remain empty, native task/request tables remain zero, Marketing/Sales source counts unchanged. No historical ownership/ID/link edits, active historical follow-ups, production correction tests or employee notifications. No billing/member access/domain/Google writer/scheduler changes. Private audit reports outside Git contain actual IDs and unresolved issues; preserve unknown history pending evidence. Retain ledger tables/events on code rollback. Previous pre-feature rollback remains d64b5b25605743a197285ac062fb56fddef9d525 / dpl_AW75gQk8jDRxBEewoscdCCMhfZqN. Documentation-only follow-up needs no publication.

### Universal external collaboration — additive Phase 2 preparation

Applied `external_collaboration_foundation` to the existing Local Alike Supabase project. The new private schema has RLS on every table, browser-role SELECT denied, existing-server-only access and no server DELETE privileges. Control is disabled. No real grants, guest identities, verification messages, interactions or source changes were created. Source-record counts were unchanged by migration. Advisors show no new collaboration-schema findings; retained private migration archives still have their intentional deny-all informational notices.

Source includes one grant engine, audited source adapters, recipient verification/session infrastructure, encrypted delivery outbox, selected projections/snapshots, external-only proposals, attachment digest checks and access/audit/rate controls. No external UI or email dispatcher is included. Both database control and managed `EXTERNAL_COLLABORATION_ENABLED` opt-in are required. See EXTERNAL-COLLABORATION.md for supported adapters, tests, pending dependencies and rollback. Existing project/KPI sharing and UGC portals remain unchanged; they are not automatically migrated or given new permissions. Retain the new tables/journals on any code rollback.

### External collaboration foundation — published, inactive

Implementation PR #249 / source `6573297e89032abb995188324aad13314276fe6c` is published in `dpl_ACEz4Ka8nBHCyKdhKYiX62DPxwRD`, READY with existing canonical aliases and no alias error. `npm run check` passed including production build; the latest collaboration suite additionally passed isolated Postgres, production-adapter and HTTP-boundary tests. Live anonymous smoke returned the expected 503 for disabled collaboration reads/verification, 403 for sharing administration, and 401 for employee identity/private artwork even with a forged guest cookie. No real record IDs were used.

Post-release metadata confirms control=false and zero grants, collaborators, delivery outbox entries, interactions and events. No actual invitation, external send, source-record mutation, Google account policy change, public schema exposure, duplicate scheduler or paid service. Remaining UI/email-dispatch/retention/adapter/browser-launch dependencies are in EXTERNAL-COLLABORATION.md. Rollback deployment before this release is `dpl_E4Sd3HZkfGwNYHocNhLbn98bziRq`; retain the additive collaboration schema and future journals. This release-record follow-up is documentation only.


## 5 December 2026 — Universal Share UI and guest experience

PR #251 implements the shared dialog/renderer and 35 explicit source adapters; detailed capability matrix, screenshots, unsupported types and verification are in `docs/EXTERNAL-COLLABORATION-PHASE3.md`.

- Published source: `84b3e3b8af6d487ec9ee1e6b761ba46472af6c4d`; READY deployment: `dpl_2DKzpmAVdGrbB8LR1cp1RhfXnBvT`. Existing canonical/tracking aliases remain assigned with no alias error. No domain, paid plan or new service was added.
- Both sharing activation gates are enabled. The managed setting `EXTERNAL_COLLABORATION_ENABLED=true` is production-only. Database `collaboration_runtime.control.enabled=true` is the immediate independent kill switch. No record is externally accessible without an explicit authorized grant.
- Applied additive migration `external_collaboration_interface_indexes`; existing private RLS/browser-role denial preserved. Existing pg_cron has one distinct active `localalike-collaboration-retention` job at `30 2 * * *` UTC. Only expired access credentials/rate material is cleaned; original source records, immutable snapshots, audit and responses remain. Existing jobs were not modified.
- Google verified identities reuse the provider and receive a separate restricted session, never a member/department. Internal access still requires an existing role. Email authorization + manually sent copied link is supported; automatic invitation/verification email sending is not configured.
- Full `npm run check`, final production build, isolated Postgres security/management tests and Chrome content/collection/artwork/invoice journeys passed. Live Supabase source headers and required D1 schema were checked read-only; D1 metadata operation reported zero rows written.
- Production Chrome: guest page 200, no employee shell/overflow/browser errors; invalid token 404; anonymous list and forged email-only verification 401; unauthorized management 403. Private/no-store/no-referrer headers present; invalid token path unavailable. Runtime observation found no error/fatal entries.
- No real external recipient, production source record or private file was used as a sharing test. Post-release counts: zero grants, collaborators and interactions; denied-request audit events retained. Actual external Google login/production artwork download were not performed. Unsupported types and upload/notification/AI dependencies remain explicitly denied or deferred in the report.
- Rollback: first set the database control false; remove the environment opt-in or restore `dpl_ACEz4Ka8nBHCyKdhKYiX62DPxwRD` (source `6573297e89032abb995188324aad13314276fe6c`). Keep original records and collaboration tables/journals. Existing legacy links retain their original policies and can be managed from Share; do not silently delete them.


## External feedback, review and approval — Phase 5 release

PR #253 introduced the workflow; PR #254 corrected current-permission action visibility and partial-inbox availability. Final application source `a9832ab6a8fd59c14e53b9d02eb9a27bed01cd5d` is READY in deployment `dpl_CLKoqy4PJmvddkcQXcDeg4GTrupc`; all existing production aliases, including planner.localalike.com and go.localalike.com, are attached with no alias error. The initial Phase 5 deployment was `dpl_2E84o5FhErUMq4aHmT7zzbDFEumB`.

Canonical production Chrome smoke passed: guest landing 200, private/no-store and no-referrer, no employee shell, no mobile overflow or browser errors. Anonymous internal review reads/writes returned 401; invalid guest review/decision/upload probes returned 404; an email-only forged Google session returned 401. No production review, decision or reference file was created (all counts zero). All collaboration tables retain RLS, with no browser-role table grants. Final deployment error/fatal runtime log check returned no matching entries in the observed five-minute window. This is a bounded smoke test, not a claim of independent live testing of every employee or external identity.

Immediate rollback: disable either existing external-collaboration activation gate. Prior Phase 3 application rollback is deployment `dpl_2DKzpmAVdGrbB8LR1cp1RhfXnBvT`, source `84b3e3b8af6d487ec9ee1e6b761ba46472af6c4d`. Retain all additive private review tables, file metadata, historical rounds/decisions/messages and receipts; do not delete source or collaboration journals. No domain, paid service, employee membership, original business status or existing scheduler changed.

Complete capability, migration, tests, screenshots and limitations: `docs/EXTERNAL-COLLABORATION-PHASE5.md`. Full `npm run check` and isolated Chrome sharing/review journey passed after the final fixes. Manual copied-link delivery remains required; no sender, out-of-app notification or malware-scanning service was added.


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


## Observed shared task popup release — 11 December 2026

PR334 merged as `45eb62517560bfc6e253329fda75222547f32d1e`. Production deployment `dpl_6V2syQwLNH8d3EpL7TQxqq4xhAWD` reached READY for that exact SHA, with planner/go and retained aliases and no alias error. Tasks, content, projects and exhibitions share `RecordPopup` and `RecordPopupHeader`; redesign the common frame/header and `popup-workspace.css` once instead of maintaining separate task frames. Task details remain an inline editor inside that shared popup.

Observed live, read-only verification on the canonical planner: standalone task opened in the shared task workspace with Unlinked metadata, editable Deadline, collapsed full details and no intermediate source-summary link. Linked task opened directly in its parent's shared content popup, selected task had the pulse class, and expanding task details kept exactly one dialog. Verification tab was closed without editing or saving a field. No production task, date, link, approval, completion, email or agent assignment was changed.

Validation: full npm run check including production build passed after the shared-shell refactor. Chrome fixtures passed parent/direct opening, completed-task inline editing/collapse, reduced motion, standalone brief/date saves, preserved historical links and self-only completion, Studio/Work Hub hover completion using original source IDs, date drag/confirm/cancel, and denied source access. Source and generated Marketing contracts are synchronized; no archived Google Apps Script deployment was made. Existing failed date jobs retain their original request IDs for Retry same save; no business retry was submitted during verification. No original development task was supplied for Update visible progress, so no unrelated business task received implementation notes.

Rollback: `dpl_6z7uzCFzCbr5A8uhBG17W6LdCqGm`. A code rollback does not alter source records, relationships or retained save history.


## Observed compact shared task editing release — 11 December 2026

PR336 merged as `963af45d081c7ffdbbce4dbaf6b73f059166beac`; deployment `dpl_ChNeKg6axGnWRh856WnFKrZywfqX` reached READY. Final mouse-editing correction PR337 merged as `28602fc54f725047869abd12879334716910b713`; deployment `dpl_8VbrbmxC8WjUFVzqMDFnjQwEai4W` reached READY for the exact final SHA with planner/go and retained aliases and no alias error.

Tasks opened from projects/content and standalone/new tasks use one TaskEditFields component inside RecordPopup. It prioritizes title, editable brief/remarks, Priority and assignment; aligns four date/computed fields and optional type/reference; omits duplicate Details disclosure, stage/sequence form inputs and repeated parent metadata while retaining stored values. Timeline drag/keyboard ordering remains separate from editing text. The final deadline card is ordered after all tasks, uses the actual parent date, and offers previewed Complete/Cancel remaining task actions. Native task-group writes require current source/task permissions, exact membership, unchanged status/order/link expectations and validation of every write before commit. Historical closed tasks remain unchanged, protected steps require individual completion, accepted-workflow tasks stay in their own lifecycle, and parent status/publication is separate. No schema/grants or archived Apps Script deployment changed.

Validation: full npm run check/build passed on final code. Chrome fixtures verify Priority/brief persistence by real mouse click/typing, no drag during editing, identical project/content task fields, desktop date-row alignment, inline expand/collapse, retained drag/keyboard ordering, final group completion/cancellation and standalone/new-task edits. Engine fixtures verify source/task permission denial, stale/mismatched membership, protected steps and preservation of closed, unrelated and parent data. All save/complete/cancel mutations were synthetic.

Observed live on the canonical planner without changing field values: content task used the shared compact editor with Priority, four date fields, two link fields, no redundant Details label, no stage/sequence input, normal Task Brief focus and no drag preview. A project popup showed the same editor/Priority/date/link fields in one dialog and the final deadline card as the last timeline child. Verification tab closed without a save, completion or cancellation. No production business record, status, date, link, approval, email or agent assignment was changed. No original development task was supplied for Update visible progress; unrelated business tasks were not used for implementation reporting.

Rollback: pre-compact shared-popup deployment `dpl_6V2syQwLNH8d3EpL7TQxqq4xhAWD`. Preserve source records and queued request IDs; code rollback never rewrites business history.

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

### Shared Studio production cutover

Cloudflare localalike-planner-web version ea366d9c-20ec-4320-9ed1-7d9859ef694d from main 6d421bd reached 100% traffic. All 25 bindings matched prior version ba6e3b37-f087-45de-ae75-c6d68f34a1e0. Signed-out route checks preserved sign-in destinations and private API returned 403. Signed-in flows used isolated fixtures. No grants or schema changed.

### Studio schedules and owner navigation

Cloudflare Worker localalike-planner-web b7930a40-c88e-4cea-9ead-24d4b28e94ef from 3f2504b verified at 100% after clean Node 24 checks. Rollback version ea366d9c-20ec-4320-9ed1-7d9859ef694d. All 25 bindings matched. Live owner redirect, project KPI and budget controls, Creative defaults, upload control and unauthenticated denial verified. Other accounts used live grants in isolated authorization tests. No production records or permissions changed.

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

### Auto-post with no production tasks

A verified empty task list permits auto-post approval and scheduling. Open production tasks, unavailable data and blocking approvals still stop posting. General readiness labels retain their old meaning. No migration. Previous Worker bc223df8-743e-404c-ab73-6dd7c37a8dc2. See tests/studio-publishing.cjs.

### Project auto-post permissions

See docs/PROJECT-FUNCTION-ACCESS.md. Verify project previews and compare ready job IDs, revisions and dates across release. Roll back by restoring only changed grants from access history with a revision check and returning to the previous web Worker version. Keep publishing history and jobs intact. No schema migration.

### Journal update
Additive journal_photos storage, no new bindings. No automatic publication or rewrite of existing articles. Rollback target before this change was 442bc25e-ad53-4118-b552-b5bfcc9221cc. Keep hidden drafts intact on rollback and avoid editing bilingual records with the earlier editor.
