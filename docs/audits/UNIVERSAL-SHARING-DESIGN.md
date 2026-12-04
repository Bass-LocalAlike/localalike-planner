# Universal sharing — audit findings and implementation boundary

Read alongside [the full inventory](UNIVERSAL-SHARING-INVENTORY.md), [field metadata](sharing-source-headers.json) and [declarative registry](../../lib/sharing/inventory.json). This audit does not implement a public API, Share button, grants, notifications or database changes. Existing sharing behavior is unchanged, including its limitations.

## Findings that affect implementation

- Existing project sharing has a narrowly projected read API and revocation/rotation. `lib/studio/project-scope.ts` explicitly selects project/content/task fields. It includes Owner / Assigned To and child task descriptions: sharing a project already shares those selected children. `app/api/studio/project-shares/route.ts` and `db/schema.ts` have no expiration column or per-access activity journal. The universal system must not treat that legacy grant as meeting the new standard. Inspect record-level project-scope authorization during migration; `mayShare` itself checks page permissions, not an explicit project-ID argument.
- Creator portals already enforce hashed-token lookup, expiry, revocation, confirmed collaboration, restricted submissions and verified-deliverable locking. See `lib/marketing/ugc-contract.mjs` (`reportingAccess_`, `creatorFacing_`, `submitCreatorReport`) and `app/api/ugc/report/route.ts`. Issue/revoke/submission events are not the same as a complete external-access journal. Existing creator tokens must not become universal grants.
- Project tokens also authorize selected KPI definitions, calculated values and KPI record projections through `/api/kpi?share=...`; they do not authorize KPI writes or raw update history. KPI authorization uses project-specific roles and project scope, not just marketing page permissions. This existing path shares the project-token expiry/logging limitations.
- A tracked URL/QR is a public redirect, not a permission to inspect a Planner record. `app/link-tracker/share-dialog.tsx` must not be reused as a security implementation.
- Supabase is not the only persisted store. Business source records and native work are in Supabase; supplementary records, access, creative state and sharing metadata also have D1 declarations; private objects use Blob/compatibility storage. A universal registry must resolve across these without changing IDs or synchronizing raw data into a public table.
- Generic company records return full notes/history to authorized internal users. Their `fields` and histories have no external projection today. Module edit permission is not permission to grant external access. Employee, leave, budgets/claims, internal chats, personal follow-ups, audit/ownership/AI execution records stay internal by default.
- Marketing projects, exhibitions and join tours share the Project source but distinct category/page permissions. Marketing projects remain distinct from operations project views over TOUR OPERATIONS. My Tasks and team tasks are filtered views, not copies or independent grants.
- No reliable business ID exists for every settings/aggregate row. Never invent a share identity from row number, title or a non-unique human name. Stable-ID validation and exactly-one-match lookup are prerequisites.

## Shared integration points

| Existing component | Reuse plan | Boundary |
|---|---|---|
| `app/studio/record-editor.tsx` / `record-actions.tsx` | One Share entry for saved marketing records | Resolve category and canonical source ID; never serialize the editor state |
| `app/work/record-dialog.tsx` / `task-panel.tsx` | Same action for My Tasks, team tasks, department hubs | Resolve original source; task visibility does not grant parent/source visibility |
| `app/sales-master/record-form.tsx`, `customer-panel.tsx`, `itinerary-board.tsx` | Same dialog with source-specific adapter | Approved selected itinerary version, client-specific projection; exclude financial/internal fields |
| `app/company/company-workspace.tsx` | Same dialog from saved record detail | Module-specific field schemas, no blanket sharing of `fields` or history |
| `app/ugc/collaboration-detail.tsx`, `creator-editor.tsx`, `deliverable-editor.tsx` | Same action with UGC capabilities | Preserve existing creator portal scope; no finance/eligibility leakage |
| `app/ideas/idea-panel.tsx`, `board-editor.tsx`, `free-board.tsx` | Chosen card/board projection | Never publish arbitrary scene JSON |
| `app/studio/kpi-panel.tsx`, `kpi-record-form.tsx` | Selected stakeholder metrics | No private source details or staff performance |
| `app/studio/project-share-dialog.tsx`, `app/shared/[token]/shared-project.tsx` | Migrate to shared grant dialog and read renderer | Preserve old routes while explicitly migrating/revoking old grants |
| `app/workforce/chat-task-detail.tsx`, `ownership-panel.tsx`, `followup-panel.tsx` | No external Share action | Entire histories/AI conversations/personal schedules stay internal |

