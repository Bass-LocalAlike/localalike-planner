# Links & QR (Tools)

A personal tool for every staff account: short links on `go.localalike.com`, optional UTM values, QR codes and click analytics. It lives at `/tools/links` under **Tools** in the sidebar. `/tools` and the old `/link-tracker` address redirect there.

## Who sees what

- A link belongs to the person who created it. The owner is the signed-in email, taken from the session on the server. Nothing in a request can name another owner.
- Lists, search, analytics, history, categories, bulk actions and the sharing adapter (`tracking.link`) are all filtered by owner. A request for someone else's link answers "not found".
- Administrators and the Owner account have no view of other people's links. The Owner account can only list links that have **no** recorded creator and record an owner for them (`mode=unresolved`, `action: "assign"`). Nothing is assigned automatically.
- Any staff account with at least one page permission may use the tool. It no longer depends on Marketing access. Outside project editors cannot.
- The public short link needs no sign-in and is unaffected by ownership.

## Storage (additive, created on first use)

Existing tables are unchanged: `tracked_links`, `tracked_link_clicks`, `tracked_link_details`, `tracked_link_associations`.

New tables, created by `ensureLinks()` in `lib/links/store.ts`:

| Table | Holds |
|---|---|
| `link_library` | per link: owner, category, tags, description, favourite, archived time, revision |
| `link_categories` | each person's own categories |
| `link_prefs` | whether a person's default categories were seeded |
| `link_revisions` | who changed name, destination, UTM or public state, when, before and after |
| `link_click_facts` | per new click: device class and two-letter country only |

Existing links are adopted once: the owner is the stored `created_by` when it is an email, otherwise the link is left unowned. At cut-over all 23 production links carried a creator, so none was unowned.

Rolling back the code leaves these tables unused; nothing in the old tables is rewritten.

## Rules worth knowing

- A short address is permanent. It cannot be edited and is never reused, because links are never deleted.
- Archive hides a link from the active list; the short link keeps working. Switching the public link off is a separate, confirmed action.
- Changing the destination asks for confirmation and is written to the link's history. Clicks are kept.
- Saving uses the link's revision number, so an older open tab cannot overwrite a newer save.
- Removing a category moves its links to Uncategorized.
- UTM values are optional. Existing query parameters on the destination are kept; a `utm_*` value set on the link replaces one already in the destination.
- Destinations must be `http` or `https`, with no embedded credentials, and may not point back at `go.localalike.com`.

## QR codes

The old preview asked the server to draw a PNG with the native `sharp` library and to read the logo from disk. Neither exists on Cloudflare Workers, so every preview failed in production.

QR codes are now drawn in the browser (`lib/links/qr.ts`, `app/tools/links/qr-client.ts`) with the `qrcode` library, from one description used for the preview, PNG (1200 and 2400 px), SVG and clipboard copy. No outside service is called and no image is stored. Each code is read back with `jsqr` before it is offered; if the logo cannot be loaded or the code with a logo does not read, a plain code is used and the popup says so. Colour pairs that would not scan cannot be selected.

## Analytics

Clicks, estimated visitors, daily trend (Bangkok time) and referrer host come from existing click records. Device class and country are recorded only for clicks made after this release; for older periods they show "Unavailable". QR scans are not separated from other clicks, because the short link cannot tell them apart.

## Tests

`node tests/links-tool.cjs` covers the QR matrix with decoding, ownership between two accounts, spoofed owners, cross-site refusal, editing, history, archive, categories, analytics and the public redirect.
