import { PAYMENT_EXPIRY_BODY, paymentExpiryKey, verifyScheduler } from "@/lib/platform/scheduler-security";
import { schedulerGuard } from "@/lib/platform/scheduler-nonce";
import { closeLateBookings } from "@/lib/website/payment-window";

// Called once a minute by the scheduler Worker (cloudflare/database-bridge.ts): closes the payment page of every
// website booking still unpaid 10 minutes after it was made, then cancels the booking. Signed with its own key.
export const maxDuration = 60;
const headers = { "Cache-Control": "no-store" };
const HEALTH = "health:" + "payment-expiry".padEnd(29, ".");

export async function POST(request: Request) {
  const key = await paymentExpiryKey({ PLANNER_PUBLISH_SIGNING_KEY: process.env.PLANNER_PUBLISH_SIGNING_KEY });
  if (!key) return new Response("Unavailable", { status: 503, headers });
  const body = (await request.text()).slice(0, 64);
  if (body !== PAYMENT_EXPIRY_BODY && body !== HEALTH) return new Response("Invalid", { status: 400, headers });
  if (!(await verifyScheduler(request, body, key, schedulerGuard()))) return new Response("Unauthorized", { status: 401, headers });
  if (body === HEALTH) return new Response(null, { status: 204, headers: { ...headers, "X-Planner-Probe": "payment-expiry" } });
  try {
    const done = await closeLateBookings();
    if (done.cancelled.length || done.retry.length) console.log(`payment-expiry cancelled=${done.cancelled.join(",") || "-"} retry=${done.retry.join(",") || "-"} paid=${done.paid.join(",") || "-"}`);
    return Response.json({ cancelled: done.cancelled.length, retry: done.retry.length, paid: done.paid.length }, { headers });
  } catch {
    return new Response("Failed", { status: 502, headers });
  }
}
