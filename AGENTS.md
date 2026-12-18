# Local Alike production application

This private GitHub repository is the development source for the Vercel application. ChatGPT, Claude and other coding tools work on the same Git repository; there is no separate AI-specific production copy.

Read `docs/DEVELOPER-HANDOFF.md` and the current `docs/migration/CUTOVER.md` before deployment or infrastructure work. Historical migration notes describe past states and must not override current verified configuration.

- Preserve existing access rules, member permission overrides, permanent record IDs, Google Sheets formulas and financial/approval boundaries.
- Keep credentials in managed secret settings. Never put secrets, live records, export files, browser sessions or private uploads in commits or PR descriptions.
- Release to Cloudflare only with `npm run deploy:cloudflare`, from a commit that is already pushed. `scripts/cloudflare-release-guard.mjs` refuses uncommitted work, a commit that is not on GitHub or is behind `origin/main`, and a commit that does not contain what production is running; it also runs on a direct `wrangler deploy` through the `build` setting in `cloudflare/wrangler.web.jsonc`. Do not remove that setting, deploy with a different config, or pass `--replace-live` without the owner's approval.
- Pull the latest remote work before pushing. The shared `pre-push` hook in `.githooks` (installed by `npm install`) fetches and refuses a push from a branch that is missing commits from `origin/main` or from its own remote branch. Do not bypass it with `--no-verify`.
- Use a feature branch and PR for changes; production uses `main`. Run `npm run check` (including the production build) before merging. A source commit is not proof of a successful deployment.
- `npm run dev`, `npm run build` and `npm start` use native Next.js/Vercel. The old Sites build commands are explicitly labelled `:legacy` and are not the production path.
- The original ChatGPT Site is a retained archive with the legacy hourly refresh paused; the existing Cloudflare Worker now runs the approved-only replacement. Do not publish to it, disconnect it, reset its encryption key, remove its storage or run a duplicate scheduler.
- Old encrypted state is retained there; a new key does not decrypt it. Missing archived files may redirect to that fixed original origin and retain its original authentication checks.
- Google Apps Script files are deployed separately. Editing their copies in Git does not update Google. Keep existing deployment URLs/secrets and preserve request journals; recover uncertain saves with the original request ID.
- Domain switching, paid services, new access grants and destructive changes require appropriate user authorization. Record rollback values before infrastructure changes.
- Update the handoff and cutover record after material deployment changes so another assistant can continue without relying on chat history.
