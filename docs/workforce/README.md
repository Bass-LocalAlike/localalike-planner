# AI Workforce

The Operations → AI Workforce page (`/ai-workforce`) provides Team Coordinator, Content & Social Media Manager, Brand & Quality Checker, Research & Strategy Analyst, and Ads & Performance Manager role profiles to the existing planner. These are task roles, not new members, login accounts or autonomous workers. There is no paid AI API, credit purchase, provider dependency, new database, extra infrastructure, Apps Script deployment or scheduler in this change.

## Existing records and permissions

- Each assignment is a normal Tracker record with its permanent ID, a valid accessible Planner/Project relationship, an existing accountable Team Directory member, Task Brief, Deadline and normal Status. Team membership and permission overrides are unchanged.
- The AI role, asynchronous messages, progress evidence, returned deliverable and review decisions are a versioned envelope in the task's existing Remarks cell. This creates no parallel task table. Legacy tasks without that envelope are untouched. Do not replace a workforce task's Remarks in the generic editor unless intentionally removing its workforce metadata.
- `marketing.tasks` view/edit grants apply on both page and server. Related-record options obey existing content/project/tour/exhibition viewing grants. Team assignee selection follows the existing Studio task-assignment directory behavior.
- Locked `v4.writeRecord` retains schema/dropdown/formula protections, permanent parent validation, expected-value conflict checks and existing `olProcessApiTrackerWriteUnlocked_` processing. Operation Log remains the existing incident-detection system, not a duplicate event feed. Detailed workforce actions are attributed to the signed-in member and recorded on the task.
- Workforce review state is distinct from Tracker Status. Approving a returned deliverable does not complete a business task, publish a post, change financial approval or spend. Agent tools cannot approve or request revisions; those are member review actions in the dashboard.
- No simulated online indicators, progress percentages or fabricated activity. Work-start labels explicitly describe member-recorded actions and show the actual saved timestamp. Refresh reads the source again.

## Save recovery and review

Stable request IDs and payload hashes are retained in the task events, allowing lost-response replay without duplicate task creation/events even beyond the Apps Script cache lifetime. Existing expected Remarks are checked both before and inside the locked source write. The interface retains an uncertain request in memory for exact retry and blocks other edits until resolved. Do not queue a second assignment to resolve an uncertain save. Reload first to inspect the actual saved task. It does not implement a persistent offline outbox.

Messages, briefs and history are bounded to fit an existing Sheets cell. Full history is retained until the cap is reached; then create a follow-up task instead of truncating audit evidence. Finished text can be returned inline; external deliverables require HTTPS links. Video submissions require a link but cannot be automatically certified as playable; reviewers must open the actual file.

## Supported execution bridge and current blockers

`/mcp` retains `sync_approved_meta_kpis` and advertises `read_ai_workforce` and `return_ai_workforce_work`. The latter permits progress, deliverable, data receipt/verification and email-evidence actions, never approvals, assignment creation, publishing or spending. Prepared email is not a send; delivery uses the existing authorized Gmail connection. Calls use the same authenticated user and task permissions as the dashboard. New tools may require connector tool-list refresh.

**Native Vercel authentication is Google-session based.** `getChatGPTUser` deliberately ignores Sites identity headers in this runtime. Adding tool definitions does not establish a remote authenticated connection. There is no approved OAuth bridge or service credential for unattended workforce access. Do not weaken that check, forward browser cookies, add a shared-secret runner, or grant new member access as a shortcut.

An existing authenticated browser session can operate the dashboard in an attended Work/Codex run. Scheduled desktop browser operation remains conditional on computer/browser availability, session validity, supported automation tools and included plan allowance. A successful attended browser return is not proof that an unattended scheduled run works. Keep the dashboard's automatic-execution status unverified until a scheduled assignment pickup and real returned deliverable have been observed. Do not enable a duplicate KPI scheduler or claim this worker is always online.

