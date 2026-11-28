# Planner → existing private GitHub / Cloudflare migration

Status: source export, destination inspection and local deployment preparation complete; full data/auth migration remains pending. No production cutover, DNS update, paid activation, source-site disconnect or new Cloudflare project has occurred.

## Verified identities and preserved source

- Existing repository: https://github.com/Bass-LocalAlike/localalike-planner — private; connected account has admin/push access. Git transport also connected successfully. Repository was empty at inspection.
- Existing Cloudflare account: 0bf56deb1ff5e3c69b08fcf0d83d6d2a.
- Existing Worker: localalike-planner, identified by the owner-provided dashboard URL: https://dash.cloudflare.com/0bf56deb1ff5e3c69b08fcf0d83d6d2a/workers/services/view/localalike-planner/production.
- Source: ChatGPT Site appgprj_6ab41d8bec048191b5b9b9a0cbb1d8ec, published version 177; source commit a8c182d743daeade963c138ab843c40cc3c86fb6.
- Migration checkout: migration/cloudflare-free, cloned from the existing private repository and populated from the local source-history bundle. The original Sites checkout/remote remains separate and untouched.
- Application/UI/UX, role rules, integration code, Google Apps Script files, public reporting/share routes, UTM redirects and schema migrations are unchanged. See verification command below.
- Local Git-history bundle and source archive live outside Git at /Users/princebass/Documents/Codex/migrations/localalike-planner-2026-11-28. No credentials or live rows are intended for GitHub.

## Hosting/runtime audit

The application already uses Vinext + Vite + Cloudflare Workers, D1 binding DB and R2 binding BUCKET. This is a dynamic server application, not a static Pages export. Preserve the existing runtime and package-lock; do not rewrite the UI or convert server routes into static pages. Existing build output contains placeholder local bindings; the migration preparation command removes them and uses only inspected target IDs.

The owner signed into Cloudflare and the existing Worker was inspected in the dashboard. Workers Free is the current plan. The Worker had no bindings, runtime secrets, domains, enabled URLs or crons. The account had no D1 database; one missing Free database was created for the migration: localalike-planner-db, ID 8c478e31-e49f-4854-ba18-55d4bc0077aa. It is empty and not yet bound to the Worker. R2 redirects to subscription setup and was NOT activated. Wrangler CLI remains unauthenticated. No duplicate Worker or repository was created.

The Worker was already connected to the correct repository. Its production branch is main, build command was blank, deploy command npx wrangler deploy; preview command npx wrangler preview. Both production and preview automatic builds were explicitly paused before source import. This changes only target build automation, not the running ChatGPT Site. Re-enable only after authentication/data/cost checks and release review. No force-push is needed: the GitHub repository was empty.

## Authentication and permissions

app/chatgpt-auth.ts receives oai-authenticated-user-* headers and delegates /signin-with-chatgpt, /callback and /signout-with-chatgpt to the Sites platform. Those handlers/session verification are not in the exported app. On a direct public Worker those raw headers can be forged. Do not merely trust them, replace them with a hardcoded owner, remove requireChatGPTUser, use local mockAuth in production, or expose admin/API routes to get a preview working.

Confirm whether the existing Sign in with ChatGPT registration/session boundary can be reused outside Sites, including redirect/logout URLs and verified subject/email mapping. Otherwise a portable authentication implementation is a separate reviewed change, not a transparent completed migration. Preserve members' exact email/role/permissions_json data and owner behavior. D1 access alone is insufficient to preserve verified login identity.

The prepared migration entrypoint returns 503 while any preservation gate is unresolved; it cannot expose the unchanged header-trusting app accidentally. This is preparation, not a functional migrated deployment. Do not remove that boundary until real identity verification exists and passes role/anonymous/spoofed-header tests.

## Database and object preservation

Read-only connector audit observed 15 user tables and 1,257 rows across paginated reads; counts describe the audit window, not an atomic/current backup. Nine member rows and saved integration/linking/UTM/ideation/action state were present. See database-audit.json.

Two tables had truncated long cell values: dashboard_save_receipts and meta_settings. Their connector export is NOT lossless. Do not import the partial audit as a backup. The full native SQL export must include exact CREATE statements, indexes/constraints, all rows, sqlite_sequence and migration journal. The existing source remains live, so obtain a final consistent snapshot and coordinate writes before cutover. Preserve receipt IDs and processing states to prevent old background saves from executing twice.

