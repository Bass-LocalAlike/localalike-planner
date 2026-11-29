> Current cutover status is recorded in [CUTOVER.md](CUTOVER.md). The notes below include historical blockers. The shared Sales Master deployment is now version 4, the original demo request was recovered and its notes restored, the planner/go DNS records point to Vercel, and the old hourly task is paused in favor of the existing Cloudflare Worker. Consult the current record before acting.

# Free-only Vercel Hobby candidate

Status: candidate deployed at https://localalike-planner-bass19.vercel.app ; Google sign-in succeeded according to the owner. NOT ready for production cutover. Owner confirmed non-commercial use. No paid service, subscription, DNS change or source-site change occurred. This branch explores the owner's later request to use free hosting after the original Cloudflare-only audit. The exact published source remains on main and the prior Cloudflare preparation remains in draft PR #1.

## Selected free components, subject to verified quotas

- Vercel Hobby: Next.js app. Native production build and strict TypeScript checks pass locally. No Pro trial or upgrade is authorized. Account access and Hobby plan are now verified. No existing planner project was found in bass19; the other website project was left unchanged.
- Existing Cloudflare Free D1: retains SQLite schema and identifiers. Prepared a small signed server-to-server bridge for the EXISTING localalike-planner Worker, using native prepare/bind/batch semantics. It is disabled by default, has no CORS, rejects browser Origins, verifies HMAC plus timestamp and never logs SQL/credentials. The Node adapter performs no automatic retries of uncertain writes. No Cloudflare API credential needs to be copied to Vercel for this design.
- Vercel PRIVATE Blob on Hobby: provider policy pauses access above allowances instead of charging overages. Prepared a compatibility adapter preserving original object keys, content types and UGC/itinerary authorization metadata; no private Blob URLs are returned by it. Metadata uses a new target-only portable_files table. Private store store_SBtB8mxkO4CAbm2C was created and connected to the existing planner project. No source object has been moved. Confirm total source bytes and usage fit the Hobby allowance before selecting it.
- Hourly automation: must use the existing Cloudflare Free Worker (or another explicitly approved free scheduler), not Vercel Hobby's daily-only cron. The signed scheduler adapter and replay receipts are implemented and tested locally; no schedule is installed or enabled. Original source automation remains enabled and unchanged.

Free limits can stop service. This is a zero-additional-charge design within verified allowances, not unlimited capacity or a completed migration. Existing Google Sheets/Apps Script services and permanent IDs remain unchanged.

## Candidate code and verification

- lib/platform/remote-d1.ts and cloudflare/database-bridge.ts: portable D1 transport and native execution candidate.
- lib/platform/private-files.ts and vercel-blob-provider.ts: private object compatibility, bounded prefix listing and preserved custom metadata.
- next.vercel.config.ts / scripts/migration/build-vercel.mjs: native Next build alias for cloudflare:workers, selected only for PLANNER_RUNTIME=vercel. Existing Cloudflare build remains available.
- vercel.hobby.json: inactive candidate configuration; not active vercel.json. The existing Vercel project uses the native Next build command; the inactive file remains a reference.
- cloudflare/wrangler.database-bridge.jsonc: exact existing Worker/D1; candidate bridge enabled on workers.dev, preview URLs off, no custom routes/crons. Deployed to the existing Free Worker after the additional scope was granted.
- npm run build:vercel: PASSED, including strict type checks. Existing unknown JSON response types, missing comment interfaces, nullable arithmetic, database optionality annotations and tuple inference were fixed; layouts/styles and permission rules were not redesigned. Null arithmetic retains the prior JavaScript zero-coercion behavior.
- npm run test:portable: PASSED for signed transport, native batch use, zero/null values, unsigned/browser denial, no automatic uncertain-write retries, private files, preserved authorization metadata, quotas and uncertain metadata outcomes.
- UGC security, relationship permissions, project scope, Meta approval and save-queue regression suites: PASSED.
- Local Next server rejected spoofed oai identity headers on /api/me (401), /api/roles (403), /api/studio (401), /api/ugc (401). No real data/credentials were configured in these tests.

The existing Cloudflare preparation source-preservation script is for that original branch; it intentionally is not the validation gate for this Vercel compatibility branch, which needs narrowly scoped infrastructure/type edits.

## Authentication: Google approved and owner-tested

The original Sites identity remains unchanged on the source website. The owner approved Google sign-in for the portable candidate. Auth.js Google OIDC is now implemented, including verified authoritative emails, the existing allowlist, PKCE/state/nonce, encrypted secure sessions and current role rechecks. Incoming Sites identity headers remain untrusted on Vercel. No users or permissions are created by authentication.

Google credentials and the fixed candidate origin are configured for the candidate Production environment. The owner reported successful real Google sign-in. Current allowlist/role rechecks pass local tests; restored-member/permission verification remains pending full database restoration. See [GOOGLE-SIGN-IN.md](GOOGLE-SIGN-IN.md) for exact setup, dependency status and validation requirements.

