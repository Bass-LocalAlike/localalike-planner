import { env } from "cloudflare:workers";

// What the rest of the app needs to know about a booking that came through the partner API. Kept apart from the API
// itself, so checkout, the payment window and the bookings list can ask without loading it.

type Db = NonNullable<typeof env.DB>;
const known = new WeakSet<object>();
/** The partner tables are made on first use of the API. Until then no booking can be a partner's. */
async function ready(db: Db | undefined): Promise<Db | null> {
  if (!db) return null;
  if (known.has(db)) return db;
  if (!(await db.prepare("SELECT 1 AS yes FROM sqlite_master WHERE type='table' AND name='partner_api_bookings'").first())) return null;
  known.add(db);
  return db;
}

export type PartnerHold = { kind: "direct" | "contract"; expires: number };
/** The partner booking behind an order, or null when a partner did not make it. */
export async function partnerHold(orderId: string): Promise<PartnerHold | null> {
  const db = await ready(env.DB);
  return db ? (await db.prepare("SELECT kind,expires FROM partner_api_bookings WHERE order_id=? AND mode='live'").bind(orderId).first<PartnerHold>()) || null : null;
}

export type PartnerSource = { name: string; reference: string; kind: "direct" | "contract"; cancelRequested: boolean };
/** Which partner made each of these bookings. Empty when storage cannot say, so a list still opens. */
export async function partnerSources(ids: string[]): Promise<Record<string, PartnerSource>> {
  if (!ids.length) return {};
  try {
    const db = await ready(env.DB);
    if (!db) return {};
    const rows = await db.prepare(`SELECT b.order_id,b.kind,b.reference,b.cancel_requested,a.business FROM partner_api_bookings b JOIN partner_api_accounts a ON a.id=b.account WHERE b.mode='live' AND b.order_id IN (${ids.map(() => "?").join(",")})`)
      .bind(...ids).all<{ order_id: string; kind: "direct" | "contract"; reference: string; cancel_requested: string; business: string }>();
    return Object.fromEntries(rows.results.map((row) => [row.order_id, { name: row.business, reference: row.reference, kind: row.kind, cancelRequested: !!row.cancel_requested }]));
  } catch { return {}; }
}
