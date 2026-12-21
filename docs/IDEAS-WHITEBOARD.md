# Ideas whiteboard (Tools → Ideas)

A private brainstorming tool for every staff account. The address stays `/ideation`, and `/ideation?board=<id>` opens a board directly.

## Privacy

- A board belongs to the account that made it (`idea_boards.owner`, compared lower-cased and trimmed). The owner always comes from the signed-in session, never from the request.
- Every read and write in `app/api/ideas/**` looks the board up together with the signed-in owner. Another person's board answers exactly like a missing one (404). No role, department head or administrator sees someone else's boards.
- Ideas (notes) still live in the marketing **Ideas** table. They are read per board (`ideas.read` filtered on `Board ID`), and an idea can only be changed or moved when its current board and its target board both belong to the person.
- Images are stored in `idea_files` and served by `/api/ideas/file` only to their owner, with `private` caching and `nosniff`. Link previews (`/api/ideas/preview`) read only public `https://` pages by host name, re-check every redirect, read at most 160 KB and keep only title, description and site name. No pictures are fetched from other sites.
- Closed exposure paths: Ideas are no longer listed in the generic Marketing database view (`/api/marketing-operations`), the `ideas.board` sharing adapter requires ownership, and the share buttons were removed from Ideas.
- Ideas saved before boards became private that sit on no board are listed only for the Owner account (My Boards → *Ideas without a board*), to be placed on a board. Nothing is deleted.

## Storage (all additive, created on first use)

| Table | Purpose |
|---|---|
| `idea_board_meta` | favourite, archived, soft delete (`deleted_at`), folder, cover colour, last edit |
| `idea_templates` | personal templates: frames, shapes, headings and categories only (no note text, images or links) |
| `idea_files` | board images, shrunk in the browser to at most 640 KB, 60 per board |
| `idea_links` | which task or project an idea was converted into (one per kind) |

The original tables `idea_boards`, `idea_positions`, `idea_scenes` and `idea_conversions` are unchanged. Deleting a board only sets `deleted_at`; its notes, layout and images stay stored.

## Board

- Scene items: text, frame, rectangle, ellipse, line, arrow/connector, icon, pen drawing, image, link card, and one `note` item per idea for its size, lock and group. Positions stay in `idea_positions`.
- Saving is debounced and versioned; a stale save is refused rather than overwriting another window. Unsaved changes are kept in the browser until confirmed. One indicator shows Saved / Saving / Offline / Save failed.
- Zoom and position are remembered per board in the browser only.
- Arrange by category runs only from its menu item and is undone with one Undo. Moving a note never changes its category.
- Convert to Studio content keeps the existing rule (status Approved or Planned, one content record). Task and project use the shared Studio editor, prefilled; nothing is created until the person saves there.

## Tests

`tests/ideas-board.mjs` (privacy A/B on every route, owner flows, images, templates, link-preview host rules) and `tests/ideas-autosave.mjs` run in `npm run check`.