The dashboard_save_receipts table is created at runtime and absent from the Drizzle migrations. supplemental-schema.sql documents its observed definition; never assume replaying drizzle/*.sql alone recreates the full live database. Exact source SQL is authoritative. No migrations/import have been run remotely.

BUCKET is used for UGC evidence and itinerary documents. Inventory/export ALL object keys, bodies, content types and custom metadata, including any prefixes not visible from D1. Verify object counts, byte totals and checksums after copying. The Sites connector currently offers no complete bucket export here; this remains pending. Do not enable a billable R2 subscription or silently substitute storage.

Sensitive partial audit data and available source runtime values are saved with restricted local permissions under the archive's private/ directory, outside this repository. They are for inspection only and must never be committed or used as a complete restoration set.

## Runtime configuration and encryption

Observed source settings: META_ENCRYPTION_KEY, PLANNER_WRITE_SECRET, PLANNER_WRITE_URL, SALES_MASTER_SECRET, SALES_MASTER_URL, SALES_PIPELINE_SECRET, SALES_PIPELINE_URL, TRACKING_BASE_URL. Treat ALL secret-suffixed values as secrets, even if the source platform stored one as an ordinary variable.

META_ENCRYPTION_KEY, PLANNER_WRITE_SECRET and SALES_PIPELINE_SECRET are masked by the source platform and are not available in the environment export. Copy their ORIGINAL values privately. Do not regenerate META_ENCRYPTION_KEY: it decrypts Meta tokens, app secret, UGC API secret/settings, cached approval state and save receipts. Replacing it would break preserved connections even if rows were copied intact.

UGC_API_SECRET can be stored encrypted in D1; preserve that row and its key. Preserve existing Apps Script endpoints/secrets, private links and Meta OAuth callback https://planner.localalike.com/api/meta/callback. No Google script deployment or permission change is part of this hosting preparation. cloudflare/runtime-secrets.example.json contains labels only, never real values. Store final values in Cloudflare secrets through a private process, not Git, build logs, URLs or chat.

## Automations

The source has an enabled hourly "Refresh approved Meta KPI reports" schedule calling the Site's MCP tool. Inventory retained in cloudflare/automation-inventory.json. Preserve approved-only selection, project opt-in, source identity, batching/remaining continuation and actor permissions. Cloudflare Cron 0 * * * * is a candidate schedule, NOT installed. Identity and Free CPU/subrequest profiling are prerequisites.

The optional Sales automation runner is not configured in the observed source environment. Do not enable it simply because code exists. Existing Apps Script/time triggers and external jobs must be inventoried in their original projects; retain them. At an approved cutover, stop only the old hosted schedule after the replacement is verified to avoid duplicate jobs. Leave the original site schedule active during preparation.

## Free-only constraints

As checked on 28 November 2026, Workers Free includes 100,000 requests/day, 10 ms CPU/request and 50 subrequests/request. D1 Free includes 5 million rows read/day, 100,000 rows written/day and 5 GB total storage. These are limits, not evidence that this app fits them. Profile server rendering, encryption, Meta batches and scheduled work on the actual target; over-limit failures cannot be solved by silently upgrading.

R2 Standard has included monthly usage but is metered above it. Free allowance is not a hard zero-spend guarantee. Actual target plan/storage usage/billing controls must be inspected; do not activate a paid or billing-capable service without approval. No Workers Paid, paid queue/database, subscription or billing change is authorized. If exact preservation cannot meet $0, report the conflict and obtain a decision rather than disabling a feature silently.

Sources:
- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/r2/pricing/
- https://developers.cloudflare.com/workers/ci-cd/builds/configuration/
- https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/

## Prepared commands (local only)

    npm run migration:audit
    npm run migration:prepare
    npm run migration:dry-run
    node scripts/migration/verify-preparation.mjs

migration:audit deliberately exits nonzero until gates pass. migration:prepare builds the original full app, emits dist/server/wrangler.migration.json for the existing Worker/account and writes readiness.json. While blocked it selects a 503-only entrypoint. It adds no routes, crons, dummy database IDs, credentials or services. migration:dry-run validates the upload locally; it does not upload, deploy, create resources or change DNS. Generated files live under ignored dist/.

No deploy/production promotion command or automatic GitHub deployment workflow is added. Do not point Cloudflare's production build at an unchecked branch. Cloudflare Version URLs can use production resources; a version upload is not proof of storage isolation. Test only against an inspected safe configuration.

## Validation performed

- Original full app production build passed in the migration checkout.
- Wrangler dry-run packaging passed; no remote upload occurred.
- Existing source comparison confirms app/, lib/, db/, public/, proxy.ts, vite.config.ts and apps-script/ unchanged.
- Existing UGC security, relationship/server permission, project-scope, Meta KPI approval and save-queue suites passed.
- Original schema migrations replayed locally; the runtime receipts table gap was detected and documented.
- Current-source and history scans (190 commits; 1,116 text blobs) found no GitHub-token/OpenAI-key/private-key patterns. These are limited pattern scans, not proof that all possible credentials are absent. Keep data exports and runtime secrets out of Git.
- Cloudflare dashboard access and actual Free plan are verified. Database/object restoration, Free-plan runtime performance, portable application sign-in, OAuth callbacks and scheduler acceptance remain unverified.

## Production approval gate and rollback

Before asking for cutover approval: verify target access and Free plan; inspect Git triggers; finish native source SQL/object/secret export; restore to approved target resources; validate encryption without logging plaintext; verify sign-in and every role/public-route boundary; run UI/API/data/integration/automation checks; reconcile final writes and outstanding browser outboxes; prepare exact DNS record changes and capture current DNS values/TTL; identify previous Worker version and preserve Sites version 177.

Do not change planner.localalike.com or go.localalike.com DNS, remove Sites domains, disable the current site, activate services or promote live Cloudflare traffic without explicit approval. DNS values have not been changed or inventoried yet. Code rollback does not roll back D1/R2. After any destination writes, reconcile them before reverting traffic. Keep source snapshots and preserve original keys, object keys and receipt IDs.
