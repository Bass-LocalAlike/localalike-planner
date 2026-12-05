# Universal Share interface and guest experience — Phase 3

The later [Phase 5 review implementation](EXTERNAL-COLLABORATION-PHASE5.md) extends these interfaces with formal external review rounds, private/external feedback, reference submissions and linked responsibilities. This report retains the original Phase 3 delivery scope.

## Delivered architecture

One `ShareButton` and `ShareDialog` serve the existing record interfaces. Eligibility, source access, sharing permission, selected fields, attachments, expiry and capabilities are checked on the server. Hidden buttons are a convenience, never an authorization boundary. The reviewed inventory remains discovery metadata; only explicit adapters authorize access.

Internal management supports restricted recipients, viewer/commenter/reviewer/contributor/external-assignee levels where supported, selected information and artwork, live/snapshot versions, exact external preview, selected related-record collections, copy, permission/expiration changes, individual removal, revoke-all and activity. A successful creation clears the form; uncertain requests retain the same request ID. Exact creation retries recover the original receipt even if the source has since changed. Existing project bearer links remain readable and can be copied/revoked here; their lack of expiration is clearly identified. New legacy-link issuance is replaced by the secure Share action.

`RecordPresentation` renders only the backend projection, using plain text and protected file requests. Internal preview and guests use this same renderer. No source record, scene, private comment, financial reconciliation, employee data, file key or internal attachment URL is sent as an unfiltered object. Collections contain original references, not new operational records. Source relationships/assigner/department history and all existing saves remain in their original stores.

## Supported record matrix

All named recipients must verify. All types below support live and selected-field snapshots and share the same field controls, expiration, revocation, audit, exact source authorization and renderer. Sharing requires `workspace.sharing` plus existing source edit permission. Selected-project-only issuers are conservatively denied. Completed source lifecycles may reduce interaction capabilities; archived/deleted/cancelled sources deny access.

| Existing source types | Available capabilities | Presentation / limitations |
| --- | --- | --- |
| Marketing content (`marketing.Planner`), tasks (`marketing.Tracker`), Projects, Exhibitions, Join Tours | View, comment, review, contribute, external assignment when active | Selected audited text/date/status fields. Existing project categories remain distinct. |
| Marketing assets and ideas | Same active-record capabilities | Selected asset metadata/idea fields; arbitrary asset URLs/files and board scene data are excluded. |
| UGC creators, collaborations, deliverables | Same active-record capabilities | Selected allowlisted fields; existing creator portal/uploads remain unchanged. |
| KPI Track, KPI Records, KPI Updates | View, comment, review | Reuses real KPI project permission contract; requires Editor/Admin, not Reporter/Viewer. Track metrics use existing calculations. Update Share is in history. |
| Sales pipeline, customers, contacts, itinerary board, tour operations, tasks/follow-ups | View, comment, review, contribute, external assignment when active | Selected audited fields, not raw sales rows or internal histories. |
| Invoices, payments | Same active-record capabilities | Only explicitly selected client-facing allowlist; no raw financial reconciliation, private notes or costs. Named verified recipients only. |
| Company partnerships, ads, bookings, partners, incidents, policies, documents, reports, campaign, outsource | Same active-record capabilities | Title and status only. Rich module payloads/files stay internal until separately reviewed adapters exist. |
| Accepted native tasks (`work.task`) | View, comment, review, contribute, external assignment when active | Title/scope/due date/status. Owner, original sender or configured receiving head authorization; no origin/monitoring journals are exposed. |
| Creative artwork (`studio.creative`) | View, comment, review | Selected content/asset/version identity, dimensions and explicitly selected original image. Rights confirmation, version/digest and byte checks. No annotations/internal approvals. |
| Idea boards (`ideas.board`) | View, comment, review | Title/description only; separately selected related ideas. No serialized scene or hidden objects. |
| Tracked links (`tracking.link`) | View | Only already-public tracking URL. This is the sole anyone-with-link option; no analytics or destinations metadata. Existing URL/QR copy is retained. |

These are 35 explicit source adapters, including distinct Project categories. Share is embedded in existing details/forms/toolbars rather than creating parallel record pages.

## Routes and identity

