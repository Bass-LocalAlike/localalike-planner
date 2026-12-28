# Website menus, member area and promotions

Agreed with the business owner on 24 December 2026. This is the source of truth for the build; the handoff records what has shipped.

## Website main menu

Five full-width dropdown menus. On phones each becomes an expandable list.

1. **Travel** — Destinations column and Experiences column (filled from live trips, each with View all), and three cards for the three ways to travel:
   - **Standard trip**: discover, book, pay.
   - **Join tour**: interest, minimum reached, then book and pay.
   - **Private tour**: request, custom itinerary and quotation, then book and pay.
2. **For Organizations** — corporate, CSR, education and government trips; Request a proposal. Replaces Group travel.
3. **Local Products** — a Local Aroi column and a Local Alot column built from the shop's categories that have live products (each with Shop all), and cards: Gift sets, Add to your trip, Meet the makers, Corporate gifts.
4. **Journal** — latest stories and categories.
5. **About Us** — Our journey, Our impacts, Founder & team, News/Awards, Support community; a Communities column: Partners, Communities, Our development.

## Account dropdown

Profile · My Trips/Orders (trips and Aroi/Alot orders together) · To review · My Rewards (coupons) · My Missions · Affiliate · Points · Traveler Info · Settings / Help Center / Contact Us · Invite a friend (featured card). Signed out: Sign in with Google and the invite card. Our own design; the structure follows a familiar travel-app account page, not its branding.

## Rules

- **Earning points:** spending ฿10 earns 100 points (10 points per baht) on trips of every kind and on product orders. Points are credited only after the trip has happened (or the order is delivered), so cancellations never pay out.
- **Past trips:** customers earn points for trips taken before launch once they review the trip.
- **Spending points:** a point has no fixed baht value. Marketing sets the redemption rate in each promotion, scoped by period and by program, product, brand or travel type. Limits (share of a booking, per customer, total budget, uses) are set per promotion.
- **Coupons:** created by Marketing with the same scopes and limits. One coupon and points may be used together on one booking.
- **Referrals:** points only. Marketing sets the amounts for the invited friend and the inviter. The friend's points can be used on the booking they are making now.
- **Affiliates:** real money, with registration. Marketing approves applications, sets commission rules and manages payouts. The system prepares the payout list; people make the bank transfers. The site never moves money by itself.
- **Missions:** set up by Marketing; each mission awards points.
- **Who pays:** every discount comes out of Local Alike's margin, never the community's share.
- **Back office:** one Promotions page under Marketing, merged with Sales' Promotions & Bundles. Marketing handles everything. Coupons need approval (decided 29/12/2026): a coupon that someone who is not an Admin creates, or whose code, discount, dates, cover, limits or My rewards listing they change, cannot be used at checkout until an Admin approves it. An Admin's own coupon is live at once. Coupons that were already saved before this rule keep working until their terms are changed. For the other kinds (points, referral, mission, bundle) approval stays optional: Marketing can send one for approval when it chooses.

## Phases

1. Menus and account dropdown using data that already exists (Profile, Trips/Orders, To review, Traveler Info, help).
2. Promotions data model, points ledger, referrals; the Marketing Promotions page.
3. Checkout: coupons, points and referral points applied before payment (payment path: full checks).
4. Earning after trips, orders and reviews; missions.
5. Affiliate registration, tracking links, commission and payout list.

## Build status

