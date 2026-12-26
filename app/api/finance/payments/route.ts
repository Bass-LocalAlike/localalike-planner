import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { privateHeaders } from "@/lib/website/requests";
import { deliveryPayments } from "@/lib/website/delivery";
import { ordersToCheck, refundsFor, syncOrderRefunds } from "@/lib/finance/refunds";
import { netOfRefunds } from "@/lib/finance/refund-model";
import { keyForSession } from "@/lib/website/payment-keys";
import { readRefunds } from "@/lib/website/stripe-money";
import { validOrderId } from "@/lib/website/orders";

// Invoices & Payments: money received through the website and quotes still to be paid. Payouts to the bank are on
// Bank Transfers. Refunds are made in Stripe; this page only records them against the original booking.
const headers = privateHeaders;
async function viewer() {
  const user = await getChatGPTUser();
  if (!user) return { error: Response.json({ error: "Sign in required." }, { status: 401, headers }) };
  const page = await pageAccess(user.email, "finance.invoices");
  if (!page.view) return { error: Response.json({ error: "This page is not available for your account." }, { status: 403, headers }) };
  return { user, edit: page.edit };
}

export async function GET() {
  const who = await viewer();
  if ("error" in who) return who.error;
  try {
    const reply = await deliveryPayments();
    const recorded = await refundsFor(reply.received.map((r) => r.id)).catch(() => new Map());
    const refunds = Object.fromEntries(reply.received.filter((r) => recorded.has(r.id)).map((r) => {
      const rows = recorded.get(r.id)!;
      return [r.id, { ...netOfRefunds({ amount: r.amount, currency: r.currency }, rows), rows: rows.map((x: { refundId: string; amount: number; currency: string; status: string; created: string }) => ({ id: x.refundId, amount: x.amount, currency: x.currency, status: x.status, created: x.created })) }];
    }));
    return Response.json({ ...reply, refunds, canRecordRefunds: who.edit }, { headers });
  } catch { return Response.json({ error: "Payments could not be loaded. Try again." }, { status: 503, headers }); }
}

/**
 * Finance (invoices edit) records refunds from Stripe: for one booking, or for the 25 bookings checked longest ago.
 * Reads Stripe only. It never creates a refund, never changes a booking's payment state and never moves money.
 */
export async function POST(request: Request) {
  const who = await viewer();
  if ("error" in who) return who.error;
  if (!who.edit) return Response.json({ error: "Invoice and payment edit access is needed to record refunds." }, { status: 403, headers });
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({ error: "Open payments from the back office." }, { status: 403, headers });
  try {
    const body = (await request.json().catch(() => ({}))) as { action?: unknown; order?: unknown };
    if (body.action !== "refunds") return Response.json({ error: "Unknown action." }, { status: 400, headers });
    const ids = body.order === undefined ? await ordersToCheck(25) : validOrderId(body.order) ? [String(body.order)] : null;
    if (!ids) return Response.json({ error: "Unknown booking." }, { status: 400, headers });
    const results = [];
    for (const id of ids) {
      try { results.push(await syncOrderRefunds(id, who.user.email, { readRefunds, keyFor: keyForSession })); }
      catch (error) { results.push({ orderId: id, rows: [], problems: [error instanceof Error ? error.message : "Stripe could not be read."], skipped: true }); }
    }
    return Response.json({ checked: results.filter((r) => !r.skipped).length, refunds: results.reduce((n, r) => n + r.rows.length, 0), problems: results.flatMap((r) => r.problems.map((p) => r.orderId + ": " + p)) }, { headers });
  } catch { return Response.json({ error: "Refunds could not be checked. Try again." }, { status: 503, headers }); }
}
