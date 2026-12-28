# Decision log

| Decision | Why |
|---|---|
| Separate records instead of one JSON body for each year | One edit writes one row, two people can work at once, and access can be checked for each part |
| JSON bodies in a few typed tables, not a table for each field | 96 component types change often; the shared columns still allow checks and indexes |
| Tables made on first use | The way the other Marketing Direction tables are made |
| Pictures of the earlier dashboards stay where they are | Copying them would double the storage and risk a difference |
| The address keeps `tab=Dashboard` | Existing links work |
| Only the Owner can open the annual plan at first | The earlier dashboard was Owner only, and the directive says to give nobody new access |
| Own approval records, not the office approval flow | That flow approves requests, not an exact version of a record. Joining them needs its own decision |
| Bars and areas always start at zero | A cut axis exaggerates differences |
| No percentage for a zero base, a missing figure or a part period | It would mislead |
| Charts carry no data of their own | Every chart on a table changes with it |
| Slides are made from the live records, with print for PDF | One source, and no file service |
| Connected sources answer "not connected" and never a number | No invented data |
| The browser test runs in a short form in `npm run check` | The long picture sweeps take several minutes; `npm run test:marketing-workspace-ui` runs everything |
| The local preview gained `SidebarProvider` | Without it the preview page was blank, on `main` as well |
