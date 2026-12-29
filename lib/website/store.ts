import { env } from "cloudflare:workers";
import { LIST_PAGE_SIZE, pageWindow } from "../list-pager";
import { oneRead, spread } from "../shared-cache.mjs";
import { changed, versionOf } from "../cache-version";
import { moveStatements, type MoveKind } from "./slug-moves";
import { ContentError, DOC_KINDS, assembleSite, docId, seedDocs, seedSite, validateDoc, validSlug, type DocData, type DocKind, type Site, type SiteDoc } from "./model";

type Row = { id: string; kind: string; revision: number; data_json: string; updated_by: string; updated_at: string };
let ready: Promise<void> | null = null;
const KNOWLEDGE = "Have acquired knowledge in tourism management across Thailand.", PRODUCTS = "Have introduced cultural products.", SKILLS = "Have improved service skills.";
const ACCESS = "Have access to community tourism funds.", FUNDING = "Community funding received from credit and sponsorships.";
/** Wording corrected after the import. Touches only text nobody has edited in Planner, and does nothing once applied. */
const CORRECTIONS: [sql: string, ...values: string[]][] = [
  ["UPDATE website_content SET data_json=replace(data_json,?1,?2) WHERE id='settings:main' AND updated_by='' AND instr(data_json,?1)>0", "13 ปี", "15 ปี"],
  // The company's age as Local Alike states it: 15 years.
  ["UPDATE website_content SET data_json=replace(replace(replace(data_json,?1,?2),?3,?4),?5,?6) WHERE id='page:our-story' AND updated_by='' AND (instr(data_json,?1)>0 OR instr(data_json,?3)>0 OR instr(data_json,?5)>0)", "For over 13 years", "For over 15 years", "13 years ago", "15 years ago", "13 Years later", "15 Years later"],
  // The two captions were under each other's figure; "access" belongs to 1,500 people, which comes second.
  ["UPDATE website_content SET data_json=replace(replace(replace(data_json,?1,'@@swap@@'),?2,?1),'@@swap@@',?2) WHERE id='page:our-story' AND updated_by='' AND instr(data_json,?1)>0 AND instr(data_json,?1)<instr(data_json,?2)", ACCESS, FUNDING],
  // Figures as Local Alike states them: 250+ products, 1,500 people skills, 50+ funds, 300+ knowledge.
  ["UPDATE website_content SET data_json=replace(replace(replace(replace(replace(data_json,?1,'@@skill@@'),?2,?1),?3,?2),?4,?3),'@@skill@@',?4) WHERE id='page:our-story' AND updated_by='' AND instr(data_json,?4)>0 AND instr(data_json,?4)<instr(data_json,?2) AND instr(data_json,?2)<instr(data_json,?3) AND instr(data_json,?3)<instr(data_json,?1)", SKILLS, ACCESS, PRODUCTS, KNOWLEDGE],
  ["UPDATE website_content SET data_json=replace(data_json,?1,?2) WHERE id='settings:main' AND updated_by='' AND instr(data_json,?1)>0", '"ตลาดหลักทรัพย์แห่งประเทศไทย","UNDP"]', '"ตลาดหลักทรัพย์แห่งประเทศไทย","UNDP","DASTA"]'],
  // Agoda is not a partner.
  ["UPDATE website_content SET data_json=replace(data_json,?1,?2) WHERE id='settings:main' AND updated_by='' AND instr(data_json,?1)>0", '"AirAsia","Agoda",', '"AirAsia",'],
  // The company address (22/204 Motorway Road, Prawet). It is the only address: visitors, tax invoices and post use it. It replaced the Din Daeng office on 21 December 2026.
  ["UPDATE website_content SET data_json=replace(data_json,?1,?2) WHERE id='settings:main' AND updated_by='' AND instr(data_json,?1)>0", "บริษัท โลเคิล อไลค์ จำกัด 22/204 ถนนมอเตอร์เวย์ แขวงประเวศ เขตประเวศ กรุงเทพมหานคร 10250", "22/204 ถนนมอเตอร์เวย์ แขวงประเวศ เขตประเวศ กรุงเทพมหานคร 10250"],
    ["UPDATE website_content SET data_json=replace(data_json,?1,?2) WHERE id='settings:main' AND updated_by='' AND instr(data_json,?1)>0", "582/27 ซอยโพธิ์ปั้น แยก 21 ดินแดง กรุงเทพฯ 10400", "22/204 ถนนมอเตอร์เวย์ แขวงประเวศ เขตประเวศ กรุงเทพมหานคร 10250"],
  ["UPDATE website_content SET data_json=replace(data_json,?1,?2) WHERE id='settings:main' AND updated_by='' AND instr(data_json,?1)>0", "Local Alike 79/1 ซอยสุนทรศิริ ถนนประชาราษฎร์บำเพ็ญ 6 แยก 3 แขวงห้วยขวาง เขตห้วยขวาง กรุงเทพมหานคร 10310", ""],
  // The site sells experiences.
  ["UPDATE website_content SET data_json=replace(replace(data_json,?1,?2),?3,?4) WHERE id='settings:main' AND updated_by='' AND (instr(data_json,?1)>0 OR instr(data_json,?3)>0)", "ทริปที่ออกแบบร่วมกับคนในชุมชน ทุกการเดินทาง", "ประสบการณ์ที่ออกแบบร่วมกับคนในชุมชน ทุกการเดินทาง", '"title":"จอยทัวร์"', '"title":"เที่ยวร่วมกลุ่ม"'],
];

