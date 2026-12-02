# Production cutover record

Owner authorization: 30 November 2026 — finish migration, move the domain to the new version, and support continued development from any coding assistant using this repository. No paid service is authorized.

Status: domains switched; owner live login, tracking redirect, retained PDF and hourly replacement verified. Final release closes temporary migration tools. Do not infer completion from this document until its observed results below are updated.

## Destinations and rollback

- Vercel: bass19 / localalike-planner / prj_bdNd6lasiYO38ojWREiKwERSL5ms.
- Canonical domain: planner.localalike.com. Tracking domain: go.localalike.com.
- Verified provider-issued CNAME target for both: 7e0fb4f273aa9a7d.vercel-dns-017.com.
- Previous planner/go records: CNAME custom-domains.chatgpt.site, TTL four hours. Preserve unrelated website, email, MX and verification records.
- planner-origin.localalike.com is a fixed Vercel origin used to keep cached tracking requests on the new database while DNS changes propagate. DNS CNAME is configured and HTTPS verified. It is not a separate application/database.
- Original Site: https://content-command-center.bass107894.chatgpt.site. Version 177/source a8c182d743daeade963c138ab843c40cc3c86fb6 remains the pre-migration rollback version.
- Archive compatibility version 180/source ef6448b19dd78861d322ed7b877df797a7d21054 preserves authenticated reads/MCP, blocks ordinary API editing and forwards cached planner/tracking GETs to the new origin. The owner-only migration export page performs a read-only approval export. No original encryption key or objects were changed. Original data is still retained there.

Do not simply revert DNS after new production writes: freeze the new writer, preserve both data sets, reconcile writes, then deliberately restore the original source/archive setting and traffic. Code rollback does not roll back D1, Sheets or Blob.

## Verification and retained data

- Sales Master shared Apps Script updated in place from deployment version 3 to version 4. Deployment ID/URL and secret unchanged. The exact original demo request recovered and TEST RECORD notes were restored/read back.
- Exact-size 20 MB private PDF upload/download SHA-256 matched; anonymous app access returned 403. The retained object was attached to the approved demo through the canonical planner domain and read back without another upload. A late read failure was repaired by finishing record authorization before opening the Blob stream; route regression tests cover authorization ordering and mismatched metadata. UGC staff evidence reads use metadata-only authorization before opening their stream.
- Live owner plus nine-member permission matrix matches the original exactly. Canonical Google login was tested for the owner and the existing project_staff account; the staff account was denied the roles administration API. Independent sign-in for every employee has not been performed.
- All complete transferable source tables were exported after the archive editing freeze and matched target reads: members 9; idea_boards 4; idea_positions 7; idea_scenes 2; project_shares 3; tracked_links 21; tracked_link_clicks 1161; idea_conversions/sales_action_revisions/sales_action_jobs/ugc_deliverable_drafts/ugc_record_links zero. Private exports: /Users/princebass/Documents/Codex/migrations/localalike-planner-2026-11-28/private/final-cutover.
- The new click sequence starts beyond 1,000,000 to prevent collision with any retained old-source IDs during transition. Existing permanent IDs remain unchanged.
- The original encryption key is unavailable. The owner approved fresh connections plus retention of the old Site/history/files. This is not a claim that encrypted state or original objects were copied losslessly into the new services.
- Local Alike, Local Aroi, CPOT and บ้านแม่สา Facebook Pages are connected; Instagram localalike and local_aroi returned actual media/insights. Master, Planner and UGC reads pass; Planner returned 240 items.

## Automation

The original hourly approved Meta refresh is Automation_3a127041c0708191bb6708e2ba7a063b, project PRJ009. Existing calls were exercised to remaining=0. Five retained old sync requests require source review: KPC0002, KPC0018, KPC0022, KPC0024, KPC0035. Do not automatically approve changed sources or delete these journals.

Five explicitly approved, non-pending matching bindings were restored with the owner-only migration endpoint; no Sheet values changed. A signed live run returned PRJ009, remaining=0. The original schedule was paused and confirmed is_enabled=false through Sites before deploying the existing Cloudflare Worker with cron 0 * * * *. Worker version 5aa3ea74-9fd9-475c-9769-6005fcd0a23b is enabled. Two concurrent schedulers are prohibited.

## Observed completion

Planner and go CNAME records now use the exact provider target above with TTL30minutes. System DNS resolves both to Vercel; HTTPS planner returns the app sign-in redirect. The initial cached browser connection reached the original server; a subsequent real Google owner sign-in completed on planner.localalike.com and opened the new application. All effective owner/member permissions match the original. Google’s existing client now has the canonical callback and the exact ten existing members in its test-user list.

The closing release includes the UGC stream-order repair and MIGRATION_TOOLS_ENABLED=false. Both the owner migration page and snapshot-write endpoint require that flag and are disabled. See the Vercel production deployment record for the latest release SHA; the manifest records the last individually verified functional release. The protected archive, original files and encrypted history remain retained. The 5 MB creator upload was policy/quota tested but not live tested against the one real collaboration; no creator notifications were sent. No new access grants or paid services were enabled.

### Studio interface follow-up — 30 November 2026

