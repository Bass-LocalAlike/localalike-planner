# Reciprocal relationship recovery — proposed backend change

Status: coordinator core implemented and mock tested; no live adapter, new action or production write enabled.

## Concrete behavior

Link writes Planner's UGC Deliverable ID and adds the deliverable creator to Creator IDs, then writes Deliverables Content ID. Unlink clears only the two reciprocal reference fields and preserves creator IDs, submissions, performance, rights and approvals. Quantity greater than one requires a separate reviewed split.

A stable request ID binds actor, intent and both permanent IDs. An interruption after the first write resumes that same operation; it never creates a replacement record. Conflicting ownership or duplicate claims stops for review. Completed requests return their original result without writing again.

The core is lib/ugc/relationship-workflow.ts. It has no spreadsheet credentials or runtime route and cannot modify live records.

## Approval boundary / proposed adapter

Implement a dedicated relationship request/resume action using the EXISTING Activity Log request columns for durable receipts. Do not change once_ behavior for existing finance, sponsorship, verification or creator actions. Every resume must reauthenticate, recheck permissions and both unique permanent IDs, read both sides and verify final reciprocal state. Do not reuse or reset another action's request ID. Failed/conflicting operations remain visible for review.

Both writers need to protect the Planner relationship fields: the Marketing writer and the new UGC relationship coordinator cannot safely rely on separate Apps Script locks. Installation therefore requires a coordinated writer protocol, or routing these relationship writes through one authoritative writer. A read-then-write check alone must not be represented as atomic compare-and-set. The current setDeliverableContent primitive is insufficient for this guarantee. No live adapter should be enabled before this protocol is implemented and tested with competing writes.

No new spreadsheet column, database or token scope is proposed. Export CURRENT source from both live script projects before preparing the final coordinated replacements. The current local baseline is insufficient evidence that both live writers support the required protocol.

## Verified locally

Interrupted link and unlink resume; completed replay; request ID collision rejected; conflicting ownership and duplicate claims rejected; quantity safeguards; unrelated creator preservation. These are mock adapter tests, not proof of native cross-sheet atomicity.

## Not yet implemented

Durable Activity Log adapter and explicit resume action; shared writer protocol; permission revalidation and API wiring; recovery notification UI; native concurrency/failure acceptance checks. Live Apps Script and published website remain unchanged by this stage.
