# Company AI supervision rollout

The existing Planner and AI Office remain one application. This release extends the current task journal and inbox; it does not activate agents, configure people, grant access, change scheduled posts or connect external services.

## Implemented

- Existing immutable profile IDs and characters retained. Home-department defaults are Ari / Director–Coordination; Milo, Max, Atlas / Marketing; Luna / Sales; Nova, Theo, Sage / Projects; Clara / Central/shared quality support. Operations and Finance are selectable departments without an automatically created agent. Home department is separate from the saved visual room layout.
- Existing Team settings contains primary owner, backup, responsibility, allowed-action brief, approval requirements, escalation destination and active/paused/setup-incomplete status. Current active company accounts are verified against the directory; missing owners/backups are visible. Same-person exceptions and missing task access are flagged. Only existing Owner/Admin authority can configure supervision. Neither a selection nor a responsibility description changes permissions.
- Settings persist as additive metadata on the existing Coordinator control journal. Existing revision checks, request fingerprints, immutable event history and uncertain-save replay apply. No new tables, login or scheduling process are introduced.
- Existing legacy agent controls continue as configured. An explicit new enable needs a primary owner. Pausing retains work and blocks execution; supervision changes fence old activity sessions. Temporary backup takeover records its reason, start/end and outstanding work; it grants no approval authority.
- New AI assignments require a start date, delivery deadline, accountable member, deliverable brief and next action. Existing records are not bulk rewritten. Review submission receives a clearly proposed review checkpoint, distinct from delivery and human acceptance.
- New question UI and AI tool route to a named permitted respondent with why, blocked work, next action and separate response checkpoint. Rerouting keeps the existing question reference, answer history and source task. Server checks the requesting member’s task/source authority and the respondent’s existing source access. A separate minimal respondent projection in Ari → Active work lets a named person answer without Marketing task-edit permission; it does not return task text, other conversations or attachments. Its inbox link opens that existing Ari view. Answers close only the question; pickup and completion remain separate recorded actions.
- Task summaries distinguish delivery owner, agent supervisor/backup, respondent, existing decision authority, missing work and next checkpoint. Clara’s recommendations remain separate from final approval.
- Internal approval binds to the exact saved proposal text, URL and submission identity/time. A changed saved proposal version requires review again and preserves the earlier decision. Existing human decision authority is preserved. AI tool requests cannot make human decisions or configure authority. Existing external publication, price, financial, access, project and provider-specific gates remain authoritative.
- New approved internal work remains distinct from checked completion. Legacy approved history retains its old interpretation. Scheduled/provider receipts, publication results and actual completion are not reclassified by this release.
- Work & history shows one risk per task/cause with problem, consequence, next owner, recovery checkpoint, missing evidence and next action. Existing inbox threads deduplicate updates and preserve history. Acknowledging a notice does not change task outcome.
- Routine upcoming notices respect configurable Bangkok working hours, with urgent/overdue intervention still visible. Unresolved response escalation uses the recorded current supervisor and a conservative configurable checkpoint. Answered, closed, snoozed, paused and historical work suppress the corresponding reminder. Notices refresh on the existing inbox/read path; no exact-minute monitoring is promised.
- Workforce reads, writes, replays, and notification snippets enforce source/project access. A supervisor, backup or room placement is not an access bypass. A recipient who lacks source access cannot be routed a private question through this feature; a respondent with source access receives only their question and can answer/defer it, not edit the task or approve a deliverable.

## Reused protections

The existing source-linked request acceptance and execution bridge, permanent task/project IDs, source/assigner provenance, save journals, publishing locks/receipts, partial-destination recovery, project-only access, scheduler and member controls remain. No incoming mailbox, LINE room or external sending authority is expanded. Routing never sends an external reply.

## Configuration and integration limits

Select real owners, backups and escalation destinations in AI Office → Team settings. None are guessed. Existing approval authority stays with current authorised decision makers; selecting a backup does not delegate any approval. Department/project/action-specific permissions and external approvals remain in their existing modules and Roles & access. Any change to those grants requires its own authorised human decision.

Approval here is **internal proposal review**, not proof that bytes at a mutable external URL have not changed. Provider/file-specific approval, exact final asset verification and execution remain in the existing publishing and delivery workflows. Replace the saved reference/version when an asset changes and obtain the affected review again.

Existing task date editors remain authoritative for delivery rescheduling. This release does not move any historical, completed, scheduled or agreed delivery date. Question/review checkpoint proposals do not silently reschedule delivery. New cross-channel intake matching and outgoing LINE automation are not added; existing intake rules and stable source/request IDs remain in force.

The current desktop-assisted worker has no verified continuous unattended execution round trip. This release cannot promise automatic background pickup or exact-minute escalation. In-site reminders are useful on the existing refresh path; external reminder sending still needs a verified sender. No paid services, subscriptions, AI API usage or recurring cost were introduced.

## Verification

Mandatory full application checks/build plus isolated supervision/access regressions cover owner/backup setup, authority separation, temporary takeover, missing access, named question/answer, source denial, material review changes, honest approval/completion, stable risk identity, Bangkok hours, journal conflicts and replay. Existing tests cover duplicate intake/execution links, save recovery, scheduler/provider boundaries and scheduled publication preservation. Live release verification is recorded in the handoff/cutover log. No real business test assignments, authority changes or external test messages are created.
