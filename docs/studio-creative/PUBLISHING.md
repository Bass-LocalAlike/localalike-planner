# Direct Facebook / Instagram publishing

Extends the existing Creative upload/review foundation with attended feed photo and image-carousel publishing. This release does not schedule posts, publish video/Reels/Stories, alter parent task statuses automatically, delete originals, or add a background scheduler. Other social platforms retain manual post links. No paid service, secret rotation, new account or Apps Script release is required.

## Human flow

1. Upload and approve final graphics in Creative.
2. Save content form changes, open Publishing, refresh access if necessary, and select connected Facebook/Instagram destinations. No destination is selected automatically.
3. Edit each destination's caption and select its approved images. The shared Creative order is preserved. Review saves an immutable publishing payload with account, caption, image versions/order/digests, actor and timestamp. It performs no public Graph write.
4. Inspect the approved caption and actual JPEG previews, click Publish now, then Confirm publish for that destination. Each destination has its own receipt; another destination is never sent because one succeeded or failed.
5. The attended client advances bounded durable server steps. Pause or an interrupted session stops future steps; Continue publishing resumes only on a human action. Media processing does not count as publication.
6. After Graph read-back verifies a live permalink, the receipt shows Published. Save live link to content writes only the appropriate empty FB Post/IG Post field, using expected values and a stable request ID. It will not overwrite a different saved link. For multiple Facebook Pages, all links remain in destination receipts; the single shared FB Post field is not overloaded.
7. Mark Posted remains the existing human production/task workflow, and now rejects any unfinished/failed/uncertain destination. Existing creator rights-review, finance and post-publication performance boundaries remain.

Graphic/source edits are blocked while a ready/running/uncertain publishing draft exists. Cancel a safe unpublished draft to edit; a confirmed failed draft can be cancelled or retried, but retry validates the saved source and approved image manifest again. Original uploads are denied while an active draft locks the content. Changing graphics after a failure requires a new approved publishing review.

## Authorization

Every write requires current authenticated membership, Studio content edit access, owner/admin/marketing_head role and Post Today edit access. Only owner/admin can launch the existing Meta connection flow. Publishing permission is not inferred from reporting access: the backend verifies the token's app/profile validity, declared/granular scopes and stored CREATE_CONTENT task before preparing a review and before the public publishing call. Meta itself remains authoritative about current account restrictions and permission changes.

The new Authorize Meta publishing link opens the existing Facebook Login callback with explicit pages_show_list, pages_read_engagement, pages_manage_posts, instagram_basic and instagram_content_publish scopes. This is an owner/admin action, not an automatic grant. Missing App Review/Advanced Access, business role, Page Publishing Authorization, account linking or account restrictions may require a separate owner action in Meta. Existing selected Page/Instagram allowlists remain enforced; no extra integration permissions are silently granted. Existing connection rows are retained by the original append flow.

## Media and privacy

The publishing media route never returns the private Blob URL or arbitrary user-supplied media URLs. Original bytes are verified against the approved SHA-256 digest and converted to oriented, sRGB JPEG within 1080×1350 without cropping, with transparency flattened to white. Instagram requires supported image proportions and consistent carousel aspect ratios; a mismatched export is rejected before review. Feed publishing supports 1–20 selected still images per destination. Facebook captions have a conservative application limit of 5,000 characters; Instagram captions are capped at 2,200.

Human previews require authenticated content access. Meta receives a separate HMAC URL bound to one job, one image index and a 30-minute expiry, derived from existing AUTH_SECRET with a publishing-specific domain separator. Signed reads only work while that approved job is preparing/processing/publishing/checking/uncertain; publication/cancellation closes ingestion access. The underlying store remains private. No originals/thumbnails are deleted.

## Durable writes and duplicates

The existing D1 bridge stores one additive studio_publishing table and an active-destination unique index (content ID + Page ID + platform, excluding cancelled drafts). SQL revision/lease checks serialize steps. Before each Graph POST, the in-flight checkpoint is committed; returned media/container/post IDs are persisted before the next step. Facebook uploads are explicitly unpublished photos, then one Page feed write. Instagram creates image children, verifies readiness, creates a carousel parent if needed, checks FINISHED, and invokes media_publish once.

No network/ambiguous public write is automatically retried. A lost response or abandoned in-flight public step becomes uncertain; retries/new active drafts are blocked for that destination. A successful destination is never resent. If a post ID exists, only read-back is repeated. Verify existing post checks a human-supplied live URL against the selected account's recent published feed, exact caption, publishing time and known post ID when available. If no matching live post can be proven after an ambiguous write, retain the hold for owner investigation; there is no unsafe 'assume not published' override. Unpublished media preparation can be retried, potentially leaving temporary orphan media at Meta rather than risking duplicate public posts.

All-record SQL gates, rather than a bounded display list, prevent older unfinished jobs being hidden by cancelled history. Successful/active receipts are shown ahead of cancelled drafts. Changes in the saved caption/platform/date/status or approved graphics require a fresh review before another public write.

## Evidence and limits

npm run check includes tests/studio-publishing.cjs: real SQLite schema/uniqueness/leases, role and granular-scope gates, immutable approvals, stale source rejection, independent FB/IG receipts, expected-value link saves, JPEG conversion/digests, signed URL expiry/index binding, authenticated preview access, interrupted/lost-ack duplicate prevention, carousel ordering and bounded-history gate regression. Meta requests are synthetic in those tests: no public post is sent.

Local isolated browser checks exercise separate captions/image selections, review without publication, explicit confirmation, one platform staying unposted when another completes, simulated carousel completion, saved-link controls and dark phone-width layout. Fixtures are local-only and contain no real business graphics. A live deployment/access smoke check is not proof of a real Meta publication; verify/record owner authorization and any explicitly selected real pilot separately.

Primary implementation references: https://developers.facebook.com/documentation/instagram-platform/content-publishing ; https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media ; https://developers.facebook.com/docs/graph-api/reference/page/photos/ ; https://developers.facebook.com/docs/graph-api/reference/page/feed/ ; https://developers.facebook.com/docs/graph-api/reference/debug_token/ . Existing application Graph v26 remains pinned; no unrelated API migration.
