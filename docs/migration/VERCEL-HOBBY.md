# Free-only Vercel Hobby candidate

Status: preparation branch, NOT deployed, not ready for cutover. Owner confirmed non-commercial use. No paid service, subscription, DNS change or source-site change occurred. This branch explores the owner's later request to use free hosting after the original Cloudflare-only audit. The exact published source remains on main and the prior Cloudflare preparation remains in draft PR #1.

## Selected free components, subject to verified quotas

- Vercel Hobby: Next.js app. Native production build and strict TypeScript checks pass locally. No Pro trial or upgrade is authorized. Account access and Hobby plan are now verified. No existing planner project was found in bass19; the other website project was left unchanged.
- Existing Cloudflare Free D1: retains SQLite schema and identifiers. Prepared a small signed server-to-server bridge for the EXISTING localalike-planner Worker, using native prepare/bind/batch semantics. It is disabled by default, has no CORS, rejects browser Origins, verifies HMAC plus timestamp and never logs SQL/credentials. The Node adapter performs no automatic retries of uncertain writes. No Cloudflare API credential needs to be copied to Vercel for this design.
- Vercel PRIVATE Blob on Hobby: provider policy pauses access above allowances instead of charging overages. Prepared a compatibility adapter preserving original object keys, content types and UGC/itinerary authorization metadata; no private Blob URLs are returned by it. Metadata uses a new target-only portable_files table. No store has been created and no source object has been moved. Confirm total source bytes and usage fit the Hobby allowance before selecting it.
- Hourly automation: must use the existing Cloudflare Free Worker (or another explicitly approved free scheduler), not Vercel Hobby's daily-only cron. This is a planned adapter, not an installed schedule. Original source automation remains enabled and unchanged.

Free limits can stop service. This is a zero-additional-charge design within verified allowances, not unlimited capacity or a completed migration. Existing Google Sheets/Apps Script services and permanent IDs remain unchanged.

## Candidate code and verification

- lib/platform/remote-d1.ts and cloudflare/database-bridge.ts: portable D1 transport and native execution candidate.
- lib/platform/private-files.ts and vercel-blob-provider.ts: private object compatibility, bounded prefix listing and preserved custom metadata.
- next.vercel.config.ts / scripts/migration/build-vercel.mjs: native Next build alias for cloudflare:workers, selected only for PLANNER_RUNTIME=vercel. Existing Cloudflare build remains available.
- vercel.hobby.json: inactive candidate configuration; not active vercel.json. No project settings were applied.
- cloudflare/wrangler.database-bridge.jsonc: exact existing Worker/D1; bridge disabled, workers.dev/preview URLs off, no routes/crons. Wrangler dry-run passed; never uploaded/deployed.
- npm run build:vercel: PASSED, including strict type checks. Existing unknown JSON response types, missing comment interfaces, nullable arithmetic, database optionality annotations and tuple inference were fixed; layouts/styles and permission rules were not redesigned. Null arithmetic retains the prior JavaScript zero-coercion behavior.
- npm run test:portable: PASSED for signed transport, native batch use, zero/null values, unsigned/browser denial, no automatic uncertain-write retries, private files, preserved authorization metadata, quotas and uncertain metadata outcomes.
- UGC security, relationship permissions, project scope, Meta approval and save-queue regression suites: PASSED.
- Local Next server rejected spoofed oai identity headers on /api/me (401), /api/roles (403), /api/studio (401), /api/ugc (401). No real data/credentials were configured in these tests.

The existing Cloudflare preparation source-preservation script is for that original branch; it intentionally is not the validation gate for this Vercel compatibility branch, which needs narrowly scoped infrastructure/type edits.

## Authentication: decision required

The original Sites identity remains unchanged on the source website. The owner approved Google sign-in for the portable candidate. Auth.js Google OIDC is now implemented, including verified authoritative emails, the existing allowlist, PKCE/state/nonce, encrypted secure sessions and current role rechecks. Incoming Sites identity headers remain untrusted on Vercel. No users or permissions are created by authentication.

Google client credentials and a fixed preview origin are still required. Actual Google sign-in and revocation must pass preview verification before authentication.configured can become true. See [GOOGLE-SIGN-IN.md](GOOGLE-SIGN-IN.md) for exact setup, dependency status and validation requirements.

## Large uploads: preserve existing 5 MB / 20 MB functionality

Vercel Hobby's Function body cap is below the existing UGC evidence and itinerary document upload limits. The existing multipart routes cannot simply be moved unchanged. They are NOT currently wired to the Blob adapter. Direct private client upload, authenticated authorization, byte/type validation, metadata finalization and recovery must be implemented and tested. Do not silently lower size limits, use public Blob storage or mark this feature complete. Streaming file reads must keep the existing authorization routes and metadata checks.

## Data, secrets, credentials and activation remain pending

The earlier source audit is a partial connector projection, not a native SQL/object backup. Long values in meta_settings and dashboard_save_receipts were truncated. Complete native D1 SQL and all object bodies/metadata are still required, together with the ORIGINAL META_ENCRYPTION_KEY and source secrets. Never regenerate the key to get the candidate running. No partial source data was imported into the empty target database.

Vercel authorization succeeded and the bass19 Hobby plan was verified through the connector. Google login is approved and implemented in the candidate; provider credentials and real preview login verification remain pending.

Future activation order: verify Hobby account/project; finish auth and direct uploads; obtain original source backups/secrets through private transfer; restore to approved target resources; validate counts/checksums/decryption/roles/public tokens/integrations/hourly schedule; measure quotas; review exact DNS/cutover and rollback with owner. Keep all live traffic on the original site until then.

Sources checked for this candidate:
- https://vercel.com/docs/plans/hobby
- https://vercel.com/docs/vercel-blob/usage-and-pricing
- https://vercel.com/docs/functions/limitations
- https://vercel.com/docs/cron-jobs/usage-and-pricing
- https://developers.cloudflare.com/d1/worker-api/d1-database/
