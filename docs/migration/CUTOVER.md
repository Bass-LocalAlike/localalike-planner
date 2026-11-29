# Production cutover record

Owner authorization: 30 November 2026 — finish migration, move the domain to the new version, and support continued development from any coding assistant using this repository. No paid service is authorized.

Status: cutover in progress. Do not infer completion from this document until its observed results below are updated.

## Destinations and rollback

- Vercel: bass19 / localalike-planner / prj_bdNd6lasiYO38ojWREiKwERSL5ms.
- Canonical domain: planner.localalike.com. Tracking domain: go.localalike.com.
- Verified provider-issued CNAME target for both: 7e0fb4f273aa9a7d.vercel-dns-017.com.
- Previous planner/go records: CNAME custom-domains.chatgpt.site, TTL four hours. Preserve unrelated website, email, MX and verification records.
- planner-origin.localalike.com is a fixed Vercel origin used to keep cached tracking requests on the new database while DNS changes propagate. DNS CNAME is configured and HTTPS verified. It is not a separate application/database.
- Original Site: https://content-command-center.bass107894.chatgpt.site. Version 177/source a8c182d743daeade963c138ab843c40cc3c86fb6 remains the pre-migration rollback version.
- Archive compatibility version 178/source 26b2bcca7859fedce53e93ba97c89b2c871c59de preserves authenticated reads/MCP, blocks ordinary API editing and forwards tracking GETs to the new origin. No original encryption key or objects were changed. Original data is still retained there.

Do not simply revert DNS after new production writes: freeze the new writer, preserve both data sets, reconcile writes, then deliberately restore the original source/archive setting and traffic. Code rollback does not roll back D1, Sheets or Blob.

## Verification and retained data

- Sales Master shared Apps Script updated in place from deployment version 3 to version 4. Deployment ID/URL and secret unchanged. The exact original demo request recovered and TEST RECORD notes were restored/read back.
- Exact-size 20 MB private PDF upload/download SHA-256 matched; anonymous app access returned 403. Attaching the retained PDF is tracked separately; do not create another copy for a retry.
- Live owner plus nine-member permission matrix matches the original exactly. Independent Google login for every employee has not been performed.
- All complete transferable source tables were exported after the archive editing freeze and matched target reads: members 9; idea_boards 4; idea_positions 7; idea_scenes 2; project_shares 3; tracked_links 21; tracked_link_clicks 1161; idea_conversions/sales_action_revisions/sales_action_jobs/ugc_deliverable_drafts/ugc_record_links zero. Private exports: /Users/princebass/Documents/Codex/migrations/localalike-planner-2026-11-28/private/final-cutover.
- The new click sequence starts beyond 1,000,000 to prevent collision with any retained old-source IDs during transition. Existing permanent IDs remain unchanged.
- The original encryption key is unavailable. The owner approved fresh connections plus retention of the old Site/history/files. This is not a claim that encrypted state or original objects were copied losslessly into the new services.
- Local Alike, Local Aroi, CPOT and บ้านแม่สา Facebook Pages are connected; Instagram localalike and local_aroi returned actual media/insights. Master, Planner and UGC reads pass; Planner returned 240 items.

## Automation

The original hourly approved Meta refresh is Automation_3a127041c0708191bb6708e2ba7a063b, project PRJ009. Existing calls were exercised to remaining=0. Five retained old sync requests require source review: KPC0002, KPC0018, KPC0022, KPC0024, KPC0035. Do not automatically approve changed sources or delete these journals.

The Cloudflare replacement is prepared, initially disabled. Restore only explicitly approved, non-pending matching record bindings, verify a signed run, then pause the old schedule before enabling the replacement. Record actual activation below; two concurrent schedulers are prohibited.

## Observed completion

Pending: canonical/tracking DNS write and HTTPS verification, canonical Google login, final production commit/deployment, retained PDF attachment, old/new hourly handover and the temporary migration-tools shutdown.