- **Phase 1 (built, not released):** the five website menus with photo boxes, the four ways to travel (Pick from programs, Personalized for you, Travel with others, Travel as a team) and the account dropdown. The account links that belong to later phases (points, rewards, missions, affiliate, invite) don't have their pages yet.
- **Phase 2 (built, not released):** `lib/promotions/model.ts` (rules: earning, scope, limits, coupon plus points quote, never below ฿20 payable), `lib/promotions/store.ts` (D1 tables `promo_promotions`, `promo_ledger`, `promo_uses`, `promo_referral_codes`, `promo_referrals`; points keyed on the Google account `sub`; one ledger row per change, unique per reason and reference), `app/api/promotions/route.ts` and the Promotions page (`/promotions-bundles`, now under Marketing, permission `marketing.promotions`; Sales' product deals are its last tab). Approval: only an Admin approves or declines. A promotion that is waiting for approval or was declined isn't live. For a coupon approval is required (`approvalAfterSave` in `lib/promotions/model.ts`): the server marks every coupon a non-Admin creates or materially changes as `approval.required` and sends it for approval unless it is a draft; until it is approved the checkout answers as for an unknown code. Changing only the name, note or status keeps the approval. Stored coupons without the mark (saved before the rule) stay usable until their terms change. For the other kinds approval is optional, and Marketing editing an approved one clears its approval. Tests: `tests/promotions.cjs`.
- **Access change:** the page used to need `sales.pipeline`; it now needs `marketing.promotions`, which Marketing heads and admins get by default. Sales staff keep the product deals through the product pages.
- **Phase 3 (built, not released):** the trip payment form has a "Coupon or points" box. The price preview comes from `GET /api/site/checkout`. When the customer pays, `buy()` prices the booking again from stored content and the customer's own ledger, stores the amount after the discount (so the Stripe amount check still holds), and holds the coupon and points (`holdBooking`) before Stripe opens. A paid booking confirms the hold. Cancelling, or failing to open the payment page, releases it. A booking that could still be paid again keeps its points held until it is cancelled or its travel date passes (`releaseStale`). Discounts are recorded per booking in `promo_uses`, so finance can charge them to Local Alike's margin. Product orders are not included yet, because online product checkout is still off.
- **Phase 4 (built, not released):** `lib/promotions/earn.ts` credits points when a customer opens their account. Paid trips earn once their travel date has passed (only trips on or after `earn_from`, the day the first points program went live). Older trips earn once reviewed (a completed `survey_responses` row for `order:<id>`). Missions pay up to their allowed times, for these triggers: signup, profile, first trip, each trip, review and invite. The inviter is rewarded after the friend's first trip. Cancelled trips and payments under review never earn. The member pages (`lib/website/member.ts`, `member-page.ts`) are served at `/my-trips?view=points|rewards|missions|invite|review|help`, and `view=profile` opens My details. An invite link is `/my-trips?view=invite&join=CODE`: a cookie keeps the code while the friend signs in with Google, then brings them back to accept it, and only new customers can. A coupon appears in My rewards only when Marketing ticks "Show in My rewards". The "product order" mission trigger pays nothing until online product checkout is on.
- **Phase 5 (built, not released):** affiliates (`lib/promotions/affiliates.ts`, Promotions → Affiliates tab, `/my-trips?view=affiliate`).
  - **Applying:** a signed-in customer applies with their name, phone, channel and audience, and agrees to the terms. Marketing (anyone with edit rights on Promotions) approves the application with a commission % or declines it with an optional reason. Marketing can later change the commission, pause the link or restore it. No emails are sent; the applicant sees the answer on their Affiliate page.
  - **Links:** a link is any site page with `?aff=CODE`. Clicks are counted per day, and a cookie keeps the code for the set number of days (30 by default).
  - **Commission:** a trip checkout or custom-trip payment made with that cookie is credited to the affiliate. Commission is fixed then, as a % of what the customer pays. It is earned once the booking is paid and its travel date has passed, and cancelled if the booking is cancelled. An affiliate's own bookings never earn.
  - **Payouts:** "Prepare payout list" groups the earned commission of approved affiliates who have reached the minimum payout (฿500 by default). The list downloads as CSV with name, email, phone, number of bookings and amount. No bank details are stored. A person makes the transfers, then marks the list paid with a transfer reference. Commission already in a list never changes.
  - **Defaults:** 5% commission, 30 days, ฿500 minimum. Marketing changes these on the tab.
