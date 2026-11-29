# Reviewed collaboration generation

The confirmed collaboration Deliverables tab now offers **Preview content & tasks**. Select an existing team member, review the exact content, dates, dropdown mappings and task owner, then explicitly generate the preview. Confirmation opens this review; it does not silently create Planner work.

For each supported confirmed deliverable the plan creates missing Planner content, completes its reciprocal UGC relationship through the signed coordinator, and creates missing performance collection and performance/usage-rights verification tasks. Existing reciprocal content and equivalent tasks are kept. Unsupported dropdown values are visibly left blank. Formula-controlled project references and permanent IDs remain native. This slice does not publish content, verify metrics, approve collaborations, grant rights, send messages or create KPI contributions.

## Preconditions

UGC, content and task edit access; backend Marketing rights; visible creator and associated project; unique IDs and unambiguous project name; existing task owner; both signed relationship backends verified. Approved confirmation is required. Current limit: 1–20 deliverables, each quantity 1. Historical aggregate quantities require separate reviewed splitting. Cancelled/rejected deliverables are skipped; verified reporting tasks are not recreated.

The UI and server preserve the signed-backend gate. Installing code without the shared signing setting does not activate generation. On 30 November the existing backend releases are Planner 36 / UGC 4, but UGC is missing `UGC_RELATIONSHIP_SECRET`. Owner credential entry must match the existing Planner value privately. Keep both existing URLs and API credentials.

## Recovery

An encrypted D1 journal owns one generation per collaboration. Preview tokens bind actor, source-plan hash and expiry. Each bounded request persists its current step before a Sheets side effect. A six-minute lease excludes overlapping execution; the original staff actor resumes the saved request. Closing the dialog stops subsequent requests, while the current step may finish.

Content and task creates write a deterministic marker first. A lost response is reconciled against the source marker and permanent ID. An uncertain create with no confirmed row is stopped for manual inspection, never blindly repeated. Relationship retries retain the exact child request ID and use the existing durable coordinator. Third-party edits, duplicate markers, conflicting project/parent references and changed confirmed deliverables stop recovery. Do not delete journals or request receipts, reset IDs, or create a replacement request to bypass uncertainty. No automatic rollback deletes partially completed business records.

The D1 `ugc_generation_jobs` table is added lazily in the existing database; its standalone schema is `cloudflare/ugc-generation-schema.sql`. It uses the existing encryption key and bridge. No new service, scope, environment value or scheduler is required for this journal.

## Validation

`npm run check` includes the real SQLite journal, encrypted actor/source preview, overlap denial, lost-create-ack recovery, no repeated creates, existing reciprocal/project guards, native fields, cancellation/quantity checks, authenticated same-origin API and post-publication task preservation. Local browser fixtures exercise preview, explicit generation, four bounded steps, persisted completion and hidden duplicate generation action. Production read-only checks verify capability gating; no live business records are generated merely as tests. Full native generation remains unverified until signing configuration is completed and a purposeful collaboration/project is selected.

## Remaining roadmap

Publication/result synchronization, cancellation impact review, controlled historical splitting, verified external-creator KPI approval and wider project shortcuts are separate work. This release does not claim those stages complete.
