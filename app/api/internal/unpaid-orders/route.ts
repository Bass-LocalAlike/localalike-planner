import { verifyScheduler } from "@/lib/platform/scheduler-security";
import { sweepUnpaid } from "@/lib/website/unpaid";
import { UNPAID_SWEEP } from "@/lib/website/unpaid-rule";

// The scheduler Worker asks for this when a website booking was not paid in time. Its signed message is fixed, so a
// signature made for another job cannot be used here, and the request chooses nothing.
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (Number(request.headers.get("content-length")) > UNPAID_SWEEP.length) return new Response("Invalid job", { status: 400, headers });
  const secret = process.env.PLANNER_PUBLISH_SIGNING_KEY || process.env.PLANNER_META_SCHEDULER_SECRET || "";
  if (!(await verifyScheduler(request, UNPAID_SWEEP, secret))) return new Response("Unauthorized", { status: 401, headers });
  try {
    return Response.json(await sweepUnpaid(), { headers });
  } catch (error) {
    console.error("Unpaid bookings could not be checked", error instanceof Error ? error.message : "");
    return new Response("Unpaid bookings could not be checked", { status: 503, headers });
  }
}
