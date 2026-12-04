# Shared work foundation and migration record map

This release adds read-only views over existing authorised records. It does not migrate records, merge domains, create assignment intake, or change write authority. My Tasks and the six department hubs use one shared calendar/list component. Studio and the specialist editors keep their original routes, IDs, workflows and saves. Unfinished intake stays marked as being prepared.

## Source contracts verified against the application

| Domain / record | Authoritative source and current path | Identity / relationships | Assignment and calendar fields | Existing permission boundary |
| --- | --- | --- | --- | --- |
| Marketing content | Studio Planner, Google Sheets; existing Studio API | Planner ID; linked Tracker tasks | Owner / Assigned To, Assigned Email when supplied; Publish Date | marketing.content_studio |
| Marketing task | Studio Tracker, Google Sheets; workforce journal overlay in existing D1 | Tracker ID; Related Record Type and Content Reference / Planner Row; Sequence/dependencies remain in Studio | Assigned Email takes priority over Assigned To; Deadline | marketing.tasks |
| Marketing project / exhibition / join tour | Studio Project, Google Sheets | Permanent Project ID and Project Type; content/task links retained | Owner; Start/End Date or Departure Date | marketing.projects, marketing.exhibitions, marketing.join_tour and selected-project restrictions |
| Sales booking / inquiry | Existing Sales master route; current Supabase runtime | SALES PIPELINE ID; customer/contact/itinerary/operation IDs | Sales Owner; Trip Start/End | sales.pipeline plus existing Sales server rules |
| Itinerary production | Existing Sales master route; current Supabase runtime | ITINERARY BOARD ID; Booking ID; version and review events retained | Draft Owner; Draft Due (production deadline, not travel date) | project.operation plus existing row-owner checks |
| Tour operation | Existing Sales master route; current Supabase runtime | TOUR OPERATIONS ID; Booking ID and Itinerary ID | OP Owner; Trip Start/End | project.operation or project.performance according to the existing source workspace, plus row-owner checks |
| Operations follow-up | Existing Sales master route; current Supabase runtime | TASKS & FOLLOWUPS ID; Booking ID and Operation ID | Owner; Due Date | Same source-workspace rules as operations |
| Company support / operational records | Existing company store, D1 | Company record ID and module; history/revision retained | Explicit owner / employee; date, start/end or review date | Each existing company module permission |
| Assignment request | Not implemented | Must retain submitting person, represented party/delegation, receiving department, coordinator and immutable source lineage | Requested/agreed dates distinct | Membership/delegation and acceptance design still required |

These are separate business contracts. A marketing project is never renamed or converted into a tour operation or company project. The Project Teams hub currently surfaces its existing project-operations source; it does not imply a new project-management record schema exists.

## Shared view contract

Each work item contains a namespaced key, domain kind/label, department context, original status, owner, start/end dates, source system/table/permanent ID/link, and an existing parent reference when available. The view holds no duplicate saved business record. Source links open the existing workspace; marketing links target a record, while sales/operations links retain the original Booking ID context. The details preview is read-only.

Personal work uses the authenticated server-side email, never a client-provided account filter. Explicit Assigned Email overrides display names. A legacy name match is accepted only through a unique saved team-directory mapping. Missing/ambiguous ownership is excluded; a creator or supplier contact is not treated as an assignee. If the directory fails, email-based matches still work. No new membership or delegation is inferred from a page permission.

The department view first checks its existing page permission, then checks each source permission independently. Authorised source routes continue applying their own row/category/selected-project rules. Denied sources are never read. Partial source failure is visible; unavailable data is not reported as an empty successful source. No-cache responses, account-keyed component remounting and abandoned-request cancellation prevent old personal views from persisting after a scope/account change. The UI fetches once on entry or explicit refresh; no new polling or schedule.

Calendar and list share filters, details and source links. Calendar geometry reuses the existing Studio date/lane calculation. List includes undated work and spans. Terminal statuses are conservative; a finalized itinerary is not automatically treated as a completed tour. Original type-specific statuses remain visible.

## Migration gates, next

1. Snapshot and reconcile all remaining Sheet tables and formulas, not just these view fields. Record exact counts, permanent IDs, formula dependencies, attachments and access relationships in private audit artefacts, outside Git.
2. Select one bounded record type (candidate: Tracker tasks) and specify database schema, idempotent import/write receipts, expected-version conflicts, rollback/export and exact formula-equivalence tests. Do not turn on dual writers.
3. Rehearse import in isolated staging; reconcile every record and link, then test source editors and downstream workflows against the proposed authoritative source.
4. Enable a real cutover only after reconciliation. Keep archives and the existing workforce journal overlay. Follow docs/FREE-PLAN-CAPACITY.md budgets and provider usage checks.
5. Build coordinator intake after identity/delegation and acceptance boundaries are explicit. Never invent requester lineage for legacy records whose provenance is absent.

No Sheet formula, financial calculation, approval rule, publishing action, paid plan, permission grant or database schema changes are included in this foundation.

Tracker preparation now has an offline lossless native archive/staging rehearsal and captured downstream calculation comparison. It is not a live-source switch. See docs/TRACKER-MIGRATION.md for quarantined rows, unresolved relationships and the remaining cutover gates.