## Large uploads: preserve existing 5 MB / 20 MB functionality

Direct private client uploads are implemented for UGC evidence and itinerary documents, preserving the original 5 MB / 20 MB limits. The browser obtains a short-lived, exact-path, no-overwrite Blob upload grant only after the original creator or Operations authorization succeeds. Completion rechecks authorization, resolves the server-generated path in the private store, verifies length/MIME/signature, and atomically saves the original authorization metadata. Existing download routes remain the only application read path.

Target-only portable_uploads reservations enforce quota atomically across pending and saved UGC files. Abandoned/expired reservations stay charged until reconciled; no uncertain object is automatically deleted. Completion is idempotent. No source tables are changed. Original multipart behavior remains available on Sites. Real SQLite tests cover quotas, idempotence, revoked creator locks, actor isolation and expiry; policy tests cover exact limits and stream length/signature rejection. Live large-file verification remains pending the database bridge and source restoration. Do not mark largeDirectUploadsVerified true based on local tests alone.

## Data, secrets, credentials and activation remain pending

The earlier source audit is a partial connector projection, not a native SQL/object backup. Long values in meta_settings and dashboard_save_receipts were truncated. Complete native D1 SQL and all object bodies/metadata are still required, together with the ORIGINAL META_ENCRYPTION_KEY and source secrets. Never regenerate the key to get the candidate running. No partial source data was imported into the empty target database.

Vercel authorization succeeded and the bass19 Hobby plan was verified through the connector. Google login is approved, configured, and reported successful by the owner. Original source secrets and complete database/file exports remain unavailable through the connector.

Future activation order: verify Hobby account/project; finish auth and direct uploads; obtain original source backups/secrets through private transfer; restore to approved target resources; validate counts/checksums/decryption/roles/public tokens/integrations/hourly schedule; measure quotas; review exact DNS/cutover and rollback with owner. Keep all live traffic on the original site until then.

Sources checked for this candidate:
- https://vercel.com/docs/plans/hobby
- https://vercel.com/docs/vercel-blob/usage-and-pricing
- https://vercel.com/docs/functions/limitations
- https://vercel.com/docs/cron-jobs/usage-and-pricing
- https://developers.cloudflare.com/d1/worker-api/d1-database/

## Latest preparation and handoff

- Candidate private Blob store: `store_SBtB8mxkO4CAbm2C`, sin1, private, empty at creation; Hobby no-overage policy verified in official docs.
- Native Next build, original security/permission/Meta/save-queue tests, signed database bridge tests, direct-upload quota/policy tests, and scheduler signing/continuation tests pass. Worker dry-run passes. The deployed bridge passed signed reads and native batch insert/read/delete checks; unsigned requests return 401 and browser Origins return 404. It has no cron triggers.
- The original source checkout remains clean at a8c182d; Sites still reports version 177. Sites now reports its live URL as https://go.localalike.com; no domain was changed by this migration. Confirm both tracking and planner domains during final cutover.
- Available runtime settings were copied privately to the candidate. SALES_MASTER_SECRET is stored as a secret on Vercel even though the source classifies it as plain configuration.
- Three required original secrets remain masked/unavailable: META_ENCRYPTION_KEY, PLANNER_WRITE_SECRET, SALES_PIPELINE_SECRET. Add their ORIGINAL values directly to Vercel Production settings from their original secure source. Never paste them in chat and never generate a replacement encryption key.
- Full native SQL (including complete long meta_settings and receipt values) and every stored object/body/metadata are required. The connector's bounded audit is NOT a restore source. No partial import was attempted.
- Cloudflare deployment authorization is granted and the candidate bridge is installed in the existing Free Worker. The database remains a partial restore; do not cut over the live domain or enable its hourly cron while the original Sites automation remains active.

## Owner-approved fresh Meta reconnection

Owner approved proceeding with reconnection after confirming the original key is unavailable. A NEW 32-byte encryption key is configured as a Vercel Production secret only; the source key and source connections were not changed. Do not mistake this for originalEncryptionKeyTransferred or for recovery of old encrypted data.

The original key also protects UGC settings and KPI sync/approval state, not only Meta tokens. Those ciphertext records must remain preserved in the complete original backup. Never silently discard them, treat decryption failures as restored settings, or import them as usable with the new key. A separate reviewed archival/reconnection plan is required before restoration/cutover; freshly connecting Meta alone does not satisfy full preservation.

Candidate OAuth callbacks now use the fixed configured AUTH_URL; they no longer send the candidate's Meta authorization to the live site's callback. The source Cloudflare build retains its original callback. The existing Meta app must allow `https://localalike-planner-bass19.vercel.app/api/meta/callback`; its App Secret must be configured privately after the database bridge is ready. Do not reset the Meta App Secret or revoke live Page grants.

