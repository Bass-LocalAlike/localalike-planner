// Who sent a request, worked out beside the application after it has answered. The session cookie is opened with the
// same library and secret as the sign-in (lib/auth/google.ts), so nothing a caller writes in a header is believed.
import { getToken } from "next-auth/jwt";
import { OUTSIDE, UNASSIGNED, type Database } from "./store";

const SESSION = /(?:^|;\s*)((?:__Secure-)?authjs\.session-token)(?:\.\d+)?=/;
/** The collaborator's own session (guestCookie in lib/sharing/server.ts). */
const GUEST = /(?:^|;\s*)(?:__Host-)?la-collaborator=/;
export const signedIn = (cookie: string) => SESSION.test(cookie) || GUEST.test(cookie);

export type Who = { email: string; name: string; department: string };
const OWNER_EMAIL = "bass@localalike.com"; // lib/access.ts; that file reads the application's own runtime
/** The menu's department for a role, for someone whose profile and directory entry have none. */
const ROLE_DEPARTMENT: [RegExp, string][] = [[/^marketing_/, "Marketing"], [/^sales_/, "Sales"], [/^project_/, "Project Teams"]];

async function sessionOf(cookie: string, secret: string): Promise<{ email: string; name: string } | null> {
  const name = SESSION.exec(cookie)?.[1];
  if (!name || !secret) return null;
  // Only the cookie is handed over: the application does not accept a session from an Authorization header either.
  const token = await getToken({ req: { headers: new Headers({ cookie }) }, secret, cookieName: name, secureCookie: name.startsWith("__Secure-") });
  return typeof token?.email === "string" && token.email ? { email: token.email.trim().toLowerCase(), name: typeof token.name === "string" ? token.name : "" } : null;
}

const text = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 80) : "");
function parse(raw: string | undefined): Record<string, unknown> {
  try { return (JSON.parse(raw || "{}") as Record<string, unknown>) || {}; } catch { return {}; }
}

/** Name and department as they are now. A table that does not exist yet only leaves its part empty. */
export async function identify(db: Database, session: { email: string; name: string }): Promise<Who> {
  const { email } = session;
  const read = <T>(sql: string) => db.prepare(sql).bind(email).first<T>().catch((error: unknown) => { if (/no such table/i.test(String(error))) return null; throw error; });
  const [member, profile] = await Promise.all([
    read<{ role: string }>("SELECT role FROM members WHERE email=?"),
    read<{ data: string }>("SELECT data FROM people_profiles WHERE email=?"),
  ]);
  const data = parse(profile?.data), name = text(data.displayName) || text(session.name) || email;
  if (!member && email !== OWNER_EMAIL) return { email, name, department: OUTSIDE };
  const own = text(data.department);
  if (own) return { email, name, department: own };
  // As the People page does: where a profile has no department, the Employee Directory's entry fills the gap.
  const entry = await read<{ department: string | null }>("SELECT json_extract(payload,'$.fields.department') AS department FROM company_records WHERE module='directory' AND lower(json_extract(payload,'$.fields.email'))=? LIMIT 1");
  return { email, name, department: text(entry?.department) || ROLE_DEPARTMENT.find(([role]) => role.test(member?.role ?? ""))?.[1] || UNASSIGNED };
}

/** The signed-in person, or a collaborator who signed in with an emailed code (`guest`, see note.ts), or nobody. */
export async function whoIs(db: Database, cookie: string, secret: string, guest = ""): Promise<Who | null> {
  if (guest) { const email = guest.trim().toLowerCase(); return { email, name: email, department: OUTSIDE }; }
  const session = await sessionOf(cookie, secret);
  return session && identify(db, session);
}
