# Session handoff

| | |
|---|---|
| Date | 28 December 2026 |
| Stage | 14 done locally; 15 is next |
| Branch | `feat/marketing-direction-foundation`, not pushed |
| Latest commit | The commit that adds this file. Before it: `7f48eb07`, `4dc07ff4`; base `7ac249cc` |
| Completed | Stages 01 to 12 and 14 in code, checked locally on invented data. Counts are in [REQUIREMENTS-MATRIX.md](REQUIREMENTS-MATRIX.md) |
| Failed tests | None in the last runs. See [TEST-RESULTS.md](TEST-RESULTS.md) |
| Migration | Not run on production |
| Deployment | Not deployed |

## Next action

Push the branch, open a pull request to `main`, and wait for its checks. The browser test needs Chrome, which the GitHub runner should have; this is its first run there.

## After that

1. Run `npm run check:cloudflare`, then release as in [DEPLOYMENT-LOG.md](DEPLOYMENT-LOG.md).
2. Export the earlier dashboards again and test a restore.
3. Show the Owner the dry run. Move 2026 and 2027 only after they approve.
4. Check both real plans on the live site, including presentation mode.
5. Do the Stage 16 review, then close the partly done items in [KNOWN-ISSUES.md](KNOWN-ISSUES.md).

## Needs the Owner

- Running the move on production.
- Giving anyone access.
- Creating the real 2028.

## To pick up the work

Read the master directive, then this file, the tracker and the matrix. Check the branch and what is deployed before trusting any status here. `node tests/marketing-workspace-ui.mjs <folder>` saves screenshots; `ONLY="files|approval"` runs only the checks whose names contain those words.
