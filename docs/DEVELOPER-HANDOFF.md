# Local Alike development handoff

This is one private GitHub codebase for ChatGPT, Claude and other development tools:
https://github.com/Bass-LocalAlike/localalike-planner

Read AGENTS.md and docs/migration/CUTOVER.md first. The production branch is main; use feature branches and pull requests for further development. Do not build a separate copy in ChatGPT Sites or another AI product.

## Runtime

- Native Next.js on the existing Vercel localalike-planner project in bass19. Canonical domain: planner.localalike.com. Public tracking: go.localalike.com.
- Existing Cloudflare Free Worker localalike-planner provides the signed D1 bridge. Database: localalike-planner-db. Keep account, Worker and database IDs in the committed target manifest; do not create duplicates.
- Private Vercel Blob stores new files. The original Site retains original uploaded files and encrypted history. A fixed-origin fallback keeps archived private file access behind the original authentication checks.
- Google sign-in accepts only existing, verified-email members. Preserve permission overrides; signing in never creates a member.
- Google Apps Script remains the shared Sheets backend for Planner/KPI, Sales Master and UGC. Apps Script source in this repository must be deployed separately to the existing Google deployment. Do not regenerate secrets or create a replacement sheet/project to fix a connection.

## Working locally

Use Node 24 and npm ci. npm run dev starts native Next; npm run build performs the production build and strict TypeScript check. npm start serves a built app. Commands ending in :legacy are historical Sites tooling, not the production workflow.

Local authentication/data access requires explicitly configured server-only settings in an ignored .env.local. Never copy secrets into chat or source. Use the hosting platform's authenticated environment tooling. A separate local/staging callback must be registered before using Google login on another origin; do not loosen the fixed AUTH_URL policy.

Server setting names: PLANNER_RUNTIME, AUTH_URL, AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET, PLANNER_DATABASE_BRIDGE_URL, PLANNER_DATABASE_BRIDGE_SECRET, BLOB_READ_WRITE_TOKEN, META_ENCRYPTION_KEY, PLANNER_WRITE_URL, PLANNER_WRITE_SECRET, SALES_MASTER_URL, SALES_MASTER_SECRET, UGC_API_SECRET, TRACKING_BASE_URL, PLANNER_LEGACY_ORIGIN. Scheduler settings are documented in the cutover record. Values belong only in managed settings or ignored local files.

## Checks and deployment

Run npm run check (includes the production build before real-server tests). Tests exercise save ordering/recovery, Sales Master workflow/dropdowns, Google authentication, private upload authorization/quotas, signed data transport and archive routing. Add focused tests for meaningful changes; no broad UI rewrite is required for infrastructure work.

Merge reviewed changes into main, explicitly deploy that commit to the EXISTING Vercel project using the authenticated Vercel connector or CLI, and verify Vercel reports READY. Automatic Git deployments are not connected: the existing Vercel GitHub installation does not include this repository. A merge alone does not publish. Do not add a new GitHub app scope without the owner’s approval. GitHub is authoritative; an AI chat's memory is not a deployment record. Keep PRs, migration status and rollback instructions accurate. If the Git integration needs repair, reconnect the EXISTING Vercel project to this repository rather than creating a duplicate.

## Data and operations

The owner chose fresh integration connections after losing the original encryption key. Old ciphertext was not imported as if it could decrypt with a new key. The original Site remains an independently authenticated retained archive. Do not delete it or its credentials, objects or encrypted state. A complete independent native export of old encrypted data/objects has not been obtained.

Final complete exports of the transferable tables are outside Git, in the protected private migration directory recorded in CUTOVER.md. Every row is read back before accepting a restore. Do not blindly replay old outboxes or replace new production data with an earlier export. Database rollback requires explicit reconciliation after new writes.

Known historical KPI items awaiting source review are data-quality decisions, not permission to approve new values. Preserve pending journals and targets. Background refresh must remain approved-only and must not run two schedulers at once.

## UGC generation development — 30 November 2026

