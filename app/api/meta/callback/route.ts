import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canManageRoles, getRole } from "@/lib/access";
import { decryptValue, encryptValue } from "@/lib/secure-value";

const APP_ID = "1426024552882115";
const REDIRECT_URI = "https://planner.localalike.com/api/meta/callback";
const GRAPH = "https://graph.facebook.com/v26.0";

export async function GET(request: Request) {
  const user = await getChatGPTUser(), role = user ? await getRole(user.email) : null;
  if (!user || !canManageRoles(role)) return NextResponse.redirect(new URL("/?meta=unauthorized", REDIRECT_URI));
  const url = new URL(request.url), code = url.searchParams.get("code"), state = url.searchParams.get("state"), error = url.searchParams.get("error_description");
  const cookieStore = await cookies(), expectedState = cookieStore.get("meta_oauth_state")?.value;
  if (error) return NextResponse.redirect(new URL(`/?meta=error&message=${encodeURIComponent(error)}`, REDIRECT_URI));
  if (!code || !state || state !== expectedState) return NextResponse.redirect(new URL("/?meta=invalid-state", REDIRECT_URI));
  try {
    const setting = await env.DB.prepare("SELECT encrypted_value AS encryptedValue FROM meta_settings WHERE key = 'app_secret'").first<{ encryptedValue: string }>();
    if (!setting) throw new Error("Meta App Secret is not configured");
    const appSecret = await decryptValue(setting.encryptedValue);
    const tokenUrl = new URL(`${GRAPH}/oauth/access_token`);
    tokenUrl.searchParams.set("client_id", APP_ID); tokenUrl.searchParams.set("client_secret", appSecret); tokenUrl.searchParams.set("redirect_uri", REDIRECT_URI); tokenUrl.searchParams.set("code", code);
    const tokenResponse = await fetch(tokenUrl, { cache: "no-store" });
    const token = await tokenResponse.json() as { access_token?: string; token_type?: string; expires_in?: number; error?: { message?: string } };
    if (!tokenResponse.ok || !token.access_token) throw new Error(token.error?.message || "Meta did not return an access token");
    const assetsUrl = new URL(`${GRAPH}/me/accounts`);
    assetsUrl.searchParams.set("fields", "id,name,tasks,instagram_business_account{id,username,name}");
    assetsUrl.searchParams.set("access_token", token.access_token);
    const assetsResponse = await fetch(assetsUrl, { cache: "no-store" });
    const assetsResult = await assetsResponse.json() as { data?: unknown[]; error?: { message?: string } };
    if (!assetsResponse.ok) throw new Error(assetsResult.error?.message || "Could not read Meta assets");
    const now = new Date(), expiresAt = token.expires_in ? new Date(now.getTime() + token.expires_in * 1000).toISOString() : null;
    await env.DB.prepare("DELETE FROM meta_connections").run();
    await env.DB.prepare("INSERT INTO meta_connections (connected_by, encrypted_token, token_type, expires_at, assets_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(user.email, await encryptValue(token.access_token), token.token_type || "bearer", expiresAt, JSON.stringify(assetsResult.data || []), now.toISOString(), now.toISOString()).run();
    const response = NextResponse.redirect(new URL("/?meta=connected", REDIRECT_URI)); response.cookies.delete("meta_oauth_state"); return response;
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Meta connection failed";
    return NextResponse.redirect(new URL(`/?meta=error&message=${encodeURIComponent(message)}`, REDIRECT_URI));
  }
}