/** Creates the table once per server instance and fills it from the imported seed when empty. */
async function database() {
  if (!env.DB) throw new ContentError("Website storage is unavailable.", 503);
  const db = env.DB;
  ready ||= (async () => {
    await db.prepare("CREATE TABLE IF NOT EXISTS website_content (id TEXT PRIMARY KEY,kind TEXT NOT NULL,revision INTEGER NOT NULL,data_json TEXT NOT NULL,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL)").run();
    const count = await db.prepare("SELECT COUNT(*) AS total FROM website_content").first<{ total: number }>();
    if (!count?.total) await db.batch(seedDocs().map((doc) => db.prepare("INSERT OR IGNORE INTO website_content (id,kind,revision,data_json,updated_by,updated_at) VALUES (?,?,0,?,'','')").bind(doc.id, doc.kind, JSON.stringify(doc.data))));
    else await db.batch([
      ...CORRECTIONS.map(([sql, ...values]) => db.prepare(sql).bind(...values)),
      // Attractions came after the import. Each starting page is added once; one that staff saved or hid is left alone.
      ...seedDocs().filter((doc) => doc.kind === "attraction").map((doc) => db.prepare("INSERT OR IGNORE INTO website_content (id,kind,revision,data_json,updated_by,updated_at) VALUES (?,?,0,?,'','')").bind(doc.id, doc.kind, JSON.stringify(doc.data))),
    ]);
  })().catch((error) => { ready = null; throw error; });
  await ready;
  return db;
}
function toDoc(row: Row): SiteDoc | null {
  if (!(DOC_KINDS as string[]).includes(row.kind)) return null;
  try { return { id: row.id, kind: row.kind as DocKind, revision: row.revision, data: JSON.parse(row.data_json) as DocData, updatedBy: row.updated_by, updatedAt: row.updated_at }; } catch { return null; }
}
export async function readDocs(only?:"trip"): Promise<SiteDoc[]> {
  const db = await database(), result = await db.prepare("SELECT id,kind,revision,data_json,updated_by,updated_at FROM website_content "+(only==="trip"?"WHERE kind='trip' ":"")+"ORDER BY id").all<Row>();
  return (result.results || []).map(toDoc).filter((doc): doc is SiteDoc => !!doc);
}

