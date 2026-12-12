# Unified Project Management upgrade — review package

Status: **migration plan approved; first portfolio/setup increment implemented and tested locally; not deployed**.

Read in order:

1. [Gap analysis](GAP-ANALYSIS.md) — current production/data architecture, reuse decisions and missing capabilities.
2. [Field mapping](FIELD-MAPPING.md) — workbook fields, existing equivalents, additions and migration rules.
3. [Migration plan](MIGRATION-PLAN.md) — classification, permissions, financial ownership, backup/rehearsal, incremental release and rollback.
4. [Validation and handoff](VALIDATION.md) — checks, coverage limits and remaining work.
5. [Sanitized audit evidence](audit-evidence.json) — observations without private financial rows.

The shared project popup now integrates the category/setup service and the portfolio reuses RecordEditor and ProjectTeam. The financial calculator remains staged and is not connected to financial writers. The migration preview is read-only and deliberately has no apply function. It preserves exact project IDs, revisions and original content references while marking ambiguous/unresolved links for review.

Do not treat this package as a complete backup, approved financial import, deployed project dashboard or evidence of end-to-end acceptance of the proposed new system.
