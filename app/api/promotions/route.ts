import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { isAdmin, pageAccess } from "@/lib/access";
import { PromotionError, approvalAfterSave, cleanPromotion, type Promotion } from "@/lib/promotions/model";
import { getPromotion, listPromotions, savePromotion } from "@/lib/promotions/store";

// The Promotions page under Marketing: coupons, the points program, referrals, missions and bundles. Marketing edits;
// a promotion may be sent for approval, and only an Admin decides those. A coupon must be approved: one that someone
// who is not an Admin creates or materially changes cannot be used at checkout until an Admin approves it
// (`approvalAfterSave`). The approval is always worked out here; what the browser sends for it is ignored.
// Nothing here moves money.
const headers = { "Cache-Control": "no-store" };
const MAX_BODY = 60_000;

async function access(edit: boolean) {
  const user = await getChatGPTUser();
  if (!user) throw new PromotionError("Sign in required.", 401);
  const page = await pageAccess(user.email, "marketing.promotions");
  if (!page.view) throw new PromotionError("Promotions access required.", 403);
  if (edit && !page.edit) throw new PromotionError("You can view promotions but not change them.", 403);
  return { user, canEdit: page.edit, canApprove: await isAdmin(user.email) };
}
function failure(error: unknown) {
  const known = error instanceof PromotionError;
  return NextResponse.json({ error: known ? error.message : error instanceof SyntaxError ? "Invalid promotions request." : "Promotions storage is unavailable. Try again." }, { status: known ? error.status : error instanceof SyntaxError ? 400 : 503, headers });
}

export async function GET() {
  try {
    const { canEdit, canApprove } = await access(false);
    return NextResponse.json({ promotions: await listPromotions(), canEdit, canApprove }, { headers });
  } catch (error) { return failure(error); }
}

/** `{action:"save", promotion}` · `{action:"request"|"withdraw", id}` · `{action:"approve"|"decline", id, note}` (Admins only). */
export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length")) > MAX_BODY) throw new PromotionError("Too much data.", 413);
    const body = (await request.json()) as { action?: string; promotion?: Record<string, unknown>; id?: string; note?: string };
    const { user, canApprove } = await access(true), at = new Date().toISOString();
    if (body.action === "save") {
      const before = body.promotion?.id ? await getPromotion(String(body.promotion.id)) : null;
      const approval = approvalAfterSave(before, cleanPromotion({ ...body.promotion, approval: undefined }, user.email), canApprove, user.email, at);
      return NextResponse.json({ promotion: await savePromotion({ ...body.promotion, approval }, user.email) }, { headers });
    }
    const current = body.id ? await getPromotion(body.id) : null;
    if (!current) throw new PromotionError("This promotion no longer exists. Reload the list.", 404);
    let approval: Promotion["approval"];
    // A coupon that must be approved stays so through a request, a withdrawal and a decline.
    const state = current.approval.state, again = current.approval.afterDecline === true, required = current.approval.required ? { required: true } : {};
    if (body.action === "request") {
      if (state === "requested") throw new PromotionError("This promotion is already waiting for approval.", 409);
      // Asking again after a decline is remembered, so the new request cannot be withdrawn to skip the Admin's answer.
      approval = { state: "requested", by: user.email, at, ...(state === "declined" ? { afterDecline: true } : {}), ...required };
    } else if (body.action === "withdraw") {
      if (state !== "requested") throw new PromotionError("This promotion isn't waiting for approval.", 409);
      if (!canApprove && again) throw new PromotionError("An Admin declined this promotion earlier, so only an Admin can withdraw or decide this request.", 403);
      if (!canApprove && String(current.approval.by || "").toLowerCase() !== user.email.toLowerCase()) throw new PromotionError("Only the person who sent this for approval, or an Admin, can withdraw it.", 403);
      approval = { state: "none", ...required };
    } else if (body.action === "approve" || body.action === "decline") {
      if (!canApprove) throw new PromotionError("Only an Admin can decide on promotions sent for approval.", 403);
      if (current.approval.state !== "requested") throw new PromotionError("This promotion isn't waiting for approval.", 409);
      approval = { state: body.action === "approve" ? "approved" : "declined", by: user.email, at, ...(body.note ? { note: String(body.note).slice(0, 500) } : {}), ...required };
    } else throw new PromotionError("Unknown action.");
    return NextResponse.json({ promotion: await savePromotion({ ...current, approval }, user.email) }, { headers });
  } catch (error) { return failure(error); }
}
