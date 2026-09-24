import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canManageRoles, getRole } from "@/lib/access";

const APP_ID = "1426024552882115";
const CONFIG_ID = "1647329223442614";
const REDIRECT_URI = "https://planner.localalike.com/api/meta/callback";

export async function GET() {
  const user = await getChatGPTUser();
  const role = user ? await getRole(user.email) : null;
  if (!user || !canManageRoles(role)) return NextResponse.json({ error: "Owner or Admin access required" }, { status: 403 });
  const configured = await env.DB.prepare("SELECT 1 AS present FROM meta_settings WHERE key = 'app_secret'").first();
  if (!configured) return NextResponse.redirect(new URL("/?meta=secret-required", REDIRECT_URI));
  const state = crypto.randomUUID();
  const authorization = new URL("https://www.facebook.com/v26.0/dialog/oauth");
  authorization.searchParams.set("client_id", APP_ID);
  authorization.searchParams.set("redirect_uri", REDIRECT_URI);
  authorization.searchParams.set("state", state);
  authorization.searchParams.set("config_id", CONFIG_ID);
  authorization.searchParams.set("response_type", "code");
  authorization.searchParams.set("override_default_response_type", "true");
  const response = NextResponse.redirect(authorization);
  response.cookies.set("meta_oauth_state", state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/" });
  return response;
}