The confirmed-collaboration preview/generation slice and acceptance tests are documented in `docs/ugc-integration/GENERATION.md`. Existing Apps Script releases are Planner 36 (previous 35) and UGC 4 (previous 3), original URLs/settings preserved. UGC is missing the shared `UGC_RELATIONSHIP_SECRET`; owner private credential entry must match Planner before the signed gate allows native generation. Do not reset secrets, bypass readiness or invent a project association. Live business generation has not been run.

Signing follow-up: the owner has saved the UGC relationship signing property (minimum length confirmed), but live signed verification still fails. Read the fixed readiness explanation in the published workflow before requesting another credential change; do not assume the property is still absent. The safe diagnostic never returns arbitrary backend error text or credential values.

## Shared interface — light and dark

See `docs/DESIGN-SYSTEM.md`. Appearance is controlled by next-themes in the root layout and the header Appearance menu; semantic tokens in `app/design-system.css` serve every module. Keep body/content surfaces opaque, preserve category colors as data, and use semantic tokens for future styles. Contrast checks run in `npm run check`; exercise desktop/mobile navigation and both palettes after shared layout changes.

UGC signing was subsequently verified through the live generation preflight, which advanced to the missing-project-association check. The owner chose to leave the existing BanBat collaboration without a project. No content/task generation was performed for it. Earlier missing-signing notes describe historical states.

## Studio compact calendar — 30 November 2026

Studio now uses a compact command bar with hover-preview/click-pinned Filters, Overview and Options. Finished calendar work is grouped into accessible count popovers; active daily/timeline overflow opens in floating lists. View switching, search, detailed filters, editing, date movement, printing and permissions retain existing callbacks. Neutral calendar surfaces replace solid category/status fills, and dark finished-card/detail-panel contrast is corrected. No Apps Script or data migration is needed.

Validated with a read-only synthetic busy month, desktop and phone widths, light/dark history contrast, Month/Week/List controls and the existing detailed filter sheet. `npm run check` passes, including the new history-preservation/lane-recovery regression. Publish through the same explicit main-commit Vercel deployment process above; rollback is the preceding shared-interface release, main `0761afa951169df8780353e033321642ecd60bba`, deployment `dpl_DrQ6aQVYQqC61GHtC6iV64gtod7j`.

Studio spacing follow-up: quiet month weeks now size to their content, while reclaimed row allowance increases visible unfinished task/content titles in busy weeks. Readiness uses blue soft surfaces/edges again; urgency and blockers retain semantic amber/red/purple indicators. Category dots remain separate from workflow signals. The layout regression also covers mixed quiet/busy and uniformly busy months.

Studio visual follow-up: the calendar now uses borderless softly filled event chips, faint day/week dividers, tinted project ribbons and unboxed status icons. Blue/lavender/amber/red surfaces carry readiness/blocker/attention meaning; neutral drafts stay quiet. Timeline progress text is available in details instead of repeating across every week. No layout allocation or record behavior changes. Verified light/dark desktop and phone-width rendering; npm run check passed. Previous production rollback: `ab833e55eee1ceaead7bc0d97815564761a0b0aa` / `dpl_GiyCMkMBLxA5rEwjtJZmE24sV2CD`.

## Compact global navigation and quieter boundaries — 30 November 2026

`app/navigation/compact-chrome.css` and `CompanyNavigation` provide an icon-only desktop rail, floating section menu with hover preview / click pin, automatic dismissal after page selection, current-page dropdown and on-demand page search. The canvas always reserves only the rail; mobile uses the existing drawer/focus containment. The old persisted expanded-sidebar setting is intentionally ignored, and menu pinning is temporary. Shared semantic colors and styles reduce panel/control/table borders while retaining focus, invalid and increased-contrast states. Duplicate Studio/UGC headings and generic UGC intro text are reduced; financial/reporting explanations remain.

