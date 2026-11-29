> Current cutover status is recorded in [CUTOVER.md](CUTOVER.md). The notes below include historical blockers. The shared Sales Master deployment is now version 4, the original demo request was recovered and its notes restored, the planner/go DNS records point to Vercel, and the old hourly task is paused in favor of the existing Cloudflare Worker. Consult the current record before acting.

# Live candidate verification — 30 November 2026

Candidate: https://localalike-planner-bass19.vercel.app

The owner approved fresh connections with the original Site and private backups retained, plus demo-only saves and generated test uploads. This does not recover the old encryption key or authorize removing the original Site. The candidate is not ready for live-domain cutover.

## Verified against deployed services

- Sales Master read: correct database, SALES PIPELINE/CUSTOMERS/CONTACTS/SETTINGS returned.
- Planner read: 240 items and source dropdowns returned using the saved original secret.
- UGC: v4.0 capabilities returned with owner permissions using the saved UGC secret.
- Meta: four selected Facebook Pages connected/synced; both selected Instagram accounts returned media and insights. Exact handles are localalike and local_aroi.
- Live permission comparison: original and candidate /api/roles return exactly matching IDs, roles and effective permissions for the owner plus nine members. No extra candidate accounts. This is not a claim that each member completed a separate Google login.
- A generated, non-sensitive PDF of exactly 20,971,520 bytes passed the actual production uploadPlannerFile path: Blob direct upload, completion/metadata validation, private file download and browser SHA-256 comparison all succeeded.
- The same file request through authenticated Vercel infrastructure without the app user's session returned 403 Access denied. The file remained private.

Test object: sales-itinerary/ITIN-DEMO-0001/2baa82ac-6b5b-4965-a233-a8d96dc7dccd. Retain this object; it is not attached to the demo itinerary yet.

## Live save blocker and partial demo write

Approved record: ITIN-DEMO-0001 / DEMO-2026-0001 / [DEMO] Khlong Toei Half-Day Tour.

The demo note request partly committed before failing in the derived task synchronization. The sheet now has the migration test note and Drafting stage; restoration to TEST RECORD is not confirmed. No real booking was edited. A pending journal exists in the shared Apps Script, and the original browser session retains its exact request ID. Do not create another save request to work around this, delete the journal, clear that session's outbox or overwrite the row directly.

Observed error: Save is pending recovery. Retry this original request: Value is not allowed by the existing dropdown for Execution Source.

Read-only inspection of TASKS & FOLLOWUPS!S2:S3 confirmed the strict dropdown accepts Manual, AI Approved and Scheduled. smTask_ writes Planner automation, which is rejected. The connector records primary row changes before completing derived synchronization, so this failure is a partial save, not a clean rejection.

Prepared local repair in apps-script/SalesMasterService.gs:

- Website-triggered task synchronization uses the existing Manual value.
- Scheduled monitor tasks explicitly use Scheduled.
- The strict dropdown remains intact; formulas, IDs, secrets, schema and request journals remain unchanged.
- tests/sales-master.mjs now enforces the real dropdown and reproduces a partial-save rejection, fixes the mapping, retries the original request ID and verifies a single audit receipt plus deduplicated replay.

The repair passes local integration tests but has NOT been installed or deployed to the shared Apps Script. A Vercel deployment cannot update that Google backend. Apply only the reviewed mapping repair to its existing deployment before recovering this request. Preserve its URL and secret.

The owner-only /migration-check page uses normal protected APIs, restricts itself to the exact approved demo identity, and includes Recover original demo request. After the shared backend repair: retry the original request there, confirm readback, restore TEST RECORD, then save the already uploaded PDF link using a fresh canonical version. Do not upload a second 20 MB copy merely to retry attachment.

## Local checks passed

Native Next build and strict TypeScript; direct upload limits/signatures/quotas; private-storage compatibility; signed D1 transport; Google verified-email/session/forged-identity/CSRF controls; UGC permission, finance redaction and public evidence scope; ordered durable save queue; scheduler signing, replay protection, bounded continuation and default-off behavior; Sales Master workflow, strict dropdown and interrupted-write recovery.

## Remaining launch gates

1. Deploy the reviewed shared Sales Master dropdown mapping repair and finish original-request recovery/readback.
2. Verify a real 5 MB UGC evidence upload using a designated demo reporting record; no real creator report or approval was altered.
3. Verify individual member Google access. Effective permission parity is already confirmed.
4. Resolve complete independent archival/export of old encrypted state and uploaded source objects, inventory/checksum original files, and capture source deltas. The retained original Site is not an independent native backup. User-approved fresh connections do not make old ciphertext decryptable with the new key.
5. Re-establish explicitly approved KPI refresh state under the fresh key, then verify the free hourly replacement. Keep it disabled while the old Site automation remains enabled.
6. Present the verified cutover and rollback result for final live-domain/scheduler approval. No DNS, source-site disconnect, paid service, original scheduler or shared Google script deployment was changed in these checks.
