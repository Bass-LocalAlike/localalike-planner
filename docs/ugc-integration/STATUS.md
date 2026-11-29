# Signing verification follow-up — 30 November 2026

Owner has now saved the UGC signing property, and its minimum length passes. The signed live readiness probe still fails. The website now returns fixed, credential-free readiness explanations identifying the failing stage instead of collapsing every failure into the same missing-backend message. No capability gate is loosened, no credentials are changed, and no production content/tasks are created by this check. Historical missing-property notes below describe the earlier state.

# Current update — 30 November 2026

The reviewed confirmed-collaboration generation slice is implemented. See [GENERATION.md](GENERATION.md) for behavior, recovery and release limits. Earlier sections below are historical implementation-stage notes, not the current activation state.

The existing Planner deployment was updated from version 35 to 36; the existing UGC deployment from version 3 to 4. Current editor source was reviewed before updating; unrelated source and original deployment URLs were retained. Planner's read-only installation check confirmed relationship headers, coordinator, writer guard and signing setting. The UGC Script Properties list does **not** contain `UGC_RELATIONSHIP_SECRET`. Consequently the live signed probe remains false, and generation and reciprocal linking remain locked. The owner must privately configure the same existing Planner signing value in UGC. Do not regenerate or expose either API credential. This is a credential-entry handoff, not permission to loosen the capability gate.

No production collaboration, content, task, reporting link or project association was changed for acceptance testing. The existing confirmed collaboration also has no associated project; select its real permitted project before generating. No project was invented for it.

---

# UGC integration — staged implementation status

## Audit

Read-only audit verified Marketing Planner T=`Creator IDs`, U=`UGC Deliverable ID`, UGC Collaborations AS=`Project ID`, and Deliverables AD=`Content ID`. Exact string comparisons passed, including whitespace/invisible-character concerns. Both spreadsheets remain separate. No live rows, schemas, reporting links, permissions or Apps Script deployments were edited during implementation.

Inspected existing UGC API 4.0 source at `/Users/princebass/Documents/Codex/2026-10-27/ugc-backend/Code.gs`, MarketingOperationsV3 Studio handlers, Planner/Tracker/Project mappings, UGC internal D1 links, creator/reporting portal, sponsorship/finance approval paths, KPI record binding rules and the account-scoped save queue.

## Implemented website functionality

- Exact-ID relationship index, duplicate/unavailable-reference warnings and canonical comma-space Creator IDs.
- Creator Content section with linked/published/upcoming/outstanding counts, project names, existing-content selector filters, direct create/open/link/unlink actions using the shared RecordEditor and existing `/api/studio` outbox.
- Studio creator search/multiple selection/profile opening; creator filters and subtle calendar/timeline indicators. No Content Source field or independent calendar.
- Shared project/exhibition/join-tour Creators section, deduplicated from content/collaborations, with existing content/profile/collaboration opening and creator-prefilled content creation.
- Collaboration Associated Project selector, capability-gated pending manual backend deployment. Existing legacy D1 references are preserved and shown read-only, not treated as canonical spreadsheet relationships.
- Deliverable linked-content read/open view with reciprocal-link warnings and quantity guard messages. No automatic splitting.
- Verified-source summaries exclude missing/unreviewed/conflicting deliverables and distinguish missing values from zero. No automatic KPI contribution is created.
- Mark Posted preserves explicitly staged `Collect performance report`, `Verify performance and usage rights`, `Performance collection`, `Performance verification`, or `Rights review` tasks for creator-linked content. Production readiness excludes those tasks. Existing non-UGC behavior stays unchanged. No creator tasks are generated automatically.
- Server guards intersect Studio edit, UGC module edit and UGC backend Marketing rights. Every selected creator is read/validated by permanent ID. Unlinking creators required by deliverables is blocked; raw deliverable-link mutations through Studio are rejected. Public share allowlist remains unchanged; creator identities and internal relationships are not added to public views.
- Account-level indexes refresh after confirmed Planner/Project/UGC saves. Unsaved parent content remains while viewing a creator. A creator profile opened from an existing content editor returns to that same editor rather than nesting another editor for the same record.

