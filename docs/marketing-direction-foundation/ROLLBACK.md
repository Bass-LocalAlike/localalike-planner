# Backup and rollback

## Backup

A private export of the Marketing Direction records and pictures was made on 28 December 2026, outside the repository, with a note for D1 Time Travel. Make a new one just before the move. Never commit an export.

**A restore has not been tested.** Load the export into an isolated database and open both years before the move.

## Undo the release

Roll the Worker back to the version noted in [DEPLOYMENT-LOG.md](DEPLOYMENT-LOG.md). The earlier dashboard returns with all its data, because the new code never writes to `md_boards` or `md_figures`. The `mdw_*` tables stay and do nothing.

If people already edited the annual plan, those edits remain in `mdw_*` but are not in the old dashboard. Tell them before rolling back, and release a fix rather than let both be edited.

## Undo smaller things

| To undo | Do this |
|---|---|
| An edit not saved yet | Undo, or **Cancel changes** |
| A saved edit | Open the version history, choose a version, **Restore this version**, then save |
| Something archived | **Approvals and history > Archived > Restore** |
| Someone's access | **Access**, then remove the entry |
| Edits to a finished year | Lock the year under **Annual plans** |

## Undo the move

Prefer correcting a record. If the whole move must be repeated, stop editing, export the `mdw_*` tables, and ask the Owner: removing records needs their approval. D1 Time Travel restores the whole database, including other departments' work since then, so it is the last choice.
