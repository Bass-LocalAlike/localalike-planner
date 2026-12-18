# Planner releases

GitHub `main` is the primary source for Planner and the public website, from 19 December 2026. Do not deploy to Vercel or change DNS.

    git clone https://github.com/Bass-LocalAlike/localalike-planner.git

Use feature branches from main, review the diff and pull the latest main before merging. Keep the pre-push hook enabled. Never store tokens in remote URLs.

The Cloudflare Artifacts repository `localalike/localalike-planner` is an older copy and no longer receives this work. Workers Builds still watches its main, so a push there can upload a candidate that lacks newer GitHub work. Before promoting any version, confirm that it was built from GitHub main.

## Release procedure

Use Node 24 and npm ci in a clean checkout. Run npm run check:cloudflare. This runs the full check including Sales, the website journey test and the OpenNext build. Stop on failure. A build does not activate a release.

Verify Wrangler identity and the current live version, record the rollback version, and upload a candidate from reviewed main using

    npx wrangler versions upload --config cloudflare/wrangler.web.jsonc --keep-vars --upload-source-maps=false

Compare bindings with production before promotion. Test with isolated data. Promote the exact verified version in Cloudflare Workers. Verify traffic, sign-in, website intake and Sales visibility. Revert to the recorded previous version if checks fail.

The planner.localalike.com Pages gateway localalike-planner-gateway serves localalike-planner-web. The go.localalike.com gateway and schedules remain independent. Preserve Supabase, D1, existing Blob uploads, OAuth settings and legacy runtime compatibility flags. Migration baseline c35d886cfd549db8d7fdab67a5fe693244914b22 served by version 1581558f-489b-48fa-859c-63de6517c36a. Always check live state before rollback.

On macOS or Linux, `sh scripts/cloudflare-candidate.sh` runs these steps after npm ci: it checks for a clean, current GitHub main, runs the checks and uploads a candidate without changing live traffic.

## Automatic candidates from GitHub

`.github/workflows/cloudflare-candidate.yml` runs on every push to `main`. It installs with npm ci on Linux, runs `npm run check:cloudflare` and uploads the result as a candidate version tagged with the short commit. It never changes live traffic: promote the version in Cloudflare Workers after testing it, as above.

It needs two repository secrets, added by a repository admin: `CLOUDFLARE_API_TOKEN` (a token limited to editing Workers scripts on this account) and `CLOUDFLARE_ACCOUNT_ID`. Without them the upload step fails with a message naming the missing secrets, and nothing is uploaded.