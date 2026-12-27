import { env } from "cloudflare:workers";
import { visitorNetwork } from "../network-address";

let ready: Promise<unknown> | undefined;
/**
 * Limits how often one visitor may do something on the public website, so one person cannot use up what is
 * meant for everyone. Cloudflare tells us the visitor's network address; only a hash of it is stored, and only
 * for a day. Where there is no such header (a local run) nothing is limited, and if storage fails the visitor
 * is let through: the form's own checks still apply.
 */
export async function allowed(request: Request, action: string, limit: number, windowMs: number): Promise<boolean> {
  const address = request.headers.get("cf-connecting-ip"), db = env.DB;
  if (!address || !db) return true;
  try {
    const now = Date.now();
    ready ??= db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS website_rate(who TEXT NOT NULL,at INTEGER NOT NULL)"),
      db.prepare("CREATE INDEX IF NOT EXISTS web_rate ON website_rate(who,at)"),
      db.prepare("DELETE FROM website_rate WHERE at<?").bind(now - 86_400_000),
    ]).catch((error) => { ready = undefined; throw error; });
    await ready;
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${action}|${visitorNetwork(address)}|${process.env.AUTH_SECRET || ""}`));
    const who = [...new Uint8Array(bytes)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
    const added = await db.prepare("INSERT INTO website_rate(who,at) SELECT ?,? WHERE (SELECT count(*) FROM website_rate WHERE who=? AND at>?)<?").bind(who, now, who, now - windowMs, limit).run();
    return !!added.meta.changes;
  } catch {
    return true;
  }
}