Compact Studio calendar changes are presentation-only: floating command menus, finished-history counts, bounded active calendar lanes and theme contrast fixes. No backend, domain, secret, scheduler or Apps Script changes. Previous production rollback: `0761afa951169df8780353e033321642ecd60bba` / `dpl_DrQ6aQVYQqC61GHtC6iV64gtod7j`. Follow the handoff for explicit main deployment and live verification.

Studio soft-calendar follow-up is CSS-only: soft workflow chips and tinted ribbons replace outlines; dividers are subdued. No infrastructure, backend or Apps Script changes. Rollback source/deployment: `ab833e55eee1ceaead7bc0d97815564761a0b0aa` / `dpl_GiyCMkMBLxA5rEwjtJZmE24sV2CD`.

Global navigation/border follow-up changes presentation only: icon rail, floating dismissible page menus, on-demand search and softer shared surfaces. No domain, backend, secret, scheduler or Apps Script changes. Previous source/deployment rollback: `03e7c799f2b508c158a23585c6b8602f35938185` / `dpl_HrRV19m6zG8RqX3aUbU1NZ9Ldo6o`.

Pending calendar-control release: PR #14 source `ac05451c241c025ae88e808c453a147e44a7ecd0` is merged/tested but publication was refused by Vercel daily deployment quota (`api-deployments-free-per-day`, 402). No deployment ID was created; live stays `699f022529cff349323ce92874d5049c25c04a97` / `dpl_6yYZ1Tenkdp71ynvPcubGWLdLTgx`. Resume explicit deployment to the existing project after the quota resets or owner resolves it; never bypass it with duplicate infrastructure.

Pending startup/hover follow-up: inline walking-boy full-page fallback streams ahead of the unchanged authentication gate and remains until client access is ready; failure exposes Retry and reduced-motion stays still. Studio List hover/focus now follows the selected theme with readable controls/statuses. Production build/checks and read-only light/dark previews passed. No infrastructure, records or Apps Script changes. Publication remains pending the existing daily Vercel quota; last live source/deployment remains unchanged above.

Startup artwork refinement (pending publication): opaque skin, hair, shirt, trousers and backpack fills prevent crossing outlines; smaller limb rotations and a gentle vertical bob replace body rocking. A clipped, repeating incline translates linearly beneath the hiker with a seamless matching tile offset. Failure and reduced-motion rules stop terrain and character together. Read-only looping preview confirmed filled artwork and animated terrain; npm run check passed. Existing Vercel quota blocker still applies.

Startup artwork supersedes the pastel round-head version: user-supplied blue/navy cartoon reference informs an angular face, blue hair/backpack, pale shirt and expressive stride. Terrain is now a single clipped smooth scrolling path rather than a filled mountain strip. Dark mode lightens leg strokes. Existing failure/reduced-motion behavior stays intact. npm run check and local animated preview passed; publication remains pending the documented quota blocker.

Pending complete mascot redraw: WorkspaceOpening and its styles now contain the new outdoor character and offline-generated articulated hiking loop. All readiness/auth/error/routing behavior is preserved. No new dependency, backend, records, domain or Apps Script changes. npm run check and light/dark responsive/static previews validated; see DESIGN-SYSTEM.md for regeneration. Existing Vercel quota blocker still applies, and this source change is not proof of live publication.

### Latest publication attempt — commit identity blocked

Production deployment of tested main `dc55a83f557e5f14ff87908374018b1117da9f83` created `dpl_3xWwSdEna3wfVJvC6QTmQF345g87` but immediately entered BLOCKED before build (no build events). The dashboard explicitly reports that commit author email `bass@localalike.com` is not valid for identifying the GitHub author and points to project collaboration/team configuration. This attempt did not return the earlier daily-quota error; quota availability is not otherwise proven. Last confirmed live release is still `699f022529cff349323ce92874d5049c25c04a97` / `dpl_6yYZ1Tenkdp71ynvPcubGWLdLTgx`.

Vercel owner is `naraitruk1234-pixel`; source merges are authored by `Bass-LocalAlike`. Both are connected GitHub accounts. The user explicitly authorized using the existing `naraitruk1234-pixel` GitHub account for this release. The release-record PR will be merged through that account to provide legitimate owner attribution; application source is unchanged. Do not rewrite history, spoof authors, grant access, change billing, or repeatedly retry the unchanged deployment. No installed/linked Vercel CLI fallback was available. Resolve the legitimate account/email attribution, then create and verify a new deployment of the reviewed source.

### Published — hiker/startup, calendar controls and hover fixes

The earlier pending-publication entries above are now resolved. Production source `3d2a82636083696b2bc7580059ca4339d9d67fdf` reached READY as `dpl_Ba5Kitpm4eZp7z2TuoaQ7whN55ju` and Vercel assigned `planner.localalike.com`, `go.localalike.com` and the existing project aliases with no alias error. The application tree includes the tested complete hiker redraw at `dc55a83`; PR #20 only recorded deployment/account resolution. Release was legitimately merged through the user-authorized existing `naraitruk1234-pixel` account, resolving the rejected Bass account commit-email attribution. No accounts, access grants, billing, domains or infrastructure were added.

