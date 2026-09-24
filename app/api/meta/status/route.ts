import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canManageRoles, getRole } from "@/lib/access";

export async function GET() {
  const user = await getChatGPTUser();
  const role = user ? await getRole(user.email) : null;
  if (!user || !canManageRoles(role)) return NextResponse.json({ error: "Owner or Admin access required" }, { status: 403 });
  const secret = await env.DB.prepare("SELECT 1 AS present FROM meta_settings WHERE key = 'app_secret'").first();
  const connection = await env.DB.prepare("SELECT connected_by AS connectedBy, assets_json AS assetsJson, updated_at AS updatedAt FROM meta_connections ORDER BY id DESC LIMIT 1").first<{ connectedBy: string; assetsJson: string; updatedAt: string }>();
  return NextResponse.json({ configured: Boolean(secret), connection: connection ? { connectedBy: connection.connectedBy, assets: JSON.parse(connection.assetsJson), updatedAt: connection.updatedAt } : null }, { headers: { "Cache-Control": "no-store" } });
}
