# 301 redirects for the move from www2 to www

Prepared 23 December 2026 for the day `www.localalike.com` switches from the old site to the new one, which runs on `www2.localalike.com` today. In use since 27 December 2026 through `lib/website/old-addresses.ts` and `proxy.ts`. The bare domain also needs an address in DNS before its redirect works.

The table is [redirects-301.csv](redirects-301.csv). It covers the 65 old addresses that search engines know about. Every `new_path` was checked on www2 and returns 200.

| kind | count | what to do |
|---|---:|---|
| `same` | 32 | The new site has the same path. No rule needed once www serves the new site. |
| `host` | 3 | `localalike.com`, `http://localalike.com` and `http://www.localalike.com`: one host-level 301 to `https://www.localalike.com` with the same path and query. |
| `301` | 25 | Old path missing on the new site: a 301 to `new_path`. |
| `other-host` | 2 | `catalog.` and `thai-vibes.localalike.com` are separate sites. Decide before the switch whether they stay or send visitors to `/trips` and `/thaivibes`. |
| `keep` | 3 | `go.localalike.com` short links. Do not change. |

How the missing pages were matched:

- Thai Vibes sub-pages (`/heritage-vibes`, `/deal-vibes`, `/taste-of-the-town`, `/thailand-culture`, `/new-page-5`) go to `/thaivibes`. Cherish sub-pages go to `/cherish-andaman`.
- News categories became Stories and News: Local Story and Local Wisdom go to `/stories`, Local Event and Local PR go to `/news`, and Local Impact goes to `/impacts`.
- Old trips: each goes to the closest trip by place and theme. Two Chiang Mai trips with no counterpart go to the Chiang Mai trip list.
- `/projects` has no index page on the new site, so it goes home.

Rules to follow when the redirects are put in:

- Keep the query string (for example `?lang=` and UTM tags) when redirecting.
- Match old paths case-insensitively, with or without a trailing slash. The new site already strips trailing slashes with a 308.
- Old category addresses contain a space (`/update/category/Local%20Story`). Match the encoded form.
- Use 301, not 302, and redirect in one hop: old address straight to the final page.
- After the switch, check each row with `curl -sI` and submit the new sitemap (`/sitemap.xml`) in Google Search Console.
