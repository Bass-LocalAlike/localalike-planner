// What Sales adds to a booking they record themselves: who sold it, the customer's company and what the trip includes.
// The payment link's page (quote-page.ts) shows these three, and reports count sales by the person here.
import { env } from "cloudflare:workers";
import { oncePerDatabase } from "../once-per-database";
import { ContentError } from "./model";

/** trip: one the website sells. custom: put together by Sales, not on the website. */
export type SaleKind = "trip" | "custom";
export type StaffSale = { orderId: string; seller: string; sellerName: string; kind: SaleKind; company: string; details: string; createdAt: string };
type Row = { order_id: string; seller: string; seller_name: string; kind: string; company: string; details: string; created_at: string };
const toSale = (row: Row): StaffSale => ({ orderId: row.order_id, seller: row.seller, sellerName: row.seller_name, kind: row.kind === "custom" ? "custom" : "trip", company: row.company, details: row.details, createdAt: row.created_at });

/** The address a trip put together by Sales is stored under: the private-tour flow already understands it. */
export const CUSTOM_SLUG = "private";

export async function staffSaleTable() {
  if (!env.DB) throw new ContentError("Booking storage is unavailable.", 503);
  const db = env.DB;
  await oncePerDatabase(db, "staff_sales", () => db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS staff_sales (order_id TEXT PRIMARY KEY,seller TEXT NOT NULL,seller_name TEXT NOT NULL,kind TEXT NOT NULL,company TEXT NOT NULL DEFAULT '',details TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL)"),
    db.prepare("CREATE INDEX IF NOT EXISTS staff_sales_seller ON staff_sales(seller,created_at)"),
  ]));
  return db;
}

const line = (value: unknown, label: string, max: number) => {
  const text = typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim() : "";
  if (text.length > max) throw new ContentError(`${label} is too long.`);
  return text;
};
/** The company and the trip details as typed. Lines are kept, so a day-by-day plan reads as it was written. */
export function saleExtras(input: { company?: unknown; details?: unknown }) {
  const details = typeof input.details === "string" ? input.details.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").replace(/\n{3,}/g, "\n\n").trim() : "";
  if (details.length > 4000) throw new ContentError("Trip details are too long.");
  return { company: line(input.company, "Company name", 160), details };
}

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

export const saveStatement = (db: NonNullable<typeof env.DB>, sale: StaffSale) =>
  db.prepare("INSERT OR REPLACE INTO staff_sales (order_id,seller,seller_name,kind,company,details,created_at) VALUES (?,?,?,?,?,?,?)").bind(sale.orderId, sale.seller, sale.sellerName, sale.kind, sale.company, sale.details, sale.createdAt);

export async function staffSales(ids: string[]): Promise<Record<string, StaffSale>> {
  if (!ids.length) return {};
  const db = await staffSaleTable();
  const rows = (await db.prepare(`SELECT order_id,seller,seller_name,kind,company,details,created_at FROM staff_sales WHERE order_id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all<Row>()).results || [];
  return Object.fromEntries(rows.map((row) => [row.order_id, toSale(row)]));
}
export const staffSale = async (id: string): Promise<StaffSale | null> => (await staffSales([id]))[id] || null;