Live verification: existing Google sign-in with the site owner reached the new Opening workspace state, then the Studio shell and real calendar records. Month/List switching succeeded; the dark List focus overlay used rgb(43,43,47) with rgb(243,243,245) title text. Month view was restored. No browser console errors were captured, and the deployment-scoped error/fatal runtime-log query returned no matching entries during verification (this is a limited smoke check, not a long-term monitoring guarantee). The new animated hiker itself was previously reviewed in local light/dark responsive previews.

Rollback source/deployment: `699f022529cff349323ce92874d5049c25c04a97` / `dpl_6yYZ1Tenkdp71ynvPcubGWLdLTgx`. Retain the rejected `dpl_3xWwSdEna3wfVJvC6QTmQF345g87` only as a diagnostic record. This documentation follow-up does not require another deployment.

### Content-area mascot placement correction

The hiker now renders only inside the pending Studio records area, below the visible command bar and global navigation. WorkspaceOpening defaults to a quiet text-only access fallback; its content variant renders a section (not a nested main), omits the duplicate brand and says Loading records. Studio renders it only while loading without data/error. Cached records remain visible on refresh, and existing error/retry states retain precedence. No authentication/readiness behavior changes.

Validated with delayed synthetic Studio responses: toolbar/navigation remained visible with the content mascot, then the calendar replaced it without an extra delay. npm run check passed. Publish this source through the authorized existing Vercel-owner GitHub account; previous live rollback is `3d2a82636083696b2bc7580059ca4339d9d67fdf` / `dpl_Ba5Kitpm4eZp7z2TuoaQ7whN55ju`.

Content-loader placement is now LIVE: source `45c2ef33356cf71f638e574b0cb3fa5c034fc700`, deployment `dpl_7LPT3iBrqyNi9jBDAjfZH81joNnp`, READY with existing custom domains assigned and no alias error. Live authenticated reload confirmed no full-page mascot, then the hiker inside Studio below the visible toolbar with Loading records, followed by the calendar replacing it. Deployment-scoped error/fatal query returned no entries during this smoke check. No record writes. Prior rollback: `3d2a82636083696b2bc7580059ca4339d9d67fdf` / `dpl_Ba5Kitpm4eZp7z2TuoaQ7whN55ju`. This documentation follow-up requires no deployment.

### Published — AI Workforce

Existing Vercel project production source `5190219f1397281d365e21cdf5de26e645c4bc11` / deployment `dpl_EHcDWdf4LZLuArzXQ8LTRHGQVMvJ` is READY with existing aliases and no alias error. PR #24 was merged through the user-authorized existing Vercel-owner GitHub account. No infrastructure/billing/access/Apps Script change or data migration. Reused Tracker/Team Directory/permissions/Operation Log processing.

Live attended task assignment → real bilingual caption return → asynchronous delivery update → source readback passed. Work remains for human review; no social publication or business-status completion. Hourly local workforce heartbeat is configured, and a separate acceptance task awaits its first run. Scheduled unattended execution and direct remote MCP authentication are still unverified; retain the visible unverified status. See DEVELOPER-HANDOFF.md and docs/workforce/README.md. Rollback: source `45c2ef33356cf71f638e574b0cb3fa5c034fc700` / deployment `dpl_7LPT3iBrqyNi9jBDAjfZH81joNnp`. This record requires no deployment.

### Published — Studio graphics upload and review, 1 December 2026

PR #26 / production source 92ebda73e804cec2b9be2f0dec97707dcdb24207 is READY as dpl_4GuNCRryPSQk32gw7Q26i2QDTnyi. Existing planner.localalike.com, go.localalike.com and project aliases are assigned without alias error. Merged and deployed through the existing user-authorized naraitruk1234-pixel identity. No new account, service, secret, scope, billing, domain or Apps Script deployment.

The release extends existing private Blob uploads with kind=studio and server-derived still-image previews/thumbnails. Creative adds ordered graphics, immutable replacement versions, pinned version feedback, resolve/reopen, reversible removal/restoration and role-scoped graphic approval. First authorized use creates the additive studio_creative D1 table; existing Planner/KPI Sheets and source record values are not migrated or overwritten. See docs/studio-creative/README.md for exact limits and separation of graphic approval from captions/publishing.

Verification: npm run check passes, including production build and the real SQLite/sharp creative regression. Local isolated browser checks covered light/dark layout, ordering, pinned feedback, approval and removal/restoration with synthetic images. Live authenticated Studio opened saved content M130 → Creative; Graphics loaded its empty review state and Upload images was enabled, confirming the new route/D1 schema and configured private upload path. Browser error log had no captured entries in this bounded check. No live campaign assets or synthetic business records were created for testing; a real production Blob upload has not been exercised by this release verification.

Direct Meta publishing, platform-specific publish jobs, video/Reels, automatic Drive archival and five-day deletion remain inactive. Existing Final URL/Drive links and content/task posting semantics are unchanged. Retain all originals and review metadata. Interrupted attachment can be recovered during the current review session; unfinished/uncertain uploads remain charged and must be reconciled rather than deleted or blindly repeated.

