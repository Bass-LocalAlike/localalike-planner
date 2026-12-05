# External feedback, review and approval — Phase 5

## Scope and entry points

The existing Universal Share engine, registry, Google guest verification, restricted sessions and private storage are reused. Phase 3's baseline tests passed before extension. No separate employee identities, source copies or disconnected execution tasks are created.

From an original record's **Share → External feedback & approval**, add a restricted sharing link with Reviewer access, then request review of the selected original record. Choose authorized reviewers, one/any/all/sequential rule, responsible employee, deadline within the sharing expiry, instructions and required approval confirmations. Collections can select which original record is being reviewed. Existing links and internal source workflows are retained.

The review appears in the existing guest `/share` page. It shows the selected deliverable, review instructions, deadline, version/round, current status, each designated reviewer's decision and history. Final decisions require a separate confirmation and supporting feedback; positive decisions must satisfy the requested confirmations. A revision request or rejection does not require falsely confirming that approval conditions have been met. A receipt names the exact version and timestamp.

The same compact `ReviewPanel` is reused inside Share, the existing My Tasks record dialog and My Requests. There is no new navigation section or parallel task editor.

## Capability matrix

There are 35 explicitly registered source types from Phase 3. The public tracking-link adapter remains view-only. The other 34 types use the same centralized review service and conversation/file handling; their business actions are separately declared in `review-policy.mjs`.

| Existing record family | Appropriate review decisions |
| --- | --- |
| Marketing content, tasks, projects, exhibitions, join tours, ideas | Approve selected deliverable, request changes, reject |
| KPI definitions, records, updates | Approve selected reviewed information, request changes, reject; existing project-specific Editor/Admin controls still govern review issuance |
| Creator collaborations and deliverables | Approve, request changes, reject |
| Creative artwork versions and idea-board descriptions | Approve, request changes, reject; source-private scenes/annotations remain excluded |
| Native accepted tasks | Approve submitted selected scope, request changes, reject; never complete execution automatically |
| Sales itinerary, tour operations, tasks/follow-ups | Approve selected plan/deliverable, request changes, reject |
| Company partnerships, ads, bookings, partners, policies, documents, reports, campaign and outsource | Approve selected existing projection, request changes, reject; rich confidential module payloads remain outside the sharing allowlist |
| Asset metadata, creator profiles, customer/contact records, sales enquiries, invoices, payments and incidents | Acknowledge/confirm selected information and exchange feedback; no financial approval/payment or internal decision authority is granted |
| Already-public tracked redirect URL | View only; no review, comment or submission workflow |

Unknown and previously unregistered private types remain denied. This is not an authorization to expose every database entity. A discovered type must have an explicit source adapter and reviewed capabilities before it can join the service.

## Review and version architecture

`reviews.mjs` receives the existing grant engine's authentication, source authorization, transaction, audit, rate and projection primitives. It does not implement a second authentication or source-permission path. Reviews reference the original grant/item, canonical record type and permanent source ID.

A review has its own state, separate from production status: awaiting review, under review, changes requested, resubmitted, approved, rejected, acknowledged, withdrawn, expired, access changed or needs resubmission. No review action publishes, completes an execution task, overwrites a source field, changes a booking or executes a payment.

Each immutable round records its number, original exact source version, submitter/date, selected values, reviewer configuration, deadline and conditions. Each immutable decision records the verified reviewer, round, outcome, feedback and time. Positive approval is accepted only from an authorized designated reviewer, for that exact round/version, after explicit confirmation. One decision per reviewer per round and actor/request-ID receipts prevent duplicate outcomes. Sequential order is enforced server-side; all-reviewer approval waits for everyone. A negative decision pauses further approval until a new round resolves it. Any-reviewer approval completes on a valid positive response. Historical decisions cannot be updated or deleted by the application role.

Material comparison hashes the selected visible values and selected source-file version/digest descriptors. A material change requires renewed review, preserving earlier approvals in history. A private-only edit that does not change shared material does not invalidate approval. The original source revision is still retained in the approval receipt. The response deadline expiring does not invalidate an approval already received on time. Current authorization and source lifecycle are checked on every read/action.

Live records can be resubmitted as a new round with a renewed deadline and a reviewer list drawn from that link's currently authorized recipients. Earlier rounds retain their original reviewer configuration and selected content for comparison. An immutable sharing snapshot is not overwritten: a materially different snapshot requires a new share/review. Comparison is of selected text/metrics and version references, not a pixel/video diff.

## Comments, visibility and contextual feedback

The centralized conversation supports replies, field/caption context, original deliverable references and selected-artwork pin coordinates. Image feedback uses normalized coordinates on the authorized selected image. Video timestamps and PDF-page drawing are not implemented because the current external renderer does not offer those media viewers.

