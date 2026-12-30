// A booking made straight from a trip page must be paid within ten minutes. After that its payment page is closed at
// Stripe, so it can take no money, and the booking is cancelled: its seats, coupon and points go back. Not timed:
// a booking staff recorded and sent as a payment link (website_pay_links), and the payment for a request the team
// confirmed (a private tour or quote, website_requests.order_id). Those keep the 35-minute page and "Pay again".
import { database } from "./orders";
import { travellerDatabase } from "./traveller";
import { requests } from "./requests";
import { releaseBooking } from "../promotions/store";
import { keyForSession } from "./payment-keys";
import { closeCheckoutSession } from "./stripe";
import { partnerHold } from "../partner-api/holds";
import { staffSale } from "./staff-sales";

export const PAY_MINUTES = 10;
/** True once a website booking made at `createdAt` may no longer be paid. */
export const payWindowOver = (createdAt: string, now = Date.now()) => { const at = Date.parse(createdAt); return Number.isFinite(at) && now - at >= PAY_MINUTES * 60_000; };
/** The line Stripe shows above the pay button. */
export const PAY_WINDOW_NOTE = "กรุณาชำระภายใน 10 นาทีหลังจอง หากเกินเวลา การจองจะถูกยกเลิกและหน้าชำระเงินจะปิด · Please pay within 10 minutes of booking; after that the booking is cancelled and this page closes.";

const unpaid = "payment IN ('pending','failed','expired') AND handling<>'cancelled'";

/** Cancels one unpaid booking after its window, and gives back what it held. Changes nothing once a payment has arrived. */
export async function cancelLate(id: string) {
  const db = await database();
  const result = await db.prepare(`UPDATE website_orders SET payment='expired',handling='cancelled',handled_by='System: not paid within ${PAY_MINUTES} minutes',updated_at=?,revision=revision+1 WHERE id=? AND ${unpaid}`).bind(new Date().toISOString(), id).run();
  if (result.meta.changes) await releaseBooking(id).catch(() => undefined);
  return !!result.meta.changes;
}

/** Whether staff sent this booking as a payment link (then it is not timed). The links live with the traveller tables.
 * When that cannot be read the answer is "yes": a booking is never cancelled on a guess. */
export async function staffLinked(id: string) {
  try {
    // A partner's booking also gets a payment link, but it was made on its own and keeps the 10 minutes.
    if (await partnerHold(id)) return false;
    if (await staffSale(id)) return true;
    const db = await travellerDatabase();
    const table = await db.prepare("SELECT 1 AS yes FROM sqlite_master WHERE type='table' AND name='website_pay_links'").first<{ yes: number }>();
    if (!table) return false;
    return !!(await db.prepare("SELECT 1 AS yes FROM website_pay_links WHERE order_id=? LIMIT 1").bind(id).first<{ yes: number }>());
  } catch { return true; }
}
/** Whether the booking pays for a request the team confirmed. Unreadable counts as "yes", for the same reason. */
export async function requestLinked(id: string) {
  try { return !!(await (await requests()).prepare("SELECT 1 AS yes FROM website_requests WHERE order_id=? LIMIT 1").bind(id).first<{ yes: number }>()); }
  catch { return true; }
}
/** Only a booking made straight from a trip page has the 10 minutes. */
export const timedBooking = async (id: string) => !(await staffLinked(id)) && !(await requestLinked(id));

/** When the time to pay for a trip-page booking ends, in milliseconds. 0 for a booking that is not timed (a staff payment link, a confirmed request). */
export async function payDeadline(id: string, createdAt: string) {
  const made = Date.parse(createdAt);
  if (!Number.isFinite(made) || !(await timedBooking(id))) return 0;
  return Math.max(made + PAY_MINUTES * 60_000, (await partnerHold(id))?.expires ?? 0);
}

export type SweepResult = { cancelled: string[]; paid: string[]; retry: string[] };
/**
 * Run every minute by the scheduler. Trip-page bookings made 10 minutes to 2 hours ago and still unpaid: the payment page
 * is closed first, and the booking is cancelled only when Stripe confirms the page can take no money (or none was
 * opened). A page that was paid in the last moment is left for the payment notice; one Stripe could not answer for is
 * tried again next minute. Older ones need nothing: Stripe closes every page itself after 35 minutes, and paying
 * again is refused after the window (lib/website/repay.ts).
 */
export async function closeLateBookings(now = Date.now(), close = closeCheckoutSession, keyFor = keyForSession): Promise<SweepResult> {
  const db = await database();
  const rows = await db.prepare(`SELECT id,stripe_session FROM website_orders WHERE ${unpaid} AND created_at<=? AND created_at>? ORDER BY created_at LIMIT 25`)
    .bind(new Date(now - PAY_MINUTES * 60_000).toISOString(), new Date(now - 2 * 3600_000).toISOString()).all<{ id: string; stripe_session: string }>();
  const out: SweepResult = { cancelled: [], paid: [], retry: [] };
  for (const row of rows.results || []) {
    if (!(await timedBooking(row.id))) continue;
    // A partner with a contract may have asked for a longer hold (lib/partner-api/bookings.ts).
    if (((await partnerHold(row.id))?.expires ?? 0) > now) continue;
    if (row.stripe_session) {
      const state = await close(row.stripe_session, await keyFor(row.stripe_session));
      if (state === "paid") { out.paid.push(row.id); continue; }
      if (state !== "closed") { out.retry.push(row.id); continue; }
    }
    if (await cancelLate(row.id)) out.cancelled.push(row.id);
  }
  return out;
}