Validation: npm run check passed. Read-only browser checks covered desktop light/dark Studio and UGC surfaces, menu selection/dismissal, pin/unpin/outside click, keyboard entry/Escape focus restoration, Cmd-K search and phone drawer selection/scroll restoration without horizontal overflow. No records or permissions changed. Prior rollback source/deployment: `03e7c799f2b508c158a23585c6b8602f35938185` / `dpl_HrRV19m6zG8RqX3aUbU1NZ9Ldo6o`.

Calendar control corrections: tooltip portals now define their own opaque theme surface/padding and use the normal Radix arrow, avoiding transparent labels/black arrow artifacts. The native Studio view selector has a separate non-interactive chevron with reserved padding. Calendar date headers reserve 28px so the today badge clears the first timeline ribbon. Read-only browser checks confirmed a 4px date/ribbon gap, styled light/dark tooltips, view switching and no phone overflow. npm run check passed. Previous rollback: `699f022529cff349323ce92874d5049c25c04a97` / `dpl_6yYZ1Tenkdp71ynvPcubGWLdLTgx`.

### Pending publication — calendar control fixes

PR #14 / source `ac05451c241c025ae88e808c453a147e44a7ecd0` is merged and locally passes npm run check, but is NOT live. Vercel rejected deployment creation with `api-deployments-free-per-day` (402), reporting the daily limit reached and a 24-hour retry interval. No deployment was created. No existing authenticated Vercel CLI fallback is installed/linked locally. Do not create another project or change billing/access to evade the limit. Once the limit resets (or the owner explicitly resolves it), explicitly deploy the current main source to the existing project and verify READY plus the tooltip, selector and date/timeline gap. Last confirmed live release remains `699f022529cff349323ce92874d5049c25c04a97` / `dpl_6yYZ1Tenkdp71ynvPcubGWLdLTgx`.

### Pending publication — walking startup loader and list hover contrast

The full-page startup fallback now shows a small inline SVG boy walking uphill, with alternating limbs and a gentle bob. The server streams the public illustration while the existing authentication gate resolves; protected children remain gated. The same fallback stays visible during client access loading and leaves immediately after a successful authenticated payload, with no minimum delay. Failed/timeout access shows a still illustration and Retry; reduced-motion disables walking and the short shell reveal. Ordinary internal page navigation retains its existing behavior.

Studio List hover/focus overlays now use semantic theme surfaces instead of inverse category backgrounds, including readable titles, metadata, action buttons and completed status labels. Read-only browser review confirmed light/dark list focus overlays and buttons; startup loading, failure and retry-to-shell were exercised with delayed synthetic responses. npm run check passed, including production build, real-server signed/unsigned streaming access checks, and cancellation/error readiness tests. No records, permission rules or Apps Script changes. These changes are NOT live: the daily Vercel deployment quota blocker above still applies. Deploy the eventual current main once publication is available.

Startup artwork refinement (pending publication): opaque skin, hair, shirt, trousers and backpack fills prevent crossing outlines; smaller limb rotations and a gentle vertical bob replace body rocking. A clipped, repeating incline translates linearly beneath the hiker with a seamless matching tile offset. Failure and reduced-motion rules stop terrain and character together. Read-only looping preview confirmed filled artwork and animated terrain; npm run check passed. Existing Vercel quota blocker still applies.

Startup artwork supersedes the pastel round-head version: user-supplied blue/navy cartoon reference informs an angular face, blue hair/backpack, pale shirt and expressive stride. Terrain is now a single clipped smooth scrolling path rather than a filled mountain strip. Dark mode lightens leg strokes. Existing failure/reduced-motion behavior stays intact. npm run check and local animated preview passed; publication remains pending the documented quota blocker.

### Pending publication — complete hiker redraw

The prior office-like mascot is replaced from scratch with a rounded three-quarter blue-haired hiker, connected articulated limbs, fitted sage jacket, detailed boots and a strapped backpack/rolled mat. Static light/dark validation preceded animation. Offline-generated joint motion keeps fixed leg lengths and solves trail foot targets; separate elbows, subtle body/pack/hair movement and properly repeating rocks/grass support the slow uphill cycle. CSS preserves illustration aspect ratio and stops all movement for failure/reduced-motion. No animation dependency or frame-by-frame client JavaScript is added; startup/auth/routing/error logic is unchanged.

