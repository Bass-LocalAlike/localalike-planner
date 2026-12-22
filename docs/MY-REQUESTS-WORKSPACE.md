# My Requests workspace

The My Requests page (`/my-requests`, `app/assignments/request-workspace.tsx`) is the daily place to send, receive and follow requests. It uses the saved-request records described in `SAVED-REQUESTS.md` and adds no new database tables.

## Page

- **Counters:** Needs attention, Incoming, Waiting, Overdue. Waiting for my answer, Pending my approval, Due today, Returned and Unassigned appear only when their count is above zero. Clicking a counter filters the list.
- **Tabs:** Sent by me, Incoming, Assigned to me, Approvals, Completed, plus Drafts as a shortcut. Incoming and Approvals are hidden for people who lead no receiving department and have nothing there.
- **Toolbar** (sticky): search (title, reference, people, department, type, related record), Department and Status, a Filters panel (priority, deadline, type, sort) and personal saved views. The current view is kept for the browser session while records are opened and closed.
- **Layout:** a table on desktop and cards on tablets and phones. Phones get a compact counter grid, a 3×2 tab grid, a filter bottom sheet and a "New request" button kept clear of the bottom bar and assistant.
- **Links:** `?request=<id>` opens a request (notifications use this); `?view=incoming`; `?compose=1&sourceSystem=&sourceKind=&sourceId=&department=&title=` opens a prefilled New Request from another record.
- **More** (collapsed): external reviews, older assignments from original sources, and the coordinator overview for heads.

## New Request popup (`new-request-dialog.tsx`)

- Uses the shared `RecordPopup`, so it has expand, close and a sticky footer (Save draft / Cancel / Send request).
- **Request types** come from `lib/assignments/request-types.ts`. Choosing one:
  - suggests its department;
  - inserts its template;
  - shows only that type's extra fields.
- The server validates type fields strictly (`cleanTypeDetails`). Payment, reimbursement, budget review and the HR types are always confidential.
- **Attachments:** drag-and-drop, paste a screenshot, file picker, or camera on phones. They use the private upload pipeline with kind `request` (20 MB; PDF, images, Office files) and are stored under `work-request/<id>/`.
- **Keeping input:**
  - What is typed is kept in localStorage until it is sent or discarded.
  - An unconfirmed save is retried with the same mutation id, so it is never created twice.
  - Closing asks before discarding.
- **When sending is blocked:** if routing cannot be verified, or the department has no one set up to receive requests, Send is refused with a visible reason. Drafts still save.

## Request details popup (`request-detail.tsx`)

- **Header:** title, `#` reference, status, priority and a confidential marker.
- **Tabs:**
  - Overview: who acts next, deadline warnings, facts, details, questions and answers, attachments.
  - Work & history: the linked task through the existing `TaskPanel` (progress, blockers, deadline proposals, review and approval), the follow-up schedule and the timeline in Bangkok time.
  - Related records.
- **Actions:** the primary action sits in the footer and the rest are under the More menu.
  - Requester: edit draft, answer questions, follow up, withdraw, request again (clears the old deadline, responsible person, approvals and follow-up).
  - Receiving head or named recipient: accept (responsible person, confirmed deadline, scope; creates the linked task in the same transaction), ask for information, decline with a reason.
  - Task owner and reviewer: work in the Work tab.

## Lifecycle mapping

| Shown as | Stored |
|---|---|
| Draft | request `draft` |
| New | `submitted` |
| Needs info | `clarifying` |
| Reviewing | `awaiting_acceptance` |
| Accepted (task needed) | `accepted`, no task yet |
| In progress / Blocked | task `In progress` / `Blocked` |
| Waiting approval | task `Submitted for review` |
| Returned | task `Revision required` |
| Completed | task `Done` |
| Declined / Withdrawn / Cancelled | request `declined` / `withdrawn`, task `Cancelled` |

The requested date never changes. The confirmed date comes from acceptance and then from the task. A proposed revised date is the task's existing extension request.

## Notifications

`lib/assignments/request-notice.ts` writes in-app notices (`work_notices`) in the same transaction as the change. They are gated on the write's receipt, so a retry never duplicates them, and the person making the change is never notified.

| Event | Notified |
|---|---|
| Received | the receiving department (or the named recipient) |
| Information needed | the requester |
| Answered | the receiving department |
| Accepted | the requester |
| Assigned | the owner |
| Declined | the requester |
| Withdrawn | the receiving side |
| Follow-up | the receiving side |

Notices are resolved automatically when the request moves on, and each one opens `/my-requests?request=<id>`. Task progress, review, deadline and overdue notices remain the existing task notices. No emails are sent.

A follow-up is limited to the requester, once per 12 hours, and is refused once the work is done.

## Access

Everything is enforced on the server.

- **Drafts** are visible only to their creator.
- **Incoming requests** are visible to effective heads of the receiving department and to its team members (as before).
- **Confidential requests** are visible only to:
  - the requester;
  - the named recipient;
  - the task owner and reviewer;
  - receiving heads.

  Department membership alone does not reveal them. This covers the list, details, search and attachments.
- **Attachments** re-check request access on every download and are served private and no-store.

## Load

- No polling. The list refreshes on return to the tab (at most once a minute) and after a save.
- The workspace read is one bounded query: 400 active rows, children in batches of 90.
- Completed requests are paged 25 at a time.

## Verification

- `tests/my-requests.cjs` covers scenarios A (cross-department), B (more information), D (deadlines), E (confidential access) and F (save failure and routing outage), plus follow-up limits and completed paging.
- Approval (scenario C) uses the existing task review flow, covered by `tests/saved-requests.cjs` and the task tests.

## Rollback

Redeploy the previous release. The `brief` JSON keeps the optional `requestType`, `details` and `confidential` fields, which older code ignores. Older code does not apply the confidential filter, so check for confidential requests (`brief.confidential`) before rolling back and tell their receiving heads. Notices and uploads stay in their existing tables.
