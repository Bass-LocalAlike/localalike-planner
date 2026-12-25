# Ownership and coordination

All six assignments are run by one Claude Code session. Shared notes are kept outside the repository, in that session's notes folder.

| Assignment | Owns (modules) | Branch / PR |
|---|---|---|
| CRM | `lib/crm/*`, `app/crm/*`, `app/api/crm/*`, page key `sales.crm` | PR 577, merged `b92ee5d` |
| Program Master | `lib/projects/trip-*`, `lib/website/programs.ts`, `lib/website/model.ts` pricing | `feat/program-master` |
| Booking & Ops | `lib/website/orders.ts`, `checkout.ts`, `journey-model.ts`, `delivery-model.ts`, `app/operations/*` | `feat/program-master` (classification flag only) |
| Finance | `lib/projects/finance-model.ts`, `app/finance/*` | none yet |
| Customer Experience | website pages under `app/site/*`, `lib/website/render.ts` | none yet, homepage frozen |
| Marketing | Studio, `app/marketing/*`, Links & QR | none yet |

**Release coordinator:** this session. There is only one production release process: Workers Builds candidate → stage at 0% → compare → promote with a rollback message.

**Migrations:** tables are created on first use (`CREATE TABLE IF NOT EXISTS`), so there is no migration folder. The `crm_*` tables are new in PR 577. Nothing else adds tables in this release.
