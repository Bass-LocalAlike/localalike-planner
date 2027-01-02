// What Sales adds to a booking they record themselves: who sold it, the customer's company and what the trip includes.
// The payment link's page (quote-page.ts) shows these three, and reports count sales by the person here.
import { env } from "cloudflare:workers";
import { oncePerDatabase } from "../once-per-database";
import { ContentError } from "./model";

/** trip: one the website sells. custom: put together by Sales, not on the website. */
export type SaleKind = "trip" | "custom";
/**
 * One trip of a booking. `list` is the price before the discount (the website's own for a website trip), in satang, and
 * `amount` what is paid for it. `photos` is the website trip whose photos the customer sees, "" for none.
 * `holds`: its travellers take seats off the website; Sales can choose that they do not.
 */
export type SaleTrip = { slug: string; title: string; optionLabel: string; travelDate: string; guests: number; list: number; discount: number; amount: number; details: string; photos: string; holds: boolean };
export type StaffSale = { orderId: string; seller: string; sellerName: string; kind: SaleKind; company: string; createdAt: string; trips: SaleTrip[] };
type Row = { order_id: string; seller: string; seller_name: string; kind: string; company: string; created_at: string };
type TripRow = { order_id: string; trip_slug: string; trip_title: string; option_label: string; travel_date: string; guests: number; list_amount: number; discount: number; amount: number; details: string; photos: string; holds: number };
const toSale = (row: Row, trips: TripRow[]): StaffSale => ({
  orderId: row.order_id, seller: row.seller, sellerName: row.seller_name, kind: row.kind === "custom" ? "custom" : "trip", company: row.company, createdAt: row.created_at,
  trips: trips.filter((trip) => trip.order_id === row.order_id).map((trip) => ({ slug: trip.trip_slug, title: trip.trip_title, optionLabel: trip.option_label, travelDate: trip.travel_date, guests: trip.guests, list: trip.list_amount, discount: trip.discount, amount: trip.amount, details: trip.details, photos: trip.photos, holds: !!trip.holds })),
});

/**
 * The address a trip put together by Sales is stored under: the private-tour flow already understands it. A booking of
 * several trips is stored under it too; its website trips then hold their seats through staff_sale_trips (orders.ts held).
 */
export const CUSTOM_SLUG = "private";

export async function staffSaleTable() {
  if (!env.DB) throw new ContentError("Booking storage is unavailable.", 503);
  const db = env.DB;
  await oncePerDatabase(db, "staff_sales", () => db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS staff_sales (order_id TEXT PRIMARY KEY,seller TEXT NOT NULL,seller_name TEXT NOT NULL,kind TEXT NOT NULL,company TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL)"),
    db.prepare("CREATE INDEX IF NOT EXISTS staff_sales_seller ON staff_sales(seller,created_at)"),
    db.prepare("CREATE TABLE IF NOT EXISTS staff_sale_trips (order_id TEXT NOT NULL,position INTEGER NOT NULL,trip_slug TEXT NOT NULL,trip_title TEXT NOT NULL,option_label TEXT NOT NULL,travel_date TEXT NOT NULL,guests INTEGER NOT NULL,list_amount INTEGER NOT NULL,discount INTEGER NOT NULL,amount INTEGER NOT NULL,details TEXT NOT NULL DEFAULT '',photos TEXT NOT NULL DEFAULT '',holds INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(order_id,position))"),
    db.prepare("CREATE INDEX IF NOT EXISTS staff_sale_trips_day ON staff_sale_trips(trip_slug,travel_date)"),
  ]));
  return db;
}

/** One typed line: control characters become spaces, and a line over the limit is refused. */
export const line = (value: unknown, label: string, max: number) => {
  const text = typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim() : "";
  if (text.length > max) throw new ContentError(`${label} is too long.`);
  return text;
};
/** Typed text as one line, cut at the limit instead of refused. */
export const oneLine = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
export const companyName = (value: unknown) => line(value, "Company name", 160);
/** The trip details as typed. Lines are kept, so a day-by-day plan reads as it was written. */
export function tripDetails(value: unknown) {
  const details = typeof value === "string" ? value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").replace(/\n{3,}/g, "\n\n").trim() : "";
  if (details.length > 4000) throw new ContentError("Trip details are too long.");
  return details;
}

