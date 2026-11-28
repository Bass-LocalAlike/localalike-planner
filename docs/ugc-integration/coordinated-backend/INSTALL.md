# Coordinated relationship update — manual review candidate

Approval received to PREPARE these coordinated updates. Nothing here has been installed or enabled live. This package supersedes the earlier setDeliverableContent primitive for reciprocal writes; do not combine that primitive with this coordinator.

## Files and roles

- MarketingRelationships.gs: complete coordinator, signature validation, durable request receipts, recovery and generic-write guard.
- MarketingOperationsV3.gs: complete modified local Marketing extension. Adds v4.relationship after existing request authentication; v4 writes check the guard while holding laLock_; legacy v3 relationship-field writes are rejected.
- UGCRelationshipTickets.gs: complete authorization-ticket helper. Uses existing Marketing permissions and collaboration visibility; does not alter financial or approval state.
- UGC.Code.gs: complete modified local UGC baseline; adds createRelationshipTicket dispatch and disables the old direct Content ID primitive. Install with the ticket helper, not with the old UGCIntegration.gs (the complete file already contains that extension).

## Required source review BEFORE installation

Export the CURRENT source of BOTH live projects and save existing deployment versions. Compare the proposed complete replacements with those exports and retain unrelated live customizations. Local originals are not proof of the current live state.

Inspect the actual definition of laLock_ and EVERY Planner API writer, including v2 and laWriteTable_. The Marketing coordinator and all Creator IDs/UGC Deliverable ID writers MUST share the same script lock. Every legacy writer must reject both relationship fields or call the pending-request guard while holding that lock. The provided v3 replacement blocks its relationship writes; v4 uses the guard. The base v2 source is not in this checkout, so a complete reviewed v2 patch cannot be prepared yet. Do not install/activate until that source is compared. Direct human spreadsheet edits bypass script locks: restrict these two columns to the authorized writer account if concurrent manual edits must be prevented; changing sheet protection needs a separate explicit decision.

UGC generic updateDeliverable currently excludes Content ID. Verify that remains true in CURRENT live code. Remove/disable every other direct Content ID writer. Only the Marketing coordinator may write the reciprocal references. Ordinary metric/submission writers must write their allowed cells individually rather than replace whole rows.

## Configuration and installation, after source review

1. Back up both sheets and deployed source. Preserve URLs, scopes, ID counters, secrets and all reporting settings.
2. Configure the SAME random secret of at least 32 characters as UGC_RELATIONSHIP_SECRET in both projects' Script Properties. Generate and enter it privately; never paste it in chat or frontend code. No secret is included in this package. Existing spreadsheet authorization must permit the Marketing execution account to access the UGC sheet. Do not broaden access silently.
3. Install the reviewed Marketing files together; install reviewed UGC.Code.gs and UGCRelationshipTickets.gs together. Do not duplicate functions from full replacements and standalone older extensions. Do not run setup or migrations.
4. Update versions of the EXISTING deployments, preserving URLs. No trigger or new spreadsheet column is required. No new UrlFetch operation is introduced by these files.
5. Website routes are not yet wired to these actions and production capabilities stay disabled. The authenticated website server must intersect UGC edit + Studio edit, backend Marketing rights and the content's project/category visibility before requesting a ticket. The server forwards the signed ticket to the already authenticated Marketing endpoint. Never expose shared signing secrets or public reporting tokens.

## Request / recovery contract

UGC action createRelationshipTicket receives a stable requestId (16–100 letters/digits/underscore/hyphen), intent link/unlink, contentId, deliverableId, and exact expectedContentDeliverable, expectedDeliverableContent and expectedCreatorIds strings. It authenticates the actor and collaboration, binds creator and collaboration IDs, and issues a short-lived signed ticket.

Marketing action v4.relationship receives ticket. It verifies signature and expiry, holds the Marketing lock, uniquely resolves both IDs and rejects competing claims/quantity>1. It durably records the original values and target before changing cells. It adds the required creator, writes Planner's link, then Deliverables' link, flushes and reads back before completing. It preserves all other cells. Unlink preserves Creator IDs.

If interrupted, retain the SAME complete request fields and requestId. Obtain a fresh authorization ticket and resend. Recovery accepts only original or intended relationship values; any third-party value stops for review. A different request cannot take over the same content/deliverable while its receipt is pending. Never delete pending receipts to bypass a conflict. Completed receipts are retained for replay protection. Script Properties capacity is finite: storage failure occurs before a new write; production volume needs a reviewed retention/storage strategy before enablement. This candidate does not silently evict receipts.

## Acceptance checks before enabling UI

Use deliberately selected test records, never bulk real records. Verify link, unlink, same-request replay, fresh-ticket resume after first write, forged/expired tickets, changed actor/payload, two competing requests, duplicate IDs/claims, quantity>1, missing/formula headers, stale values, revoked permissions and pending creator-edit guards through EVERY writer. Confirm reporting/finance/approval regressions still pass. Mock tests in this repo passed; native concurrency and actual source coverage are not yet verified.

## Rollback

Keep website relationship capabilities off. Restore both projects' prior source and existing deployment versions. Retain pending receipts and inspect both reciprocal fields before allowing legacy relationship writes again. Do not roll back by clearing records, resetting IDs, deleting submissions or revoking reporting links. No data rollback is automatic.