Rollback application source/deployment: 5190219f1397281d365e21cdf5de26e645c4bc11 / dpl_EHcDWdf4LZLuArzXQ8LTRHGQVMvJ. Code rollback does not delete the additive review table or Blob files; preserve new review data. This documentation-only release record needs no deployment.

### Published — attended FB/IG feed publishing, 1 December 2026

PR #28 / application source 820889e3449284de6d5d6f05ec91aa73911cde6b is READY as dpl_Hbo7PpXBYGtctAEGu2S5X3d4pcdx. Existing planner.localalike.com, go.localalike.com and project aliases are assigned without alias error. Release used the existing authorized Vercel-owner GitHub identity. No new paid service, account, secret, domain, scheduler or Apps Script deployment.

Studio Publishing now has per-destination caption/image review, explicit publication confirmation, signed approved-media ingestion, resumable attended steps, live receipt verification, safe link saving and duplicate-prevention holds. Existing D1 stores the additive studio_publishing table/index; active source/graphic edits and whole-content Mark Posted are gated appropriately. See docs/studio-creative/PUBLISHING.md for permissions, exact limits, ambiguous-response recovery and retained files.

Verification: npm run check passes with real SQLite/sharp publishing tests and synthetic Meta responses. Isolated browser tests verified review performs no public write, explicit confirmation, independent FB/IG state, simulated carousel completion and dark phone-width layout without horizontal overflow. Live authenticated Studio M130 → Publishing loaded the real connected accounts and owner publishing controls; all selected Page/IG destinations reported Needs authorization and stayed disabled. A bounded browser error-log check returned no captured entries. No real content files, publishing jobs or public social posts were created in the live smoke check.

Opened the new Authorize Meta publishing link to the existing Facebook Login for Business flow and stopped before Continue. The explicit scope request contains pages_show_list, pages_read_engagement, pages_manage_posts, instagram_basic and instagram_content_publish. Owner consent remains pending; no grant, App Review bypass, permission configuration, credential rotation or Page selection was accepted by the agent. Once the owner completes Meta approval, return to Publishing and refresh access before selecting an approved real pilot. If the OAuth state expires, reopen Authorize Meta publishing. A READY code release is not proof of a real Meta publication.

Scheduling, videos/Reels/Stories and automatic five-day deletion remain inactive. Originals, thumbnails and review history remain retained. Rollback application source/deployment: 92ebda73e804cec2b9be2f0dec97707dcdb24207 / dpl_4GuNCRryPSQk32gw7Q26i2QDTnyi. Preserve publishing receipts/leases and assets across a code rollback; never replay an uncertain public write. This documentation-only record requires no deployment.

### Owner completed Meta publishing authorization

Owner returned after completing the Meta consent flow on 1 December 2026. The callback reached Connections with the connected confirmation. Refreshed the live Studio Publishing capability check: Facebook selection is enabled for all four selected Pages, and Instagram selection is enabled for @localalike and @local_aroi. No Needs authorization warnings remain. This resolves the pending owner-consent note above; there is no deployment or credential configuration change in this follow-up.

No publishing destination was selected, publishing job created, content/asset changed, or public social post sent in this verification. The example content still requires uploaded/approved graphics before its publishing review can proceed. Live token/account-readiness verification is complete; a real Meta publication remains untested until an explicitly selected human-approved pilot. Preserve that distinction.

### Published — AI marketing team and Coordinator requests

PR #31 / production source `8b1861167eb4042a4a9f68b023f8b086746fb879` is READY as `dpl_6ZBCKyXaUZZPPJzs8Yg5oY2qZfkf`; existing canonical/tracking aliases assigned, aliasError null. Released through the existing authorized naraitruk1234-pixel account. Existing Studio publishing release is retained. No infrastructure, database, scope, billing, secret or Apps Script change.

Five active roles, P’A/A human creative ownership, current-directory Coordinator email preparation/evidence and received/verified stages, CI/asset quality reports, and ad-spend approval boundaries reuse Tracker and permissions. Existing hourly desktop heartbeat updated, no duplicate scheduler. Live page confirms five role cards; synthetic local browser request/verification/return and full npm run check pass. No actual team request or ad spend was sent during setup. Unattended execution/email remain unverified and visibly labelled. See docs/workforce/README.md.

Rollback: `820889e3449284de6d5d6f05ec91aa73911cde6b` / `dpl_Hbo7PpXBYGtctAEGu2S5X3d4pcdx`. Retain Tracker messages, provider receipts and all existing graphic/publishing records. Documentation follow-up requires no deployment.

Live setup readback: four standing specialist/Coordinator charters saved; current CI attached to Quality, existing Social duty preserved. A conflicting/missing directory contact blocks the affected requests. User clarification requested; no guessed address or external email. The existing desktop workflow must honor this hold and recheck current mappings.

The owner subsequently confirmed one central mailbox, bass@localalike.com, for all Local Alike task emails. This supersedes the earlier mapping hold. Coordinator keeps the named existing planner data owner while routing to the confirmed shared mailbox; no private contact correction, new scope or account was needed.

