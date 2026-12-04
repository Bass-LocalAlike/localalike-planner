# Shared Studio and accepted-request execution — 5 December 2026

## Runtime behavior

My Tasks and all six department Work Hubs now mount the actual StudioPage component. Studio, Marketing Tasks, Projects & Campaigns, Exhibitions & Booths and Join Tours retain their existing StudioPage routes. They share the command bar, Month/Week/Timeline/List, density, search, filter and record-opening components; there is no second personal calendar implementation. Shared design changes apply to all of them. Personal and department reads retain original source permissions and ownership filtering.

Cross-domain records use a read-only presentation projection with namespaced view IDs and original source/editor links. This is not a second stored record or a Sheet row. Original Studio schemas, permanent IDs, physical row numbers, source writers and finance/publishing gates are preserved. Company/sales/operations records retain their original editor and field structures. Marketing project and company project identities are not merged. The initial shared projection groups nonmarketing records under Tasks for calendar presentation and retains their actual type/source label; this is not a domain conversion.

## Supabase requests and tasks

The existing Local Alike Supabase project regbofzmeqfwmbpjjjsj now has private work_runtime request heads, receipts, events, tasks, task receipts and a readiness control. The existing server-only pooled Sales connection is reused with narrowly extended private-schema grants. No browser role/schema access, service key, public SQL endpoint, new paid service or second project is added. RLS is enabled; the trusted backend retains per-user authority. Existing account/Head settings remain in D1 and the saved Team Directory remains authoritative for eligibility.

When ready, requests use Supabase exclusively; database failures never fall back to D1 writes. An active receiving human head with My Tasks edit access can explicitly create the single task for an accepted request. The accepted owner must also have My Tasks edit access. No real user grants are installed. Task ID is deterministic from the request ID, request_id has a unique constraint, and the request revision, execution link, task insert and request audit/receipt save in one PostgreSQL transaction. PostgreSQL transaction advisory locks serialize mutations per request/task before receipt predicates are evaluated, preserving the single-writer revision semantics from D1. Interrupted exact retries do not duplicate or revert tasks.

A task retains the immutable original request origin (sender, personal/department representation, receiving department and optional namespaced original source), accepted owner/scope/date and accepting head. Task progress is independent of request acceptance. My Tasks shows only current-user-owned records; department task visibility is restricted to the owner or currently configured receiving heads in a permitted work view. Original senders can read the task by its authorized detail link but cannot update it just because they assigned it. Owner/current head updates also require My Tasks edit access. Status and progress notes use revision checks and durable receipts. The original accepted owner, due date, scope and origin cannot be overwritten through this status API.

Marketing tasks created this way also appear in existing Studio/Marketing Tasks as protected app tasks. Their negative virtual row is never a physical Sheet write target. Calendar date dragging is disabled for app tasks; opening and completion actions use the app task panel. Existing records keep their existing editor/workflow. Completing a task does not publish, spend, complete linked content or alter a booking.

## Authority boundary

D1 head/account fences are checked before and immediately before committing Supabase writes, inside the work transaction callback. They cannot be atomically locked with PostgreSQL because the existing role store remains in D1. Directory eligibility also comes from a separate source. This is a fresh server-side authorization check, not a claim of an atomic cross-database permission transaction. D1 mode in isolated legacy tests retains its original same-database fencing. No membership, source-record or publishing permission is inferred from accepting/creating a task.

## Cutover and rollback

Live D1 request heads, receipts and events were read as zero during preparation. Before activating production: stop the old request receipt writer using the documented D1 insert trigger, export/reconcile all three tables under that fence, and only enable work_runtime.control after exact zero/count parity. If records appeared, import them losslessly, including receipt identities and audit events; never activate an empty target over them. The old tables and export remain archives. No source marketing data is deleted or automatically promoted from rehearsal.

Rollback requires fencing new request/task writes and exporting/reconciling Supabase heads, receipts, tasks and events first. Never restore a D1-only application while allowing new Supabase writes, remove the old-writer fence casually, or replay tasks into Sheets. Preserve all task/request receipts and stable IDs. Task progress continues in Supabase after cutover; a source commit alone is not deployment proof.

## Legacy migration still pending

Marketing baseline records remain on their existing Sheet-backed writers. This is deliberate preservation, not completion of their database migration. docs/TRACKER-MIGRATION.md lists the source-schema, formula, operation-log transition, reminder/assigner-property, journal, ID/relationship and single-writer gates. The existing manual Google sign-in handoff still blocks authenticated production editor/source verification. Keep the original source active until these parity checks pass. Sales, Itineraries and Tour Operations already use their existing dedicated Supabase runtime; this release does not rewrite them.

## Verification

Full check includes SQLite/API request/task atomic rollback, exact retry, stale changes, immutable lineage, owner/head access, progress history, source permission and shared Studio projection tests. PostgreSQL schema/unique-relationship rollback probe and private-role privilege inspection passed; the probe left zero records. The connector cannot SET ROLE to the application role, so this is not a real application-credential write test. Security advisors reported only the existing intentionally closed Sales archive tables (RLS without public policies), with no new work-schema warning. Actual Studio server rendering passed for personal and all department contexts. Authenticated production browser/save verification remains pending; no real business requests, tasks or account grants were created.

## Published state

Production source c9437f7ef5c385268021336ae6c9243d3494d264 / deployment dpl_DQHEYFryTTm7b8NH8heG7PNKep6J is READY. Final source request counts [0,0,0] were reconciled under the verified old-writer fence; Supabase readiness is enabled. Remote migration version is 20261204193848. See the current CUTOVER.md release entry for exact evidence and rollback boundaries. Legacy marketing cutover and authenticated browser verification are still pending.
