# Local Alike production application

GitHub `main` (`Bass-LocalAlike/localalike-planner`) is the primary source. Release it with the [Cloudflare release procedure](docs/CLOUDFLARE.md). Cloudflare Workers is production. The Cloudflare Artifacts copy and earlier Vercel deployment instructions are historical.

Read `docs/DEVELOPER-HANDOFF.md` and the current `docs/migration/CUTOVER.md` before deployment or infrastructure work. Historical migration notes describe past states and must not override current verified configuration.

- Preserve existing access rules, member permission overrides, permanent record IDs, Google Sheets formulas and financial/approval boundaries.
- Keep credentials in managed secret settings. Never put secrets, live records, export files, browser sessions or private uploads in commits or PR descriptions.
- Pull the latest remote work before pushing. The shared `pre-push` hook in `.githooks` (installed by `npm install`) fetches and refuses a push from a branch that is missing commits from `origin/main` or from its own remote branch. Do not bypass it with `--no-verify`.
- Use a feature branch and review for changes; production uses `main`. Run `npm run check` (then npm run check:cloudflare before release) before merging. A source commit is not proof of a successful deployment.
- `npm run dev`, `npm run build` and `npm start` use native Next.js locally. The old Sites build commands are explicitly labelled `:legacy` and are not the production path.
- The original ChatGPT Site is a retained archive with the legacy hourly refresh paused; the existing Cloudflare Worker now runs the approved-only replacement. Do not publish to it, disconnect it, reset its encryption key, remove its storage or run a duplicate scheduler.
- Old encrypted state is retained there; a new key does not decrypt it. Missing archived files may redirect to that fixed original origin and retain its original authentication checks.
- Google Apps Script files are deployed separately. Editing their copies in Git does not update Google. Keep existing deployment URLs/secrets and preserve request journals; recover uncertain saves with the original request ID.
- Domain switching, paid services, new access grants and destructive changes require appropriate user authorization. Record rollback values before infrastructure changes.
- Update the handoff and cutover record after material deployment changes so another assistant can continue without relying on chat history.
