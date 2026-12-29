# Migration plan for 2026 and 2027

**State: done in production on 28 December 2026.** Both years were written straight to D1 with the engine's own output, not from the page: 2 plans, 39 sections, 49 components, 19 datasets, 4 values, 37 files, 150 first revisions and 2 history lines. Every row read back identical to the rehearsal. The 3 earlier records, 4 saved dashboards and 88 pictures are unchanged. The history names the actor "Database load for the Owner".

## What moves

The latest saved revision of each year becomes sections, components, datasets, figures and files. The move only adds records. Earlier dashboards and all their revisions stay in `md_boards` and `md_figures`, and open under **More tools > Earlier dashboards**.

| Former topic | Section |
|---|---|
| Growth | Budget & Forecast (financial) |
| Accounts | Performance (financial) |
| Positioning, Business model | Business Direction |
| Audiences | Audience |
| Marketing, Instagram, Facebook | Channel Strategy |
| Brand system | Brand Direction |
| Photography, Composition, Motion | Creative Direction |
| Review | Content Strategy |
| Any other topic | Its own section, with its own name |

The topic becomes a subsection and keeps its name, introduction and order. Charts and tables become datasets. A column that holds even one word stays text, so nothing is lost. Pictures are not copied: a file record points to the original bytes.

## Steps

1. Export `md_boards` and `md_figures` again. Compare the latest revision numbers with the first inventory. Any newer edit is included, because the engine always reads the latest revision.
2. Restore that export into an isolated database and open it once. Done on 28 December 2026: 3 records, 6 versions, 4 saved dashboards and 88 pictures restored exactly. The move was then rehearsed on that copy: 638 texts and 37 pictures, none missing, and a second run changed nothing.
3. Release the code. Nothing moves by itself.
4. The Owner opens **Annual plan**. The start page shows the dry run: texts found, texts missing, pictures and new records for each year. A dry run writes nothing.
5. Read the report. Stop if any text or picture is missing, or a year reports an error. The engine also refuses to write in that case.
6. The Owner approves and runs the move. Each year is one all-or-nothing batch.
7. Read the records back. Compare counts, every figure and every picture with the export. Open both years, compare them and present them.
8. Record the result in [DEPLOYMENT-LOG.md](DEPLOYMENT-LOG.md), without business figures.

Running it again changes nothing. After the move, the old dashboard page refuses changes for that year with 409, so there is only one place to edit.

## Risks

| Risk | Protection |
|---|---|
| Someone edits the old dashboard during the move | The batch checks the revision and fails as a whole |
| Conflicting totals are "tidied" | Both values and the note are kept as written |
| A financial topic becomes visible | Growth, Accounts and items named after revenue or economics are marked financial, and only Admins and people they grant have access |
| A year mixes with another | Each record carries its year, and the server refuses references across years |
