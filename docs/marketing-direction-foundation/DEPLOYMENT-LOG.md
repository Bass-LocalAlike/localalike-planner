# Deployment log

| Date | What | Version | Result |
|---|---|---|---|
| 28 December 2026 | Annual plan workspace, PRs #714 and #716 | `f9a4171a-cbb7-4ccc-8050-4f4cb4ec85d0`; roll back to `b1cd485d-2125-45d3-8a65-d28b3f8a66fe` | Pages opened, private data refused when signed out |
| 28 December 2026 | 2026 and 2027 moved into the annual plan | Data only | Every row read back identical to the rehearsal; see [MIGRATION-PLAN.md](MIGRATION-PLAN.md) |

For each release add the pull request, commit, Worker version, the version to roll back to, and the live checks. Leave out business figures.

## Release

1. Pull request to `main`, with `npm run check` and `npm run check:cloudflare` passing.
2. Deploy to Cloudflare Workers as described in [CLOUDFLARE.md](../CLOUDFLARE.md). No new binding, secret or variable is needed: it uses `DB` and `BUCKET`.
3. Live checks before the move: the page and its other tabs open as before; the Owner sees **Annual plan**; another person does not.
4. The move, by [MIGRATION-PLAN.md](MIGRATION-PLAN.md), only after the Owner approves it.