- `/share#token=…`: preferred link. The bearer value is a fragment, removed after capture; it is not sent in HTTP paths, referrers or analytics. Session storage retains it for the same-tab Google round trip.
- `/share/[token]`: compatibility entry redirects a valid token into the fragment flow; invalid paths render an unavailable state.
- `/share`: returning verified guests see only explicitly invited active records. No employee menu, directory, search, dashboard or unrelated source links.
- `POST /api/sharing`: existing internal authentication plus source/sharing permission. Describe, preview, protected preview-file, create, copy, inspect, amend and revoke; compatibility management for old project links.
- `POST /api/external-collaboration`: restricted read/list/file/thread/response/session actions, same-origin checks and bounded bodies. File bytes are checked through the parent original record; guessed file IDs fail.

Google verification reuses the existing provider, verified-email policy, state/PKCE/nonce and fixed callback origin. A non-member is accepted by that provider only when their verified address has an active invitation. The signed provider claim is exchanged server-side for the separate opaque guest session. Browser-supplied email is not accepted. It never creates a member, department, employee role or internal navigation access. Direct internal access continues to require a current internal role.

No mail sender was added. **Add access & copy link** invites by email authorization, then the internal user sends the link themselves. The UI explicitly says no email was sent. Verified Gmail and Google Workspace identities are supported; arbitrary non-Google email delivery/verification remains a dependency. No new paid service was introduced.

External review/assignment/contribution responses are version-bound, append-only proposals for the internal team. They do not automatically approve, publish, complete tasks, transfer ownership or execute payments. The existing internal activity inspector shows the external history; notification/AI consumption is a later integration.

## Security and synchronization

Both activation gates still apply. No grant exists merely because the feature is enabled. Each source is re-read and reauthorized; selected fields are projected server-side. Permission and recipient changes/revocation take effect on subsequent requests. Live pages refresh from the source and poll while visible; snapshots preserve selected values/version/date. Snapshot interactions are disabled if that version is stale. Revocation cannot recall an already downloaded file or previously displayed information.

Opening another fragment link in the same tab is explicitly handled. New access requests clear the previous view, and late prior responses cannot replace the current record. No internal navigation is rendered even after verification. Browser stores no raw internal record or credentials beyond the opaque current link/session.

The additive `external_collaboration_interface_indexes` migration adds rate timestamp and lookup indexes. Existing private-table RLS and no browser table privileges remain. A separate existing-pg_cron job, `localalike-collaboration-retention`, runs `scripts/sharing/retention.sql` daily at 02:30 UTC. It deletes expired verification credentials/sessions/rate buckets and clears old encrypted issuance receipts; source records, snapshots, interactions and audit journals remain. Existing scheduler jobs were not modified. No public cleanup endpoint or security-definer function was introduced.

## Verification

- `npm run check`: full existing regression suite and production build passed; includes engine, HTTP and adapter tests.
- `npm run test:external-collaboration`: real isolated Postgres schema/roles, deny-by-default unknown types, selected fields, exact source IDs, grant/session isolation, wrong recipient, source lifecycle, token tampering, file digest/ID isolation, rate limits/audit, replay, expiry, revocation, collections, live/snapshot, no source mutation.
- Management tests: exact preview without a grant, original token recovery after source version changes, source-scoped management/copy, optimistic revision checks, immediate recipient/capability changes, atomic revoke-all, invitation-only trusted identity and expired-credential cleanup retaining journals.
- Production-adapter tests reuse the actual KPI permission contract with synthetic Editor/Viewer/unknown/cross-project cases. Native-task authority reuses the receiving-head policy instead of inferring a head from a role.
- `npm run test:sharing-ui`: actual React components and actual API route handlers with the real isolated Postgres engine in Chrome. Synthetic content, project collection, protected artwork and invoice; preview, verified guest exchange, reply/no source mutation, live update, snapshot, expiry/revoke, unauthorized UI/API/file, same-tab new links, mobile overflow, light/dark dialog and guest pages. No browser errors.
- The browser harness replaces only internal test identity, Google provider exchange and source adapters with local synthetic fixtures. It does not test a real external person's Google login or send a real invitation.
- Live Supabase schema-only comparison confirmed every selected marketing/sales field exists. Database verification confirmed private RLS, no anon/authenticated table grants, the additive timestamp/indexes and separate cleanup job. No production grants/collaborators or synthetic source rows were created.

