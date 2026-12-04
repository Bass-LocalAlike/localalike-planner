# Tracker migration preparation

Status: offline rehearsal implemented; live cutover remains closed. This tooling is not imported by app routes and cannot change the live source, database configuration, permissions, reminders or publishing.

## Frozen contract

The observed Tracker schema contains the named fields exported in scripts/tracker-migration/contract.mjs, including Task Brief. Normalize by verified headers, never fixed legacy column positions. Preserve original Task IDs, source row positions, all entered/effective/display values, formulas, validations, fractional Sequence, unstructured deadline annotations, parent type/ID, owner/name/email and full Remarks. No inferred sender, represented party or department is added to legacy records.

The native archive retains every physical row, including blanks and populated records without IDs. The staged task index contains only rows with existing IDs; duplicates fail the stage transaction. Unknown/orphan relationships are reported and retained. Do not silently assign an ID, drop a row, remap an exhibition or replace an unsupported legacy relationship.

Date serials are interpreted only for known date fields and retain original cells and displayed strings. Google documents their epoch and timezone behaviour: https://developers.google.com/workspace/sheets/api/guides/formats#about_date_time_values . Provisional text is preserved. The archival digest includes the complete native cells; it does not use character count as a version.

## Rehearsal input and command

Place private read-only exports outside Git, for example in the ignored migration-private/tracker directory:

- source-native.json: tracker-native-v1, capturedAt, spreadsheet metadata, explicit full coverage, and nonoverlapping chunks with start/end and native Google Sheets results for Tracker.
- context-native.json: bounded native parent ID columns and Team Directory/Operation Log context, retaining data.startRow/startColumn.
- formula-inventory.json: recorded coverage ranges and formula cells from every current non-backup visible worksheet. Hidden/historical backup tabs are retained in the source and excluded from this current dependency inventory.
- performance-native.json: native Team Performance A:P through the captured formula rows for downstream value comparison.
- journals-native.json: read-only results for existing D1 journal heads, events and receipts, in that order. Never flatten an active overlay into its archived Sheet baseline or discard old retry receipts.

Run `npm run migration:tracker-rehearse -- /absolute/private/export-directory`. It creates a fresh local SQLite stage and a private report. Existing rehearsal databases are not overwritten. It imports every physical source row and every identifiable task, then verifies exact archive/task/journal/formula parity. Reports to stdout contain counts and issue codes only; values and IDs remain private. The stage never contacts a production service. It also checks the captured Team Performance B:P and Operation Log F/J outputs against an explicit calculation model, rejecting changed formula signatures and using a fixed Bangkok capture date. This does not establish roster-formula, trigger-transition or future write parity. A successful import is explicitly separate from cutover readiness.

The local synthetic update probe tests permission denial, conservative protected fields, original expected revision, atomic mutation-plus-receipt, lost-acknowledgement replay, changed-payload/actor rejection and stale conflicts. It requires an explicitly verified source schema; synthetic test policy is not proof of live write parity. No creation allocator, deployed write backend or automatic migration switch is provided in this release.

## Current read-only audit

An actual source export was retained privately and rehearsed with exact value equality. It contains a populated unidentified row and unresolved parent relationships; these are quarantined in the report, not repaired. Tracker-dependent formulas remain in Team Performance and Operation Log. The current captured outputs passed the isolated calculation model; deployment/transition parity still needs the following gates. Tracker currently exposes stored outputs rather than formula cells, so absence of formulas in Tracker is not evidence that its derived fields can become writable. Capture the authenticated source API schema before implementing writes.

Drive modified_time matched before and after collection; that is a consistency signal, not a write freeze or an atomic snapshot. Repeat the capture under the final single-writer cutover procedure. The Sheet remains authoritative for task business fields, with its current D1 workforce overlay retained.

## Required cutover gates

1. Capture authenticated source schema, field protections, dropdown rules and exact standalone/status-only exceptions. Preserve server page/selected-project restrictions; personal view filtering is not write authority.
2. Freeze the source or establish an agreed single-writer watermark, then repeat count, ID, value, native date and relationship reconciliation. Resolve unidentified/unsupported rows with recorded evidence. Keep original archival values.
3. Implement and verify downstream formula parity for Team Performance task counts/completion/on-time ratios and Operation Log assignee/delay outputs. Preserve blank/unknown/zero distinctions. An app-only database switch would leave these Sheet references stale.
4. Replace or bridge Apps Script Operation Log transitions: baseline-only import, deadline extension, revision/reopen and late completion. Rehearsal must not create historical incidents. Compare existing outputs and transition tests.
5. Export existing task-assigner Script Properties, reminder baselines and uncertain-send journal state using an authorised exporter. Move no reminder twice and send nothing as part of migration. Existing sender/approval boundaries remain unchanged.
6. Reconcile full workforce heads/events/receipts against each archived Remarks base hash; retain source and overlay separately. Verify exact retries and concurrent updates across Studio, chat, notifications and shared work.
7. Verify UGC-generated tasks, Mark Posted linked completion, dependency ordering, source links, owner identity, permission denials and all save-recovery paths against the staged backend.
8. Prepare the target private Supabase schema and narrow server role within the existing Local Alike project; archive immutable source rows separately from mutable tasks, versions, receipts and audit/outbox. No public browser grants. This schema is proposed, not deployed.
9. Verify a single-writer route switch and tested export/rollback. Never roll back to a version ignoring database overlays or revive a competing Sheet writer. Stay within the documented free-plan budget.

Until these gates pass, live saves keep using their existing backend. Rehearsal success must never set cutoverReady=true automatically.
