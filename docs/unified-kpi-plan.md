# Unified KPI implementation and compatibility plan

Live inspection, 24 November 2026: Project remains the authoritative parent table for Projects, Join Tours, and exhibition-type projects (EXH identifiers are also accepted by the existing service). No separate Exhibition tab exists in the connected workbook. Preserve the optional legacy Exhibition adapter. Stable IDs remain unchanged.

KPI Track currently has 29 columns. Unit, target, baseline and old direct actual/progress/status columns have been removed. KPI Description is present. KPI Records has 21 columns: Metric Value is P, Baseline Q, Owner O; verification and stored progress columns have been removed. Mapping must use names, never positions. Three PRJ019 calculated formulas are #REF!. Existing CPOT settings and records have changed since the previous release; never restore older values without review.

Implementation: keep existing Studio and parent editor; embed KPI workspace there. Shared website calculation engine consumes parent-scoped records and structured KPI settings. API adapters return consistent calculated values to Overview, Records and trends. Keep history and source approval metadata outside removed columns; preserve existing audit rows. Scripts remain a transport/permissions/audit layer, tolerate optional legacy columns, and never recreate removed record progress fields.

Manual installation boundary: user installs the two full script replacements, updates the existing deployment, then runs previewUnifiedKpiPreparation. prepareUnifiedKpiSchema appends only missing structured settings columns after a backup; it does not populate historical targets/baselines. Missing configurations remain visibly invalid until reviewed. Existing formulas and protected cells are not overwritten. No automatic adoption of historical targets, record overrides or legacy direct actuals.

Regression boundary: leave Mark Posted and markPostedWithTasks branches unchanged, leave calendar month default/routes/filters untouched. KPI errors remain isolated from parent fields and tasks. Browser verification of backend writes must wait for user-installed compatible script; no invented live results.
