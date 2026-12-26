# Integration status (verified only)

All six roles are handled by one session, with one release process. Live: `5228c30e` (26 Dec 2026 13:14 Bangkok, PR 582).

| Area | Contract | Implementation | Integration | Testing | Reconciliation | Release ready |
|---|---|---|---|---|---|---|
| CRM | Written (`CRM-INTEGRATION.md`) | Identity, duplicates, Customer 360 (PR 577); Performance tab, review payments no longer counted as paid (PR 582) | Reads requests and orders | `crm-d1.cjs` passed | Spend equals paid, uncancelled orders (tested) | Released; retention, returning customers and lifetime value Not measured until a qualifying purchase and Finance revenue are agreed (metric dictionary) |
| Program Master | Written | Trip-type flag (PR 578); program report by key, date and flow (PR 582) | Sales journey and targets | `sales-flows.mjs`, `three-flow-journey.cjs` passed | Report equals the three flows (tested) | Released; departure costs and break-even not built |
| Booking & Ops | Written | Existing orders and requests; report panel on Operations (PR 582); no holds, readiness or line items | Operations trips | `three-flow-journey.cjs` passed | Bookings and travellers match Operations (tested) | Panel released; holds and line items not built |
| Finance | Written; rules need business approval | Shared formulas (`metrics.ts`); verified payments in the panel with Finance access only (PR 582) | Finance payments | Fixtures A/B/C passed | Panel total equals Finance received (tested) | Revenue recognition, refunds and cost lines not built (need rules) |
| Customer Experience | Written | Opt-in visit statistics on trip pages only (PR 582); homepage unchanged | Trip pages | HTML compared at 0% | — | Released |
| Marketing & Analytics | Written (dictionary, contract, audits) | Booking-page touch on requests and bookings (PR 581); campaign filter in the panel (PR 582) | All four panels | `attribution.mjs`, `site-journey.cjs` passed | — | Released; cross-visit touches need a Cookie Policy change |

Blocked on a signed-in Back Office session:
- Apply the trip types (until then most bookings show "Type unconfirmed");
- check the CRM screens and the new Performance panels signed in;
- read the Studio Join Tour projects;
- record "Update visible progress".