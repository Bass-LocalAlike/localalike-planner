# Shared Performance system: integration contract

One database (D1 `localalike-planner-db`), one customer identity (CRM), one booking record (`website_orders`), one money source (Finance), one Performance framework, one release process.

Phase 1 (foundation) is this folder. No Performance screen has been built yet.

| Document | Coordinating editor | Content |
|---|---|---|
| [../ownership.md](../ownership.md) | Release coordinator | Who owns which tables, routes and screens |
| [metric-dictionary.md](metric-dictionary.md) | Marketing analytics, with each metric's owner | Every metric: definition, source, grain, date basis |
| [shared-data-contract.md](shared-data-contract.md) | Marketing analytics | Existing tables and identifiers each metric reads |
| [../program-analytics.md](../program-analytics.md) | Marketing analytics | Event and attribution audit and plan |
| [../marketing-attribution.md](../marketing-attribution.md) | Marketing | Attribution models |
| [../../CRM-INTEGRATION.md](../../CRM-INTEGRATION.md) | CRM | Customer identity and matching |
| [../finance.md](../finance.md) | Finance | Money rules, and what still needs business approval |
| [migration-register.md](migration-register.md) | Release coordinator | Tables created on first use, by release |
| [reconciliation-tests.md](reconciliation-tests.md) | Finance, with Booking & Ops | Fixtures A/B/C and the cross-department checks |
| [integration-status.md](integration-status.md) | Release coordinator | Verified status per area |
| [../release-status.md](../release-status.md) | Release coordinator | Live versions, rollback values, verification matrix |

Shared calculations: `lib/performance/metrics.ts`. These are pure functions in satang, where `null` means unavailable, never zero. They are tested by `tests/performance-fixtures.mjs`, which runs in `npm run check`. Every screen must use them instead of computing its own margin, occupancy or break-even.
