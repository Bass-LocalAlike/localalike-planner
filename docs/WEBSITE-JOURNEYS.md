# Website preview and sales intake

The public route on Planner is /site. Use Marketing → Website to edit a trip. A minimum above one opens an interest list per trip and date. A traveller rate replaces the option price for every date. Keep existing group packages as fixed totals with per-person pricing disabled. Rates and minimums need explicit product decisions. The importer does not invent either.

Sales pipeline → Website requests reads the shared D1 queue. Staff require both sales.pipeline and website.bookings. Add to Sales pipeline creates the master record with a stable request ID. Staff publish a proposal from the queue. A draft revokes its old public URL. Publishing makes the text, photos, total and optional PDF visible to anyone holding the link. Keep contact details and internal notes out of these fields. Customer confirmation locks terms. The shared renderer controls all layouts. Print to PDF generates copies on demand. Manual PDF uploads are capped at 1.5 MB.

My trips (`/api/site/requests`) has three tabs: upcoming, booking history and my details. Paid website bookings appear there because checkout links the order to the device cookie in `website_order_profiles`; a failure to link never stops payment. Bookings paid before this was added are not linked: the customer adds one with its booking number and email. Both must match, tries are limited to eight an hour per email, and an added booking shows the trip, date, travellers, total and status, never the contact details stored on it.

Saved name, email and phone live in `website_profiles` and fill the booking forms on that device. Until the visitor saves them, the latest booking made on the same device supplies them. Delete saved details removes the row, not the bookings. These replies are sent `no-store`.

My trips uses an opaque device cookie and optional one-time device transfer. Customers must retain one signed-in device. No email verification or automated messaging. Website interest counts are expressions of interest, not capacity holds. Check availability before publishing any quote. Payment requires Stripe and webhook configuration. Resolve pending payments with the provider before any retry. The website does not mark a Sales master record as won.

Run node tests/site-journey.cjs for a synthetic SQLite test with stubbed identity and Sales master. Run node tests/run-typescript-test.cjs tests/website-content.mjs for catalog and checkout validation. Rebuild the imported asset library using node scripts/website/prepare-media.cjs and review the manifest before releasing. Newly pasted photo URLs still depend on their source.

Verify go.localalike.com routing independently. Do not switch the main domain until testing real Sales permissions, inventory, payment recovery and webhooks, and reviewing translated content and redirects.
