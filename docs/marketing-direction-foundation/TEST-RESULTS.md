# Test results

Run on 28 December 2026 on Windows with Chrome, against the local preview. The preview runs the real engine in memory with invented data. Nothing here was run on production or with real figures.

## Engine: `node tests/marketing-workspace.cjs`

All 9 groups passed.

| Group | Covers |
|---|---|
| Migration | A dry run writes nothing, every text and picture has a place, a second run changes nothing, the source stays as it was |
| Saves | One edit writes one record, repeats are safe, conflicts are refused, a refused save leaves nothing, archive and restore |
| Components | All 96 types save, read back and refuse wrong values |
| Access | Closed by default, the most specific entry wins, no leak through charts, search, history, files or comparison |
| Approvals | Exact version, no duplicates, a new edit replaces the request, readers keep the approved version, AI reads approved only |
| Rollover | Preview, no results carried, shared files, no duplicate year, lock and reopen |
| Tables | Formulas, circular references, stable references, CSV safety, paste, 3,000 formula rows |
| Comparison | Zero, missing, not applicable and part periods |
| Files | Stored once, checked by content, original kept |

`node tests/marketing-direction.cjs` also passed. It now checks that the earlier dashboard refuses changes with 409 once its year has an annual plan, and can still be read.

## Browser: `npm run test:marketing-workspace-ui`

18 of 18 passed.

| Check | Result |
|---|---|
| Add all 96 components from the picker and save | Passed |
| Draw all 96 with Thai and English content, light and dark, without spilling out | Passed |
| 34 mixed components: move, resize, undo, redo, duplicate, copy, archive, recover a draft, reload | Passed |
| Move to another section by dragging | Passed |
| Two people save the same component | Passed; both versions are offered |
| Table of 1,200 rows | Opened in 3.2 s including the page; slowest frame while scrolling 95 ms |
| Chart from a table: shared numbers, large view, picture download | Passed |
| Comparison, with an edit to the other year | Passed |
| Isolated 2028 | Passed; 2026 stayed the same and 2028 had no figures |
| Reader without financial access | Passed |
| Presentation: 214 slides, none cut off, none under half size; PDF has one page for each slide | Passed |
| 1920, 1440, 1280, 1024, 768 and 390 px, light and dark, reading and editing | No sideways scrolling |
| Phone: section drawer, settings sheet, one column | Passed |
| axe, WCAG 2 A and AA, serious and critical | None found |
| Search, direct links, focus mode, remembered choices | Passed |
| Cancel, menus, subsections, favourites, archive and restore | Passed |
| Upload two pictures, arrange, caption, original unchanged | Passed |
| Ask for approval, approve, edit again, restore the approved version | Passed |

`npm run check` runs the short form, without the four long sweeps: drawing every component, presentation, screen sizes and axe.

## Repository checks

| Check | Result |
|---|---|
| `npx tsc --noEmit` | No errors |
| `npm run check`, which includes a production build | All 131 steps passed, in two parts: steps 1 to 79 with the build, then steps 80 to 131 after the chevron icons were changed to the shared ones. The build was not repeated after that change |
| `npm run check:cloudflare` | Not run |
| ESLint on the new files | Not clean: React compiler hints and `<img>` advice. Not part of the check |

## Not tested

Production, the real 2026 and 2027 plans, restoring the backup, a screen reader, a real phone, Safari and Firefox. Controls without a browser test are marked **Implemented** in [REQUIREMENTS-MATRIX.md](REQUIREMENTS-MATRIX.md).

Screenshots are kept outside the repository.
