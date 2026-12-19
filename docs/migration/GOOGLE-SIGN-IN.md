# Google sign-in preparation

Owner approved the easiest free sign-in: Google. This implementation adds no hosted authentication subscription. It uses pinned Auth.js (`next-auth` 5.0.0-beta.32, the published v5 beta compatible with Next 16); the prerelease dependency must be reviewed before cutover.

Status: code prepared, not deployed or connected to Google. Live Sites authentication is unchanged. No database migration or member creation is performed by sign-in. The source website remains authoritative until the separate migration checks pass.

## Access rules

Only Google OIDC profiles with a verified Gmail or Google Workspace email can sign in. Workspace `hd` must match the email domain; a domain suffix alone never grants access. The exact normalized email must already have access through the original owner/member logic. No automatic membership, account linking or permission changes. Roles and permission overrides are still read from the existing members table on requests; removing a member denies their next authenticated request. The encrypted session expires after eight hours. Provider tokens are not exposed in the session. Auth.js manages PKCE, state, nonce, CSRF, secure cookies and sign-out confirmation. Standalone deployments ignore all incoming Sites identity headers.

The original owner-email rule is preserved; it applies only after verified Google authentication. The complete members database must be restored before users can sign in. Non-Google-hosted third-party accounts are deliberately rejected because Google is not authoritative for continued ownership of those email addresses.

## One-time Google setup (no paid service activation)

Reuse the intended existing Google Cloud project where possible. In Google Auth Platform, configure Branding and Audience for this planner. Choose Internal only if all intended members belong to that Workspace; otherwise use External with the required test users while testing. Request only `openid`, `email`, `profile` (no Sheets/Drive access).

Create a Web application OAuth client. Once the fixed preview hostname is known, register the exact redirect URI:

`https://<fixed-preview-host>/api/auth/callback/google`

The same Google client may later register `https://planner.localalike.com/api/auth/callback/google`, but only use that origin after approved cutover. Do not change DNS to set up OAuth.

Set these as server-only Vercel Preview environment variables, directly in the dashboard (never in chat, source control or public variables):

- `AUTH_URL`: exact fixed preview origin, HTTPS, no trailing slash.
- `AUTH_GOOGLE_ID`: the web OAuth client ID.
- `AUTH_GOOGLE_SECRET`: the OAuth client secret.
- `AUTH_SECRET`: securely generated random secret of at least 32 characters.
- `PLANNER_RUNTIME`: `vercel`.

Without the complete configuration, sign-in returns a clear 503 and existing APIs stay unauthenticated. Do not set authentication.configured to true based on code/build tests alone.

## Verification before release

- Run `node tests/google-auth-policy.mjs`, `npm run test:portable` and `npm run build:vercel`.
- Verify real Google sign-in with one existing member and the owner on the preview; verify unknown/unverified accounts cannot enter.
- Verify removal and changed permissions take effect with an existing session, sign-out clears the session, and state/nonce/code tampering is rejected.
- Verify saved links preserve their return destination. Legacy sign-in/sign-out paths remain compatible and lead to Auth.js's Google-only sign-in/CSRF-protected sign-out pages on Vercel.
- Verify all forged Sites identity headers still receive 401/403 on the standalone server.

Official references: https://authjs.dev/getting-started/providers/google , https://authjs.dev/getting-started/deployment , https://developers.google.com/identity/sign-in/web/backend-auth .

## Customer sign-in on the public website (My trips)

While this is on, customers must sign in before paying for a booking (`lib/website/checkout.ts`). Separate from the staff sign-in: `lib/website/google-login.ts` and `/api/site/google`. On the Planner address it returns through `/api/auth/callback/google`, the address already registered for staff; that route hands the answer to the website only when its state matches the customer sign-in this browser started. It uses the same Google client, requests only `openid email profile`, and gives no Planner access. Account links are kept in the D1 table `website_accounts`, created on first use. `SITE_GOOGLE_SIGN_IN` in `cloudflare/wrangler.web.jsonc` is the switch; `off` hides the button and lets customers pay without signing in.

Before releasing it, or moving the website to its own domain:

1. Nothing to register while the website is on `planner.localalike.com`. Before the domain move, add `https://www.localalike.com/api/site/google` and `https://localalike.com/api/site/google` as authorized redirect URIs; on 2026-12-19 both answered `redirect_uri_mismatch`.
2. Check that the audience is External and published. Internal lets only Workspace members sign in. Staff access is still decided by the members table.
3. Set `SITE_GOOGLE_SIGN_IN` to `on`, deploy a candidate, and sign in with a Gmail account outside the company.

Rollback: set it to `off`. The table can stay.
