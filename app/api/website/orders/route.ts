import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { ContentError } from "@/lib/website/model";
import { listOrders, updateHandling } from "@/lib/website/orders";
import { stripeConfigured } from "@/lib/website/stripe";

const headers = { "Cache-Control": "no-store" };
/** Bookings hold customer contact details and payments, so they have their own permission. */
async function access(edit: boolean) {
  const user = await getChatGPTUser();
  if (!user) throw new ContentError("Sign in required.", 401);
  const page = await pageAccess(user.email, "website.bookings");
  if (!page.view) throw new ContentError("Booking access required.", 403);
  if (edit && !page.edit) throw new ContentError("You can view bookings but not change them.", 403);
  return { user, canEdit: page.edit };
}
function failure(error: unknown) {
  const known = error instanceof ContentError;
  return NextResponse.json({ error: known ? error.message : error instanceof SyntaxError ? "Invalid booking request." : "Booking storage is unavailable. Try again." }, { status: known ? error.status : error instanceof SyntaxError ? 400 : 503, headers });
}
export async function GET() {
  try {
    const { canEdit } = await access(false);
    return NextResponse.json({ orders: await listOrders(), canEdit, paymentsReady: stripeConfigured() && !!process.env.STRIPE_WEBHOOK_SECRET }, { headers });
  } catch (error) { return failure(error); }
}
export async function POST(request: Request) {
  try {
    const { user } = await access(true);
    if (request.headers.get("origin") !== new URL(request.url).origin) throw new ContentError("Open bookings from Planner.", 403);
    if (!request.headers.get("content-type")?.includes("application/json")) throw new ContentError("JSON required.", 415);
    const text = await request.text();
    if (text.length > 8000) throw new ContentError("Request is too large.", 413);
    return NextResponse.json({ order: await updateHandling(user.email, JSON.parse(text)) }, { headers });
  } catch (error) { return failure(error); }
}
