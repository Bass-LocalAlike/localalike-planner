# Saved department requests

## Current phase

Assign Work now saves personal drafts and submits their stored brief to a configured receiving department. My Requests provides Sent by me and Incoming to my department with bounded, cursor-paginated reads. Work hubs link to their incoming view. These are request records, separate from existing Studio, Tracker, Sales and Operations execution records.

Only the authenticated human sender can see/edit a private draft. Submission fixes the original sender, personal representation, receiving department, source reference and brief. Requested dates do not become promised dates. The sender can withdraw before acceptance. Incoming visibility requires an explicit effective Department head acceptance setting under Roles & Access. Existing role names, Owner status and department presets do not imply a grant. Current accounts need existing overview access; selected-project-only accounts remain restricted.

Department representation remains disabled until delegation is configured. No client actor or department membership is trusted. Original optional references are verified against the sender’s existing source API access on draft creation and again on submission. A source reference does not grant the receiver access to that source record. Source records are not copied or changed.

An active receiving head must exist before submission. Routing failures block submission while private draft saving and sender reads remain available. Head settings revocation removes incoming access on the next server read. No actual head grants were installed by this release.

The My Requests page, request types, confidential requests, attachments and in-app notices are described in `MY-REQUESTS-WORKSPACE.md`.

## Deliberate next stages

Coordinator AI, department staff/delegation configuration, notifications and execution creation remain separate work. The API now also exposes prepare, respond, accept and decline to the appropriate authenticated humans. Submission neither accepts the work nor creates content/tasks/bookings/tours. Receiving heads can prepare the brief and ask questions. The sender responds without changing the original brief, returning it for review. A head can prepare it for acceptance only with no unresolved questions, then separately confirm an authorised owner, agreed scope and delivery date, or decline with a reason. Tracker remains on Sheets; no bulk migration or source writer changes.

## Storage and recovery

The existing private D1 bridge initialises assignment_requests, assignment_request_receipts and assignment_request_events on authorised use. Each write atomically records its expected revision, authenticated actor, exact mutation fingerprint, current head and audit event. Exact retries acknowledge the original write without overwriting newer state; stale competing edits fail. Head payloads omit repeated event arrays. Full brief snapshots/deltas and immutable origin are retained in event details; the UI reads the latest 200 event summaries and indicates any earlier retained archive.

The client persists an unconfirmed write in actor-scoped sessionStorage and retries the same identity and payload. Reads/writes have a 45-second bound; a confirmed write is released before refreshing details. It does not remain indefinitely on Saving. Browser session storage is recovery for that browser session, not a promise to retain an unsaved draft after closing the browser; save a draft explicitly.

There is no new polling, paid service, email delivery, public SQL endpoint or browser credential. No real production request was created for validation. Rollback the application to the preceding release while retaining all three tables and their receipts/events; never delete or replay requests into source execution tables. Reconcile newer saved requests before any database restore.

## Verification

Native SQLite tests exercise the actual API/storage and source-reference validation: server actor provenance, source access, private drafts, head scope and revocation, immutable submitted briefs/origin, atomic rollback, concurrent revisions, exact retries after subsequent changes and directory failure. Full npm run check includes these tests and the production build. Signed-in production browser verification remains pending the existing manual Google sign-in handoff; do not claim live request submission was tested.

## Human review phase — 4 December 2026

Human heads now prepare/clarify, accept or decline in the request detail panel. Clarification responses and decline reasons are visible in history; the latest prepared brief and acceptance are shown separately from the immutable original. Accepted commitments cannot be withdrawn using the preacceptance action. No coordinator AI is represented as running.

Until verified department staff membership is configured, an owner can only be an effective head for that receiving department. Candidates are derived on the server; client owner lists or scope fields confer no authority. Both the deciding head and selected owner are fenced in the atomic receipt transaction against concurrent D1 policy revisions and account edits. Directory eligibility is checked when resolving current authority; the Sheet directory cannot participate in the D1 transaction. Revocations are enforced on the next verified read/action. No real settings or assignments were changed for validation.

Acceptance remains work-intake authority only: no publishing/spending permission, task/content/tour creation, execution-link API, email or automated notification is added. The existing request tables are retained with additional review audit events; no destructive migration. Rollback keeps these tables and receipts.

## Supabase execution phase — 5 December 2026

Current implementation now creates one shared app task from an accepted request and stores requests/tasks in the existing Local Alike Supabase project behind readiness/cutover checks. Original request origin and accepted terms remain immutable. See SHARED-STUDIO-SUPABASE.md for the current authority, database, migration and rollback boundaries. Earlier D1-only and disabled-execution descriptions are historical once this release is activated. Legacy marketing storage migration remains gated.
