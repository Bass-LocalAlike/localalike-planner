# Shared task approvals and workflow templates

Approval is a task type in the existing numbered task timeline, not a separate app. One approval step is:

- **The task**: an ordinary Tracker row with Workflow Stage `Approval`, assigned to the approver. It keeps the task's stable ID, order (Sequence), deadline, Work views and history.
- **The approval record**: one row in D1 `task_approvals`, keyed by that task ID. It holds the purpose, approver, requester, activation rule, prerequisites (stable task IDs), deadline rule, blocking flag, state, review round and revision.

Every decision and change is written to `task_approval_events`. Earlier rounds are never overwritten.

The migration (`task_approvals_v1`, created by `lib/approvals/store.ts`) only adds tables: `task_approvals`, `task_approval_events` and `workflow_templates`. Existing tasks need no migration. Tasks whose names contain "approve" or "review" are **not** turned into formal approvals. Converting a task is a deliberate API action (`convert`) on one task chosen by the requester.

## States

| State | Meaning |
|---|---|
| `planned` | Waiting for prerequisites, or manual. Never overdue, and no notice is sent. |
| `active` | Sent to the approver. The deadline starts now. The step shows in Inbox and My Tasks. |
| `approved` | Decided. The task is completed through the decision. |
| `changes` | The selected prerequisite tasks were reopened. When they are done again, the **same** step starts round N+1. |
| `rejected` | Steps after it stay blocked. The requester can resubmit or cancel. |
| `attention` | Cannot proceed: a prerequisite was deleted or cancelled, or the approver lost access. The requester must act. |
| `cancelled` | Withdrawn, or closed outside the approval. It stays in history. |

## Activation (`lib/approvals/engine.ts`)

The modes are: selected tasks completed, all previous tasks completed (resolved from the current order), immediately, and manually (Send for approval).

After every `/api/studio` save that touches a record with approval steps, the server re-evaluates that record's open approvals. A cheap D1 pre-check skips this for records without approvals.

Activation is a compare-and-set on `revision` and `state`. A refresh, a retry or two completions at the same moment therefore activate a planned step exactly once. Reading a record's approvals runs the same evaluation, which also recovers when a follow-up write failed.

## Protections

These are enforced on the server:

- **Generic completion can never decide an approval.** `/api/studio` refuses to complete an open approval task. Cascades already refuse because of `requiresExplicitTaskAction`, and group completion is refused while blocking approvals are open.
- **Only the assigned approver decides**, and only on the revision they opened. An outdated browser gets a 409.
- **Rejecting and requesting changes need a reason.** Requesting changes also needs the tasks to return to. Only those tasks reopen.
- **The approver must be able to open the record** (`reviewerRefusal`). Creating an approval never grants access to the record.
- **Publishing approvals** need existing publishing authority (`studioAssetAccessFor(...).canApprove`), including delegated project authority. They are decided only with **Save + Approve Auto-post**, so each destination is approved separately, and that one decision completes the step (`satisfyPublishingApprovals`).
  - An "all destinations" step needs every current direct destination to be approved.
  - Instagram approval is never copied to Facebook.
  - Approving never publishes and never changes scheduled times.
- **Content marked posted** closes any open approval steps with the note "no decision recorded". It does not fake an approval.

## Where approvals appear

| Where | What |
|---|---|
| Studio record → Tasks | The shared timeline has `+ Add step ▾` (Task, Approval request, From template) and `+ Insert step ▾` between steps. Approval cards show the approver, deadline, state and "Depends on 1, 2 · 2/2 completed". A review panel at the top of Tasks has Reject / Request changes / Approve and the history. |
| Existing task (expanded) | **Request approval** adds an approval right after that task, depending on it. |
| Inbox / notifications | The approver is notified when a step activates, with the round, deadline and reminders. The requester hears the decision, or that action is needed. Notices are in-app only, never email. Links open `/studio?item=…&tab=Tasks&approval=<task>`. |
| My Tasks | The approval task is an ordinary task assigned to the approver. `GET /api/approvals?mine=1` returns `needsDecision`, `upcoming` and `sent`, for AI 5's "Needs approval" filter and requester tracking. |

## Templates (`lib/approvals/templates.ts`, `/api/workflow-templates`)

There are three built-in examples: Video production, Standard artwork and Corporate quotation.

- **Saving** records task types, approval stages, prerequisites (by step position), default roles, deadlines relative to the record deadline, and blocking rules. It never records completion states, decisions, evidence, attachments or receipts.
- **Scopes**:
  - Personal: anyone who manages the record's tasks.
  - Project: people who manage tasks on that project.
  - Organization: administrators.
- **Applying** first validates every approver and that approver's authority, then appends the steps. Approvals are sent only when their own conditions are met in the saved workflow.

## Not done yet (agreed follow-ups)

- **My Tasks "Needs approval" filter and the `/my-approvals` consolidation** belong to AI 5's workspace. The data is ready (`?mine=1`, notices). `/my-approvals` stays until every existing source has been audited.
- **Multiple approvers** ("any one of" or "all of") and sequential stages inside one step. Sequential stages are already possible as separate approval steps.
- **Relative deadlines from AI 1's per-destination schedule.** Today they use the record's Publish Date / End Date.
- **Approvals for other domains** (Sales quotations, Finance, Website CMS, Surveys, AI Workforce) need domain adapters. The model takes any record type, but only Content and Project records are wired in.