## Manual backend package

`manual-backend/INSTALL.md` gives the exact target and steps, including approval before live modification, original-source comparison, full replacement or targeted complete functions, read-only preview, scopes, existing-deployment update and rollback. This package adds guarded UGC-side relationship primitives and project linking. It is NOT an operational two-sheet transaction coordinator. No package file has been deployed automatically.

## Pending — not operational, not claimed complete

1. Reciprocal deliverable create/link/unlink coordinator, persisted multi-step recovery and conflict-resolution UI. Current direct creator links write one authoritative Planner field only; they do not require a cross-sheet transaction.
2. Collaboration-confirmation generation preview and idempotent missing-content generation. Existing creator/reporting confirmation remains unchanged.
3. Controlled splitting of historical quantity>1 deliverables. No historical submission is split or migrated.
4. Explicit creator-workflow task generation with duplicate prevention and native stage compatibility.
5. Verification-driven publication synchronization, cancellation impact review and task updates.
6. Eligible external-creator KPI mapping, explicit approval handoff, cumulative metric upserts and duplicate prevention through existing KPI services. Official Meta account KPIs remain isolated.
7. Project action coverage beyond the implemented existing-profile/content/collaboration views (including contextual new-collaboration defaults and direct existing-collaboration linking).
8. Native UGC API/write verification after the manual package is approved/installed. No production creator/content relationship was modified merely to test.

These features remain disabled or absent until their coordinator is implemented and verified. Installing the supplied backend primitive alone does not activate them. This is a safe first stage, not the completed integration brief.

## Validation

Passed local browser checks: searchable multiple creators, profile Content section, parent edit retention, queued save/read-back and mobile width. Used intercepted local fixtures only. Existing reporting token expiry/revocation, sponsorship approval, financial redaction, verified locks and permanent-ID/once_ behavior passed the original UGC backend mock harness against the proposed replacement. Added mock project-reference checks.

Passed automated suites: `ugc-integration`, `ugc-content-validation`, `ugc-security`, `ugc-drafts`, `studio-post-content` (including creator post-publication tasks), `studio-project-scope`, and `kpi-meta-refresh`. Existing unrelated repository TypeScript errors remain; modified integration files pass the targeted TypeScript check. Production build must pass before publishing.

## Reused infrastructure and modified areas

Existing UGC API/client/editor/reporting components; existing `/api/ugc/links` read gateway; existing `/api/studio` validator and queue; shared RecordEditor, ContentWorkspace, project tabs, filters and calendar card; existing project scope resolver; existing KPI/Meta services left intact. Core relationship helpers are under `lib/ugc/`; task phase helper is under `lib/studio/`. No new endpoint, creator database, spreadsheet column, global theme or permission grant was added.

## Rollback

Restore website version 175 (commit `dc456e22d47a48dbd89431b34d1745770eb3be6d`) using the existing publication. This removes integration UI while retaining any intentionally saved Creator IDs. Do not clear these fields as part of rollback. If the manual script is later installed, follow its separate rollback instructions. No automatic deletion or reverse migration is performed.

## Reciprocal-link website follow-up

Added the authenticated /api/ugc/relationships handler, existing-content link/unlink controls in deliverables and retained background-save recovery. The server intersects module/backend permissions and project access, obtains an actor-bound ticket and forwards it only to the Marketing writer. A signed nonexistent-ID probe stops at content lookup before receipt creation or data writes; linking is offered only after that deployment/signing check passes. Automatic content generation and KPI/publication synchronization remain disabled.

Local browser selection/confirmation/queued completion passed with fully intercepted fixtures. Coordinator, server authorization, signing probe and queue recovery mock suites passed. An authenticated live-browser check was unavailable (Sign in required); no live relationship was created as a test. The signed readiness check runs under the user's authenticated website session. This is deployment/signing validation, not a claim that native concurrent cross-sheet acceptance tests passed. Manual spreadsheet edits bypass script locks.