Validation: production `npm run check` (including real signed/unsigned auth and startup-readiness regressions), generated-motion reconstruction/staleness check, read-only light/dark desktop and phone previews, static/failure-equivalent stopping with no active mascot animations, and mobile bounds/aspect ratio. Reduced-motion CSS is retained and inspected; system accessibility preferences were not changed. Design/authoring notes are in DESIGN-SYSTEM.md. Publication remains pending the existing Vercel daily quota blocker; no deployment was attempted for the redraw.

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

## AI Workforce — implementation pending publication

Operations → AI Workforce adds role profiles, assignments stored in existing Tracker records, asynchronous messages, returned deliverables, member approval/revision and timestamped evidence. Task permissions, Team Directory accountability, permanent parent IDs, locked saves and existing Operation Log incident processing are reused. No new accounts, paid API, infrastructure, billing or Apps Script changes. See `docs/workforce/README.md` for architecture, limits and acceptance evidence.

`npm run check` passes, including workforce service transitions/replay/conflicts and real-server authentication/MCP denial tests. A synthetic local browser cycle queued a Social Media Manager assignment, recorded actual test drafting and returned a complete caption to review; desktop dark and phone layout were inspected. This is not a live scheduled run.

Unattended execution remains explicitly unverified. Native Vercel correctly ignores Sites identity headers and requires Google sessions; the connected dashboard tool currently exposes KPI refresh only. The new read/return MCP tool definitions do not establish remote OAuth authentication. Preserve this boundary. Verify a live attended assignment return after publication, then test a supported scheduled connection before claiming automation works. Do not enable paid fallbacks or alter the existing approved-only KPI scheduler.

Rollback before this feature: production source `45c2ef33356cf71f638e574b0cb3fa5c034fc700`, deployment `dpl_7LPT3iBrqyNi9jBDAjfZH81joNnp`. No database migration is required; retaining workforce Tracker records preserves deliverables when rolling back the UI.

### Published — AI Workforce and live attended acceptance

PR #24 is merged through the explicitly user-authorized existing `naraitruk1234-pixel` account. Production source `5190219f1397281d365e21cdf5de26e645c4bc11` reached READY as `dpl_EHcDWdf4LZLuArzXQ8LTRHGQVMvJ`, existing custom domains assigned, aliasError null. No infrastructure, permission, billing or Apps Script changes. Rollback remains source `45c2ef33356cf71f638e574b0cb3fa5c034fc700` / deployment `dpl_7LPT3iBrqyNi9jBDAjfZH81joNnp`.

Live existing-owner Google sign-in succeeded. A clearly marked acceptance task was created in the existing Tracker, linked to an existing project and accountable existing member, then read back. Attended ChatGPT execution recorded actual start evidence and returned finished Thai/English Facebook captions, CTA, on-image text and review notes; source refresh confirmed the returned deliverable awaiting human review. A separate asynchronous delivery message was saved and read back. No publication, owner approval, business-task completion, deadline/reminder or changes to unrelated records occurred. Live business text/private source payloads are intentionally not committed.

The supported local thread heartbeat `local-alike-ai-workforce` is ACTIVE hourly, with no paid API/credit fallback, no self-approval, no publishing and no duplicate KPI scheduler. It processes at most one queued/revision Social Media Manager assignment per run through the existing signed-in browser. Researcher/Video Editor execution remains gated until the Social Media Manager scheduled round trip is validated. A second clearly marked acceptance task is queued for the first scheduled worker; the attended setup run deliberately did not execute it.

**Unattended execution remains unverified.** The first scheduled pickup and real return have not yet been observed. Browser/computer availability, Google session validity and included plan limits remain dependencies. Direct remote MCP authentication remains unresolved; do not bypass native Google-session validation. The dashboard retains its unverified automatic-execution label. This release record is documentation only and requires no deployment.

