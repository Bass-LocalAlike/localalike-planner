# Deployment log

| Date | What | Version | Result |
|---|---|---|---|
| – | Nothing deployed | – | – |

For each release add the pull request, commit, Worker version, the version to roll back to, and the live checks. Leave out business figures.

## Release

1. Pull request to `main`, with `npm run check` and `npm run check:cloudflare` passing.
2. Deploy to Cloudflare Workers as described in [CLOUDFLARE.md](../CLOUDFLARE.md). No new binding, secret or variable is needed: it uses `DB` and `BUCKET`.
3. Live checks before the move: the page and its other tabs open as before; the Owner sees **Annual plan**; another person does not.
4. The move, by [MIGRATION-PLAN.md](MIGRATION-PLAN.md), only after the Owner approves it.
