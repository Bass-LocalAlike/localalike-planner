# Integration status (verified only)

All six roles are handled by one session, with one release process. Live: `fcf0119d` (26 Dec 2026 04:52 Bangkok).

| Area | Contract | Implementation | Integration | Testing | Reconciliation | Release ready |
|---|---|---|---|---|---|---|
| CRM | Written (`CRM-INTEGRATION.md`) | Identity, duplicates, Customer 360 live (PR 577) | Reads requests and orders | `crm-d1.cjs` passed | Not tested | Released; Performance tab not built |
| Program Master | Written | Trip-type flag live (PR 578) | Sales and Ops boards | `sales-flows.mjs` passed | Not tested | Released; Performance tab not built |
| Booking & Ops | Written | Existing orders and requests; no holds, readiness or line items | — | Not tested | Not tested | Not built |
| Finance | Written; rules need business approval | Shared formulas only (`metrics.ts`) | — | Fixtures A/B/C passed | Not tested | Formulas ready; services not built |
| Customer Experience | Written | No tracking added | — | Homepage unchanged (HTML compared) | — | Not built |
| Marketing & Analytics | Written (dictionary, contract, audits) | Booking-page touch captured on requests and bookings (attribution PR); no collector, no cross-visit touches | Unit + journey tests pass | — | — | Capture built; reports not built |

Blocked on a signed-in Back Office session:
- Apply the trip types;
- check the CRM screens;
- read the Studio Join Tour projects;
- record "Update visible progress".
