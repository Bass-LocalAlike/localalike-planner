# Department site structure

Approved scope: prepare navigation and page layouts first. Leave unfinished features clearly Updating. Do not activate cross-department assignment routing, acceptance, AI intake or new coordinators in this release.

## Shared navigation

- My Work: My Tasks uses the shared personal calendar/list over authorised assigned records; My Approvals retains its existing flow and My Requests is Updating.
- Assign Work: six department choices and an on-page brief preparation preview with required human acceptance. No submit/save action yet.
- Inbox: entry to the existing permission-filtered notification panel. Cross-department intake notifications are not implemented.
- AI Office: existing workforce page and existing agents. All existing agents remain in Marketing; other department coordinators are setup pending.
- Company Settings: existing access/roles and connections.

## Department homes

| Department | Prepared hub | Existing working tools retained |
| --- | --- | --- |
| C-Levels | /executive-work | Executive dashboard and existing approvals |
| Marketing | /marketing-work | Overview, Studio, tasks, projects, exhibitions, join tours, ideas, assets, performance, creators/UGC, links and communications |
| Central Team | /central-work | Team management, employee directory, leave, policies, documents, budgets, expenses and invoices |
| Sales | /sales-work | Sales performance, pipeline and leads |
| Operations | /operations-work | Existing itinerary, operations itinerary, tour operations, bookings/departures, suppliers/communities and incidents |
| Project Teams | /project-work | Project portfolio/performance, reports and marketing tracks |

New central/operations overviews, executive decisions, customer/contact, quotation, booking and tour-calendar pages are Updating. Their existing related tools remain available; do not duplicate or replace their records to fill a new page.

Prepared hub stages: Incoming, Needs clarification, Awaiting acceptance, Active, Delivered & history. These are structure labels, not live queues or fabricated counts. The preparatory pages issue no business writes and do not alter permission maps. Existing access keys are reused; moving a page into another department does not grant access to it.

The old /assign-marketing route redirects to /assign-work. Explicit Studio create links (/studio?create=1) retain their existing creation behaviour. Other existing URLs, IDs, records, receipts and favourites remain associated with their original page keys.

## Next phase: assignment intake

Implement separately after structure review:

1. Authenticated submitting person, represented identity (personal or authorised department/delegation), receiving department and coordinator.
2. Original source type/ID, immutable submitted brief and attachments. A request can originate without an existing business record; do not invent one.
3. AI prepared brief, known facts, essential missing questions, requested deadline, proposed deliverables and dependencies. No guessed commitments.
4. Send and receipt notification, clarification, routing and receiving-lead acceptance. Requested versus agreed dates must stay separate.
5. Create/link execution records only at the agreed acceptance boundary. Deduplicate and keep existing execution records linked.
6. Permanent request lineage on content, tasks, itineraries, bookings and handovers. Requester and represented party remain separate from current assignee.
7. Sent by me and Incoming to my department views with server-side visibility, memberships/delegation checks, stable request IDs and audit events.

No payment, scheduler, role activation, financial authority or final approval changes are included in the structure release.

## Shared work foundation

My Tasks and all six work hubs now use one read-only calendar/list surface over existing authorised sources. Hub stages remain future intake design, not live request queues. Existing Studio and specialist editors remain available via source links. Source/domain/ownership and migration mapping: docs/SHARED-WORKSPACE-RECORD-MAP.md.

## Confirmed acceptance policy

Every department request requires a configured human receiving lead to accept initially. Coordinators prepare and clarify; they cannot accept or confirm commitments. The human confirms owner, scope and agreed deadline before an execution adapter may create/link work. This is work-intake acceptance only. Tested policy, preview scope and activation gates: docs/ASSIGNMENT-ACCEPTANCE.md. Head acceptance scope can be configured per person in Roles & Access; no default grants are applied. Request submission remains in preparation.

## Request storage phase — 4 December 2026

The current runtime now supports private personal drafts, submission to an explicitly configured active head, and sender/head inbox views. See [Saved requests](SAVED-REQUESTS.md) for the current authority, recovery and release boundaries. Earlier non-submitting descriptions are historical. Human acceptance and execution creation are still not exposed; no real grants were created.
