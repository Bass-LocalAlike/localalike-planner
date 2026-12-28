# Architecture

## Before

`/marketing-direction` has record tabs (Strategy, Audience and others) and an Owner-only annual dashboard. The dashboard saved a whole year as one JSON body in `md_boards`, and copied every picture into `md_figures` on each save.

## Now

The record tabs are unchanged. The Dashboard tab is called **Annual plan** and opens the new workspace. The address still uses `tab=Dashboard`, so saved links work.

```text
Browser   workspace.tsx > studio/studio.tsx     sections, canvas, settings, toolbar
          studio/state.ts                       draft changes, undo, autosave, conflicts
          studio/blocks.tsx, chart.tsx,
          sheet-view.tsx, present.tsx           one renderer for editing, comparing and presenting
API       /api/marketing-direction/workspace    read by view, write by op
          /api/marketing-direction/media        files
Engine    workspace/service.ts                  the API without the sign-in step (tests run this)
          workspace/store.ts                    reads, saves, access checks, approvals, rollover
          workspace/model.ts, registry.ts,
          sheet.ts, compare.ts, permissions.ts,
          migrate.ts, sources.ts                rules with no database or network
Storage   D1: mdw_* tables                      records, versions, drafts, access, audit
          Private R2: marketing-direction/      originals and smaller copies
```

## How a save works

1. The browser sends the changed records, each with the revision it started from, and a request ID.
2. The server cleans each body. Unknown fields are dropped and wrong values refused.
3. It checks access to the old and the new place, the lock on the year, and every record the change refers to.
4. One D1 batch writes the records, their versions and the audit line. A revision check inside the batch makes it fail as a whole if someone saved first.
5. The same request ID sent again gets the first answer and changes nothing.

A title change writes one record and one version. No picture is copied.

## Failure

| Failure | Result |
|---|---|
| Someone saved first | 409. The person sees both versions and chooses |
| Network lost while saving | Work stays in the browser and in the server draft; saving again is safe |
| Browser closed | The draft comes back at the next visit |
| Part of a save is refused | Nothing in that save is written |
| A chart, table or slide file does not load | That part shows a message; the rest of the page works |
| A picture is missing | "File unavailable", with a way to try again |

## Security boundaries

- Sign-in, then access to Marketing Direction (`directionCaps`), then a grant inside the workspace. A person with no grant gets 403 even with the first two.
- Writes need the office's own origin. Files are checked by content, not name, and are served with `sandbox` and `nosniff`.
- The server leaves out what a person cannot see. The browser never receives it, so search, comparison, slides and exports cannot reveal it.
- Formulas run in a small parser. There is no `eval`.

## Speed

- Opening a year reads the plan, sections and an index of components. Component contents are read for the open section only.
- Charts, tables, slides and the comparison load when first used. Tables draw only the rows on screen.
- Pictures use a thumbnail or a screen-size copy; the original only for download.
- There is no polling and no scheduled job.

## Adding to it later

A new component is one registry entry ([COMPONENT-REGISTRY.md](COMPONENT-REGISTRY.md)). A new data source is one adapter ([GUIDES.md](GUIDES.md#connect-a-data-source)). A new record type is one entry in `KINDS`, its cleaning rule and its table.