Browser command uses local Chrome. On another CI runner, configure a compatible browser before running the optional UI suite; the main regression suite does not require a browser installation.

## Screenshots

All screenshots use synthetic fixtures, never production records or recipients.

![Internal Share, light](images/sharing/share-dialog-desktop.png)
![Internal Share, dark](images/sharing/share-dialog-dark.png)
![Protected artwork, mobile guest](images/sharing/artwork-guest-mobile.png)
![Collection, mobile dark](images/sharing/collection-mobile-dark.png)

## Unsupported and remaining dependencies

- Private creative annotations (`studio.comment`): no arbitrary internal-comment disclosure. External conversations are separate grant-scoped threads.
- Meta posts and analytics: not registered; credentials, raw metrics and nested publishing payloads remain internal. Public Meta URLs are not automatically universal grants.
- Historical itinerary-version entity: not registered separately; share the current original itinerary with a selected-field snapshot. Arbitrary itinerary PDFs/files are not externally downloadable through this engine.
- General task/UGC/company/document file uploads/downloads, selected internal comments, raw board scenes, financial detail beyond the reviewed allowlist and employee/HR/AI/audit/automation records remain denied. File sharing currently supports selected original artwork only.
- The signed D1 bridge and existing private storage are reused for company/board/artwork/tracking and source authority. A read-only live D1 catalog check confirmed the required columns in members, receiving-head policies, company records, boards, creative state, project shares and tracking links, with zero rows written. A real production artwork download and an owner-authenticated visual source check were not performed; isolated tests cover actual route/adapter paths. Missing or changed schema fails closed.
- Google end-to-end verification with a real invited person remains unperformed by design; do not use production records for that test. Automatic email delivery requires a sender integration. Original legacy project links have their original policies until explicitly revoked; they are not silently migrated.

## Release and rollback

See the current cutover/handoff entry for the observed deployed commit, activation state and rollout. Disable `collaboration_runtime.control.enabled` first to stop universal access, then remove the environment opt-in or restore the previous application deployment. Keep collaboration tables/journals and existing legacy links. No business-record rollback, source migration, Sheet reconnection or scheduler duplication is required.


## Observed production release

Implementation PR [251](https://github.com/Bass-LocalAlike/localalike-planner/pull/251) is merged. Production source `84b3e3b8af6d487ec9ee1e6b761ba46472af6c4d`, deployment `dpl_2DKzpmAVdGrbB8LR1cp1RhfXnBvT`, is READY on the existing canonical/tracking aliases with no alias error. Both `EXTERNAL_COLLABORATION_ENABLED=true` and the database control are enabled. Access remains deny-by-default: activation creates no record grants.

Production Chrome verification: `/share` returned 200 with no-store/no-referrer headers, no employee shell, no mobile overflow and no browser errors. Invalid token read returned 404; anonymous guest list and forged email-only Google exchange returned 401; unauthorized management returned 403. Invalid `/share/[token]` rendered the unavailable state. No runtime error/fatal entries were found in the release observation window. Post-check database counts were zero grants, collaborators and interactions; six denied-request audit events were retained. The cleanup job is active.

| Flow boundary | Evidence |
| --- | --- |
| Internal UI → management API | Isolated Chrome uses real components/route handlers; authorized create and denied unauthorized create pass. |
| Management → source/database | Real isolated Postgres engine and source-adapter/real KPI permission tests pass. Live Supabase field definitions and D1 schema checked read-only. |
| Guest → API → projection | Isolated verified provider exchange, selected fields, collections, artwork, invoice, responses, live/snapshot and revocation pass. Production invalid/unauthorized probes deny correctly. |
| Projection → desktop/mobile UI | Light/dark screenshots, no overflow, no internal shell, no browser errors. |
| Real external Google account / production private download | Not exercised with a real recipient or production file; remains an explicitly stated validation limit. |

Rollback application: previous READY deployment `dpl_ACEz4Ka8nBHCyKdhKYiX62DPxwRD` / source `6573297e89032abb995188324aad13314276fe6c`. Disable the database control before any rollback and retain grants, original records and journals. The private index migration/expired-credential cleanup can remain; pause only the named collaboration cleanup job if needed, never existing work/KPI schedulers.
