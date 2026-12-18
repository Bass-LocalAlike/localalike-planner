import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canManageRoles, getRole, pageAccess } from "@/lib/access";
import { ContentError } from "@/lib/website/model";
import { clearPaymentKeys, enabledPaymentMethods, savePaymentKeys } from "@/lib/website/payment-keys";

const headers = { "Cache-Control": "no-store" };
/** Payment methods switched on in Stripe, for anyone who may see bookings. Separate from the bookings list so a slow Stripe reply never delays it. */
export async function GET() {
  try {
    const user = await getChatGPTUser();
    if (!user) throw new ContentError("Sign in required.", 401);
    if (!(await pageAccess(user.email, "website.bookings")).view) throw new ContentError("Booking access required.", 403);
    return NextResponse.json({ methods: await enabledPaymentMethods() }, { headers });
  } catch (error) {
    const known = error instanceof ContentError;
    return NextResponse.json({ error: known ? error.message : "Payment methods could not be read." }, { status: known ? error.status : 503, headers });
  }
}
/**
 * Administrators enter or remove the Stripe keys here. Write-only: the response reports whether
 * each key is present and well formed, never a value.
 */
export async function POST(request: Request) {
  try {
    const user = await getChatGPTUser();
    if (!user) throw new ContentError("Sign in required.", 401);
    if (!canManageRoles(await getRole(user.email)) || !(await pageAccess(user.email, "website.bookings")).edit) throw new ContentError("Only an administrator can change payment keys.", 403);
    if (request.headers.get("origin") !== new URL(request.url).origin) throw new ContentError("Open bookings from Planner.", 403);
    if (!request.headers.get("content-type")?.includes("application/json")) throw new ContentError("JSON required.", 415);
    const text = await request.text();
    if (text.length > 2000) throw new ContentError("Request is too large.", 413);
    const body = JSON.parse(text) as { action?: unknown; secretKey?: unknown; webhookSecret?: unknown };
    return NextResponse.json({ payments: body.action === "clear" ? await clearPaymentKeys() : await savePaymentKeys(user.email, body) }, { headers });
  } catch (error) {
    const known = error instanceof ContentError;
    return NextResponse.json({ error: known ? error.message : error instanceof SyntaxError ? "Invalid request." : "Payment settings could not be saved. Try again." }, { status: known ? error.status : error instanceof SyntaxError ? 400 : 503, headers });
  }
}
