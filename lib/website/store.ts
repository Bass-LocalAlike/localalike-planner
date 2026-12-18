import { env } from "cloudflare:workers";
import { ContentError, DOC_KINDS, assembleSite, docId, seedDocs, seedSite, validateDoc, validSlug, type DocData, type DocKind, type Site, type SiteDoc } from "./model";

type Row = { id: string; kind: string; revision: number; data_json: string; updated_by: string; updated_at: string };
let ready: Promise<void> | null = null;

/** Creates the table once per server instance and fills it from the imported seed when empty. */
async function database() {
  if (!env.DB) throw new ContentError("Website storage is unavailable.", 503);
  const db = env.DB;
  ready ||= (async () => {
    await db.prepare("CREATE TABLE IF NOT EXISTS website_content (id TEXT PRIMARY KEY,kind TEXT NOT NULL,revision INTEGER NOT NULL,data_json TEXT NOT NULL,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL)").run();
    const count = await db.prepare("SELECT COUNT(*) AS total FROM website_content").first<{ total: number }>();
    if (!count?.total) await db.batch(seedDocs().map((doc) => db.prepare("INSERT OR IGNORE INTO website_content (id,kind,revision,data_json,updated_by,updated_at) VALUES (?,?,0,?,'','')").bind(doc.id, doc.kind, JSON.stringify(doc.data))));
  })().catch((error) => { ready = null; throw error; });
  await ready;
  return db;
}
function toDoc(row: Row): SiteDoc | null {
  if (!(DOC_KINDS as string[]).includes(row.kind)) return null;
  try { return { id: row.id, kind: row.kind as DocKind, revision: row.revision, data: JSON.parse(row.data_json) as DocData, updatedBy: row.updated_by, updatedAt: row.updated_at }; } catch { return null; }
}
export async function readDocs(): Promise<SiteDoc[]> {
  const db = await database(), result = await db.prepare("SELECT id,kind,revision,data_json,updated_by,updated_at FROM website_content ORDER BY id").all<Row>();
  return (result.results || []).map(toDoc).filter((doc): doc is SiteDoc => !!doc);
}

/** Saves one document. `revision` is the revision the editor loaded; 0 with a new address creates it. */
export async function saveDoc(actor: string, body: { kind?: unknown; revision?: unknown; data?: unknown }) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ContentError("Invalid website request.");
  if (typeof body.kind !== "string" || !(DOC_KINDS as string[]).includes(body.kind)) throw new ContentError("Unknown content type.");
  if (!Number.isSafeInteger(body.revision) || Number(body.revision) < 0) throw new ContentError("Reload the website content before saving.");
  const kind = body.kind as DocKind, data = validateDoc(kind, body.data), slug = kind === "settings" ? "main" : validSlug((data as { slug: string }).slug);
  const id = docId(kind, slug), json = JSON.stringify(data), base = Number(body.revision), revision = base + 1, at = new Date().toISOString(), db = await database();
  const existing = await db.prepare("SELECT revision FROM website_content WHERE id=?").bind(id).first<{ revision: number }>();
  if (!existing) {
    if (base !== 0) throw new ContentError("This item no longer exists. Reload the website content.", 409);
    await db.prepare("INSERT OR IGNORE INTO website_content (id,kind,revision,data_json,updated_by,updated_at) VALUES (?,?,?,?,?,?)").bind(id, kind, revision, json, actor, at).run();
  } else {
    if (existing.revision !== base) throw new ContentError(base === 0 && kind !== "settings" ? "That web address is already used by another item." : "Someone else saved this item. Reload it before saving yours.", 409);
    await db.prepare("UPDATE website_content SET revision=?,data_json=?,updated_by=?,updated_at=? WHERE id=? AND revision=?").bind(revision, json, actor, at, id, base).run();
  }
  const saved = await db.prepare("SELECT id,kind,revision,data_json,updated_by,updated_at FROM website_content WHERE id=?").bind(id).first<Row>();
  if (!saved || saved.revision !== revision || saved.data_json !== json || saved.updated_by !== actor) throw new ContentError("Someone else saved this item. Reload it before saving yours.", 409);
  cache = null;
  return toDoc(saved)!;
}

let cache: { at: number; site: Site } | null = null;
const CACHE_MS = 60_000;
/** Published content for the public pages. Falls back to the imported seed if storage cannot be reached. */
export async function publicSite(): Promise<{ site: Site; live: boolean }> {
  if (cache && Date.now() - cache.at < CACHE_MS) return { site: cache.site, live: true };
  try {
    const site = assembleSite(await readDocs());
    const {programs,retail}=await import("./programs");
    site.trips.push(...(await programs().catch(()=>[])).map(retail));
    cache = { at: Date.now(), site };
    return { site, live: true };
  } catch {
    return { site: cache?.site || seedSite(), live: false };
  }
}
