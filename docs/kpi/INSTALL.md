# Project KPI Management v2

## Activate the backend
The website uses the existing Planner Apps Script URL and secret. No new database tables, permanent ID system or triggers are added.

1. In your existing Planner Apps Script project, replace **only KPIService.gs** with `apps-script/KPIService.gs` from this repository. Keep Code.gs and all other modules.
2. Save, run **setupKpiService** once, and check that it finishes successfully. It preserves existing formulas, IDs, history and measurements. Previously created backups are reused.
3. Deploy **a new version of the existing deployment**. Keep the same deployment URL, API secret and execution/access configuration.
4. Refresh Planner → select a project/tour/exhibition → View KPI.

Keep the existing `KPI_ACCESS_JSON` root/admin configuration. This upgrade does not replace secrets or reset properties. The Apps Script editor's 50-property display limitation does not prevent these functions from using the Properties service.

## Roles and compatibility
- Viewer: authorized KPI summaries; no reporting or private history/evidence on a public link.
- Reporter: progress reports, evidence, history and corrections to their own reports.
- Editor: Reporter plus creation and permitted definition details. Only Admin changes existing target/baseline/unit/direction/aggregation/required-clip rules or archives/restores.
- Admin: full project KPI definition, archive/restore, reporting and access management.

Existing `read` grants map to Viewer; existing `edit` grants map to Reporter, preserving their previous progress-only rights. No existing grant gains broader permissions automatically. New grants use viewer/reporter/editor/admin and remain restricted to the selected project ID. Global grants remain owner-managed; removing a scoped grant cannot remove inherited access.

Public share links remain unchanged. Anonymous visitors get a field allowlist and never receive history, evidence, private remarks or source links. Authenticated reporters/editors/admins use their own verified identity, never the share creator's identity, for writes. Every API and Apps Script write checks permission and exact parent ID.

## Storage and calculations
Existing KPI Track and KPI Updates sheets remain authoritative. Categories are stored under LA_KPI_CATEGORIES_<project ID>, scoped grants under LA_KPI_ACCESS_<project ID>. New category/unit choices extend the corresponding sheet validation without discarding existing values.

Archive is a reversible Active=false definition change with an audit entry. Permanent deletion is deliberately not offered: measurements and reporting history stay intact.

Snapshots use the latest reporting date; Increment adds explicit amounts; Per Clip counts unique qualifying clips against the per-clip threshold and required count. Overall progress is an equal-weight average of reported active KPIs capped at 100% each; coverage is displayed and missing actuals are never invented as zero.

Related Studio content/tasks can be selected as stable deliverable IDs. This does not import or alter their measurements automatically. Increment duplicate IDs are rejected, and each save has a stable request ID. Interrupted saves retain the exact payload for retry; corrections append history rather than rewriting it.

## Validation
Run `node tests/kpi-service.mjs`, `node tests/kpi-integration.mjs`, `node tests/studio-project-sharing.mjs`, and `node tests/studio-exhibition-scope.mjs`.
Browser QA used isolated local fixtures to verify multiple-row creation, reporting/evidence, history, dynamic categories, archive, and a 390px mobile viewport without horizontal overflow. Apps Script calculations/roles/recovery are verified with an in-memory Sheets harness, not live production writes. Live write verification requires the v2 deployment above.
