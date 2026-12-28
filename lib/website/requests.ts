import { htmlPolicy } from "./csp";
import { env } from "cloudflare:workers";
import { ContentError } from "./model";
import { ensureAttributionColumn } from "../performance/attribution";
export type Lead = {
  id: string;
  profile: string;
  kind: string;
  slug: string;
  day: string;
  guests: number;
  minimum: number;
  name: string;
  email: string;
  phone: string;
  note: string;
  title: string;
  body: string;
  images: string;
  amount: number;
  share: string;
  confirmed: number;
  revision: number;
  booking: string;
  order_id: string;
  created: number;
  payment?: string;
  people?: number;
  has_pdf?: number;
  /** The campaign on the page the request was sent from, stored as lib/performance/attribution.ts writes it. */
  attribution?: string;
};
export const schema = `CREATE TABLE IF NOT EXISTS website_requests (
 id TEXT PRIMARY KEY, profile TEXT NOT NULL, kind TEXT NOT NULL, slug TEXT NOT NULL, day TEXT NOT NULL,
 guests INTEGER NOT NULL, minimum INTEGER NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, note TEXT NOT NULL,
 title TEXT NOT NULL, body TEXT DEFAULT '', images TEXT DEFAULT '[]', amount INTEGER DEFAULT 0, share TEXT DEFAULT '',
 confirmed INTEGER DEFAULT 0, revision INTEGER DEFAULT 0, booking TEXT DEFAULT '', order_id TEXT DEFAULT '', created INTEGER NOT NULL, pdf BLOB)`;
export const fields =
  "id,profile,kind,slug,day,guests,minimum,name,email,phone,note,title,body,images,amount,share,confirmed,revision,booking,order_id,created,(pdf IS NOT NULL) AS has_pdf,attribution";
let init: Promise<unknown> | undefined;
export async function requests() {
  const db = env.DB;
  if (!db) throw new ContentError("Storage unavailable", 503);
  init ??= db
    .batch(
      [
        schema,
        "CREATE TABLE IF NOT EXISTS website_group_quotes(request_id TEXT PRIMARY KEY, amount INTEGER NOT NULL, minimum INTEGER NOT NULL)",
        "CREATE TABLE IF NOT EXISTS website_order_links(order_id TEXT PRIMARY KEY,booking TEXT NOT NULL)",
        "CREATE TABLE IF NOT EXISTS website_proposal_links(share TEXT PRIMARY KEY,published INTEGER NOT NULL)",
        "CREATE TABLE IF NOT EXISTS website_transfer(code TEXT PRIMARY KEY,profile TEXT UNIQUE NOT NULL,expires INTEGER NOT NULL)",
        "CREATE INDEX IF NOT EXISTS web_profile ON website_requests(profile)",
        "CREATE INDEX IF NOT EXISTS web_share ON website_requests(share)",
        "CREATE UNIQUE INDEX IF NOT EXISTS web_interest ON website_requests(slug,day,email) WHERE kind='interest'",
      ].map((sql) => db.prepare(sql)),
    )
    .then(() => ensureAttributionColumn(db, "website_requests"))
    .catch((e) => {
      init = undefined;
      throw e;
    });
  await init;
  return db;
}
/** A proposal link works this long after it was last published. Publishing again renews it. */
export const PROPOSAL_DAYS = 90;
export const proposalPublished = async (share: string) => { const db = await requests(); await db.prepare("INSERT INTO website_proposal_links(share,published) VALUES(?,?) ON CONFLICT(share) DO UPDATE SET published=excluded.published").bind(share, Date.now()).run(); };
/** Proposals published before this was recorded count from the day the request was made. */
export const proposalOpen = async (share: string, created: number) => { const db = await requests(), at = await db.prepare("SELECT published FROM website_proposal_links WHERE share=?").bind(share).first<number>("published"); return Date.now() - (at || created) < PROPOSAL_DAYS * 86_400_000; };
export const key = () => crypto.randomUUID().replaceAll("-", "");
export const today = () =>
  new Date(Date.now() + 25200000).toISOString().slice(0, 10);
export function validDay(day: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0, 10) === day &&
    day > today()
  );
}
export async function people(l: Lead) {
  if (l.kind !== "interest") return l.guests;
  return Number(
    await (
      await requests()
    )
      .prepare(
        "SELECT sum(guests) FROM website_requests WHERE kind='interest' AND slug=? AND day=?",
      )
      .bind(l.slug, l.day)
      .first("sum(guests)"),
  );
}
/** Cancelled by the customer. The kind keeps what it was, after "cancelled-". */
export const isCancelled = (l: Pick<Lead, "kind">) => l.kind.startsWith("cancelled-");
export function eligible(l: Lead, count: number) {
  return !isCancelled(l) && !!l.share && l.amount >= 1000 && validDay(l.day) && count >= l.minimum;
}
export const esc = (v: string) =>
  v
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};
export function sheet(body: string, status = 200) {
  const html =
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>My trips · Local Alike</title><style>body{max-width:820px;margin:auto;padding:5vw;color:#1a1a1a;font:16px/1.65 system-ui}strong{border-left:6px solid #f07b64;padding-left:12px}article{border-top:1px solid #ddd;padding:24px 0}a{color:#9f3d28}a.language{float:right}input{padding:12px;border-radius:12px;border:1px solid #bbb;font:inherit;max-width:80%}details{margin:20px 0}summary{cursor:pointer}button{background:#f07b64;color:#1a1a1a;border:0;font:inherit;font-weight:600;border-radius:32px;padding:10px 22px;cursor:pointer}img{width:48%;aspect-ratio:1.5;object-fit:cover;border-radius:18px;margin:1%}p,h1{white-space:pre-wrap;overflow-wrap:anywhere}@media print{button,nav,form,details{display:none}img{break-inside:avoid}}</style><link rel="stylesheet" href="/site-assets/document.css?v=7"><script defer src="/site-assets/language.js?v=9"></script><strong>Local Alike</strong><a class="language" href="?lang=th" hreflang="th">TH</a>${body}</html>`;
  return new Response(html, { status, headers: { ...privateHeaders, "Content-Type": "text/html;charset=utf-8", "Content-Security-Policy": htmlPolicy(html) } });
}
export const linkFor = (l: Lead) =>
  "https://go.localalike.com/itinerary-" + l.share;
