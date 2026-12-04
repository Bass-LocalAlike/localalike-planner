// Offline migration contract only. Not imported by application routes.
export const TRACKER_HEADERS=['Task ID','Content Reference / Planner Row','Sequence','Workflow Stage','Task Description','Task Brief','Related Record Type','Assigned To','Assigned Email','Start Date','Deadline','Status','Priority','Completed Date','Days Remaining','Deadline Status','Topic / Campaign','Remarks','Platform','Publish Date'];
export const DATE_FIELDS=['Start Date','Deadline','Completed Date','Publish Date'];
// Conservative quarantine until the authenticated source API schema is captured.
export const PROTECTED_FIELDS=['Task ID','Assigned Email','Days Remaining','Deadline Status','Topic / Campaign','Platform','Publish Date'];
export const CUTOVER_GATES=['authenticated_source_schema','source_snapshot_frozen','unidentified_rows_resolved','parent_links_reconciled','downstream_formula_parity','operation_log_trigger_parity','reminder_assigner_properties_exported','journal_overlay_reconciled','permissions_and_editor_parity','single_writer_and_rollback_verified'];