Cloudflare OAuth confirmed the intended account and D1. Target-only schema is installed. The complete members export (9 rows, no projection truncation) was restored and every member field/permission override matched on remote read-back. This is a partial migration, not a full data restore. No encrypted source rows were imported. The database bridge secret is configured in both target services. The additional workers_scripts:write grant was approved, Worker version 0674a43f-4033-4b1a-b504-197a1008a7cb deployed, and live signed read/native batch/unauthorized denial checks passed. bridgeEnabled and bridgeLiveVerified are true.

## Verified partial restoration while owner is away

The complete, untruncated connector exports for idea_boards, idea_conversions, idea_positions, idea_scenes, project_shares, sales_action_revisions, sales_action_jobs, tracked_links, tracked_link_clicks, ugc_deliverable_drafts and ugc_record_links were privately backed up and restored into empty target tables. Every field in every restored row matched a remote read-back. Members were separately restored and verified. Public share tokens and permanent link IDs were preserved. No private export data is committed to Git.

`scripts/migration/restore-verified-tables.py` targets only the approved D1 ID, rejects incomplete exports, inserts only into empty tables, accepts an existing table only when every value already matches, and verifies remote results. It never overwrites changed target rows, imports encrypted state, or touches source. The SQL file import uses D1's supported importer; explicit BEGIN/COMMIT wrappers are not supported there. Wrangler progress text must be separated from its JSON result; an uncertain confirmation is resolved through read-back before rerunning.

This is a point-in-time, table-by-table copy while source is live, NOT an atomic full backup. Encrypted source state, source uploaded objects and the final source delta capture remain outstanding. The previous Worker consent request has been cancelled because the owner is away. Request a fresh Workers scripts approval only after the owner returns to the laptop; do not reuse an expired consent link.

### Owner-selected Meta Pages
The owner selected Local Alike, CPOT, แม่สาน้อย, and Local Aroi. The Vercel candidate now filters discovery, connection reads, and token/Page saves to these Pages (known immutable IDs for CPOT/Local Aroi, exact confirmed names for first grants of the others). Unknown names fail closed; confirm their numeric IDs if Meta returns a different full name. Sites runtime behavior remains unchanged.
Four unwanted candidate Page grants were backed up encrypted outside Git, removed with row/type/assets match conditions, and read back. Only Local Aroi is currently granted; Local Alike, CPOT, and แม่สาน้อย still need authorization. No Meta permissions were revoked and no original Site connections were changed.

The owner confirmed บ้านแม่สา from Meta Business Settings: Page ID 1044549515417567, displayed as กลุ่มการท่องเที่ยวเชิงฟื้นสร้าง บ้านแม่สา. This ID is now allowed irrespective of its display name. CPOT is shown as Request Sent in that portfolio; do not treat it as approved access.
Candidate OAuth supports mode=business-pages to request business_management alongside Page discovery/insights permissions without using the business-login configuration that produced a WhatsApp error. Candidate discovery merges /me/accounts with the known portfolio's owned_pages and client_pages, paginates each, preserves Page-specific tokens, tolerates unavailable optional edges, and filters to the owner's selection. Live success for the missing Pages is pending the owner's new consent; tests and a build do not establish Meta access.

The owner confirmed all four Facebook Page syncs succeeded. The live screenshot identifies Local Alike as Page 321685411262954; it is now pinned by ID.
The owner selected Instagram usernames localalike and localaroi. Candidate mode=instagram requests instagram_basic, instagram_manage_insights, and ads_read (for business-assigned access), along with existing Page/business discovery permissions. It bypasses the problematic business-login config. Candidate connection results expose only those exact Instagram usernames; source Sites behavior is unchanged. Live Instagram account discovery and insights remain unverified until the owner approves Meta access and the returned accounts/metrics are checked.

Owner screenshot of the Facebook Page's Connected Instagram confirms Local Aroi's exact username is local_aroi (with underscore), not localaroi. Corrected the candidate's exact username selection and regression fixture. Meta's Page link already exists; another candidate Instagram consent refresh is needed because the earlier callback omitted the nonmatching username from stored assets.

### Live Instagram verification
Using the owner's already signed-in candidate Chrome session, GET /api/meta/overview?platform=instagram&days=30 returned source=meta with 26 posts spanning @localalike and @local_aroi, nonzero views/reach/interactions, and warnings=[] (refreshedAt 2026-11-29T20:17:11.715Z). This verifies actual media/insights retrieval for both accounts, not just stored connection labels. No publishing, Meta permission changes, or metric approval writes were performed. Returned totals are a bounded post-window sample, not an account-wide audited report. Original source encryption/history, source files, missing write secrets, private large uploads, and hourly handover remain unresolved.
