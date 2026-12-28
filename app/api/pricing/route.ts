import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { costRef, pricingCaps, projectActuals, reaches } from "@/lib/pricing/access";
import { planImport, runImport, verifyImport } from "@/lib/pricing/import";
import { AREA, PricingError, canSee, shape, today, type ProjectCost, type Rec } from "@/lib/pricing/model";
import { quoteHtml, type CustomerDoc } from "@/lib/pricing/quote-html";
import { run } from "@/lib/pricing/service";
import type { ImportDoc } from "@/lib/pricing/source";
import { history, ledger, list, need, read, recent, settings, snapshot } from "@/lib/pricing/store";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const answer = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
const failure = (e: unknown) => { if (!(e instanceof PricingError)) console.error("pricing api failed", e instanceof Error ? e.message : "unknown"); return answer({ error: e instanceof PricingError ? e.message : "Products & Pricing is unavailable right now. Try again." }, e instanceof PricingError ? e.status : 502); };
async function who() { const user = await getChatGPTUser(); if (!user) throw new PricingError("Sign in required.", 401); const email = user.email.trim().toLowerCase(), can = await pricingCaps(email); if (!reaches(can)) throw new PricingError("Products & Pricing is not available for your account.", 403); return { email, can }; }
const owner = (can: { owner: boolean }) => { if (!can.owner) throw new PricingError("Only the Owner can bring in the pricing sheets.", 403); };

export async function GET(request: Request) {
  try {
    const { email, can } = await who(), q = new URL(request.url).searchParams, get = (k: string) => q.get(k) || "";
    if (get("history")) { const r = await read(get("history")); if (!r || !shape(r, can)) throw new PricingError("This record no longer exists.", 404); return answer({ versions: (await history(r.id)).map((v) => ({ ...v, data: shape({ ...r, data: v.data, status: v.status, name: v.name }, can)!.data })) }); }
    if (get("actual")) { const p = await need<ProjectCost>(get("actual"), "project"); if (!canSee(can, "projects") || !canSee(can, "costs")) throw new PricingError("Project costs are not available for your account.", 403); return answer({ actual: await projectActuals(p.data.projectId, p.id, email), ref: costRef(p.id, "") }); }
    if (q.has("ledger")) { owner(can); return answer(await ledger({ source: get("source"), result: get("result"), search: get("search"), page: Number(get("page")) || 0 })); }
    if (q.has("recent")) { const kinds = await recent(); return answer({ recent: kinds.filter((v) => v.kind === "request" ? can.approve !== "none" : canSee(can, AREA[v.kind])) }); }
    if (get("sheet")) {
      if (!canSee(can, "quotes")) throw new PricingError("Quotations are not available for your account.", 403); const s = await snapshot(get("sheet")); if (!s || s.layer !== "quote") throw new PricingError("This quotation version no longer exists.", 404);
      return new Response(quoteHtml(s.data.doc as CustomerDoc), { headers: { ...headers, "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; script-src 'none'; frame-ancestors 'self'" } });
    }
    if (get("snapshot")) { const s = await snapshot(get("snapshot")); if (!s) throw new PricingError("This version no longer exists.", 404); const r = await read(s.record_id); if (!r || !canSee(can, AREA[r.kind]) || !canSee(can, "costs") || !canSee(can, "profit")) throw new PricingError("Cost details are not available for your account.", 403); return answer({ snapshot: s }); }
    const [all, set] = await Promise.all([list(), settings()]);
    return answer({ can, actor: email, today: today(), settings: shape(set as Rec, can), records: all.filter((r) => r.kind !== "settings").map((r) => shape(r, can)).filter(Boolean) });
  } catch (e) { return failure(e); }
}

export async function POST(request: Request) {
  try {
    if (request.headers.get("origin") !== new URL(request.url).origin) throw new PricingError("Open this action from the Back Office.", 403);
    if (Number(request.headers.get("content-length") || 0) > 6_000_000) throw new PricingError("This is too large to save.", 413);
    const { email, can } = await who(), body = (await request.json().catch(() => null)) as Record<string, unknown> | null; if (!body) throw new PricingError("Nothing to save.");
    if (body.action === "import") { owner(can); const doc = body.doc as ImportDoc; if (body.step === "plan") return answer({ plan: (await planImport(doc)).plan }); if (body.step === "run") return answer(await runImport(email, doc)); if (body.step === "verify") return answer({ verified: await verifyImport(doc) }); throw new PricingError("Unknown import step."); }
    let actual = null; if (body.action === "project" && body.step === "close") { const p = await need<ProjectCost>(body.id, "project"); actual = await projectActuals(p.data.projectId, p.id, email); }
    const records = await run({ email, can }, body, { actual }); return answer({ records: records.map((r) => shape(r, can)).filter(Boolean) });
  } catch (e) { return failure(e); }
}