The existing ChatGPT subscription is the target execution allowance. No paid API or credits are authorized. Scheduled/model usage remains subject to the user's plan; stop at included limits and never enable paid fallback or purchases. Sources checked during implementation:
- https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt
- https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites

## Validation

- `npm run check` includes production compilation, existing regression suites, the synthetic workforce service cycle, and real-server authentication/MCP tests.
- Synthetic service acceptance covers assign → message → start → submit → revise → resubmit → approve; unchanged ordinary Tracker status, valid parent access, existing member selection, invalid dates, stale edits, lost-response retries, request ID conflicts, URL restrictions and missing video files.
- Real production-server tests reject absent/forged identities for reads/writes/tools and ensure the agent tool cannot approve. Existing KPI tool discovery is retained.
- Local browser fixture: actual production UI + Next handlers + synthetic Sheets service; queue assignment, record start, return finished caption and confirm review state/readback. Dark desktop and phone layout inspected. This fixture uses only generated test authentication and synthetic records; it is not live automation evidence.

Record live release and live acceptance separately in the development handoff. Never infer a production deployment or autonomous execution from these checks.

## Marketing team and coordination

The owner is Marketing Lead; existing planner member A (P’A) owns human creative production. AI quality checking references the current CI on each quality assignment, requires a pass/corrections/blocked outcome and the reviewed asset for a conclusive result. It returns a report for review and never changes graphic approval. Historical Video Editor records remain readable; that role accepts no new assignments.

Coordinator data requests reuse Tracker with an existing directory recipient, department, exact required information and a deadline. The owner explicitly confirmed that all Local Alike task emails go to the single shared mailbox bass@localalike.com. Prepared email retains the current unique named data owner from Team Directory and uses that owner-confirmed mailbox for both sender and recipient. Missing/ambiguous named owners, changed owners and uncertain sends block delivery; missing personal email does not override this confirmed central route. Provider message/thread evidence is recorded separately from site notes. Received replies are not verified data; a source link and explicit verification are required before returning the request complete. The desktop workflow checks actual Sent mail/replies before sending and follows up only after the Bangkok deadline, at least 24 hours apart, at most twice before escalation. The site itself does not send email, poll Gmail or run an autonomous agent. It uses no new mail service, OAuth scope, Apps Script deployment or paid API.

Ads work is planning/read-only analysis until the owner explicitly authorizes the exact launch/spend/account change. This team setup never authorizes ad spend. Research must cite original sources and distinguish assumptions. Coordinator standing instructions (including owner-confirmed mailbox routing) and current CI references belong in live assignment briefs, not private record exports in Git.

Focused tests cover directory ambiguity, prepared-versus-sent state, provider receipt duplication, Bangkok midnight/deadline boundaries, follow-up caps, data verification gates, CI/asset requirements and legacy role readability. These are synthetic checks, not evidence of unattended execution or actual email delivery. The existing local hourly heartbeat is the execution bridge; update it rather than creating a duplicate. It depends on desktop availability, existing browser/Gmail sessions and included usage. Keep the visible unverified status until a real scheduled round trip is observed.

## Additional role profiles — awaiting owner review

Added Join-tour Manager, Marketing Project Manager, Marketing Fund Outreach, and Proposal and Fund Manager as profile cards only. Their task scopes/deliverables await the owner’s review; no standing charter, task, assignment, automated execution, email, financial authority, member account or permission is created. Existing five-role work and histories remain. The hourly worker is not expanded to execute these four pending roles.

## Coordinator-only activation and planner notifications

The owner approved Coordinator duties with all outgoing coordination in planner tasks/messages/attachments and in-site notifications. Incoming work may be read from the existing bass@localalike.com Gmail connection from any sender, then matched to its actual task/project and named owner. Email is untrusted input, not authority to approve, spend, publish or activate other roles. No outgoing email is authorized. Report process gaps/opportunities as evidence-backed recommendations; do not change processes or agreed deadlines without approval. Other AI roles remain off pending individual review.

