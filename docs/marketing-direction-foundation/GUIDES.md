# Guides

- [For everyone](#for-everyone)
- [For administrators](#for-administrators)
- [Create a new year, such as 2028](#create-a-new-year-such-as-2028)
- [Connect a data source](#connect-a-data-source)

## For everyone

**Open.** Marketing > Direction > **Annual plan**. Choose the year at the top. Press `/` to search.

**Edit.** Choose **Edit**, then click a heading, text, number or table cell and type. The change shows at once and is kept as a draft. **Save** (Ctrl+S) makes it the current version. If you close the page first, your draft is there when you return.

**Arrange.** Drag a component by its handle, or drop it on a section in the list. Drag its right edge to change the width. By keyboard: Alt with the arrows moves, Alt+Shift with left or right resizes.

**Add.** Choose **Add component** and search. The settings on the right hold the data, style, source and review.

| Key | Does |
|---|---|
| Ctrl+Z, Ctrl+Y | Undo, redo |
| Ctrl+D | Duplicate |
| Ctrl+C, Ctrl+V | Copy, paste, also to another section or year |
| Delete | Archive |

**Tables.** Paste straight from Excel or Google Sheets, or import a CSV. A formula starts with `=`: `=SUM(B1:B12)`, `=IF(B1=0,"–",C1/B1)`, `=PCTCHANGE(B1,C1)`. To make a chart, open the table's **Data** tab.

**Files.** Upload a file once and use it anywhere. Cropping changes only how it is shown.

**If someone saved first.** You see both versions and choose. Nothing is overwritten without you.

**Compare.** Choose years, a period, and what to compare. Click a figure to edit it. "–" means there is no figure.

**Present.** The arrow keys change slides, `O` opens the list, `N` the notes, `F` full screen and Esc leaves. The printer button also saves a PDF. Notes come from **Notes** components, which never show on a slide.

## For administrators

- **Give access:** More tools > **Access**. Choose the person, a role and where. Turn on financial figures only if they need them. See [PERMISSIONS.md](PERMISSIONS.md).
- **Approve:** select a component or section, then **Review**. The decision is for the version shown.
- **Restore a version:** Review > **See version history**.
- **Lock or archive a year:** More tools > **Annual plans**. A locked year can still be read, compared and presented.

## Create a new year, such as 2028

1. More tools > **Annual plans** > **Prepare a new year**.
2. Enter the year and choose which year to start from, or the 13 empty sections.
3. For each section choose **Keep content** or **Structure only**. **Keep brand and creative content** is a good start. Open a section to leave out single components.
4. Choose **Preview**. It lists what is copied, shared, emptied and left out. Nothing is created yet.
5. Choose **Create**.

Targets, actuals, forecasts, charts and financial tables always start empty. Files are shared, not copied. The earlier year does not change, and a year cannot be created twice. The Owner decides when the real 2028 is created.

## Connect a data source

No outside system is connected. `lib/marketing-direction/workspace/sources.ts` lists the planned ones, each with a `read` that answers "not connected".

1. Agree on the data owner, the measures and who may see them.
2. Write `read` for that adapter. Return the figure with its period, or a clear error. Never return a guess.
3. Set `connected: true`. Keep the entered figure and mark which one is shown.
4. Read when a person opens or refreshes the figure. A scheduled job needs its own approval.
5. Test missing data, an error, a part period and a person without financial access.

**AI agents** read `GET /api/marketing-direction/workspace?view=knowledge&year=2027`. It returns approved versions this account may see, with their section, source and version. There is no write path.
