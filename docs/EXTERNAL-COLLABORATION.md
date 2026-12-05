# External collaboration foundation — Phase 2

Historical foundation report. The implemented Phase 3 UI, Google guest verification, retention and current limitations are documented in [EXTERNAL-COLLABORATION-PHASE3.md](EXTERNAL-COLLABORATION-PHASE3.md). Use the current handoff/cutover for observed activation and deployment state.

## Status and safety boundary

The server engine, restricted identity flow, source adapters, private schema and isolated tests are implemented. The Local Alike Supabase migration `external_collaboration_foundation` is applied. No real grants, collaborators, challenges, sessions, interactions or external notifications were created during verification. Source-record counts were unchanged by the migration.

Activation requires **both** `EXTERNAL_COLLABORATION_ENABLED=true` in the managed server environment and `collaboration_runtime.control.enabled=true`. Neither was enabled. Do not enable them before the external UI, delivery integration and remaining release gates below are completed. Existing project/KPI links and UGC portals are unchanged; they have not been silently converted into universal grants.

`lib/sharing/inventory.json` remains the historical audit/discovery baseline. Its classification and legacy `externalEnabled` values are not executable grants. `registry.mjs` explicitly refuses to authorize from metadata. The runtime registration map is constructed in `adapters.ts`; the central `engine.mjs` is the only universal collaboration access path.

## Implemented

| Area | Behavior |
|---|---|
| One grant engine | Same service for individual records and collections, with canonical type + original source ID. No duplicate business rows. Collections use one common capability set; issuance requires every item adapter to support it. |
| Issuance authority | New `workspace.sharing` permission in existing Roles & access, plus current source edit permission and unrestricted source scope. Admin presets receive it through existing defaults; other roles require explicit configuration. No email/user is hardcoded. Project-restricted issuers are conservatively denied. |
| Recipient grants | Exact normalized email recipient list. Possessing a recipient token without a verified collaborator session grants nothing. |
| Public links | View only, explicit `confirmPublic`, and only fields independently declared `publicFields` by the adapter. Initial production public adapter exposes only an already-public tracked redirect URL. Financial, employee and private content projections cannot use bearer-only access. |
| Verification | Random one-use verification credential; digest in challenge table; expiring encrypted delivery payload in outbox. Consumption checks invitation, expiry, issuer and disabled identity. No employee membership, department or internal Auth.js account is created. |
| Returning guests | Opaque digest-backed, expiring HttpOnly/Secure/SameSite cookie. List/open only unexpired recipient grants for that verified email. Session revocation, logout and administrator identity disabling are supported. No internal navigation or API identity is attached. |
| Field controls | Explicit selected field subset of a reviewed adapter allowlist. No wildcard/raw row/schema serialization. New fields and unknown types deny by default. Internal notes, histories, private contact/finance fields and private URLs stay excluded unless a specific reviewed projection permits them. |
| Live/snapshot | Live reads use current source values/version on each request. Snapshots persist only selected projected fields and version, not copies of source records. Current source permission/eligibility is checked even for snapshots. There is no Realtime subscription; future UI can poll. |
| External interaction | Append-only comment, review decision, field contribution proposal or assignment response, bound to grant item, actor and exact source version. Repeated requests replay safely; changed retries conflict. These are pending internal review; they never execute internal approvals, ownership changes, publishing, payments or task completion. |
| Expiry/revoke | Finite expiry (maximum issuance window enforced), source and issuer permission rechecks, locked grant authorization and immediate denial on subsequent requests after revocation. In-flight responses/downloads and previously downloaded copies cannot be recalled. |
| Files | Separate grant item/file/version/digest authorization. Explicit rights confirmation at issuance, current parent/source checks, metadata ownership check, actual byte-digest verification, authenticated recipient and forced download. No Blob URL, private object key, source folder or archive redirect is returned. |
| Relationships | No implicit traversal. Related records require their own selected item/grant. Original assignment/department/source relationships remain in existing records. Events/interactions reference the item, which references the original source. |
| Audit/rate limits | Durable allowed/denied events, rate counters, bounded request bodies and lists, origin checks, no URL/query tokens, no-store/no-referrer/noindex headers. Audit events and interactions have no server UPDATE/DELETE grants. |

## Initial source adapters

All remain behind the disabled activation gates, and all require source authorization at access time.

- Marketing: Planner content; Tracker tasks; Project campaigns/projects; distinct Project categories for exhibitions and join tours; assets (metadata only); ideas; UGC creators, collaborations and deliverables.
- Sales/operations: pipeline; customers; contacts; itinerary board; tour operations; tasks/follow-ups; selected client invoice and payment projections. These expose only audit-allowlisted fields to verified named recipients, never raw finance/reconciliation data.
- Company records: partnerships, advertisements, bookings/departures, suppliers/communities, incidents, policies, documents, reports, campaigns and outsource work. Initial projections are title/status only; raw `fields`, notes and history remain internal.
- Native accepted tasks: title/scope/due date/status from the original task. Internal origin, acceptance, reviewer and monitoring journals are excluded.
- Creative artwork: explicit content/asset/version composite identity, selected version metadata and individually selected original image bytes. Existing internal annotation/approval history is excluded.
- Tracking: already-public redirect URL only; no analytics, visitor data or related internal record metadata.

KPI requires its own project-specific permission adapter and remains unregistered in this new engine. AI conversations, ownership corrections, personal follow-ups, employee/leave/claims/budget records, configuration/audit/automation stores and unknown future types remain denied. Approved/public social posts, idea-board scenes and other nested types without a complete reviewed adapter also remain denied. A discovery classification alone does not register them.

