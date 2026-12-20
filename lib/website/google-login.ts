import { PLANNER_ORIGIN, SITE_HOSTS, WEBSITE_ORIGIN, WEBSITE_STATE } from "./hosts";

// Optional customer sign-in with Google for My trips. Separate from the staff sign-in (lib/auth): it only
// proves who the visitor is and never opens Planner. Google asks for the name and email, nothing else.
export const GOOGLE_CALLBACK = "/api/site/google";
// On the Planner address the website shares the return address already registered for staff sign-in.
const SHARED_CALLBACK = "/api/auth/callback/google";
const STATE_COOKIE = "__Host-la-google", MINUTES = 10;
const cookie = (value: string, age: number) => `${STATE_COOKIE}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax`;
export const clearGoogleCookie = cookie("", 0);

/** On only when the owner has registered the return address with Google and switched it on. */
export const googleLoginReady = () => process.env.SITE_GOOGLE_SIGN_IN === "on" && !!process.env.AUTH_GOOGLE_ID && !!process.env.AUTH_GOOGLE_SECRET;

/** The return address is built only from hosts we know, never from any name a request claims. */
function callbackFor(origin: string) {
  const { protocol, host } = new URL(origin);
  if (origin === process.env.AUTH_URL) return origin + SHARED_CALLBACK;
  // www2 has no return address of its own with Google yet: the Planner one passes the answer back to it.
  if (origin === WEBSITE_ORIGIN) return process.env.AUTH_URL === PLANNER_ORIGIN ? PLANNER_ORIGIN + SHARED_CALLBACK : "";
  return protocol === "https:" && SITE_HOSTS.has(host) ? origin + GOOGLE_CALLBACK : "";
}
const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const secret = () => encode(crypto.getRandomValues(new Uint8Array(32)));

export async function startGoogle(origin: string, lang: string) {
  const redirect = callbackFor(origin);
  if (!googleLoginReady() || !redirect) return null;
  const verifier = secret(), nonce = secret(), state = origin === WEBSITE_ORIGIN ? WEBSITE_STATE + secret().slice(WEBSITE_STATE.length) : secret();
  const challenge = encode(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  const query = new URLSearchParams({
    client_id: process.env.AUTH_GOOGLE_ID!, redirect_uri: redirect, response_type: "code", scope: "openid email profile",
    state, nonce, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account", ...(lang ? { hl: lang } : {}),
  });
  return { url: "https://accounts.google.com/o/oauth2/v2/auth?" + query, cookie: cookie([state, verifier, nonce, lang].join("."), MINUTES * 60) };
}

const savedStart = (request: Request) =>
  new RegExp(`(?:^|;\\s*)${STATE_COOKIE}=([\\w-]{43})\\.([\\w-]{43})\\.([\\w-]{43})\\.([a-z]{0,2})(?:;|$)`).exec(request.headers.get("cookie") || "");
/** True when an answer at the shared return address belongs to a customer sign-in this browser started, not a staff one. */
export function isCustomerAnswer(request: Request) {
  const url = new URL(request.url), saved = savedStart(request);
  return url.pathname === SHARED_CALLBACK && googleLoginReady() && !!saved && url.searchParams.get("state") === saved[1];
}

export type GooglePerson = { sub: string; email: string; name: string };
type Result = { lang: string; person?: GooglePerson; problem?: "cancelled" | "failed" };
/** Checks the answer against the request this browser started, then exchanges the code with Google directly. */
export async function finishGoogle(request: Request): Promise<Result> {
  const url = new URL(request.url), query = url.searchParams, redirect = callbackFor(url.origin);
  const saved = savedStart(request);
  const lang = saved?.[4] || "", failed: Result = { lang, problem: "failed" };
  if (!saved || !redirect || !googleLoginReady() || query.get("state") !== saved[1]) return failed;
  if (query.get("error") === "access_denied") return { lang, problem: "cancelled" };
  const code = query.get("code");
  if (!code) return failed;
  try {
    const answer = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: process.env.AUTH_GOOGLE_ID!, client_secret: process.env.AUTH_GOOGLE_SECRET!, redirect_uri: redirect, grant_type: "authorization_code", code_verifier: saved[2] }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!answer.ok) return failed;
    const token = ((await answer.json()) as { id_token?: string }).id_token || "";
    // The token comes straight from Google over HTTPS, so its claims are checked here without a signature key.
    const bytes = Uint8Array.from(atob((token.split(".")[1] || "").replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    const valid = ["https://accounts.google.com", "accounts.google.com"].includes(String(claims.iss)) && claims.aud === process.env.AUTH_GOOGLE_ID
      && Number(claims.exp) * 1000 > Date.now() && claims.nonce === saved[3] && claims.email_verified === true
      && typeof claims.sub === "string" && /^\w{1,255}$/.test(claims.sub) && typeof claims.email === "string";
    if (!valid) return failed;
    return { lang, person: { sub: String(claims.sub), email: String(claims.email).toLowerCase().slice(0, 160), name: String(claims.name || "").trim().slice(0, 120) } };
  } catch {
    return failed;
  }
}