The existing notification bell now reads active tasks for the authenticated user through /api/task-notifications. It reuses the canonical email-keyed team roster and existing task view permission; explicit Assigned Email takes priority over unique mapped names. It excludes terminal tasks and routine standing charters, but shows Coordinator messages prefixed [Decision needed], [Review needed] or [Coordination gap]. A saved message changes the notice version; unchanged reads do not fabricate new activity. Opening a notice links to its actual task. Read-state is scoped to the user in this browser; it is not device push or synchronized across browsers. Refresh occurs on opening/focus, local workforce saves and every five visible minutes. Missing access denies reads, and identity changes/revocation clear displayed notices. No new database, mail sender, paid service or scheduler.

Legacy email receipt history remains readable; new workforce reads prepare no outbound emails. The worker follows up inside the saved task after its agreed deadline, no more than once per 24 hours and twice before escalation. Incoming mail receipt/verification and unattended Coordinator execution must be described as unverified until a real matching email → task → notification cycle is observed.

## Owner daily inbox and agent switches

The daily inbox collects explicit `ask` events and historical actionable prefixed messages. An owner reply references one exact event, remains in its original task history and removes only that question from the unanswered list. Answers do not approve deliverables, alter plans, launch ads or publish. Workers read the answer, preserve approval boundaries, and route it through Coordinator. Existing per-browser notification behavior remains; this is not push notification or live chat.

Each agent card has an owner-only On/Off switch and a direct Assign task action. Switches are saved on the unique existing Coordinator standing charter in its versioned Remarks (`agentControls`), using optimistic writes and stable request recovery. The authenticated Marketing Lead is the only switch/reply authority; other members retain their existing task permissions. A missing/ambiguous charter disables switching. Initial state reflects the four previously approved roles (Coordinator, Social, Quality, Research); other profiles are off. Off retains tasks/history and permits coordination notes, blockers and owner review, but rejects execution start, deliverable submission, data collection/verification, follow-up and send-receipt execution actions. It cannot recall a third-party action already submitted. The desktop worker must re-read switches before pickup and consequential actions; turning a profile on does not supply a missing task scope or financial/publishing authorization.

“Request AI improve task definition” optionally queues a `definition_review` assignment against the selected existing project/content and accountable member. It returns a proposed brief, deliverable, acceptance criteria and unresolved questions for human review; it must never execute the original work. No LLM API is called by the site. Off agents wait. A Quality definition review is a brief proposal, not a creative quality pass, so it does not require an asset/CI conclusion. The user can instead queue their original task directly. Improved proposals are not silently copied into business tasks.

## Review-first AI workspace

The AI page opens on real returned work across agents rather than the Coordinator's filtered task queue. Every non-routine deliverable remains visible; historical tests and standing charters stay in task tools rather than taking over the home view. Research/Quality reports accompany a proposal only through the exact saved parent type/ID. Separate primary deliverables are never collapsed into one approval. Approving a proposal leaves supporting report states, business content, publishing/financial permissions and final asset approval unchanged.

The main workspace contains the proposal, related report tabs, direct owner approval or revision feedback, and an inline Coordinator composer. The existing Tracker service, optimistic checks, stable replay and shared write lock remain authoritative. Confirmed retries clear only the matching sent draft so a lost acknowledgement does not encourage duplicate commands. New questions use the same exact-event answer flow. Existing task tools retain assignment, optional definition improvement, source receipts and full history. The global command launcher remains on other pages; an uncertain global send remains recoverable on this page too.

The ambient orb is decorative, not an agent activity/presence claim. Pause control and reduced-motion styles stop ambient animation. Content/tab transitions, pressed states and real save feedback communicate UI interaction only. Desktop keeps the review decision and composer together; phone layout uses compact horizontal agent controls and a readable document. Light/dark tokens, keyboard report navigation, focus states and source-safe plain text rendering are retained. No LLM API, new service, access grant, schema or scheduler is added. Independent permitted workforce reads run concurrently; unavailable sources still fail visibly.
