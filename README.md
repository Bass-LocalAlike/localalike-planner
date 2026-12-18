> **Current releases** start from GitHub `main` and run on [Cloudflare Workers](docs/CLOUDFLARE.md). This supersedes the Vercel and Cloudflare Artifacts steps below.

# Local Alike Back Office

Private development source for the Local Alike planner and operations application.

**Every development assistant uses this same repository.** Start with [AGENTS.md](AGENTS.md), [Developer handoff](docs/DEVELOPER-HANDOFF.md) and the current [Cutover record](docs/migration/CUTOVER.md). Claude also reads CLAUDE.md. Chat history is not required to understand the deployment.

Production: https://planner.localalike.com · Tracking: https://go.localalike.com

## Development

Use Node 24, then:

```sh
npm ci
npm run dev
```

`npm run check` builds the app and runs the focused security, save, integration, upload and storage checks. Server-only local settings belong in ignored `.env.local`; production secrets stay in managed hosting settings. No real production identity is mocked locally.

Use a feature branch and pull request. The production branch is `main`; confirm the intended Vercel deployment reaches READY after merging. Do not create another Site, database, app copy or secret set for a different AI tool.

## Services

Native Next.js on Vercel; signed Cloudflare D1 bridge; private Vercel Blob for new uploads; Google sign-in with the original member allowlist; existing Google Apps Script/Sheets backends. The retained original Site keeps historical encrypted state and original files, with its own authentication. The owner approved this fresh-connection/archive strategy after the original encryption key became unavailable.

The archived Sites starter instructions are reference material only. See the handoff and cutover record for verification evidence, separate Apps Script deployments, automation ownership, known source-review items and rollback requirements.