/** An amount to pay is written out in full: 120,000.50, never 120,000.5. */
export const baht = (satang: number) => "฿" + (satang / 100).toLocaleString("en-US", { minimumFractionDigits: satang % 100 ? 2 : 0, maximumFractionDigits: 2 });
/** What Sales takes off a trip's price, in satang: typed in baht, or as a share of the price. Never more than the price. */
export function readDiscount(value: unknown, unit: unknown, list: number) {
  if (value === undefined || value === null || value === "") return 0;
  const typed = Number(value), percent = unit === "percent";
  if (!Number.isFinite(typed) || typed < 0 || Math.abs(Math.round(typed * 100) - typed * 100) > 1e-6) throw new ContentError(percent ? "Enter the discount in percent, for example 10." : "Enter the discount in baht, for example 500.");
  if (percent && typed > 100) throw new ContentError("A discount is at most 100%.");
  const off = percent ? Math.round((list * Math.round(typed * 100)) / 10000) : Math.round(typed * 100);
  if (off > list) throw new ContentError(`The discount is more than the price (${baht(list)}).`);
  return off;
}
export const discountNote = (actor: string, trip: Pick<SaleTrip, "title" | "discount">, reason: string) => `Discount by ${actor}: ${baht(trip.discount)} off ${trip.title.slice(0, 60)}${reason ? ` (${reason})` : ""}.`;

/** The name customers see for a colleague: the one on their profile, then the one they sign in with. Never their email. */
export async function sellerName(email: string, signedInAs = "") {
  let shown = "";
  try {
    const row = await env.DB?.prepare("SELECT data FROM people_profiles WHERE lower(email)=?").bind(email.trim().toLowerCase()).first<{ data: string }>();
    const data = JSON.parse(row?.data || "{}") as { displayName?: unknown };
    if (typeof data.displayName === "string") shown = data.displayName.trim();
  } catch { /* no profiles yet */ }
  const fallback = signedInAs.trim();
  return (shown || (fallback.includes("@") ? "" : fallback)).slice(0, 80);
}

/** The rows of a sale, stored in the same step as its booking and only when that was stored. */
export const saleStatements = (db: NonNullable<typeof env.DB>, sale: StaffSale) => [
  db.prepare("INSERT INTO staff_sales (order_id,seller,seller_name,kind,company,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM website_orders WHERE id=?)").bind(sale.orderId, sale.seller, sale.sellerName, sale.kind, sale.company, sale.createdAt, sale.orderId),
  ...sale.trips.map((trip, n) => db.prepare("INSERT INTO staff_sale_trips (order_id,position,trip_slug,trip_title,option_label,travel_date,guests,list_amount,discount,amount,details,photos,holds) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM website_orders WHERE id=?)").bind(sale.orderId, n, trip.slug, trip.title, trip.optionLabel, trip.travelDate, trip.guests, trip.list, trip.discount, trip.amount, trip.details, trip.photos, trip.holds ? 1 : 0, sale.orderId)),
];

export async function staffSales(ids: string[]): Promise<Record<string, StaffSale>> {
  if (!ids.length) return {};
  const db = await staffSaleTable(), among = `WHERE order_id IN (${ids.map(() => "?").join(",")})`;
  const [sales, trips] = await Promise.all([
    db.prepare(`SELECT order_id,seller,seller_name,kind,company,created_at FROM staff_sales ${among}`).bind(...ids).all<Row>(),
    db.prepare(`SELECT order_id,trip_slug,trip_title,option_label,travel_date,guests,list_amount,discount,amount,details,photos,holds FROM staff_sale_trips ${among} ORDER BY order_id,position`).bind(...ids).all<TripRow>(),
  ]);
  return Object.fromEntries((sales.results || []).map((row) => [row.order_id, toSale(row, trips.results || [])]));
}
export const staffSale = async (id: string): Promise<StaffSale | null> => (await staffSales([id]))[id] || null;
