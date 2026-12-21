import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canManageRoles, getRole, pageAccess } from "@/lib/access";
import { ContentError } from "@/lib/website/model";
import { listOrders, ordersByIntent, validOrderId } from "@/lib/website/orders";
import { bankTransfersOrdered, clearPaymentKeys, enabledPaymentMethods, keyForSession, paymentOffTrips, paymentStatus, recordBankTransfer, savePaymentKeys, secretKeyOf, setPaymentMode, setTripPayment, type KeySet } from "@/lib/website/payment-keys";
import { publicSite } from "@/lib/website/store";
import { StripeError } from "@/lib/website/stripe";
import { readMoney, readMoves, readPayment, readPayout, sendToBank, type Move } from "@/lib/website/stripe-money";

const headers = { "Cache-Control": "no-store" };
/** Anyone who may see website bookings may read payments. Changing keys, switches or sending money needs an administrator. */
async function who() {
  const user = await getChatGPTUser();
  if (!user) throw new ContentError("Sign in required.", 401);
  const [page, role] = await Promise.all([pageAccess(user.email, "website.bookings"), getRole(user.email)]);
  if (!page.view) throw new ContentError("Booking access required.", 403);
  return { user, manage: page.edit && canManageRoles(role) };
}
const keySet = (value: string | null, fallback: KeySet): KeySet => value === "test" || value === "live" ? value : fallback;
function failure(error: unknown, fallback: string) {
  const known = error instanceof ContentError || error instanceof StripeError;
  return NextResponse.json({ error: known ? error.message : error instanceof SyntaxError ? "Invalid request." : fallback }, { status: known ? error.status : error instanceof SyntaxError ? 400 : 503, headers });
}
const withOrders = async (moves: Move[]) => ({ moves, orders: await ordersByIntent(moves.map((move) => move.paymentIntent)).catch(() => ({})) });

export async function GET(request: Request) {
  try {
    const { manage } = await who(), query = new URL(request.url).searchParams, view = query.get("view") || "";
    // Payment methods switched on in Stripe. Separate from the bookings list so a slow Stripe reply never delays it.
    if (!view) return NextResponse.json({ methods: await enabledPaymentMethods() }, { headers });
    const status = await paymentStatus(), set = keySet(query.get("set"), status.mode === "test" ? "test" : "live");
    if (view === "settings") {
      const [{ site }, off] = await Promise.all([publicSite(), paymentOffTrips()]);
      const trips = site.trips.filter((trip) => trip.booking === "online").map((trip) => ({ slug: trip.slug, title: trip.title, on: !off.includes(trip.slug), group: (trip.minimum ?? 1) > 1 }));
      return NextResponse.json({ payments: status, manage, trips }, { headers });
    }
    if (view === "payment") {
      const id = query.get("order"), order = validOrderId(id) ? (await listOrders(1, id))[0] : undefined;
      if (!order) throw new ContentError("This booking was not found.", 404);
      return NextResponse.json({ payment: await readPayment(await keyForSession(order.stripeSession), order.stripePaymentIntent), test: order.stripeSession.startsWith("cs_test_") }, { headers });
    }
    const key = await secretKeyOf(set);
    if (view === "money") {
      const [money, ordered] = await Promise.all([readMoney(key), bankTransfersOrdered(set).catch(() => ({}))]);
      return NextResponse.json({ set, manage, balance: money.balance, payouts: money.payouts, more: money.more, ordered, ...(await withOrders(money.moves)) }, { headers });
    }
    if (view === "moves") { const page = await readMoves(key, query.get("after") || ""); return NextResponse.json({ more: page.more, ...(await withOrders(page.moves)) }, { headers }); }
    if (view === "payout") { const one = await readPayout(key, query.get("id") || ""); return NextResponse.json({ payout: one.payout, more: one.more, ...(await withOrders(one.moves)) }, { headers }); }
    throw new ContentError("Unknown view.", 400);
  } catch (error) { return failure(error, "Payments could not be read. Try again."); }
}
/**
 * Administrators only. Keys are write-only: the response reports whether each key is present and well
 * formed, never a value. `payout` sends available balance to the company's bank account through Stripe.
 */
export async function POST(request: Request) {
  try {
    const { user, manage } = await who();
    if (!manage) throw new ContentError("Only an administrator can change payment settings or send money to the bank.", 403);
    if (request.headers.get("origin") !== new URL(request.url).origin) throw new ContentError("Open payments from the back office.", 403);
    if (!request.headers.get("content-type")?.includes("application/json")) throw new ContentError("JSON required.", 415);
    const text = await request.text();
    if (text.length > 2000) throw new ContentError("Request is too large.", 413);
    const body = JSON.parse(text) as { action?: unknown; set?: unknown; secretKey?: unknown; webhookSecret?: unknown; publishableKey?: unknown; mode?: unknown; trip?: unknown; on?: unknown; amount?: unknown; currency?: unknown; request?: unknown };
    if (body.action === "mode") return NextResponse.json({ payments: await setPaymentMode(user.email, body.mode) }, { headers });
    if (body.action === "trip") return NextResponse.json({ off: await setTripPayment(user.email, body.trip, body.on) }, { headers });
    if (body.action === "clear") return NextResponse.json({ payments: await clearPaymentKeys(body.set) }, { headers });
    if (body.action === "payout") {
      const set = body.set === "test" || body.set === "live" ? body.set : null;
      if (!set) throw new ContentError("Choose test or live.");
      const payout = await sendToBank(await secretKeyOf(set), { amount: Number(body.amount), currency: String(body.currency || "").toLowerCase(), request: String(body.request || "") });
      await recordBankTransfer(user.email, set, payout).catch(() => undefined); // Stripe holds the transfer; this only remembers who asked
      return NextResponse.json({ payout }, { headers });
    }
    return NextResponse.json({ payments: await savePaymentKeys(user.email, body) }, { headers });
  } catch (error) { return failure(error, "Payment settings could not be saved. Try again."); }
}