## Studio image review — 1 December 2026

Added still-image upload/versioning, server-derived review previews/thumbnails, pinned feedback, carousel ordering, reversible removal and role-scoped graphic approval in Creative. Reuses the existing private Blob/direct-upload path and D1 bridge; first authorized use creates the additive studio_creative table. Existing Final URL, production completion and posting behavior remain. Graphic approval is separate from caption/platform/publishing approval. Full behavior, permissions, recovery, limits and deliberately inactive publishing/retention work are in docs/studio-creative/README.md. No Apps Script, secret, access grant or paid infrastructure change.

Release verification: npm run check includes real SQLite/sharp creative regression coverage; local isolated light/dark browser review used synthetic graphics only. Publish through the existing Vercel project and authorized GitHub owner identity. Record the actual deployment outcome in CUTOVER.md; a passing local build is not a live release. Previous live source 5190219f1397281d365e21cdf5de26e645c4bc11 / dpl_EHcDWdf4LZLuArzXQ8LTRHGQVMvJ.

Studio graphics review is now LIVE at production source 92ebda73e804cec2b9be2f0dec97707dcdb24207 / dpl_4GuNCRryPSQk32gw7Q26i2QDTnyi (READY, existing aliases assigned). Live authenticated Creative opened the empty Graphics review and enabled Upload images using the existing D1/private-upload configuration. No real content files were uploaded in the smoke check; full upload/review logic was exercised locally with real SQLite/sharp and synthetic objects. Direct Meta publishing and retention remain inactive. CUTOVER.md records verification boundaries and rollback. Documentation follow-up requires no deployment.

## AI marketing team setup — published

Five active roles replace the original three-role selector: Coordinator, Content & Social, Quality, Research & Strategy, Ads & Performance. P’A maps to existing member A and owns human creative work. Historical video records remain. Coordinator requests use existing directory emails via the authorized Gmail desktop connection; the site prepares drafts and records actual provider evidence, received/verified stages and source links. Quality assignments require current CI and reviewed-asset evidence. Ad launches/spend remain explicit-owner decisions. No new paid service, scope, backend mail sender, Apps Script deployment or database. See docs/workforce/README.md. Unattended execution is still unverified. The latest main publishing work is retained; do not overwrite other checkouts.

## Studio direct publishing — 1 December 2026

The next slice adds attended Facebook Page/Instagram professional feed-photo and carousel publishing in Publishing. Each destination has a separate approved caption/image selection, explicit confirmation, durable D1 receipt, processing/live-link verification and duplicate-prevention hold for ambiguous public responses. Current Studio edit + owner/admin/marketing_head + Post Today edit access is required. An explicit owner/admin Meta publishing authorization link requests the needed publishing scopes; it does not grant them automatically. Existing Page/IG allowlists and encrypted token storage remain.

Read docs/studio-creative/PUBLISHING.md for the exact human flow, signed media lifetime, image conversion/limits, leases/reconciliation, source/graphic locks and verification boundaries. Save live link is a separate expected-value write; Mark Posted waits for all destination jobs and retains the existing task rules. There is no new scheduler, auto-delete, paid service, secret, account or Apps Script deployment. Tests and UI fixtures use synthetic Meta responses; a real social post requires an explicitly selected human-approved pilot. Record actual production and access readiness after deployment in CUTOVER.md. Rollback is graphics foundation source 92ebda73e804cec2b9be2f0dec97707dcdb24207 / dpl_4GuNCRryPSQk32gw7Q26i2QDTnyi.

Direct publishing code is now LIVE at 820889e3449284de6d5d6f05ec91aa73911cde6b / dpl_Hbo7PpXBYGtctAEGu2S5X3d4pcdx (READY, existing aliases assigned). Live Publishing capability checks found that the selected destinations need publishing authorization and correctly disabled selection. The existing Meta Login for Business authorization screen was opened and left before Continue for owner consent. No scopes were accepted and no real publishing job/public post was created. After owner consent, refresh account readiness and select an explicit approved pilot; do not infer end-to-end publication from the synthetic tests or READY deployment. CUTOVER.md records rollback and the authorization boundary. Documentation follow-up requires no deployment.