/** What a staff list shows about a document, without its text and photos. */
export type DocSummary = { id: string; kind: DocKind; revision: number; updatedAt: string; title: string; slug: string; published: boolean; tripKind: string; region: string; date: string };
export type DocPage = { regions?:string[]; journeys?:Record<string,string>; items: DocSummary[]; total: number; page: number; all: number; published: number; counts: Record<string, number> };
// Unreadable rows become empty objects, so one bad row cannot stop the whole list.
const LISTED = `WITH d AS (SELECT id,kind,revision,updated_at,CASE WHEN json_valid(data_json) THEN data_json ELSE '{}' END AS j FROM website_content),
 l AS (SELECT id,kind,revision,updated_at,
  CASE kind WHEN 'settings' THEN 'Home page, contact details' ELSE coalesce(nullif(json_extract(j,'$.title'),''),'Untitled') END AS title,
  coalesce(json_extract(j,'$.slug'),'') AS slug,
  CASE WHEN kind='settings' OR json_extract(j,'$.published')=1 THEN 1 ELSE 0 END AS live,
  coalesce(json_extract(j,'$.order'),0) AS ord,coalesce(json_extract(j,'$.date'),'') AS day,
  coalesce(json_extract(j,'$.kind'),'') AS trip_kind,coalesce(json_extract(j,'$.place'),'') AS place,coalesce(json_extract(j,'$.region'),json_extract(j,'$.province'),'') AS region FROM d)`;
/** One page of documents, filtered and counted in the database. */
export async function listDocs(query: { journeys?:Record<string,string>; region?:string; journey?:string; kind?: string; q?: string; source?: string; status?: string; page?: number }): Promise<DocPage> {
  const db = await database(), kind = (DOC_KINDS as string[]).includes(query.kind || "") ? query.kind! : "", search = (query.q || "").trim().toLowerCase().slice(0, 120);
  const catalog=kind==="trip"&&query.journeys;
  const args: (string|number)[]=catalog?[query.region||"",query.journey||"",JSON.stringify(catalog)]:[];
  const where = `(?1='' OR kind=?1) AND (?2='' OR instr(lower(title||' /site'||CASE kind WHEN 'trip' THEN '/trips/p/' WHEN 'attraction' THEN '/attractions/' WHEN 'post' THEN '/update/' WHEN 'page' THEN '/' ELSE '' END||slug${catalog?"||' '||place||' '||region||' '||trip_kind":""}),?2)>0) AND (?3='' OR (revision>0)=(?3='Planner'))${catalog?` AND (?4='' OR region=?4) AND (?5='' OR coalesce((SELECT value FROM json_each(?6) WHERE key=l.slug),'unclassified')=?5)`:""}`;
  const source = query.source === "Planner" || query.source === "Imported" ? query.source : "", status = query.status === "Published" ? 1 : query.status === "Hidden" ? 0 : -1;
  const [kinds, sums, regions] = await Promise.all([
    db.prepare("SELECT kind,COUNT(*) AS total FROM website_content GROUP BY kind").all<{ kind: string; total: number }>(),
    db.prepare(`${LISTED} SELECT COUNT(*) AS total,coalesce(SUM(live),0) AS live FROM l WHERE ${where}`).bind(kind, search, source,...args).first<{ total: number; live: number }>(),
    catalog?db.prepare(`${LISTED} SELECT DISTINCT region FROM l WHERE kind='trip' AND region<>'' ORDER BY region`).all<{region:string}>():null,
  ]);
  const all = sums?.total || 0, live = sums?.live || 0, total = status === 1 ? live : status === 0 ? all - live : all, view = pageWindow(total, query.page || 0);
  const order = kind === "post" ? "day DESC,id" : kind ? "ord,title,id" : "id";
  const rows = await db.prepare(`${LISTED} SELECT id,kind,revision,updated_at,title,slug,live,trip_kind,region,day FROM l WHERE ${where} AND (?${4+args.length}=-1 OR live=?${4+args.length}) ORDER BY ${order} LIMIT ?${5+args.length} OFFSET ?${6+args.length}`).bind(kind, search, source,...args, status, LIST_PAGE_SIZE, view.start)
    .all<{ id: string; kind: DocKind; revision: number; updated_at: string; title: string; slug: string; live: number; trip_kind: string; region: string; day: string }>();
  return {
    regions:regions?.results.map(r=>r.region),
    items: rows.results.map((row) => ({ id: row.id, kind: row.kind, revision: row.revision, updatedAt: row.updated_at, title: row.title, slug: row.slug, published: !!row.live, tripKind: row.trip_kind, region: row.region, date: row.day })),
    total, page: view.page, all, published: live, counts: Object.fromEntries(kinds.results.map((row) => [row.kind, row.total])),
  };
}
export async function readDoc(id: string): Promise<SiteDoc | null> {
  const row = await (await database()).prepare("SELECT id,kind,revision,data_json,updated_by,updated_at FROM website_content WHERE id=?").bind(id).first<Row>();
  return row ? toDoc(row) : null;
}

