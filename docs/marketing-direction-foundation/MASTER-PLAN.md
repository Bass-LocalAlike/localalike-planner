# Marketing Direction foundation: master plan

Marketing Direction becomes the place where Local Alike writes, compares, approves and presents its annual direction. The page itself is the presentation: no embedded slides, no screenshots of slides, no PDF viewer.

## Stages

| Stage | Result | State |
|---|---|---|
| 00 Discovery and backup | Existing system read, private inventory and backup made | Done, except a test restore |
| 01 Data model | Separate, versioned records with access and conflict checks | Verified locally |
| 02 Design system | 13 standard sections, shared styles, light and dark | Verified locally |
| 03 Workspace | Sections, canvas and settings side by side; drawer and sheet on a phone | Verified locally |
| 04 Visual editing | Edit, drag, resize, undo, draft recovery, conflicts | Verified locally |
| 05 Components | 96 types from one registry | Verified locally |
| 06 Tables | Formulas, paste, CSV, charts from a table | Verified locally, some controls untested in a browser |
| 07 Media | One library, originals kept | Verified locally, some controls untested in a browser |
| 08 Comparison | Same measure, same period, any years | Verified locally; no monthly line by year |
| 09 Rollover | Preview, then create; nothing carried that should not be | Verified locally on an isolated 2028 |
| 10 Access and approval | Closed by default, server-side, exact versions | Verified locally |
| 11 Presentation | Slides from live records, print and PDF | Verified locally on invented data |
| 12 Sources and AI | Contracts and a read-only approved view | Verified locally; nothing connected |
| 13 Migration | Move of 2026 and 2027 | Engine ready and tested; production not touched |
| 14 Quality review | Sizes, themes, accessibility, speed | Verified locally |
| 15 Release | Checks, pull request, deployment, live checks | Not started |
| 16 Independent review | Four viewpoints | Not started |

Item by item: [REQUIREMENTS-MATRIX.md](REQUIREMENTS-MATRIX.md). Where work stands now: [SESSION-HANDOFF.md](SESSION-HANDOFF.md).

## Rules that hold for every stage

- The earlier dashboards (`md_boards`, `md_figures`) are read, never changed or removed.
- No figure is invented or resolved. The two known conflicts (the 2025 revenue total and the 2026 tour targets) keep both values and a note.
- Nobody receives access through the release. Only the Owner can open the annual plan until the Owner adds someone.
- No new package, service, scheduled job or paid plan.
- A real 2028 plan is created only by the Owner.
