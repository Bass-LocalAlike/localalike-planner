# Studio graphics upload and review

The image foundation below is extended by [Direct publishing](PUBLISHING.md). That extension adds attended feed publishing when the owner authorizes Meta publishing access. Scheduling, video and automatic retention remain inactive.

First slice of the agreed upload → review → approve → publish workflow. This release adds still-image uploads and graphic review only. It does not publish to Meta, schedule social posts, automatically complete production tasks, delete originals, or replace the existing Final URL field/Drive archive.

## Product behavior

Open saved content → Creative → Graphics. Upload JPEG/PNG/WebP originals up to 20 MB each; a review carousel supports 20 active images (an application limit, not a statement about any social API). Move images earlier/later, upload replacement versions, inspect previous versions, place normalized feedback pins, resolve/reopen feedback, remove from post and restore. Removing retains files and review history. There are bounded limits for historical versions, comments and approvals.

Graphic approval requires content edit permission AND owner/admin/marketing_head role. Other content editors upload/revise/comment/resolve. No member grants or role overrides are changed. Approval explicitly covers current graphics and order, not unsaved captions, platform crops, publishing permission, or the overall production status. Changed images/order and new or reopened current-version feedback invalidate approval history; resolving feedback does not reinstate approval. Old-version feedback stays with that version and does not block a replacement automatically.

All graphic mutations save immediately, independently of the content form's Save Changes. Busy review operations block editor closure and tab switching; native navigation warns while busy. Uploaded-but-unattached images can be reconciled with Recover uploaded image during the current review session. After an interrupted save, refresh to inspect persisted state before trying again; there is no silent mutation retry.

## Storage and access

Uses EXISTING Cloudflare D1 through the signed server-to-server bridge and EXISTING private Vercel Blob. No new service, bucket, worker, billing plan, secret, OAuth scope, or Apps Script release. Originals reserve space through portable_uploads with kind=studio and keys studio-assets/{contentId}/{UUID}; portable_files stores private object metadata. Reservations are owner-bound, signed/type/size checked and finalization remains idempotent. Per-content originals/pending/derived files share a 500 MB reservation budget. There is also the existing unfinished-upload actor ceiling. Failed/uncertain uploads remain accounted for rather than being deleted or retried blindly.

The first authorized creative request creates only the additive studio_creative table with CREATE TABLE IF NOT EXISTS. The schema is exported as creativeSchema in lib/studio/creative-store.ts. No existing rows/tables are migrated or overwritten. Content ID is its stable saved Planner ID, not its spreadsheet row number. Each access validates authenticated membership, current Studio view/edit permission, and a unique currently available source record. Metadata writes use revision-checked SQL compare-and-swap, including conflict-safe first insert.

Each original is decoded server-side with sharp, rejecting animated/unsupported/oversized-pixel input. The server derives an oriented WebP review preview (inside 1600px) and thumbnail (inside 240px), and records a SHA-256 original digest. Client-provided preview bytes/URLs are not accepted. Previews use deterministic keys for interrupted processing reconciliation. Private Blob URLs and credentials are not returned to clients. File reads authorize the record before opening a stream, require an attached current/historical/removed version, validate file metadata and send private/no-store and nosniff headers. New binaries contain no SVG/HTML upload support.

## Verification and remaining work

npm run check includes tests/studio-creative.cjs: real in-memory SQLite for reservations, atomic revision races and state storage; real sharp-derived images; actor isolation, revoked permissions, forged attachment/foreign file denial, origin and size checks, version/comment binding and approval invalidation. Existing upload/UGC/itinerary/auth/workforce suites remain included. Local isolated UI exercised light/dark rendering, ordering, pinned feedback, approval, removal/restoration; its image fixture and API state are synthetic and never production records. No real campaign files have been uploaded as test data.

The subsequent publishing extension is documented in PUBLISHING.md. It adds destination-specific caption/image review, private-to-signed ingestion, processing verification and durable destination receipts. Automatic five-day retention remains inactive; keep originals and thumbnails. Video/Reels, calendar thumbnail integration, drag ordering and automatic Drive archival are later slices. Existing Drive links continue to work.
