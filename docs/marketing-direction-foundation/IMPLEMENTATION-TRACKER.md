# Implementation tracker

| Date | Work | Commit | Check |
|---|---|---|---|
| 28 Dec 2026 | Records, API, access, approvals, rollover, tables, comparison, files and migration engine | `4dc07ff4` | `tests/marketing-workspace.cjs` |
| 28 Dec 2026 | First version of the studio interface | `7f48eb07` | None at the time |
| 28 Dec 2026 | Studio completed, connected to the page, browser tests, these documents | The commit that adds this file | `tests/marketing-workspace-ui.mjs` |

## Found and fixed during the browser tests

| Found | Fix |
|---|---|
| A bar chart could start its axis above zero and exaggerate differences | Bars and areas always start at zero |
| A formula on a split slide recalculated from only its own rows | Formulas and totals are worked out on the whole table before it is split |
| A decision matrix showed `NaN` when a score was not a number | It counts as missing and the option has no total |
| Cards for progress and performance could show a target as if it were the result | A result view reads the actual or forecast figure |
| Numbers on dark heat map cells were hard to read | Lighter colour range, dark text throughout |
| The section list shown while dragging was behind the office menu, so a drop there did nothing | It now sits above the menu |
| Focus mode stayed behind the office menu | The menu and top bar are hidden while it is on |
| Slides with tall pictures ran past the bottom edge | Picture height follows the slide |
| A person without access could open an empty year | The server answers 403 |
| The new files used chevron icons that are not the site's own | They use `components/ui/chevron` |

## Next

1. Open the pull request and wait for its checks.
2. Release, then check that only the Owner sees **Annual plan**.
3. Follow [MIGRATION-PLAN.md](MIGRATION-PLAN.md).
4. Do the independent review of Stage 16.
