import { env } from "cloudflare:workers";
import { oncePerDatabase } from "../once-per-database";
import { partner, retail, type Program, dateTH } from "../website/programs";
import { contractPrice, retailRate, type Policy } from "../website/group-price";

export async function partnerDB() {
  const db = env.DB!;
  await oncePerDatabase(db, "partner-contract-v2", () =>
    db.batch(
      [
        "CREATE TABLE IF NOT EXISTS partner_directory(account TEXT PRIMARY KEY,organization TEXT,contact TEXT,phone TEXT,logo TEXT)",
        "CREATE TABLE IF NOT EXISTS partner_members(email TEXT PRIMARY KEY,org TEXT NOT NULL,role TEXT NOT NULL)",
        "CREATE TABLE IF NOT EXISTS partner_terms(org TEXT PRIMARY KEY,plan TEXT NOT NULL DEFAULT 'Standard',promo INTEGER NOT NULL DEFAULT 0)",
        "CREATE TABLE IF NOT EXISTS partner_prices(org TEXT,slug TEXT,service TEXT,band TEXT,net INTEGER NOT NULL,PRIMARY KEY(org,slug,service,band))",
        "CREATE TABLE IF NOT EXISTS program_partner_net(org TEXT,slug TEXT,service TEXT,band TEXT,net INTEGER NOT NULL,PRIMARY KEY(org,slug,service,band))",
        "CREATE TABLE IF NOT EXISTS partner_booking(id TEXT PRIMARY KEY,org TEXT,agent TEXT,public INTEGER,client INTEGER,collected TEXT,transfer TEXT)",
        "CREATE TABLE IF NOT EXISTS partner_log(org TEXT,actor TEXT,action TEXT,details TEXT,stamp TEXT DEFAULT CURRENT_TIMESTAMP)",
      ].map((s) => db.prepare(s)),
    ),
  );
  return db;
}
export const roles = ["Admin", "Sales", "Finance", "Presenter"];
export async function membership(email: string) {
  const db = await partnerDB();
  if (await partner(email)) return { org: email, role: "Owner" };
  const m = await db
    .prepare("SELECT org,role FROM partner_members WHERE email=?")
    .bind(email)
    .first<{ org: string; role: string }>();
  return m && roles.includes(m.role) && (await partner(m.org)) ? m : null;
}
export const priceKey = (slug: string, service: string, band: string) =>
  JSON.stringify([slug, service, band]);
export async function agreement(org: string) {
  const db = await partnerDB();
  const [t, rows, profile, overrides] = await Promise.all([
    db
      .prepare("SELECT plan,promo FROM partner_terms WHERE org=?")
      .bind(org)
      .first<{ plan: string; promo: number }>(),
    db
      .prepare("SELECT * FROM partner_prices WHERE org IN (?, 'Preferred')")
      .bind(org)
      .all<{
        org: string;
        slug: string;
        service: string;
        band: string;
        net: number;
      }>(),
    db
      .prepare(
        "SELECT organization,logo,contact,phone FROM partner_directory WHERE account=?",
      )
      .bind(org)
      .first<{
        organization: string;
        logo: string;
        phone: string;
        contact: string;
      }>(),
    db
      .prepare(
        "SELECT slug,service,band,net FROM program_partner_net WHERE org=?",
      )
      .bind(org)
      .all<{ slug: string; service: string; band: string; net: number }>(),
  ]);
  const plan = t?.plan || "Standard";
  const rates = new Map<string, number>();
  for (const r of rows.results)
    if (
      (plan === "Custom" && r.org === org) ||
      (plan === "Preferred" && r.org === "Preferred")
    )
      rates.set(priceKey(r.slug, r.service, r.band), r.net);
  for (const r of overrides.results)
    rates.set(priceKey(r.slug, r.service, r.band), r.net);
  return { plan, rates, promo: t?.promo || 0, profile };
}
export type Terms = Awaited<ReturnType<typeof agreement>>;
export function netRate(t: Terms, p: Program, j: number, i: number) {
  const v = p.variants[j];
  if (!(v?.prices[i] > 0)) return 0;
  return (
    t.rates.get(priceKey(p.slug, v.label, v.bands[i])) ??
    Math.round(v.prices[i] * 100)
  );
}
export function quote(
  t: Terms,
  p: Program,
  j: number,
  n: number,
  day: string,
  policy?: Policy,
) {
  const v = p.variants[j];
  if (!v) return;
  try {
    const retailQuote = contractPrice(
      retail(p).group!.variants[j],
      n,
      day,
      policy,
    );
    if (!retailQuote) return;
    const net = netRate(t, p, j, retailQuote.index);
    const client = Math.round((retailQuote.amount * (10000 - t.promo)) / 10000);
    if (net <= 0 || !Number.isSafeInteger(client) || client < net * n) return;
    return {
      net,
      client,
      public: retailQuote.amount,
      profit: client - net * n,
    };
  } catch {
    return;
  }
}
export function safePromo(t: Terms, items: Program[]) {
  return items.every((p) =>
    p.variants.every((v, j) =>
      v.prices.every(
        (price, i) =>
          !price ||
          Math.round(
            ((v.retailSatang?.[i] || Math.round(retailRate(price) * 100)) *
              (10000 - t.promo)) /
              10000,
          ) >= netRate(t, p, j, i),
      ),
    ),
  );
}
export function logChange(
  org: string,
  actor: string,
  action: string,
  data: unknown,
) {
  return env
    .DB!.prepare(
      "INSERT INTO partner_log(org,actor,action,details) VALUES(?,?,?,?)",
    )
    .bind(org, actor, action, JSON.stringify(data));
}
export async function revoke(org: string, actor: string) {
  const db = await partnerDB();
  await db.batch(
    [
      "DELETE FROM tour_partners WHERE email=?",
      "DELETE FROM partner_members WHERE org=?",
      "DELETE FROM partner_terms WHERE org=?",
      "DELETE FROM partner_prices WHERE org=?",
      "DELETE FROM program_partner_net WHERE org=?",
    ]
      .map((s) => db.prepare(s).bind(org))
      .concat(logChange(org, actor, "remove", dateTH())),
  );
}