Owner Meta consent is now complete. Live Publishing access refresh enables Facebook for the selected four Pages and Instagram @localalike / @local_aroi, with authorization warnings cleared. No real publishing job/public post was sent and the example content still needs uploaded/approved graphics. This supersedes the pending-consent note above; no new deployment is needed. CUTOVER.md records the readiness verification boundary.

AI marketing team release is LIVE: PR #31, production source `8b1861167eb4042a4a9f68b023f8b086746fb879`, deployment `dpl_6ZBCKyXaUZZPPJzs8Yg5oY2qZfkf`, READY with existing aliases and no alias error. Latest main Studio publishing work is included. Live authenticated page confirms the five profiles and P’A/A ownership; local browser request → received → verified → returned deliverable passed with synthetic data, light/dark and phone-width inspection, and npm run check passed including existing publishing regressions. Existing hourly local heartbeat was updated in place for the five roles, planner-directory email, real Gmail receipts/replies, bounded follow-ups, CI evidence and explicit ad-spend approval. No duplicate schedule or paid service. Unattended pickup/email/delivery remains unverified. Rollback: source `820889e3449284de6d5d6f05ec91aa73911cde6b` / deployment `dpl_Hbo7PpXBYGtctAEGu2S5X3d4pcdx`. Keep workforce task metadata when rolling back; code rollback never deletes Tracker history.

Live standing charters were saved/read back for Coordinator, Quality (current CI linked), Research & Strategy and Ads & Performance, with Bass accountable and P’A/A responsible for human creative. Existing Social T462 history is retained. Directory verification exposed a recipient conflict and missing contact; requests to those people are held pending owner-confirmed directory correction. Do not infer private recipient emails or send to a different person’s mailbox. No actual team request was sent. Shared-email recipient ambiguity now blocks preparation and receipt attribution; confirm source mappings before any send.

Owner clarification supersedes the contact hold: bass@localalike.com is the single email for all Local Alike tasks. Keep each existing planner member as named data owner, but route requests/follow-ups to that owner-confirmed shared mailbox. This is intentional central routing, not a guessed personal address. Missing personal emails/shared directory addresses do not block this approved route; ambiguous/missing names, changed ownership, deadline and uncertain-delivery gates still apply. No contact-directory records or access grants are changed.

Final team routing release: PR #33 / source `b93fef70633ccf69c29b5d9fea1720a5b07677cd` reached READY as `dpl_VXjMLxGgn3jzZMqtDZ8GdMvBTGJX`; existing aliases assigned, aliasError null. Live authenticated Coordinator role text confirms all Local Alike task emails route to bass@localalike.com, retaining named planner ownership. The owner’s central-mailbox clarification is saved/read back on the Coordinator charter and the existing hourly local workflow was updated accordingly. Earlier A/Bow contact holds are superseded; no Team Directory values, access or scopes changed. No external email was sent during setup, and unattended pickup/email remain unverified. Full npm run check and focused shared-mailbox/receipt-attribution regression pass.

Immediate rollback is source `48996929675e9437c1e367acc64c52c8f9f3938d` / `dpl_9vHDJ5xmKqopG1MgAnBpyhg5a962` (intermediate ambiguity guard); the five-role feature rollback before team changes is `820889e3449284de6d5d6f05ec91aa73911cde6b` / `dpl_Hbo7PpXBYGtctAEGu2S5X3d4pcdx`. Preserve the owner-confirmed mailbox instruction even if code is rolled back, and retain all Tracker/graphic/publishing history. This documentation-only record needs no deployment.

## Additional role profiles — awaiting owner review

Added Join-tour Manager, Marketing Project Manager, Marketing Fund Outreach, and Proposal and Fund Manager as profile cards only. Their task scopes/deliverables await the owner’s review; no standing charter, task, assignment, automated execution, email, financial authority, member account or permission is created. Existing five-role work and histories remain. The hourly worker is not expanded to execute these four pending roles.