Final team routing release: PR #33 / source `b93fef70633ccf69c29b5d9fea1720a5b07677cd` reached READY as `dpl_VXjMLxGgn3jzZMqtDZ8GdMvBTGJX`; existing aliases assigned, aliasError null. Live authenticated Coordinator role text confirms all Local Alike task emails route to bass@localalike.com, retaining named planner ownership. The owner’s central-mailbox clarification is saved/read back on the Coordinator charter and the existing hourly local workflow was updated accordingly. Earlier A/Bow contact holds are superseded; no Team Directory values, access or scopes changed. No external email was sent during setup, and unattended pickup/email remain unverified. Full npm run check and focused shared-mailbox/receipt-attribution regression pass.

Immediate rollback is source `48996929675e9437c1e367acc64c52c8f9f3938d` / `dpl_9vHDJ5xmKqopG1MgAnBpyhg5a962` (intermediate ambiguity guard); the five-role feature rollback before team changes is `820889e3449284de6d5d6f05ec91aa73911cde6b` / `dpl_Hbo7PpXBYGtctAEGu2S5X3d4pcdx`. Preserve the owner-confirmed mailbox instruction even if code is rolled back, and retain all Tracker/graphic/publishing history. This documentation-only record needs no deployment.

### Published — four additional review-only workforce profiles

PR #35 / source `3a6179439ebaa37e7920a67737073c87ae5d3aa3` reached READY as `dpl_BKBB3EVPcmh4c7pz9sscumMmiD6U`; existing aliases assigned, aliasError null. Live authenticated AI Workforce confirms Join-tour Manager, Marketing Project Manager, Marketing Fund Outreach, and Proposal and Fund Manager, each awaiting owner task review. Role details explicitly authorize no assignments/execution until that review. No Tracker write, charter, email, access, account, automation activation or paid service was created. npm run check passed.

Rollback: source `b93fef70633ccf69c29b5d9fea1720a5b07677cd` / `dpl_VXjMLxGgn3jzZMqtDZ8GdMvBTGJX`. Existing workforce history/assignments are unchanged. This documentation-only release record needs no deployment.

### Independent project team maps — 1 December 2026

PR #36 / source a6be785f5a0ab14e069eabc4562f5cffd9ab655d is READY as dpl_9Z4n44krzUMpbBR5d3thbyA3FJ8f; canonical and tracking aliases assigned, aliasError null. Team roster and coordination layout use additive project_team_maps in the existing D1 database, independent of tasks and creator collaborations. Profile images are small raster avatars, retained privately with the roster. No new scopes, account, paid service, scheduler, email, source formula or Apps Script deployment. Project membership grants no permissions; source directory contacts are resolved with current viewer rights and excluded from public project shares.

Full npm run check passed with the latest workforce-profile changes included. Synthetic API/SQLite checks cover auth/write boundaries, cycles, opaque references, redaction, conflicts and body limits; browser fixture checks cover drag/keyboard movement, arrange, coordination links, photo save/reload, light/dark and phone layouts. Live PRJ036 Team opens and both source directory lists load. No real person was added or task created in production. See docs/studio/PROJECT-TEAM.md. Layout follow-up deployment is recorded below when verified.

Rollback before this feature: source 3a6179439ebaa37e7920a67737073c87ae5d3aa3 / dpl_BKBB3EVPcmh4c7pz9sscumMmiD6U. Preserve project_team_maps, Tracker, graphics, publishing records and shared-mailbox routing during rollback.

Final team-map layout release: PR #38 / source 2484a8e2135ee594bf2147531c1ce0ec875cea96 reached READY as dpl_AFC9VTwdepLn7pEf1MrKAdmqCPez, existing aliases assigned, aliasError null. Live authenticated project Team panel loads with bottom controls visible; local dialog fixture also verifies narrow-screen controls. Full checks passed for the layout source; only the other chat's documentation record was added during rebase. No real roster writes, contact messages or public sharing changes were made. Retain the team table on rollback to pre-feature 3a6179439ebaa37e7920a67737073c87ae5d3aa3 / dpl_BKBB3EVPcmh4c7pz9sscumMmiD6U. This documentation-only update does not require deployment.

Team contact-name pairing correction: the project roster now reads canonical Active Members names; formula Display Name is a legacy fallback only when the canonical column is absent. Live directory inspection confirmed the saved member email was correct but a stale calculated name made the Team picker pair it with another member. No Sheets, formulas, permissions or existing roster identities are edited. Full checks and a swapped-name regression pass. Pre-fix application rollback is source 2484a8e2135ee594bf2147531c1ce0ec875cea96 / dpl_AFC9VTwdepLn7pEf1MrKAdmqCPez; that version retains the pairing bug.

Verified contact pairing release: PR #40 / source 44e8bc91f3f240922bca936f84404ed246328743, READY deployment dpl_85FBe4q8KJEbf8Breu5RxnvBjT1a, existing aliases assigned and aliasError null. Live Team picker Bass now visibly resolves to bass@localalike.com. No real roster, source cells, formulas, permissions or messages changed during verification. Checks and swapped-name regression passed. This release record is documentation only.

