# New Sales master — installation and activation

Status: code and local simulations tested; NOT connected to the live master. No triggers installed. Production has not been switched to this connector.

## Install once

1. Open the new Sales & Tour Operations master: https://docs.google.com/spreadsheets/d/1v0OKkTFnIgTRttU1cPHg1WL-fUiHCv9n_ZFnyZGSWOA/edit
2. Open Extensions → Apps Script. Use this master’s single project. Do not replace the existing Planner/KPI or old Sales scripts.
3. Paste the complete contents of `SalesMasterService.gs` into one script file. Save.
4. In Project Settings, set the project timezone to **Asia/Bangkok**. Add Script Property **SALES_MASTER_SECRET**, using a long random secret. Never put it in sheet cells, URLs, client code or chat.
5. Run **previewSalesMaster**. This only checks the existing tabs and records. It does not rewrite schemas or install triggers.
6. Run **setupSalesMasterAutomation** once. It creates the `MONITOR` rule in the existing AI RULES tab only if absent. No trigger is created. Set that rule’s Enabled cell to No to pause monitoring.
7. Deploy → New deployment → Web app. Execute as the account that owns/accesses this master. Permit web-app requests (the server checks the secret on every request). Copy its `/exec` URL.
8. Provide the `/exec` URL only. Configure **SALES_MASTER_URL** and the matching **SALES_MASTER_SECRET** through the website’s secure server settings. Do not paste the secret into chat. Future changes must update this same deployment, not create another project.

The connector refuses a different spreadsheet ID. It has no fallback to the old Sales database.

## Website activation checks

Before publishing the Sales cutover, verify a clearly labelled test booking through: Pipeline → Winning → automatic Operations record → itinerary assignment → preparation task → submit/review task → revision → resubmit → approval. Sales approval is internal and does not set Client Approved to Yes.

Verify an invoice creates Issue / Send / Payment Due tasks. A payment affects the balance only when explicitly linked to that invoice and marked Reconciled/Verified/Confirmed. Unallocated or unreconciled payments must remain for human review. Existing formula cells take precedence and are never replaced.

Verify actual existing dropdowns permit the supplied values. Stage aliases translate the existing itinerary dropdown. If another validation rejects a value, repair the mapping before activation; do not remove validation wholesale.

## Scheduling — prepared, not enabled

One optional protected backend endpoint is prepared: `POST /api/sales-master/runner`, authenticated with an `Authorization: Bearer ...` header matching the server-only **SALES_AUTOMATION_RUNNER_SECRET**. Do not place that credential in the URL. It runs monitoring and due approved jobs; it cannot approve recommendations.

Connect ONE existing company scheduler to this endpoint after the live acceptance test. Suggested cadence: hourly, with a daily check at 08:00 Bangkok and a month-end check at 23:55 Bangkok on the final calendar day. Do not also install Apps Script time triggers for the same jobs. None have been provisioned by this change.

Month-end snapshots capture actual current values during the last-day window, preserve their exact as-of timestamp and do not invent past snapshots. Scheduler delivery delays outside the window leave a gap requiring review rather than fabricated history.

Monitoring covers Sales follow-ups, itinerary deadlines, missing Operations owners/suppliers, invoice payment deadlines, unreconciled payments, duplicate IDs and existing Error Flag values. In-app queues/tasks are notifications; no email or client-facing action is sent.

## Approved recommendation execution

Operations → Recommendations & approved work:

- Check missing work creates rule-based recommendations. The original suggestion remains intact.
- Team edits instructions, owner email, deadline and optional Bangkok schedule, then selects **Save revision only**.
- An administrator approves the exact saved revision. Approval does not execute it.
- **Execute / retry** or the authenticated runner executes a due approved job.
- This release supports **Create Task only**. It does not send email, pay suppliers or run arbitrary actions.
- D1 stores immutable revision payloads, approval identity, leases, attempts and outcomes. Existing AI REVISIONS / AI ACTION LOG tabs receive audit mirrors; these are not a second Sales database.
- Changed source records invalidate execution. A replacement approval cancels an older pending revision. Revoked approver permissions block execution.
- Failures stay visible in the website job status. Retry uses the same task request ID. **Sync history** repairs an interrupted sheet mirror without executing again.

## Recovery and current limits

Do not change an uncertain save’s fields and submit it as a new request. Retry the original request; the journal/receipt repairs linked writes and prevents duplicate records. A pending recovery is surfaced as a temporary failure, preserving the browser’s original request ID.

CRM customer/contact references are preserved; a complete CRM editing workspace and CRM activity automation are not included in this release. General invoice issuance/sending detection is updated by website invoice writes; direct sheet edits are observed by monitoring, not onEdit. Advanced reconciliation (refund/adjustment policies beyond explicitly typed refunds, cross-booking allocations, bank imports), arbitrary AI action types and outbound notifications require separate verified rules.

No live end-to-end verification is claimed until installation and activation checks succeed.
