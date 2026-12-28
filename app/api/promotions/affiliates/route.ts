import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { isAdmin, pageAccess } from "@/lib/access";
import { PromotionError } from "@/lib/promotions/model";
import {
  affiliateSettings, affiliateTotals, decideAffiliate, listAffiliates, listPayouts, markPayoutPaid, payable, payoutCsv, payoutLines,
  preparePayout, saveAffiliateSettings, settleCommissions,
} from "@/lib/promotions/affiliates";

// Affiliates on the Promotions page. Marketing approves applications, sets commission and prepares payout lists. The site
// never moves money: a person makes the transfers and then marks the list paid.
const headers = { "Cache-Control": "no-store" };
const bangkokDay = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

async function access(edit: boolean) {
  const user = await getChatGPTUser();
  if (!user) throw new PromotionError("Sign in required.", 401);
  const page = await pageAccess(user.email, "marketing.promotions");
  if (!page.view) throw new PromotionError("Promotions access required.", 403);
  if (edit && !page.edit) throw new PromotionError("You can view affiliates but not change them.", 403);
  // An affiliate's email and phone are for the people who work with them: editors of this page and Admins.
  return { user, canEdit: page.edit, contacts: page.edit || (await isAdmin(user.email)) };
}
function failure(error: unknown) {
  const known = error instanceof PromotionError;
  return NextResponse.json({ error: known ? error.message : error instanceof SyntaxError ? "Invalid affiliate request." : "Affiliate storage is unavailable. Try again." }, { status: known ? error.status : error instanceof SyntaxError ? 400 : 503, headers });
}

/**
 * The affiliates with their figures, the settings, what is payable and the payout lists. `?payout=ID` downloads one list as CSV.
 * Someone who can only view the page gets names and amounts; email and phone are left empty, in the list and in the CSV.
 */
export async function GET(request: Request) {
  try {
    const { canEdit, contacts } = await access(false), day = bangkokDay(), payout = new URL(request.url).searchParams.get("payout");
    if (payout) {
      return new Response(payoutCsv((await payoutLines(payout)).map((line) => (contacts ? line : { ...line, email: "", phone: "" }))), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${payout.replace(/[^A-Z0-9-]/gi, "")}.csv"` } });
    }
    await settleCommissions(day);
    const affiliates = (await listAffiliates()).map((a) => (contacts ? a : { ...a, email: "", phone: "" }));
    const withTotals = await Promise.all(affiliates.map(async (a) => ({ ...a, totals: a.status === "applied" ? null : await affiliateTotals(a.sub, a.code, day) })));
    return NextResponse.json({ affiliates: withTotals, settings: await affiliateSettings(), payable: (await payable()).map(({ affiliate, ...rest }) => ({ ...rest, name: affiliate?.name || "", code: affiliate?.code || "" })), payouts: await listPayouts(), canEdit, contacts }, { headers });
  } catch (error) { return failure(error); }
}

/**
 * `{action:"settings", settings}` · `{action:"approve"|"decline"|"suspend", sub, rate?, note?}` · `{action:"prepare"}` ·
 * `{action:"paid", id, reference}`.
 */
export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length")) > 20_000) throw new PromotionError("Too much data.", 413);
    const body = (await request.json()) as { action?: string; settings?: Record<string, number>; sub?: string; rate?: number; note?: string; id?: string; reference?: string };
    const { user } = await access(true);
    if (body.action === "settings") return NextResponse.json({ settings: await saveAffiliateSettings(body.settings || {}) }, { headers });
    if (body.action === "approve" || body.action === "decline" || body.action === "suspend") {
      return NextResponse.json({ affiliate: await decideAffiliate(String(body.sub || ""), body.action, user.email, body.rate, String(body.note || "")) }, { headers });
    }
    if (body.action === "prepare") {
      const payout = await preparePayout(user.email, bangkokDay());
      if (!payout) throw new PromotionError("No affiliate has reached the minimum payout yet.", 409);
      return NextResponse.json({ payout }, { headers });
    }
    if (body.action === "paid") {
      if (!String(body.reference || "").trim()) throw new PromotionError("Add the transfer reference or a note before marking the list paid.");
      return NextResponse.json({ payout: await markPayoutPaid(String(body.id || ""), user.email, String(body.reference)) }, { headers });
    }
    throw new PromotionError("Unknown action.");
  } catch (error) { return failure(error); }
}
