# Record-owned KPI goals — 24 November 2026

## Owner installation

Replace the complete existing KPIService.gs and KPIRecordsService.gs files with the supplied 4.1.0 files. Do not add duplicate function copies. Preserve Code.gs, other extensions, properties, permissions, existing deployment URL and Google Sheets advanced service.

Update the existing Apps Script deployment to the new version. No preparation or migration run is needed for the current sheet. Target Value and Baseline Value in KPI Track are intentionally absent. Do not recreate them. The revised preparation helper only checks/adds Metric Unit and KPI Description if explicitly run; it never adds KPI-level target/baseline columns.

KPI Records retains Record Target and Baseline. Metric Unit, direction and aggregation method remain KPI metadata. New actuals, goal settings and starting values live on records. Historical data and formulas are unchanged.

## Calculation contract

- Latest total: select the latest dated approved record, taking its actual, target and baseline together. Never sum repeated follower snapshots.
- Sum: sum unique non-cancelled planned records’ targets and baselines, including planned records with targets. Sum reported dated actuals separately. A missing target blocks percentage calculation rather than treating the blank as zero.
- Count: each unique planned activity is one goal; each completed activity is one actual. The target is the record count, with starting count zero.
- Per-record threshold: each unique planned clip defines one goal and its own Record Target. Overview shows qualifying clips / planned clip count and combined target views separately. Required Clips is preserved as legacy metadata but does not override the record-derived denominator. Existing planned capacity must be represented by records; no clips are invented.
- Average: average targets/baselines across the same unique planned record set; average dated reported actuals.

Blank actual is not reported; actual zero is measured zero. Blank record baseline means a zero starting point. Decrease permits a zero target when the baseline is greater. Editor-created planned goals may be approved without inventing actuals. Reporter results remain pending. Changing only a goal/baseline retains source approval; source, metric or KPI changes require review.

## Verification and limits

Automated checks cover removed goal columns, metadata-only KPI creation, record goals, sums, planned goals, latest selection, baseline growth/decrease, zero/blank, clipping, cancellation, deduplication, role boundaries, safe retries and Meta approval retention. Browser checks use isolated local data and show immediate 50% recalculation after editing record actual/target and a 390px form without horizontal overflow.

The complete production save flow with the replacement scripts cannot be verified until the owner installs/deploys them. No production result/goal, approval or historical date was changed for these tests. Existing blank Metric Unit values need explicit configuration by the owner. Legacy #REF! formulas, full historical reconstruction and booking/refund ingestion remain separate work; no broad migration was run.

Planning goals are independent of result verification: all active, unique planned records define count/clip goals; only approved results contribute actuals. The latest-value method selects the latest approved dated actual, with a planned goal fallback when no actual has been reported. Unverified results must not shrink a goal denominator.