/** Saves one document. `revision` is the revision the editor loaded; 0 with a new address creates it. */
export async function saveDoc(actor: string, body: { kind?: unknown; revision?: unknown; data?: unknown; previous?: unknown }) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ContentError("Invalid website request.");
  if (typeof body.kind !== "string" || !(DOC_KINDS as string[]).includes(body.kind)) throw new ContentError("Unknown content type.");
  if (!Number.isSafeInteger(body.revision) || Number(body.revision) < 0) throw new ContentError("Reload the website content before saving.");
  const kind = body.kind as DocKind, data = validateDoc(kind, body.data), slug = kind === "settings" ? "main" : validSlug((data as { slug: string }).slug);
  const id = docId(kind, slug), json = JSON.stringify(data), base = Number(body.revision), revision = base + 1, at = new Date().toISOString(), db = await database();
  const existing = await db.prepare("SELECT revision FROM website_content WHERE id=?").bind(id).first<{ revision: number }>();
  // `previous` is the web address the editor loaded. When it differs, the item moves to the new address and the
  // earlier one forwards to it.
  if (kind !== "settings" && typeof body.previous === "string" && body.previous && body.previous !== slug) {
    const from = validSlug(body.previous), fromId = docId(kind, from);
    const old = await db.prepare("SELECT revision FROM website_content WHERE id=?").bind(fromId).first<{ revision: number }>();
    if (!old) throw new ContentError("This item no longer exists. Reload the website content.", 409);
    if (old.revision !== base) throw new ContentError("Someone else saved this item. Reload it before saving yours.", 409);
    const taken = existing || (kind === "trip" && await db.prepare("SELECT 1 AS used FROM tour_programs WHERE slug=?").bind(slug).first().catch(() => null));
    if (taken) throw new ContentError("That web address is already used by another item.", 409);
    const follow: ReturnType<typeof db.prepare>[] = [];
    if (kind === "post") {
      // Attractions list the articles shown on their page by address.
      const places = await db.prepare("SELECT id,revision,data_json FROM website_content WHERE kind='attraction' AND instr(data_json,?)>0").bind(JSON.stringify(from)).all<{ id: string; revision: number; data_json: string }>();
      for (const place of places.results) {
        const data = JSON.parse(place.data_json) as { posts?: string[] };
        if (!data.posts?.includes(from)) continue;
        data.posts = data.posts.map((item) => item === from ? slug : item);
        follow.push(db.prepare("UPDATE website_content SET revision=revision+1,data_json=?,updated_by=?,updated_at=? WHERE id=? AND revision=?").bind(JSON.stringify(data), actor, at, place.id, place.revision));
      }
    }
    await db.batch([
      db.prepare("INSERT INTO website_content (id,kind,revision,data_json,updated_by,updated_at) SELECT ?,kind,?,?,?,? FROM website_content WHERE id=? AND revision=?").bind(id, revision, json, actor, at, fromId, base),
      db.prepare("DELETE FROM website_content WHERE id=? AND revision=? AND EXISTS (SELECT 1 FROM website_content WHERE id=?)").bind(fromId, base, id),
      ...(await moveStatements(db, kind as MoveKind, from, slug, actor)), ...follow,
    ]);
  } else if (!existing) {
    if (kind==="trip" && await db.prepare("SELECT 1 AS used FROM tour_programs WHERE slug=?").bind(slug).first())
      throw new ContentError("This address belongs to a group program.",409);
    if (base !== 0) throw new ContentError("This item no longer exists. Reload the website content.", 409);
    await db.prepare("INSERT OR IGNORE INTO website_content (id,kind,revision,data_json,updated_by,updated_at) VALUES (?,?,?,?,?,?)").bind(id, kind, revision, json, actor, at).run();
  } else {
    if (existing.revision !== base) throw new ContentError(base === 0 && kind !== "settings" ? "That web address is already used by another item." : "Someone else saved this item. Reload it before saving yours.", 409);
    await db.prepare("UPDATE website_content SET revision=?,data_json=?,updated_by=?,updated_at=? WHERE id=? AND revision=?").bind(revision, json, actor, at, id, base).run();
  }
  const saved = await db.prepare("SELECT id,kind,revision,data_json,updated_by,updated_at FROM website_content WHERE id=?").bind(id).first<Row>();
  if (!saved || saved.revision !== revision || saved.data_json !== json || saved.updated_by !== actor) throw new ContentError("Someone else saved this item. Reload it before saving yours.", 409);
  cache = null; saves++;
  // The other running copies of the app drop what they keep within a few seconds.
  await changed("site");
  return toDoc(saved)!;
}

