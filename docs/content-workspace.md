# Shared content workspace

All saved Planner records use RecordEditor + ContentWorkspace. The legacy Edit planner item dialog is removed; older Planner/Post Today/performance entry points resolve current Studio records and metadata using the existing /api/studio cache. New content uses the same five-tab draft editor; task assignment becomes available after the first save establishes its permanent ID.

Creative fields have one direct editor with in-place expansion. Publishing has readiness/setup, captions, final resources, shared publishing actions, and post links in that order. Platform caption fields remain separate database fields. Overview only summarizes and navigates. Saved metrics, live Meta lookup, KPI approval and synchronization paths retain their existing sources.

Mark Posted calls the existing markPostedWithTasks workflow. Cancellation uses the schema's Cancelled/Canceled option, requires confirmation, saves the draft and changes only content status. There is no new status or schema. Closing and Escape protect unsaved text; Cmd/Ctrl+S queues a save. Save is disabled when unchanged. Submitted edits are retained by the existing account-scoped outbox and notifications.

Task display sorts the existing positive Sequence values. Insertion uses a midpoint between neighboring values or appends after the last value. Reordering changes only the moved task's Sequence and compares the existing workflow's dependency sets before accepting a move. It never rewrites stages/dependencies, assignments, dates or IDs. Missing/duplicate sequences require correction in the shared task editor; ordering is disabled when Sequence is not editable. Stage-based dependency relationships remain independent of the displayed sequence; legacy workflows whose dependencies are inferred from Sequence reject moves that would change those dependencies. Extremely dense fractional values may need manual spacing in the existing Sequence field.

No database migration, new API endpoint or Apps Script deployment is required. Task writes and content writes retain existing permission checks, stale-value checks and request identities. Public share behavior is unchanged.

Validation: local isolated UI checks for direct bilingual editing, expansion/tab retention, unsaved-change confirmation, queued save and read-back, timeline reordering/insertion, cancellation confirmation, performance missing-data state and mobile layout. Existing automated posting, date move, project/exhibition scope, rich-text, outbox and KPI flow checks pass. Full repository TypeScript checking still reports pre-existing errors outside the modified content components.

## Visual refinement

Consolidated the content workspace styles into a single scoped stylesheet: compact header, consistent type scale, quiet metadata, icon tabs, balanced creative/sidebar widths and restrained status colors. Final URL has one shared controlled editor, mounted in the current Creative or Publishing context, so users can edit it from either tab without duplicate inputs. Task creation/linking now has an aligned toolbar; linking opens beside it. Single-task timelines omit redundant reorder controls. Multi-task reorder buttons retain accessible names. Footer status describes unsaved input without claiming queued requests are confirmed. Cancel Content remains visible but disabled with an explanation if the source schema has no supported cancellation status. No new status is invented.

Local desktop/mobile checks confirmed that asset edits carry across tabs and save through the existing outbox; mobile page/dialog width stays within the viewport. Motion uses brief tab feedback, immediate press feedback and reduced-motion overrides.

## Task insertion refinement

Insert task now opens the shared new-task editor directly, with the parent relationship and fractional Sequence prefilled. Link Existing remains a separate toolbar action. Insertion targets have explicit spacing on both sides. Account-owned tasks receive a My task label and subtle border: explicit Assigned Email takes priority; otherwise the existing server-supplied assigneeNames account mapping is used. No email-prefix guessing or hard-coded user names. Local UI verified insertion/save at the intended position and one matching badge; ownership tests cover conflicting emails and unmapped identities.
