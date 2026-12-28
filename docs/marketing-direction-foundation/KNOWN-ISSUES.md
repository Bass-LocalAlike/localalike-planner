# Known issues and limits

## Not done

- Production is not released and 2026 and 2027 are not moved.
- The backup has not been restored in a test database.
- The real plans have not been checked in presentation mode. All local checks use invented data.
- The independent review (Stage 16) has not started.
- No test with a screen reader, on a real phone, or in Safari or Firefox.

## Partly done

| Area | Limit |
|---|---|
| Comparison | Several years show as bars and a table. There is no line by month for each year, and measures are rows rather than cards |
| Versions | Open one at a time. There is no view that marks the differences |
| Gallery | Moving a picture to another gallery takes two steps: add it there from the library, then remove it here |
| Chart from a table | Uses the whole table; then choose the columns. A range of cells cannot be chosen |
| Slides | A split table keeps its totals but not its subtotals. A section is left out with "Hidden from presentation", not for one meeting |
| Templates | One component each. A group is copied instead |
| Archived list | Shows archived components from sections opened in this visit |
| Approvals | Separate from the office Approvals page, and no reminder is sent |

## By design

- Planner, Studio, Meta, TikTok, Sales, Booking, Finance and the other systems are contracts only. None is connected.
- Files are up to 20 MB. Link longer videos.
- A table holds up to 5,000 rows.
- The conflicting 2025 revenue total and 2026 tour targets stay as recorded.

## Code notes

- `app/marketing-direction/dashboard.tsx` is no longer used by the page. It can be removed after the move is confirmed.
- ESLint reports React compiler hints in the new files, of the kind already in this module. Lint is not part of `npm run check`.
