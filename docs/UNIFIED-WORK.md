# Unified assignment, follow-up and approval implementation

## Audit

The shared page is `StudioPage`, reused by Studio, Marketing Tasks, Projects & Campaigns, Exhibitions & Booths, Join Tours, My Tasks, My Team Tasks and department Work Hubs. Personal selectors must remain scoped to My Tasks. Existing Marketing and Sales task records retain their source IDs and specialized workflow controls.

Accepted department requests live in private Supabase `work_runtime.assignment_requests`, with immutable origin, event journals and receipts. `work_runtime.tasks` contains the one execution record per accepted request. At audit both live tables were empty; existing marketing work is in its original Marketing database, not these native tables. No conversion or replacement of those records is authorized by this feature.

Google sessions and existing D1-backed member/page permissions remain authoritative. Explicit head acceptance policies control intake. Staff task ownership must not grant head acceptance authority. Personal follow-up ownership is separate from execution ownership and never changes execution metrics.

The new responsibility records use permanent original request/task/source references. Their dates and private preferences are separate from execution deadlines. Native task lifecycle extensions preserve legacy status values and exact-revision receipts. Specialized source workflows retain their own approval rules.

Synchronization uses the existing refresh-on-focus/polling architecture; no Supabase Realtime subscription is currently installed. Background due checks must not depend on an open browser and must not duplicate the existing KPI scheduler. No external messages or paid AI are enabled by this feature.

## Implementation

My Tasks keeps the real Studio calendar, Week/Timeline/List, filters, search, overview, options and Assign Work. Its compact work selector reads execution, private follow-up and review responsibilities from original records. Other department views retain their filters. My Team Tasks remains an authorised team projection. Execution-only overview metrics exclude follow-ups, reviews and intake.

Assign Work supports a department or verified direct recipient, priority, a private follow-up owner/schedule, human reviewer and optional reminder intervals. Department heads may accept into an unassigned queue and assign eligible staff later. Direct recipients may accept only their named request and must accept it themselves. Staff ownership does not grant head authority. Enhanced requests create one native execution task on acceptance; older accepted requests retain explicit execution creation. Origin, representation and original source remain linked through receipts and immutable request IDs.

Native task details support progress, comments, blockers, evidence, extension requests, reminders, submission, exact-version review/revision/approval and audited reassignment. Evidence uses the existing private file store and source checks. A submitted review is invalidated by changes to its execution snapshot, not by unrelated comments. Only designated reviewers approve. Financial and publishing approvals remain separate.

Follow-ups use one private `(original reference, owner)` record and independent schedule/revision/history. Existing Marketing records use the original RecordEditor with My follow-up; existing Sales/Operations saved booking, operation and task forms also expose it. Specialized source completion and approval controls are retained rather than replaced. No task conversion/backfill or duplicate execution is performed. Source access is checked for every read/action. Personal schedules are redacted from shared request payloads at submission.

The existing authenticated server connects to private `work_runtime` tables. RLS is enabled and browser-role grants are denied; Google/D1 member permissions, department head policy and source ACLs remain authoritative. No Supabase user identities or broad browser grants are introduced. Supabase tables, indexes, references and two routing columns are additive. Reverting the application must retain these tables and journals.

## Automation and coordinator

`monitor_work()` closes/reopens applicable follow-ups, recalculates relative dates, and records idempotent in-app notices for due follow-ups, overdue work, configured acceptance/unassigned/stale-progress conditions and review/lifecycle changes. Independent fixed-date schedules do not move with execution deadlines. Recurrence uses configured intervals; infrastructure checks every five minutes. This is a new database-only work-monitor job, separate from the existing approved-only KPI scheduler. It sends no external messages, never completes tasks or changes execution deadlines.

The coordinator has read-only delegated-work attention and a restricted in-app reminder tool. Reminder actions require task-specific opt-in, a configured interval, existing task edit authority and sender/head authority. Their original-revision receipts mark agent-generated actions. No paid model, external messages, autonomous approval or completion is enabled.

## Verification and practical limits

`npm run check` includes production build and existing Marketing/Sales/UGC, private files, Google auth, access, journal, calendar, team, notification, workflow and scheduler regressions. `tests/unified-work.cjs` runs actual production SQL/functions on isolated Postgres with synthetic users, covering direct and reverse delegation, department unassigned acceptance and later ownership, reassignment, progress/blockers/extensions, independent private schedules, recurrence, overdue notices, exact-version review/revision/approval/replay, completion without approval, automatic close/reopen, conflict rejection, source revocation, browser-role denial and original record preservation. No real assignment was created or edited for tests.

Synchronization uses existing refresh/focus/polling plus confirmed-write events, including Sales source updates. This is persisted shared data, not instant Realtime push. Source read failures remain visible as incomplete data. My Requests paginates; delegated/completed counts describe loaded records. Responsibility queries are bounded (native tasks 2,000, private follow-ups 500, notices 100). No large-scale load test or live multi-person acceptance/upload was performed. Original-format workflows retain their specialised status/approval rules; native approval settings apply to enhanced Assign Work requests. Follow-up settings for original-format records are added from their saved detail, rather than changing every specialised create form.

## Release

Production migrations `unified_work_responsibilities` and `unified_work_monitor_functions` applied successfully to dedicated Local Alike project `regbofzmeqfwmbpjjjsj`. Verified RLS and no anon/authenticated read grants, and the monitor function executed successfully. Before migration: zero native requests/tasks, Marketing live records 2,194 and Sales live records 2,860. No business records were modified by the migration. Application publication and work-monitor job activation are recorded in the handoff/cutover once verified.

### Live verification correction

Initial live smoke testing caught missing privileges for the existing `localalike_sales_server` database role on the new tables. The original isolated tests used the migration owner and missed that boundary. Applied additive `unified_work_existing_server_access`: existing server role gets SELECT/INSERT/UPDATE on mutable responsibility tables, SELECT/INSERT only on journals, and the same server-only RLS policy as existing native tasks. Browser roles remain denied. The test now explicitly selects under the production server role. Live My Tasks recovered and displayed existing personal tasks; no business record was edited.

Personal category switching now filters the same authenticated All Work feed locally, retaining counts and eliminating a full multi-source reload per category. Confirmed writes/focus/polling still refresh the original feed. Initial source loading remains dependent on existing source/database response times.

Final release: `d64b5b25605743a197285ac062fb56fddef9d525`, `dpl_AW75gQk8jDRxBEewoscdCCMhfZqN`, READY with existing aliases. First scheduled database monitor run succeeded at 2026-12-04 23:30 UTC. Full check/build, server-role boundary test and immediate-category/light/dark shared UI checks passed. Live request tabs and personal data recovery verified. No production business test writes; evidence/approval/multi-user writes validated only with isolated synthetic identities.

Final live selector check: the authenticated personal feed loaded its existing records, Follow-ups switched immediately to the private empty schedule view with all category counts retained, and All Work immediately restored the same original records. No browser console errors captured. No source record was changed during this check.