Internal replies default to **Internal only**. Sharing-authorized source editors can deliberately choose **Shared with external reviewers**, or explicitly copy a selected internal review comment into the external conversation after confirmation. Internal comments, source-private conversations, employee information and system activity are never automatically imported. Guest DTOs omit internal owner/requester details and label an internal responder as the Local Alike team.

Authors may edit or tombstone their own comments for 15 minutes using the current message revision. Edits/deletes are new immutable events; earlier text remains in the internal audit history. Comments retain their original review-round association. Guests cannot edit another person's comment or reply through an internal-only parent. Version/approval history is distinct from the conversation and system audit.

## Reference file submissions

Reference uploads reuse the existing private Blob/portable-files service with a dedicated `external-review/` key namespace. Guests receive no storage keys or Blob URLs. The upload and download endpoints recheck the original grant, current identity, parent review and source. View-only guests cannot upload.

Allowed types are PNG, JPEG, PDF and UTF-8 text, up to 3 MiB each, five attachments per message and 15 MiB total per review. Server byte signatures, body bounds, MIME allowlist, digest checks, rate limits and serial quota checks apply. Files are private until explicitly attached to an external comment; other guests cannot retrieve unattached/internal files or another review's file. Deleted-comment files are no longer downloadable by peers through that comment. The original uploader can still retrieve their own submission while their grant is valid.

Uploads use stable request IDs and deterministic private keys with digest-confirmed recovery after an uncertain storage acknowledgement. Retries do not create a second confirmed file. Downloads use forced attachment responses; no submitted PDF/HTML is executed or embedded. There is no malware-scanning service: only the restricted formats, byte validation, private delivery and download controls above are provided. Existing source attachments retain their original permissions.

## My Tasks, My Requests, notifications and coordinator

- `externalReviewWork()` projects responsibilities directly from the same review rows into the existing Studio-based My Tasks feed. Stable review keys and original-source parents preserve lineage. Revision, rejection, resubmission, unanswered feedback and overdue states remain linked follow-up actions; approvals/acknowledgements/withdrawals close the applicable review responsibility. Existing execution tasks are not copied or completed.
- My Requests uses the same authenticated server query for reviews sent by the current user, including pending, changes requested, approved and overdue outcomes. It does not accept a browser-supplied account identity.
- The configured responsible person, review requester/follow-up owner and authorized original native-task requesters receive applicable notices. The original task's requester is used only when actually recorded and still authorized; no provenance is guessed. Every feed/notice rechecks current source read authority. Removing access hides cached review details.
- The existing action inbox merges review notices and reuses its read/dismiss/defer/restore controls. Per-user notification opt-out is persisted separately from task responsibility. Event keys and reminder cooldowns prevent repeated notices from refresh loops.
- Upcoming deadlines, overdue reviews and approval invalidation are reconciled when authenticated views/inbox/coordinator refresh. Guest views refresh every 30 seconds; the existing inbox cadence remains in place. No duplicate work-monitor scheduler or new paid service was added. There is no out-of-app delivery while nobody is using the app.
- The existing coordinator attention endpoint includes source-linked pending reviews, reviewer names, overdue dates, unanswered feedback, differing reviewer decisions and resubmission needs. Authorized in-app reminders require the review's explicit coordinator opt-in and at least a 24-hour interval. The coordinator cannot call the guest-decision endpoint as an external reviewer or fabricate an approval.
- A reminder is recorded in the shared space, with a copyable existing review link. No email sender is configured. Invitations/reminders require the internal user to send the copied link themselves; no email-sent claim is made. Returning verified guests see their authorized review inside the shared record.

## Database, permissions and security

`scripts/sharing/reviews.sql` adds eight private tables: reviews, immutable rounds, immutable decisions, append-only message revisions, private file references, immutable request receipts, notices and personal notification preferences. RLS and explicit denial for public/anon/authenticated apply to all of them. Only the existing server role can access them. UPDATE is limited to review current configuration, notice preferences and notification settings; no application DELETE or historical-decision/message/round UPDATE is granted. A private monotonic sequence orders comments and decisions across transactions, avoiding timestamp-precision ambiguity when deciding whether feedback arrived after an approval. Its browser privileges are explicitly revoked. No public view or security-definer function is introduced.

`sourceAdapters().canRead` reuses existing page/project/task authority for internal follow-up recipients without granting sharing rights. KPI read authority still uses the actual KPI permission contract. Native task reads respect recorded owner, requester, reviewer or configured receiving-head authority. Review issuance/external replies still require sharing and source edit authority. External identity stays in the existing restricted HttpOnly session; internal APIs still require an employee identity and personal-work access. File endpoints enforce these checks independently.

Every permission change, comment mutation, decision, resubmission, invalidation, reminder and file operation remains auditable. Invalid or changed record IDs, view-only recipients, revoked/expired links and unauthorized file references deny on the server. No production record or real client identity is used for testing.

## Verification and screenshots