New shared pieces should be one Share dialog, one server grant service, one external route renderer, one projection service and adapter registration per canonical type. Record renderers may differ; security must not be copied into each page.

## Required capability model (proposed, not active)

Every shareable classification remains denied until its adapter and controls are implemented and verified. `lib/sharing/registry.mjs` deliberately denies all universal authorization calls, including known types.

1. A grant identifies canonical system/dataset/type/record ID, selected version/revision, recipient identity, issuer, explicit capabilities and selected field names. Authorize issuance separately from source view/edit permission. Named verified recipients for private review/submission; bearer links only for expressly authorized low-sensitivity view projections. No external user becomes an internal member or department head implicitly.
2. Require finite expiration, explicit revocation, token rotation and immediate server checks on every read/write/file request. Store a token digest, not the reusable secret in logs. Recheck issuer's current source access and record eligibility. Deny missing/duplicate IDs, unsupported types, missing schemas, deleted parents, unapproved fields and expired/revoked grants.
3. Use per-type field allowlists. Registry proposed fields are a review baseline, not safe automatic output: free text still requires issuer review, preview and sensitivity checks. Never use a blacklist, `SELECT *`, raw `cell_values`, source schema option lists, raw notes/history or client-side hiding. New fields default invisible.
4. Separate view, comment, request-changes and submit-deliverable. External review decisions bind to a specific version and become input to the existing authorized internal reviewer. No grant to approve spending, publish, change ownership/department, accept intake or overwrite arbitrary fields. External assignment is an invitation/delivery role, not internal owner substitution.
5. Relationships do not inherit access. Select child records explicitly and verify each projection; preserve original internal assigner/department/source links, but expose only an approved display attribution. Avoid existence leaks through parent labels, relationship counts, errors and internal URLs.
6. Files require explicit parent grant + selected file/version + licensed-use permission. Serve through grant-aware endpoints with MIME/download policy, no caching, and expiry capped by grant expiry. Do not forward private source folders or archive URLs. Revocation blocks subsequent downloads; downloaded copies cannot be recalled.
7. Append-only events for grant creation/change, invitation verification, successful/denied view/download, comment/submission, expiry and revocation. Record grant/ref/version/action/time/actor outcome, not tokens or raw private payloads. Define retention and recipient privacy before launch. Rate limits and idempotency prevent repeated submissions; optimistic revision checks preserve concurrent edits.
8. Preserve existing source APIs, relationships, revisions, journals, reminder flows and synchronization. External input writes through existing validated business commands where applicable; separate external thread/proposal storage prevents private discussion leakage. No source migration is required by this audit.

## Required implementation tests

Cross-recipient/type/record/department isolation; unknown/new fields denied; expiry/revoke/rotation including attachments; removed issuer permission; parent/child and UGC scope confusion; duplicated/missing IDs; stale versions and repeat submissions; wrong attachment/version; approval and finance escalation denial; token leakage and cache headers; activity journal completeness; internal and external thread isolation; existing Studio/My Tasks/assignment/reminder/publishing/creator/finance regression checks.

## Verification limits and next gate

The inventory records repository-declared D1 storage and live Supabase metadata; it does not claim a live D1 deployment catalog comparison, a penetration test, or browser verification of every route. Metadata-only discovery avoids exporting live customer/staff records. Before release, compare deployed D1 schema, verify production routing and test real grant isolation in an isolated fixture environment. No new external access should launch until those checks and field/capability review are complete.