let cache: { until: number; site: Site; version: number | null } | null = null, saves = 0;
let shown: { base: Site; offers: number | null; until: number; site: Site } | null = null;
const SHOWN_MS = 30_000;
const CACHE_MS = 60_000;
/** Published content for the public pages. Falls back to the imported seed if storage cannot be reached. */
export async function publicSite(): Promise<{ site: Site; live: boolean }> {
  const result=await baseSite();
  if(!result.live)return result;
  const {applyOffers}=await import("../promotions/program-store");
  return {site:{...result.site,trips:await applyOffers(result.site.trips)},live:true};
}
/**
 * The same content for pages people only read: the website, the sitemap. Promotions are kept for half a minute, or
 * until one is saved, so a page view does not ask the database for them. Anything that takes money, holds seats or
 * quotes a price to charge uses publicSite, which works promotions out again every time.
 */
export async function shownSite(): Promise<{ site: Site; live: boolean }> {
  const result = await baseSite();
  if (!result.live) return result;
  const offers = await versionOf("offers");
  if (shown && shown.base === result.site && Date.now() < shown.until && (offers === null || shown.offers === offers)) return { site: shown.site, live: true };
  const base = result.site;
  return oneRead("shown@" + offers + "@" + saves, async () => {
    const {applyOffers}=await import("../promotions/program-store");
    const site = { ...base, trips: await applyOffers(base.trips) };
    shown = { base, offers, until: Date.now() + spread(SHOWN_MS), site };
    return { site, live: true };
  });
}
/**
 * Visitors who arrive together after the minute is up wait for one read. Copies of the app expire at different
 * moments, and all of them read again within a few seconds of a save, whichever copy took it.
 */
async function baseSite(): Promise<{ site: Site; live: boolean }> {
  const version = await versionOf("site");
  if (cache && Date.now() < cache.until && (version === null || cache.version === version)) return { site: cache.site, live: true };
  return oneRead("site@" + saves + "@" + version, () => readSite(version));
}
async function readSite(version: number | null): Promise<{ site: Site; live: boolean }> {
  const started = saves;
  try {
    const site = assembleSite(await readDocs());
    // Prefer Sales classifications to legacy marketing labels. Never change the pricing or checkout fields.
    const confirmed=await env.DB!.prepare("SELECT trip_slug,type FROM trip_types").all<{trip_slug:string;type:string}>().catch(()=>null);
    const kinds=new Map(confirmed?.results.map(t=>[t.trip_slug,t.type]));
    for(const t of site.trips){
      const type=kinds.get(t.slug);
      if(type)t.kind=type==="join"?"Join Tour":type==="private"?"Private Tour":"Standard trip";
    }
    const {programs,retail}=await import("./programs");
    // If only the group programs cannot be read, keep the last ones shown and ask again soon.
    const groups=await programs().then(list=>list.map(retail),()=>null);
    site.trips.push(...(groups||cache?.site.trips.filter(trip=>trip.group)||[]));
    // A save made while this was being read is not in it: show it to these visitors, but do not keep it.
    if (started === saves) cache = { until: Date.now() + spread(groups ? CACHE_MS : 5_000), site, version };
    return { site, live: true };
  } catch {
    return { site: cache?.site || seedSite(), live: false };
  }
}