Project roster/creator update: direct project_creator_links is additive in existing D1; Team cards and Creators links are separate. One project-footer Save Changes covers both plus ordinary fields. Existing legacy Team creator data is retained and shown under Creators; no tasks/content/collaborations are created. Existing project/UGC permissions, source save queue and public share allowlists remain. No service/account, scheduler, email or Apps Script deployment added. Pre-change rollback is application source 44e8bc91f3f240922bca936f84404ed246328743 / dpl_85FBe4q8KJEbf8Breu5RxnvBjT1a. Retain project_team_maps and project_creator_links when rolling back.

Verified separate creator links/shared footer save: PR #42 / production source d32feacf4db704fc8a39dadbaf4a5d17098cd93b reached READY as dpl_BJZkG8j1p3bFqvToQJ1jf9hpqVVb, existing aliases assigned, aliasError null. Live PRJ035 retains its Team member and avatar/email; Save team is absent. Both creator selection and Team layout edits activate footer Save Changes. Live drafts were reset and no actual roster/creator record was changed; persistence/failure/readback were verified with the actual editor and synthetic API fixture. Full checks and direct-link/legacy preservation regressions pass. No new public sharing, access grant, task, content, collaboration or message. Documentation follow-up needs no deployment.

Standalone-task/save recovery change: owner confirmed T456 stays standalone. Existing unlinked Tracker rows may change status; new/broken links remain guarded. Narrow recovery retains the original request ID/payload, source unique-ID validation, script lock/cache and expected old status; uncertain creates and multi-step posts cannot replay. Validation occurs before new receipt claims, and old applied edits can be reconciled by readback. No journal/receipt deletion or task duplication. Backend rollback before the change is existing Planner deployment version 36, deployment ID/URL unchanged. Application rollback before the change is d32feacf4db704fc8a39dadbaf4a5d17098cd93b / dpl_BJZkG8j1p3bFqvToQJ1jf9hpqVVb. Preserve save receipts, Creator links, Team and all source history.

Recovery follow-up: legacy Related Record Type `General` with an empty reference is also standalone. Status-only existing-task validation and original-request recovery recognize it; nonempty invalid references remain blocked. Initial retry surfaced this concrete category error rather than the old uncertain-save message.

Release record (1 Dec 2026): PRs #44/#45 merged. Production application source `4417f55eeced11380755e0443d415a2bd602be78`, deployment `dpl_8aU5WjvGWYBa2k2nXTm1mLBoZAJk` READY with planner/go production aliases and no alias error. Existing Apps Script deployment advanced from version 36 through 37 to version 38; deployment ID, URL, execute-as account and access settings retained. Live source patched narrowly, preserving unrelated live code. Full `npm run check` passed after the legacy General follow-up.

Live recovery verified: original T456 background-save item now Saved; editor shows Completed. The original queued request was retried, with no replacement task or invented project relationship. Existing legacy General category and empty reference retained.

## Shared team and access directory (1 Dec 2026)

Team Management now contains Directory and Access tabs; existing /roles remains an access deep link. The email-keyed joined roster shows team profiles without granting sign-in or pages. Access managers explicitly control Allow sign-in and granular overrides; removing access retains the team profile. Role saves first ensure a unique directory identity. The explicit Match existing access profiles operation backfills existing access-only identities without changing grants, existing names, status or other profile fields. Unknown names use the known email, never a guessed name.

Assignment schemas and recipient lists use canonical Active Members plus Active status, refreshed from Team Directory; stale Display Name formulas no longer define assignment choices. Duplicate names are excluded from new assignment choices, duplicate emails block access reconciliation. Existing source IDs and formulas remain retained; only a missing single-row Display Name formula may be extended from its existing template. Apps Script dispatch/helpers must be deployed separately, preserving the current deployment URL.

Pre-release rollback: application `4417f55eeced11380755e0443d415a2bd602be78` / `dpl_8aU5WjvGWYBa2k2nXTm1mLBoZAJk`; existing Apps Script version 38. No new scopes, accounts, databases, or grants are part of this release.

Verified release: PR #47 source `879ce6564772fd669ed80bfd3aabade8f3cb7469`; production `dpl_ErHQZUUBgrhfyMfRQgXB84i1G6hA` READY with planner/go aliases and no alias error. Existing Apps Script deployment advanced 38 → 39, same URL/account/access. Live source was narrowly patched and read back exactly, preserving unrelated live code. Owner-requested roster reconciliation completed; Directory and Access both show 14 identities, including no-access profiles and the existing agency without email. Six existing access-only accounts received email-keyed source profiles; their access rows and page counts remained unchanged. The reported new member is Active, appears in Assigned To, and was successfully selected in an unsaved form; no task or notification was created. Full npm run check passed before merge.

### Coordinator-only scope — 2 December 2026, pending release

Planner tasks/notifications replace outgoing Coordinator email; incoming Local Alike work in bass@localalike.com is approved for triage and internal next steps. All other roles remain paused. No infrastructure, paid API/credits, permission or Apps Script changes. Rollback before release: 879ce6564772fd669ed80bfd3aabade8f3cb7469 / dpl_ErHQZUUBgrhfyMfRQgXB84i1G6hA. See the handoff for activation and verification state.

