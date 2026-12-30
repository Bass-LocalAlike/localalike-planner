import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canManageRoles, getRole, pageAccess } from "@/lib/access";
import { placePayers } from "@/lib/crm/store";
import { lastSync, noteSale, readFilter, salesCsv, salesReport, syncSales } from "@/lib/finance/stripe-sales";
import { ContentError } from "@/lib/website/model";
import { paymentStatus, secretKeyOf, type KeySet } from "@/lib/website/payment-keys";
import { StripeError } from "@/lib/website/stripe";

// The Stripe sales report. Company money, so only Finance (Invoices & Payments) and Admins open it, as with Bank Transfers.
const headers = { "Cache-Control": "no-store" };
async function who() {
  const user = await getChatGPTUser();
  if (!user) throw new ContentError("Sign in required.", 401);
  const [finance, role] = await Promise.all([pageAccess(user.email, "finance.invoices"), getRole(user.email)]), admin = canManageRoles(role);
  if (!finance.view && !admin) throw new ContentError("Only Finance and Admins can see the Stripe sales report.", 403);
  return { user, canEdit: finance.edit || admin };
}
const setOf = async (value: unknown): Promise<KeySet> => (value === "test" || value === "live" ? value : (await paymentStatus()).mode === "test" ? "test" : "live");
function failure(error: unknown) {
  const known = error instanceof ContentError || error instanceof StripeError;
  return NextResponse.json({ error: known ? error.message : error instanceof SyntaxError ? "Invalid request." : "The report is unavailable. Try again." }, { status: known ? error.status : error instanceof SyntaxError ? 400 : 503, headers });
}

/** Reads our own copy only; Stripe is not asked here. */
export async function GET(request: Request) {
  try {
    const { canEdit } = await who(), query = new URL(request.url).searchParams, mode = await setOf(query.get("set")), filter = readFilter(query, mode);
    if (query.has("csv")) return new Response(await salesCsv(filter), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="stripe-sales-${mode}.csv"`, "X-Content-Type-Options": "nosniff" } });
    const [report, sync] = await Promise.all([salesReport(filter, Number(query.get("page"))), lastSync(mode)]);
    return NextResponse.json({ set: mode, canEdit, sync, ...report }, { headers });
  } catch (error) { return failure(error); }
}
/** sync: copy what is new from Stripe. note: say what a payment outside the website was for. Neither moves any money. */
export async function POST(request: Request) {
  try {
    const { user, canEdit } = await who();
    if (request.headers.get("origin") !== new URL(request.url).origin) throw new ContentError("Open the report from the back office.", 403);
    if (!request.headers.get("content-type")?.includes("application/json")) throw new ContentError("JSON required.", 415);
    const text = await request.text();
    if (text.length > 4000) throw new ContentError("Request is too large.", 413);
    const body = JSON.parse(text) as { action?: unknown; set?: unknown; intent?: unknown; trip?: unknown; seller?: unknown; customer?: unknown; note?: unknown }, mode = await setOf(body.set);
    if (body.action === "sync") {
      const result = await syncSales(mode, await secretKeyOf(mode));
      // People who paid outside the website join Customers too. Real payments only.
      if (mode === "live" && !result.more) await placePayers().catch((error) => { console.error("crm payers", error instanceof Error ? error.message : error); });
      return NextResponse.json({ ...result, sync: await lastSync(mode) }, { headers });
    }
    if (body.action === "note") {
      if (!canEdit) throw new ContentError("You can view this report but not change it.", 403);
      await noteSale(user.email, mode, body);
      return NextResponse.json({ ok: true }, { headers });
    }
    throw new ContentError("Unknown action.");
  } catch (error) { return failure(error); }
}
