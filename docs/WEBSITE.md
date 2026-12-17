# Public website and its Planner editor

The public Local Alike website is served by this application, and its content is managed in
Planner under **Marketing › Website**. Status: built and checked locally; **not deployed, and the
`www.localalike.com` domain still points at the previous Squarespace site.**

## What is where

| Part | Location |
| --- | --- |
| Public pages (no sign-in) | `app/site/[[...path]]/route.ts` — a Route Handler, so it never enters the signed-in dashboard layout |
| Page HTML | `lib/website/render.ts` (pure string rendering, all content escaped) |
| Stylesheet | `public/site-assets/site.css` |
| Content model and validation | `lib/website/model.ts` |
| Storage | `lib/website/store.ts`, table `website_content` in the existing D1 database |
| Editor API | `app/api/website/route.ts` (GET list, POST save one document) |
| Editor screen | `app/website/website-manager.tsx`, page key `marketing.website` |
| Starting content | `lib/website/seed.json`, produced by `scripts/website/import-squarespace.mjs` |

Public paths keep the previous site's addresses: `/`, `/trips`, `/trips/p/<slug>`, `/update`,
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

If storage cannot be reached, public pages fall back to the seed and are sent `no-store`, so a
visitor never sees an error page for a read. Otherwise pages are cached for two minutes.

Text fields use a small plain format: blank line between paragraphs, `- ` for a bullet, `## ` for
a heading, `**bold**`, `[label](https://link)`. Raw HTML is never stored or rendered.

Access: `marketing.website` is a new page key. Admin and Marketing Head receive edit through the
existing presets (every `marketing.*` key); other roles have none until granted in Roles & access.

## Known limits — decide before the domain is switched

1. **Photos are still hosted by Squarespace.** Every image address in the seed points at
   `images.squarespace-cdn.com`. Cancelling the Squarespace plan will break them. Photos must be
   copied to storage we control first; the editor currently accepts photo addresses only (no upload).
2. **Booking still goes to the Squarespace checkout.** Each imported trip's booking link is its old
   product page. The new site has no cart or payment. Trips also show LINE and email enquiry buttons.
3. **Imported text is the English text of the old site**; the home page is Thai. There is no
   language switch.
4. The old site's contact and newsletter forms were not imported. The contact page lists the
   channels instead.
5. Pages built from custom code on the old site (Impacts, Thai Vibes, BCAW, Work, Contact) were
   imported as text, photos and buttons. Their original layouts were not reproduced; review them.

## Re-importing

`node scripts/website/import-squarespace.mjs` rewrites `lib/website/seed.json` from the public
Squarespace pages. It does not touch content already saved in Planner; the seed is only used for
an empty table and as the read fallback.

## Checks

`node tests/run-typescript-test.cjs tests/website-content.mjs` (part of `npm run check`) validates
the seed, link and image rules, escaping, draft hiding and that every seeded page renders.