- Baseline sharing regression passed before implementation.
- `npm run test:external-collaboration` includes isolated actual Postgres review tests: one/any/all/sequential reviewers, wrong/view-only actors, explicit confirmations, exact round decisions, replay, revision request → resubmission → approval, private-only/material changes, immutable history, private comments, own-comment edits, parent isolation, file MIME/digest/record isolation, source access revocation, expiry, overdue notices, notification deduplication and reminder cooldowns.
- Actual My Tasks projection is tested against the real isolated review engine: active responsibility appears, approval removes it, material changes reopen the same stable source-linked action; My Requests uses the same sent-by-actor query. New post-approval feedback reopens only a response responsibility, without invalidating the approved material; an explicit internal external reply closes it. Source records and their production statuses are unchanged.
- Production-adapter tests cover actual KPI viewer/editor/project isolation and internal task/artwork read authorities. Previous portable storage/upload tests continue to cover the reused storage layer.
- `npm run test:sharing-ui` runs real React components and real API/upload route handlers against isolated Postgres in Chrome. It covers request review, internal-note privacy, external changes request, new-round resubmission, explicit approval receipt, private reference-file submission, and desktop/mobile layouts, alongside all earlier sharing journeys. Only provider identity exchange and synthetic source records/storage are replaced in the harness.
- The complete `npm run check` regression suite and production build passed. Isolated security and Chrome tests additionally passed after the final review-state changes. Observed production release results are recorded below after publication. A real client's Google login, real production private-file download and real external mail delivery are deliberately not exercised.

![Internal review management](images/reviews/internal-desktop.png)
![External review and receipt on mobile](images/reviews/guest-mobile.png)
![Contextual artwork feedback](images/reviews/artwork-pin-mobile.png)

## Remaining boundaries

Automatic email delivery, external notification transport, video timestamps, document-page annotations, arbitrary source-file sharing, pixel comparisons and automatic application of external contributions remain outside this implementation. Existing source-private comments are not auto-shared. Legacy project bearer links keep their original behavior; create a restricted universal link to use the review workflow. Previously denied HR/employee, raw finance, AI/audit/automation, Meta and unregistered historical/nested entities remain denied.

Snapshot resubmission requires a new snapshot share; live resubmission uses the existing review's new immutable round. Reviewer changes do not rewrite old rounds; conditions and instructions are retained on resubmission, and different conditions require a new review. Internal role/project restrictions and source lifecycle checks remain conservative. External approval is a separately recorded human outcome, not permission to execute an irreversible business action.


## Applied database preparation

The additive `external_feedback_review_workflows` and `external_review_event_order` migrations are applied to the existing dedicated Local Alike Supabase project. Verification confirmed all eight private tables, RLS on every collaboration table, no anon/authenticated table grants, and no application UPDATE/DELETE privilege on immutable historical tables. No production reviews, decisions or files were created. Supabase security advisors reported no new collaboration findings; the existing informational deny-all archive-table notices remain intentional. No existing source schema, scheduler, role membership or business record was modified.


## Final permission and availability checks

Current server capabilities also control the visible guest actions: reducing an approved review link to Viewer retains its history but removes feedback, edit and file controls. Resubmit, reminder and copy-link controls reflect current permissions and availability. Final decisions recheck deadline and grant expiry after receipt locking. Review notices remain usable if the two other inbox sources are unavailable; an actual-hook browser test verifies reading a review notice during this partial outage. The complete regression/build suite and browser journey passed after these corrections.


## Observed production release — 5 December 2026

PR #253 introduced the workflow; PR #254 corrected current-permission action visibility and partial-inbox availability. Final application source `a9832ab6a8fd59c14e53b9d02eb9a27bed01cd5d` is READY in deployment `dpl_CLKoqy4PJmvddkcQXcDeg4GTrupc`; all existing production aliases, including planner.localalike.com and go.localalike.com, are attached with no alias error. The initial Phase 5 deployment was `dpl_2E84o5FhErUMq4aHmT7zzbDFEumB`.

Canonical production Chrome smoke passed: guest landing 200, private/no-store and no-referrer, no employee shell, no mobile overflow or browser errors. Anonymous internal review reads/writes returned 401; invalid guest review/decision/upload probes returned 404; an email-only forged Google session returned 401. No production review, decision or reference file was created (all counts zero). All collaboration tables retain RLS, with no browser-role table grants. Final deployment error/fatal runtime log check returned no matching entries in the observed five-minute window. This is a bounded smoke test, not a claim of independent live testing of every employee or external identity.

Immediate rollback: disable either existing external-collaboration activation gate. Prior Phase 3 application rollback is deployment `dpl_2DKzpmAVdGrbB8LR1cp1RhfXnBvT`, source `84b3e3b8af6d487ec9ee1e6b761ba46472af6c4d`. Retain all additive private review tables, file metadata, historical rounds/decisions/messages and receipts; do not delete source or collaboration journals. No domain, paid service, employee membership, original business status or existing scheduler changed.
