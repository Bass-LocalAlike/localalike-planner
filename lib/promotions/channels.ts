import { env } from "cloudflare:workers";
import { oncePerDatabase } from "../once-per-database";
import {
  affiliateByCode,
  affiliateFromCookie,
  attributeOrder,
} from "./affiliates";
import { partner, dateTH } from "../website/programs";
export const rulesSQL =
  "CREATE TABLE IF NOT EXISTS channel_rules(slug TEXT PRIMARY KEY,allowed TEXT NOT NULL)";
const store = async () => {
  const db = env.DB!;
  await oncePerDatabase(db, "sales_channels_v1", () =>
    db.batch(
      [
        rulesSQL,
        "CREATE TABLE IF NOT EXISTS reseller_names(email TEXT PRIMARY KEY,name TEXT NOT NULL)",
        "CREATE TABLE IF NOT EXISTS hotel_availability(id TEXT PRIMARY KEY,actor TEXT NOT NULL,approved TEXT NOT NULL)",
        "CREATE TABLE IF NOT EXISTS hotel_sales(id TEXT PRIMARY KEY,email TEXT NOT NULL,hotel TEXT NOT NULL,ref TEXT NOT NULL,slug TEXT NOT NULL,title TEXT NOT NULL,service TEXT NOT NULL,day TEXT NOT NULL,guests INTEGER NOT NULL,net INTEGER NOT NULL,guest TEXT NOT NULL,created TEXT NOT NULL,receipt TEXT UNIQUE,verified TEXT,actor TEXT,UNIQUE(email,ref))",
        "CREATE TABLE IF NOT EXISTS channel_requests(id TEXT PRIMARY KEY,code TEXT NOT NULL)",

        "CREATE TABLE IF NOT EXISTS program_trip_links (program_slug TEXT NOT NULL, trip_slug TEXT NOT NULL PRIMARY KEY, linked_by TEXT NOT NULL, linked_at TEXT NOT NULL)",
      ].map((q) => db.prepare(q)),
    ),
  );
  return db;
};
export async function rules() {
  const db = await store();
  return new Map(
    (
      await db
        .prepare("SELECT * FROM channel_rules")
        .all<{ slug: string; allowed: string }>()
    ).results.map((x) => [x.slug, JSON.parse(x.allowed) as string[]]),
  );
}
export async function setRule(slug: string, ids: string[] | null) {
  const db = await store();
  if (ids === null)
    await db.prepare("DELETE FROM channel_rules WHERE slug=?").bind(slug).run();
  else
    await db
      .prepare("INSERT OR REPLACE INTO channel_rules VALUES (?,?)")
      .bind(slug, JSON.stringify(ids))
      .run();
}
async function eligible(code: string, slug: string, buyer: string) {
  const creator = await affiliateByCode(code);
  if (creator?.status !== "approved") return;
  const email = creator!.email;
  if (buyer && email.toLowerCase() === buyer.trim().toLowerCase()) return;
  const db = await store();
  const restrictions = await db
    .prepare(
      "SELECT allowed FROM channel_rules WHERE slug=? OR slug IN (SELECT program_slug FROM program_trip_links WHERE trip_slug=?)",
    )
    .bind(slug, slug)
    .all<{ allowed: string }>();
  if (
    restrictions.results.some(
      (r) => !JSON.parse(r.allowed).includes("aff:" + code),
    )
  )
    return;
  return true;
}
export async function saveSource(
  req: Request,
  id: string,
  slug: string,
  buyer: string,
) {
  const code = affiliateFromCookie(req);
  if (code && (await eligible(code, slug, buyer)))
    await (await store())
      .prepare("INSERT OR IGNORE INTO channel_requests VALUES (?,?)")
      .bind(id, code)
      .run();
}
export async function credit(
  req: Request,
  id: string,
  slug: string,
  amount: number,
  sub: string,
  buyer: string,
  requestId = "",
) {
  const saved = requestId
    ? await (await store())
        .prepare("SELECT code FROM channel_requests WHERE id=?")
        .bind(requestId)
        .first<{ code: string }>()
    : null;
  const code = saved?.code || affiliateFromCookie(req);
  if (!code) return;
  const channel = await eligible(code, slug, buyer);
  if (!channel) return;
  await attributeOrder(code, id, amount, sub, buyer);
}
import { agreement, membership, partnerDB, quote } from "./agreements";
import { applyOffers } from "./program-store";
import { programs, retail } from "../website/programs";
import { runsOn } from "../website/group-price";
import { fitsDay, orderTable, newOrderId } from "../website/orders";
export type Sale = {
  client?: number;
  public?: number;
  agent?: string;
  collected?: string;
  transfer?: string;
  available: number;
  id: string;
  email: string;
  hotel: string;
  ref: string;
  slug: string;
  title: string;
  service: string;
  day: string;
  guests: number;
  net: number;
  guest: string;
  receipt: string | null;
};
export async function hotelSales(email?: string) {
  await partnerDB();
  const db = await store();
  return (
    await db
      .prepare(
        "SELECT h.*,b.client,b.public,b.agent,b.collected,b.transfer,EXISTS(SELECT 1 FROM hotel_availability a WHERE a.id=h.id) available FROM hotel_sales h LEFT JOIN partner_booking b ON b.id=h.id WHERE (?='' OR email=?) ORDER BY receipt IS NULL DESC,created DESC LIMIT 200",
      )
      .bind(email || "", email || "")
      .all<Sale>()
  ).results;
}
export async function hotelName(email: string) {
  return (
    (
      await (await store())
        .prepare("SELECT name FROM reseller_names WHERE email=?")
        .bind(email)
        .first<{ name: string }>()
    )?.name || ""
  );
}
export async function saveName(email: string, name: string) {
  if (!name.trim() || name.length > 90 || !(await partner(email)))
    throw Error("Check partner name");
  await (await store())
    .prepare("INSERT OR REPLACE INTO reseller_names VALUES(?,?)")
    .bind(email, name.trim())
    .run();
}
export async function submitHotel(actor: string, data: FormData) {
  const member = await membership(actor);
  if (!member || !["Owner", "Admin", "Sales"].includes(member.role))
    return false;
  const email = member.org;
  const val = (k: string) => String(data.get(k) || "").trim(),
    ref = val("ref").toUpperCase(),
    guest = val("guest").toLowerCase(),
    day = val("day"),
    guests = Number(val("guests")),
    slug = val("slug");
  const hotel = await hotelName(email),
    program = (await programs()).find((t) => t.slug === slug);
  if (
    !hotel ||
    !program ||
    !(await partner(email)) ||
    !/^\d{4}-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day ||
    day <= dateTH() ||
    day < program.start ||
    day > program.end ||
    !Number.isSafeInteger(guests) ||
    guests < 1 ||
    !ref ||
    ref.length > 80 ||
    !/^\S+@\S+\.\S+$/.test(guest) ||
    guest.length > 160 ||
    !val("option")
  )
    return false;
  if (
    program.classification === "standard" &&
    (!runsOn({ group: program }, day, dateTH()) ||
      (program.dailyCap &&
        !(await fitsDay(slug, day, guests, program.dailyCap))))
  )
    return false;
  if (!/^\d+$/.test(val("option"))) return false;
  const j = Number(val("option")),
    variant = program.variants[j];
  const terms = await agreement(email);
  const [trip] = await applyOffers([retail(program)]);
  const price = quote(terms, program, j, guests, day, trip.pricing);
  if (
    !price ||
    price.net * guests !== Number(val("total")) ||
    ((val("client") || terms.promo || terms.plan !== "Standard") &&
      Number(val("client")) !== price.client)
  )
    return false;
  const { net } = price,
    id = newOrderId(dateTH()),
    db = await store();
  const [r] = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO hotel_sales(id,email,hotel,ref,slug,title,service,day,guests,net,guest,created)
 SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM channel_rules WHERE slug=? AND NOT EXISTS(SELECT 1 FROM json_each(allowed) WHERE value=?))
 AND EXISTS(SELECT 1 FROM tour_programs WHERE slug=? AND published=1 AND revision=?)
 AND EXISTS(SELECT 1 FROM tour_partners WHERE email=? AND expires>=? AND audience IN ('Hotel','Partner'))
 AND (?=? OR EXISTS(SELECT 1 FROM partner_members WHERE org=? AND email=? AND role IN ('Admin','Sales')))`,
      )
      .bind(
        id,
        email,
        hotel,
        ref,
        slug,
        program.title,
        variant.label,
        day,
        guests,
        net,
        guest,
        new Date().toISOString(),
        slug,
        email,
        slug,
        program.revision,
        email,
        dateTH(),
        actor,
        email,
        email,
        actor,
      ),
    db
      .prepare(
        "INSERT INTO partner_booking(id,org,agent,public,client) SELECT ?,?,?,?,? WHERE changes()=1",
      )
      .bind(id, email, actor, price.public, price.client),
  ]);

  return !!r.meta.changes;
}
export async function approveDate(id: string, actor: string) {
  const db = await store();
  return db
    .prepare(
      "INSERT OR IGNORE INTO hotel_availability SELECT id,?,? FROM hotel_sales WHERE id=? AND day>=? AND receipt IS NULL",
    )
    .bind(actor, new Date().toISOString(), id, dateTH())
    .run();
}
export async function verifyHotel(
  id: string,
  actor: string,
  receipt: string,
  amount: number,
) {
  if (
    !receipt.trim() ||
    receipt.length > 120 ||
    !Number.isSafeInteger(amount) ||
    amount <= 0
  )
    return false;
  await orderTable();
  const db = await store(),
    now = new Date().toISOString();
  const result = await db.batch([
    db
      .prepare(
        `INSERT INTO website_orders(id,created_at,updated_at,payment,handling,trip_slug,trip_title,option_label,travel_date,quantity,unit_amount,amount,currency,customer_name,customer_email,customer_phone,customer_note,paid_at,staff_note,handled_by)
 SELECT id,created,?,'paid','new',slug,title,'Booked via '||hotel||' · '||service,day,guests,net,net*guests,'thb','',guest,'','',?,ref,? FROM hotel_sales WHERE id=? AND id IN (SELECT id FROM hotel_availability) AND receipt IS NULL AND net*guests=? AND day>=? AND NOT EXISTS(SELECT 1 FROM hotel_sales WHERE receipt=?)`,
      )
      .bind(now, now, actor, id, amount, dateTH(), receipt.trim()),
    db
      .prepare(
        "UPDATE hotel_sales SET receipt=?,verified=?,actor=? WHERE id=? AND receipt IS NULL AND changes()=1",
      )
      .bind(receipt.trim(), now, actor, id),
  ]);
  return !!result[0].meta.changes;
}