## APIs and internal integration contract

No external page or Universal Share button is included in this phase. Both endpoints return unavailable while disabled.

- `POST /api/sharing`: internal authenticated `create`, `revoke`, `inspect`, `disable-collaborator`. Source-specific permissions supplement sharing permission. Identity disabling also requires existing Owner/Admin authority. Inspection returns bounded external interactions and audit metadata, never token hashes/encrypted credentials or internal discussions.
- `POST /api/external-collaboration`: `verify-request`, `verify`, `logout`, `list`, `read`, `open`, `thread`, `interact`, `file`. Origin must match. Credentials stay in POST bodies / HttpOnly cookies, not URLs. Returning verified recipients can address a grant as `id:<grant ID>` for thread/interaction/file operations; this form never authorizes public access.

Creation body: `action=create`, permanent `requestId`, `audience=recipients|link`, `recipients`, common `capabilities` (must include `view`), `expiresAt`, and `items` containing `type`, original `id`, selected `fields`, `mode=live|snapshot`, optional selected file IDs and `confirmFileRights=true`. Public issuance additionally requires `confirmPublic=true`. Same-request retry returns the original encrypted-receipt token; changed input conflicts. Use the original request ID after uncertain network results.

External interactions require `item`, exact `version`, permanent `requestId`, `kind` and `text`. Review accepts `decision=approve|request-changes|feedback`; assignment accepts `response=accept|decline|submit`. Contributions may include string-valued `changes` limited to fields already visible in that grant. All are proposals/responses, not source mutation commands. New internal follow-up/AI integrations can consume inspection results with existing authority and run existing lifecycle commands only after authorized internal review.

Extension requires registering an adapter with explicit fields, public-field subset (usually empty), capabilities, source authorization/read/version/lifecycle behavior, and optional validated file reader. Pass the active SQL transaction to Supabase reads: opening a second queued call inside the grant transaction would deadlock the existing pooled connection. D1 source/file checks use the existing bridge and private storage; no D1 migration was necessary.

## Database and rollback

`scripts/sharing/schema.sql` is the exact applied additive migration. `collaboration_runtime` contains control, grants/items, collaborators/sessions/challenges, encrypted delivery outbox, interactions, audit events and rate limits. Every table has RLS and explicit browser-role denial. Only the existing server role has required privileges; immutable items/events/interactions are insert/read only. No new Supabase Auth users, public tables, bucket, email provider, scheduler or paid integration was introduced.

Live metadata verification confirmed RLS, no anon/authenticated SELECT, no server DELETE and disabled control. Supabase advisors reported no new findings for this schema; the existing informational no-policy notices on private migration archives remain intentionally deny-all. See [Supabase's notice explanation](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).

Rollback: leave the control disabled, remove/disable the environment opt-in, and restore the prior application deployment. Retain collaboration tables, audit and interaction records; do not drop them if any future data exists. The migration does not change the existing source schemas, formulas, IDs, relationships, reminders or schedulers.

## Verification and remaining dependencies

`npm run check` includes production build and the added `test:external-collaboration` suite. Isolated actual Postgres (PGlite) tests cover unknown/forged record types, field denial, recipient/session isolation, one-use verification, modified tokens/IDs, collections, live updates, snapshots/stale revisions, lifecycle and issuer/source permission revocation, expiry, downloads/digest changes, safe replay, external-only threads, identity disabling, rate limits, audit and database-role denial. Production adapter tests exercise permission/scope/category checks, stable/duplicate IDs, internal-type exclusion, projection and file-key isolation. No synthetic grant was placed in the production database.

Before activation:

1. Connect a verified email delivery dispatcher to the encrypted outbox, with idempotent send/recovery, expiration/revocation checks and delivery confirmation. No email was sent in this phase. Invite/verification delivery is not usable by real recipients yet.
2. Build guest pages and Share UI with field/content preview, explicit recipient/rights choices, token-fragment handling, safe text rendering, accessibility and real-browser cookie/origin/download tests. Do not put tokens into analytics or navigation URLs.
3. Add approved retention/cleanup for expired verification material, sessions, rate buckets and encrypted issuance receipts; agree the audit/interactions retention policy. They are currently access-expired, not automatically purged.
4. Complete project-specific KPI and any other adapter needed for the first launch. Generic attachments outside selected creative originals deny by default; itinerary/task/UGC external contribution uploads need separate scoped adapters. Existing creator uploads are unchanged.
5. Implement reviewed transfer from external proposals into existing internal lifecycle commands, notification subscriptions and coordinator processing. External approval/assignment responses currently remain pending; nothing executes automatically.
6. Compare deployed D1 source declarations against the live catalog, perform protected production-source read-only integration checks and a browser security review before enabling real shares. Cross-store permissions are rechecked per request; already-in-flight responses are not recalled. Collections currently use one common permission set; use separate grants for different per-item permissions.

The foundation deliberately stops before external UI or real invitations. These dependencies are release gates, not claims of completed end-user collaboration.

## Publication verification

Implementation PR #249 is merged. Production source `6573297e89032abb995188324aad13314276fe6c`, deployment `dpl_ACEz4Ka8nBHCyKdhKYiX62DPxwRD`, is READY on the existing aliases with no alias error. Anonymous production probes verified disabled collaboration (503), denied management (403), and denied employee/private-file access (401) with a forged guest cookie. Post-release collaboration tables remain empty and control=false. No production record was shared or used as a test fixture. See the cutover record for rollback. The activation and dependency restrictions above remain in force.
