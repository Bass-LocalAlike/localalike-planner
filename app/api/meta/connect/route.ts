import {metaRedirectUri} from '@/lib/meta/redirect-uri';
import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canManageRoles, getRole } from "@/lib/access";
import { staffOrigin } from "@/lib/website/hosts";

const APP_ID = "1426024552882115";
const CONFIG_ID = "1647329223442614";

export async function GET(request: Request) {
  const REDIRECT_URI=metaRedirectUri();
  const user = await getChatGPTUser();
  const role = user ? await getRole(user.email) : null;
  if (!user || !canManageRoles(role)) return NextResponse.json({ error: "Owner or Admin access required" }, { status: 403 });
  const configured = await env.DB!.prepare("SELECT 1 AS present FROM meta_settings WHERE key = 'app_secret'").first();
  if (!configured) return NextResponse.redirect(new URL("/?meta=secret-required", staffOrigin(request) || REDIRECT_URI));
  const state = crypto.randomUUID();
  const authorization = new URL("https://www.facebook.com/v26.0/dialog/oauth");
  authorization.searchParams.set("client_id", APP_ID);
  authorization.searchParams.set("redirect_uri", REDIRECT_URI);
  authorization.searchParams.set("state", state);
  const input = new URL(request.url), page = input.searchParams.get("page") || "";
  if (["pages", "business-pages", "instagram", "publishing"].includes(input.searchParams.get("mode") || "")) {
    authorization.searchParams.set("scope", "pages_show_list,pages_read_engagement,read_insights" + (["business-pages", "instagram"].includes(input.searchParams.get("mode") || "") ? ",business_management" : ""));
    if (input.searchParams.get("mode") === "instagram") authorization.searchParams.set("scope", authorization.searchParams.get("scope") + ",instagram_basic,instagram_manage_insights,ads_read");
    if(input.searchParams.get("mode")==="publishing")authorization.searchParams.set("scope","pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish");
    authorization.searchParams.set("auth_type", "rerequest");
  } else authorization.searchParams.set("config_id", CONFIG_ID);
  authorization.searchParams.set("response_type", "code");
  authorization.searchParams.set("override_default_response_type", "true");
  const response = NextResponse.redirect(authorization);
  response.cookies.set("meta_oauth_state", state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/" });
  response.cookies.set("meta_oauth_page", /^\d+$/.test(page) ? page : "", { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/" });
  return response;
}
