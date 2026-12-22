# Surveys & Insights

Customer surveys, feedback cases, satisfaction analytics and public review approval. Marketing → **Surveys & Insights** (`/surveys-insights`).

## Where things live

| Part | File |
|---|---|
| Question bank, templates, scales, activation, metrics, issue rules, consent text | `lib/surveys/model.ts` |
| D1 storage (schema `survey-schema-v1`, all tables `survey_*`) | `lib/surveys/store.ts` |
| Access mapping (no new permission keys) | `lib/surveys/access.ts` |
| Customer survey page, group QR page | `lib/surveys/page.ts`, `lib/surveys/site.ts`, `public/site-assets/survey.{js,css}`, `survey-share.js` |
| Public API (submit, upload, review, withdraw, approved media) | `app/api/site/survey/route.ts` |
| Staff API | `app/api/surveys/route.ts` |
| Back Office workspace | `app/surveys/surveys-workspace.tsx` |
| Website review component (trip pages, `/traveller-reviews`) | `lib/surveys/reviews-html.ts` |
| Tests | `tests/surveys.cjs` (in `npm run check`) |
| Preview fixture | `scripts/preview-fixtures/surveys.cjs` |

Existing records are linked, never copied: a departure survey is keyed by trip slug + first day (`SVI-<slug>-<date>`), the same identity website orders use. An identified participant is `order:<website order id>`. No customer, trip or project table is duplicated.

## Rules

- **Activation:** hidden before the trip date; active from 00:00 Bangkok time on the first day; closes after the last day plus the template's collection period (default 7 days). Cancelled → disabled. Rescheduled → follows the new dates. Operations can open or close manually; every change is audited.
- **Standard vs custom questions:** standard ids, wording and scales are fixed (`STANDARD`); a template may only choose which rows of a standard rating group apply and whether it is required. Custom questions get a `c_` id prefix and are reported separately. Saving a template creates a new version; each response keeps the version it answered.
- **Identity:** personal links (from My trips) allow one response per participant. The group QR/link is anonymous and rate limited; it is reported separately from verified completion.
- **Metrics:** CSAT = share of 4–5 on overall; NPS = % 9–10 minus % 0–6; averages exclude N/A and missing answers; completion = verified unique identified participants ÷ invited participants. Only completed responses count. Samples under 5 are flagged; mixed template versions are flagged.
- **Issues:** overall 1–2 → high; any category 1–2 → that category's department; NPS 0–6 → recovery (one case with the overall one); safety → urgent to management; contact requested → follow-up. One case per response and category (`UNIQUE(response_id, category)`). Routing is configurable. A case can be sent to its department through the existing My Requests workflow, as the signed-in staff member. Nobody is contacted automatically.

## Public reviews: owner-only publication

- Everything starts as **Pending approval**. Only `bass@localalike.com` (`OWNER_EMAIL`) can approve, publish or feature. The check is in `decideReview` (store), so it holds for every caller: the staff API, admins and scripts alike. The Back Office hides the buttons as well.
- Publication stores `approved_hash = version_hash`. Any change by the customer resets the review to pending and clears approval, so changed content leaves the website until it is approved again.
- The public read (`publicReviews`) returns only reviews that are published, approved by the owner, whose approved hash equals the current version, with a live `review` consent. Media appears only if it was selected by the owner and has live `media` consent; the rating only with `rating` consent.
- Media is uploaded to the private file store under `survey-media/` (magic-byte checked; photos ≤ 8 MB are resized in the browser, which also removes camera metadata; videos ≤ 20 MB; at most 3 files). Public media is served by `GET /api/site/survey?media=…` only after the same check on every request, with a 60-second cache. Trip pages that show reviews are not cached, so a withdrawal or unpublish takes effect at once.
- The customer can withdraw from the thank-you page (the private response secret on their device). Withdrawal records `withdrawn_at` on every consent and removes the review and its media.
- Consent records keep the type, wording version (`CONSENT_VERSION`), timestamp, display name, review version hash and media ids.

## Access (existing page keys)

| Key | Grants |
|---|---|
| `marketing.performance` view / edit | Every tab, exports (edit), templates (edit), routing (edit), review moderation except approval |
| `operations.bookings` view / edit | Surveys tab (departure QR, open/close, add departure), Operations and Projects cases |
| `sales.pipeline` view | Sales, Local Aroi and Local Alot cases |
| `bass@localalike.com` | Approve, publish, feature public reviews |

Exports leave out participant ids, contact details and sensitive pre-trip answers (`pt_*`). Contact details appear in a case only when the customer asked to be contacted.

## Integration points still owned elsewhere

- **Organisation-owned short links (AI 3, Tools → Links & QR):** Tools links are personal by design, so departure QRs currently encode the direct survey address, drawn with the shared Tools QR renderer (`lib/links/qr.ts`). When Links & QR offers organisation-owned links, swap the encoded URL for that link; the survey token stays the same.
- **Product surveys (AI 6):** the `tpl-product` template and the `product` routing exist; product orders need to call `ensureInstance` with `kind:'product'` once the commerce order handover is merged.
- **Customer portal (AI 7):** My trips shows *Give feedback* and *Show QR for my group* from the trip date (`/survey/trip/<order>`), which checks that the signed-in traveller owns the booking.

## Release notes

Additive only: new `survey_*` tables created on first use, no changes to existing tables. `/api/site/survey*` is allowed on the preview host (`planner.localalike.com`) next to the existing Google return path. Nothing is published automatically and no emails are sent.
