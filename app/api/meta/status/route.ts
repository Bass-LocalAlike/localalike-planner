import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canManageRoles, getRole } from "@/lib/access";
import { decryptValue } from "@/lib/secure-value";

const GRAPH = "https://graph.facebook.com/v26.0";

export async function GET() {
  const user = await getChatGPTUser();
  const role = user ? await getRole(user.email) : null;
  if (!user || !canManageRoles(role)) return NextResponse.json({ error: "Owner or Admin access required" }, { status: 403 });
  const secret = await env.DB.prepare("SELECT 1 AS present FROM meta_settings WHERE key = 'app_secret'").first();
  const connection = await env.DB.prepare("SELECT connected_by AS connectedBy, encrypted_token AS encryptedToken, assets_json AS assetsJson, updated_at AS updatedAt FROM meta_connections ORDER BY id DESC LIMIT 1").first<{ connectedBy: string; encryptedToken: string; assetsJson: string; updatedAt: string }>();
  if (!connection) return NextResponse.json({ configured: Boolean(secret), connection: null }, { headers: { "Cache-Control": "no-store" } });
  try {
    const token = await decryptValue(connection.encryptedToken);
    const url = new URL(`${GRAPH}/me/accounts`);
    url.searchParams.set("fields", "id,name,tasks,instagram_business_account{id,username,name}");
    url.searchParams.set("access_token", token);
    const response = await fetch(url, { cache: "no-store" });
    const result = await response.json() as { data?: unknown[]; error?: { message?: string; code?: number } };
    if (!response.ok) return NextResponse.json({ configured: Boolean(secret), connection: null, issue: result.error?.message || "Meta rejected the stored connection", errorCode: result.error?.code }, { headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ configured: Boolean(secret), connection: { connectedBy: connection.connectedBy, assets: result.data || JSON.parse(connection.assetsJson), updatedAt: connection.updatedAt, health: "valid" } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ configured: Boolean(secret), connection: null, issue: error instanceof Error ? error.message : "Couldn’t validate the stored Meta connection" }, { headers: { "Cache-Control": "no-store" } });
  }
}