### Coordinator notifications live; Coordinator-only heartbeat enabled

PR #49 source bb9ea6978c999f33a78f6e4cc0e092603a521ce1 / dpl_A5TgyieqU8sbexvS151A4zoZHiWD READY with existing aliases. Live owner task notices and exact task URL navigation observed; isolated update/unread/readback cycle passed. T463 approved scope saved/read back. Existing local heartbeat rewritten to Coordinator only and ACTIVE hourly, new-email cutoff 2026-12-01 17:43:26 UTC. All other AI roles/publishing paused. Incoming inbox read works separately; full unattended email intake remains unverified. No outbound email was sent. See the handoff for delivery limits, rollback and the PR #50 viewport follow-up.

PR #50 viewport follow-up is READY: b5054610216f75504b9f9b64f4f71c07303be083 / dpl_DATPXciiq1rwRXqHpykZMjfADoaH, existing aliases assigned and aliasError null. This source also retains the Coordinator-only role text and private notifications.

## Link Tracker optional associations (2 Dec 2026)

New tracking links may reference one unposted content record, one Active project record, or neither. No-Asset content is allowed; Posted/Published content and non-Active projects are omitted and rejected on new association saves. Source category/page permissions and unique permanent IDs are checked on the server. Manual URLs do not require the source backend. Existing tracked URLs, UTMs, click history and redirects remain intact.

An additive `tracked_link_associations` table stores the selected permanent record ID/type, transactionally with the link insert; legacy planner_row and association snapshots remain supported. The table is created idempotently on the existing database. No Apps Script release is required. Rollback application: source `b5054610216f75504b9f9b64f4f71c07303be083`, deployment `dpl_DATPXciiq1rwRXqHpykZMjfADoaH`; leave additive association rows intact if rolling back.

Link Tracker release verified: PR #52 source `1ec37cae04138f92c2b2c3e0b24335c87638e590`, production `dpl_Qd6kK7QJf286WK8JMaqFuRzg6hTW` READY with existing planner/go aliases and no alias error. Full npm run check passed after integrating current main. Live authenticated UI loaded content/project groups, selected an active project and switched back to No association. Existing history loaded with the same link count and sampled click totals as before release. Creation of all three variants and stale/permission rejection were verified against real isolated SQLite; no synthetic public URL or live click was created. No Apps Script, scheduler, access or secret changes.

## Link association lifecycle correction (2 Dec 2026)

Link Tracker now uses Studio’s Projects category and ongoing lifecycle, including blank legacy status as Studio does, and excluding Inactive/held/finished/cancelled projects. Tour/exhibition rows no longer appear under Projects. Local is Calling was observed as No status in Studio’s Ongoing picker; its saved source status was not changed. Content eligibility excludes terminal/completed/cancelled/archived/published statuses, legacy Thai published/cancelled labels, normalized invisible characters, source-configured completed statuses and existing FB/IG post URL evidence. Server validation uses the same choices. No-association creation stays independent of source reads. Previous literal-Active filter and cancellation omission were incomplete; these regression cases are now covered by isolated SQLite route tests.

Rollback before correction: source `1ec37cae04138f92c2b2c3e0b24335c87638e590`, deployment `dpl_Qd6kK7QJf286WK8JMaqFuRzg6hTW`. No source-record status edits, Apps Script release, access grants, schema or scheduler changes.

Lifecycle correction verified: PR #54 source `0617c03dd848fc2eee0bd0f444b29cfc58849140`, production `dpl_DRhkaAVyoBQdwjpjQgqcPJwmLCFe` READY with canonical/tracking aliases and no alias error. Full npm run check passed. A previously offered content record was confirmed Cancelled in its live editor, then absent from the corrected selector. The owner-reported missing project was present and selectable after release, matching Studio’s ongoing-project list; tour rows were absent from Projects. No live tracking URL or source-record change was created during verification.

## Link library and branded QR (2 Dec 2026)

Type-first creation offers unfinished Content, ongoing Projects, Join tours and Exhibitions (including the native Exhibition source), plus Unlinked. Category permissions and lifecycle checks apply on the server. New links have a manual title and opaque automatic lnk ID. Titles can be renamed without changing URLs or click history. The compact library groups by permanent record kind/ID; legacy planner-row groups retain snapshots and genuinely unlinked links remain Unlinked.

Creation transactionally adds tracked_link_details (title, association kind/snapshot and account-scoped request receipt) on the existing D1 database. The old association table retains content/project compatibility. Retrying the same request recovers its original link; changed payloads are rejected. Keep both additive tables on rollback. No Apps Script, permissions, infrastructure or scheduler change.

The authenticated QR route generates a rounded, branded 1200px PNG from the stored tracking URL, with black/white modules and solid/transparent background. The supplied logo is a local asset; no external QR service receives URLs. Creation opens copy/export automatically; existing links have the same share dialog. QR reads never record tracking clicks. qrcode and Sharp run server-side; jsQR is test-only.

Validation: full npm run check, focused lint, isolated SQLite create/replay/rename/group/permission tests, QR decoding for short/long URLs in all four modes at 1200/320/256px, browser fixture creation/copy/download and responsive light/dark review. Pre-release rollback is source 0617c03dd848fc2eee0bd0f444b29cfc58849140 / deployment dpl_DRhkaAVyoBQdwjpjQgqcPJwmLCFe. Publication is recorded separately after READY verification.

