import {candidatePageAllowed} from "@/lib/meta/page-selection";
import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getRole, OWNER_EMAIL } from "@/lib/access";
import { encryptValue } from "@/lib/secure-value";

const GRAPH = "https://graph.facebook.com/v26.0";
const BUSINESS_ID = "977019441021429";

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user || user.email.toLowerCase() !== OWNER_EMAIL || await getRole(user.email) !== "owner") {
    return NextResponse.json({ error: "Only the site owner can connect Meta" }, { status: 403 });
  }

  const body = await request.json().catch(() => null) as { accessToken?: string } | null;
  const accessToken = body?.accessToken?.trim() ?? "";
  if (accessToken.length < 40) return NextResponse.json({ error: "Enter the complete Meta system-user token" }, { status: 400 });

  const assetsUrl = new URL(`${GRAPH}/me/accounts`);
  assetsUrl.searchParams.set("fields", "id,name,tasks,instagram_business_account{id,username,name}");
  assetsUrl.searchParams.set("access_token", accessToken);
  const assetsResponse = await fetch(assetsUrl, { cache: "no-store" });
  const assetsResult = await assetsResponse.json() as { data?: unknown[]; error?: { message?: string } };
  if (!assetsResponse.ok) return NextResponse.json({ error: assetsResult.error?.message || "Meta could not validate this token" }, { status: 400 });
  let assets = assetsResult.data || [];
  if (!assets.length) {
    const businessUrl = new URL(`${GRAPH}/${BUSINESS_ID}/owned_pages`);
    businessUrl.searchParams.set("fields", "id,name,tasks,instagram_business_account{id,username,name}");
    businessUrl.searchParams.set("limit", "100");
    businessUrl.searchParams.set("access_token", accessToken);
    const businessResponse = await fetch(businessUrl, { cache: "no-store" });
    const businessResult = await businessResponse.json() as { data?: unknown[]; error?: { message?: string } };
    if (businessResponse.ok) assets = businessResult.data || [];
  }
  if (!assets.length) return NextResponse.json({ error: "Token is valid, but no Facebook Pages are assigned to this system user in Local Alike 2025." }, { status: 400 });

  assets = assets.filter(asset => candidatePageAllowed(asset as {id?:unknown;name?:unknown}));
  if (!assets.length) return NextResponse.json({error:"No selected planner Pages were granted. Authorize Local Alike, CPOT, แม่สาน้อย, or Local Aroi."},{status:400});
  const now = new Date().toISOString();

  await env.DB!.prepare("INSERT INTO meta_connections (connected_by, encrypted_token, token_type, expires_at, assets_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(user.email, await encryptValue(accessToken), "system_user", null, JSON.stringify(assets), now, now).run();
  return NextResponse.json({ ok: true, assets });
}
