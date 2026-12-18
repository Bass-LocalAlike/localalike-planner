# Planner releases

Cloudflare Artifacts is the primary private source for Planner and the public website. Use the work account bass@localalike.com only. The GitHub copy is historical. Do not push there, deploy to Vercel or change DNS.

    git clone https://0bf56deb1ff5e3c69b08fcf0d83d6d2a.artifacts.cloudflare.net/git/localalike/localalike-planner.git

Use a short-lived Artifacts credential via a Git credential helper. Never store tokens in remote URLs. Verify origin points to Artifacts before fetching. Use feature branches from main, review the diff and pull the latest main before merging. Keep the pre-push hook enabled.

## Release procedure

Use Node 24 and npm ci in a clean checkout. Run npm run check:cloudflare. This runs the full check including Sales, the website journey test and the OpenNext build. Stop on failure. A build does not activate a release.

Verify Wrangler identity and the current live version, record the rollback version, and upload a candidate from reviewed main using

    npx wrangler versions upload --config cloudflare/wrangler.web.jsonc --keep-vars --upload-source-maps=false

Compare bindings with production before promotion. Test with isolated data. Promote the exact verified version in Cloudflare Workers. Verify traffic, sign-in, website intake and Sales visibility. Revert to the recorded previous version if checks fail.

The planner.localalike.com Pages gateway localalike-planner-gateway serves localalike-planner-web. The go.localalike.com gateway and schedules remain independent. Preserve Supabase, D1, existing Blob uploads, OAuth settings and legacy runtime compatibility flags. Migration baseline c35d886cfd549db8d7fdab67a5fe693244914b22 served by version 1581558f-489b-48fa-859c-63de6517c36a. Always check live state before rollback.

Workers Builds watches main in localalike/localalike-planner. The automatic build runs npm run check:cloudflare and uploads a candidate only. Use the manual upload above only for recovery to avoid duplicate versions. Preview builds are disabled.

For manual recovery in the canonical checkout, run sh scripts/cloudflare-candidate.sh after npm ci. It checks the work login, clean main and remote commit before uploading.