### Published — four additional review-only workforce profiles

PR #35 / source `3a6179439ebaa37e7920a67737073c87ae5d3aa3` reached READY as `dpl_BKBB3EVPcmh4c7pz9sscumMmiD6U`; existing aliases assigned, aliasError null. Live authenticated AI Workforce confirms Join-tour Manager, Marketing Project Manager, Marketing Fund Outreach, and Proposal and Fund Manager, each awaiting owner task review. Role details explicitly authorize no assignments/execution until that review. No Tracker write, charter, email, access, account, automation activation or paid service was created. npm run check passed.

Rollback: source `b93fef70633ccf69c29b5d9fea1720a5b07677cd` / `dpl_VXjMLxGgn3jzZMqtDZ8GdMvBTGJX`. Existing workforce history/assignments are unchanged. This documentation-only release record needs no deployment.

## Independent project teams — 1 December 2026

Studio saved Project, Join-Tour and unified Exhibition records now have a Team tab: direct project roster, profile avatars, project responsibilities/contact actions, coordination tree, pointer/keyboard card movement and automatic arrangement. No task or collaboration is required, and membership grants no access. See docs/studio/PROJECT-TEAM.md for storage, permission and UI details. Existing Team Directory/UGC rights gate source options and source contact resolution; project contacts are scoped to the internal project, never public sharing. Small raster avatars are stored with the bounded roster in the existing D1 database. No new service, scheduler, email or Sheets schema/App Script change.

Initial release PR #36 / source a6be785f5a0ab14e069eabc4562f5cffd9ab655d reached READY as dpl_9Z4n44krzUMpbBR5d3thbyA3FJ8f, existing aliases assigned, no alias error. Latest additional workforce profiles are retained. Full npm run check passed after rebasing on those changes; synthetic SQLite/API and browser add/edit/arrange/drag/photo-save-reload checks passed. Live authenticated PRJ036 opens Team and loads both directories. No real roster members were inserted during verification. A layout follow-up keeps the map inside the project window; record its final deployment below. Rollback before team maps: source 3a6179439ebaa37e7920a67737073c87ae5d3aa3 / dpl_BKBB3EVPcmh4c7pz9sscumMmiD6U. Retain project_team_maps on rollback; code rollback does not delete data.

Final window-layout release: PR #38 / production source 2484a8e2135ee594bf2147531c1ce0ec875cea96 is READY as dpl_AFC9VTwdepLn7pEf1MrKAdmqCPez, existing aliases assigned and aliasError null. Live authenticated PRJ036 Team loads and the project bottom controls fit inside the visible window. Local dialog fixture verified bottom-control visibility at desktop and phone widths. npm run check passed for the layout change; subsequent rebasing preserved the other chat's documentation-only workforce release record. No real roster data was changed. Feature rollback remains 3a6179439ebaa37e7920a67737073c87ae5d3aa3 / dpl_BKBB3EVPcmh4c7pz9sscumMmiD6U; retain the additive team table. This final documentation-only record needs no deployment.

Team contact correction: project-team directory options now prefer the actual Active Members column over the formula-controlled Display Name. Live inspection found stale/swapped formula names while the permanent member rows and email cells were already correct. No Sheet formulas or contact addresses are overwritten. The existing email-derived opaque references remain unchanged; options resolve each email to its canonical member name. Regression coverage uses swapped formula names to prove contacts stay paired correctly. Full npm run check passes; production verification is recorded after release.

Contact pairing fix released: PR #40 / source 44e8bc91f3f240922bca936f84404ed246328743 is READY as dpl_85FBe4q8KJEbf8Breu5RxnvBjT1a, existing aliases assigned, aliasError null. Live authenticated Team picker selecting Bass visibly shows bass@localalike.com. No test roster member was saved and no source directory cell/formula was altered. Full checks and swapped-formula-name regression passed. Documentation follow-up needs no deployment.
