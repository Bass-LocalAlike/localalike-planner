# Website preview and sales intake

The public route on Planner is /site. Use Marketing → Website to edit a trip. A minimum above one opens an interest list per trip and date. A traveller rate replaces the option price for every date. Keep existing group packages as fixed totals with per-person pricing disabled. Rates and minimums need explicit product decisions. The importer does not invent either.

Sales pipeline → Website requests reads the shared D1 queue. Staff require both sales.pipeline and website.bookings. Add to Sales pipeline creates the master record with a stable request ID. Staff publish a proposal from the queue. A draft revokes its old public URL. Publishing makes the text, photos, total and optional PDF visible to anyone holding the link. Keep contact details and internal notes out of these fields. Customer confirmation locks terms. The shared renderer controls all layouts. Print to PDF generates copies on demand. Manual PDF uploads are capped at 1.5 MB.

My trips (`/api/site/requests`) has three tabs: upcoming, booking history and my details. Paid website bookings appear there because checkout links the order to the device cookie in `website_order_profiles`; a failure to link never stops payment. Bookings paid before this was added are not linked: the customer adds one with its booking number and email. Both must match, tries are limited to eight an hour per email, and an added booking shows the trip, date, travellers, total and status, never the contact details stored on it.

Saved name, email and phone live in `website_profiles` and fill the booking forms on that device. Until the visitor saves them, the latest booking made on the same device supplies them. Delete saved details removes the row, not the bookings. These replies are sent `no-store`.

My trips uses an opaque device cookie and optional one-time device transfer. Customers must retain one signed-in device. No email verification or automated messaging. Website interest counts are expressions of interest, not capacity holds. Check availability before publishing any quote. Payment requires Stripe and webhook configuration. Resolve pending payments with the provider before any retry. The website does not mark a Sales master record as won.

Run node tests/site-journey.cjs for a synthetic SQLite test with stubbed identity and Sales master. Run node tests/run-typescript-test.cjs tests/website-content.mjs for catalog and checkout validation. Rebuild the imported asset library using node scripts/website/prepare-media.cjs and review the manifest before releasing. Newly pasted photo URLs still depend on their source.

Verify go.localalike.com routing independently. Do not switch the main domain until testing real Sales permissions, inventory, payment recovery and webhooks, and reviewing translated content and redirects.

## Traveller details, extra services, stories and news

Order of a purchase: sign in with Google, pay, then answer the questions. The sign-in step is required only while `SITE_GOOGLE_SIGN_IN` is `on`; while it is off customers pay without signing in. The choice waits in a ten-minute cookie during the Google step and the price is computed again afterwards. The payment form asks only for the option, date and number of people. Stripe collects the email, phone and name with the payment; the webhook copies them to the booking. Extra services and names follow in the traveller form. Interest lists and requests without payment still ask for contact details, because there is no payment to collect them.

After payment Stripe returns to `/api/site/travellers?order=…`: names as on the passport, food allergies, health conditions, contact and remarks, for the guide and the insurer. Rows are in `website_travellers`, one per booking. Only the device that paid sees what it sent; a device that added the booking with its number and email can send the form but not read it. The form stays open from My trips until the day before the trip, and the customer can delete the details there. Staff see them in a paid booking under Website → Bookings (`website.bookings`), loaded one booking at a time. There is no automatic deletion after the trip: decide the retention period. No email reminds a customer who skips the form.

Extra services (food, car, accommodation, third-language guide, other) are written at the start of the booking note. They never change the price; staff quote them separately.

`/stories` and `/news` split the articles of `/update`. Set "Shown under" on an article to move it. Every article ends with trips to the communities it names, otherwise the first four trips; the names are listed in `lib/website/sections.ts`. Trip pages build the timeline and folds from the headings and times in the description (`lib/website/trip-program.ts`); text without them is shown as written.