Live follow-up: PR #56 / source 9d72a93a49f1f360ab3d2017ef59ab3bb1e28dae deployed READY as dpl_3S8V8z5vpapbPtWbq8gX51NwzL8i with canonical/tracking aliases and no alias error. The live rounded QR rendered and downloaded, but the source picker exposed a missing optional Exhibition sheet in this workspace. The correction reads the dedicated Exhibition source independently and tolerates only that specific missing-sheet response; Project-backed exhibitions and all other authorized lists remain available. Unexpected source failures remain errors. Regression coverage includes both native exhibitions and a workspace without that sheet. No sheet is created or permission changed.

Link library release verified: PR #57 source be48f1cf92bc9221c23b6d1d7666ca252bf80397 is READY in production as dpl_8GfrTkxG44eYRyL6AUqhyGcatPZv, with planner.localalike.com/go.localalike.com aliases and aliasError null. Full npm run check and focused lint passed. Live source loading completed and the owner-reported project was present/selectable; tours appeared separately and the available Project-backed exhibition loaded despite the missing dedicated sheet. Existing library/history loaded. Live black and transparent-white branded PNGs were downloaded and independently decoded to the original stored tracking URL. Phone popup was within the viewport with no horizontal overflow. Creation/replay/rename were tested in isolated SQLite and the creation popup in a synthetic browser fixture; no live test link, title edit or source-record change was made. Rollback to the pre-redesign source 0617c03dd848fc2eee0bd0f444b29cfc58849140 / dpl_DRhkaAVyoBQdwjpjQgqcPJwmLCFe if needed, retaining additive link metadata/association tables and all new rows.


## Workforce owner controls — 2 December 2026

PR #59 / main source `402c841df8e70cbd739b806ac04026fd225c4453` deployed READY as `dpl_AqZfDSZgAQay4XnC5w29p3YNVQcR`, with canonical/tracking aliases and aliasError null. Adds a daily unanswered-question inbox with exact task-linked owner replies, owner-only persisted agent switches, per-agent assignment shortcuts and optional definition-only review. Existing Tracker, permissions, logs and optimistic request recovery remain; no new database, access, paid API or scheduler. The existing hourly desktop workflow was updated to read saved switches before pickup/consequential actions, route answers through Coordinator, apply proactive gap resolution across all projects and return definition proposals without executing underlying work.

Validation: full npm run check and focused ESLint passed, including pause enforcement, owner-only/stale/replayed switches, independent question replies/notification clearance, and definition-only Quality proposals. Live owner page loaded the answer inputs and all nine switches with four approved roles on and other roles off. Control write/readback verification is recorded below after completion. This release does not prove a new unattended agent round trip or continuous desktop availability. Pre-release code rollback: main `aa81df5ec00f6dd6985ad1646609c859df09d91e` (last code-bearing source `be48f1cf92bc9221c23b6d1d7666ca252bf80397`) / deployment `dpl_8GfrTkxG44eYRyL6AUqhyGcatPZv`. Retain all new task questions, replies and switch history; rolling code back requires aligning the existing worker prompt so saved Off controls are still respected.

Live control acceptance: Research was switched Off, acknowledged and read back Off from the source, then switched On and read back On; other role states stayed unchanged. The direct Research assignment button selected that role and expanded the correct form, exposing both optional definition review and direct queue actions. No live test task, fabricated question/reply, business deliverable, external email, ad or post was created. New reply/definition submission round trips are covered by the isolated service/server checks, not claimed as live worker execution.

## AI workspace and Coordinator command panel — 2 December 2026

The AI page now prioritizes workspace counts, pending decisions and selectable agent cards, with compact role icons, enabled/paused states, a focused task queue and progressive disclosure for ownership/execution details. Light/dark tokens, touch targets and reduced-motion/transparency/contrast alternatives remain. Existing agent switches, inbox replies, assignment/definition forms and deliverable approval actions use the same service and permissions.

A bottom-right AI command launcher opens a modeless, anchored Coordinator conversation. It selects the existing control/standing Coordinator task by default, permits switching among existing Coordinator tasks, displays actual attributed activity, and saves commands with the existing message action and current expected Remarks. A stable request body/ID is retained after uncertain saves; retry recovers the same message and other writes stay locked meanwhile. Commands are limited to the server's 3000 characters. Read-only users can inspect activity but cannot send. Enabled does not imply live presence or instant replies; no LLM/provider, paid service, new execution authority, email, scheduler, schema or Apps Script change is introduced.

Validation: focused lint and full npm run check; synthetic browser save with interrupted acknowledgement then identical replay produced one saved message, and desktop/light/dark/phone, focus, dismissal and panel bounds were reviewed. Live deployment verification is recorded after publication. Pre-release rollback: source 402c841df8e70cbd739b806ac04026fd225c4453 / deployment dpl_AqZfDSZgAQay4XnC5w29p3YNVQcR; retain all messages and saved agent controls on rollback.
