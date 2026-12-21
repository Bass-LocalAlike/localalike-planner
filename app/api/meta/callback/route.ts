import {shown} from "@/lib/shown-error";
import {metaRedirectUri} from '@/lib/meta/redirect-uri';
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canManageRoles, getRole } from "@/lib/access";
import { decryptValue, encryptValue } from "@/lib/secure-value";

import { listPages, savePage } from "@/lib/meta/connections";
import { passOn, staffOrigin } from "@/lib/website/hosts";

const APP_ID = "1426024552882115";
const GRAPH = "https://graph.facebook.com/v26.0";

export async function GET(request: Request) {
  const moved = passOn(request, /(?:^|;\s*)meta_oauth_state=/);
  if (moved) return moved;
  const REDIRECT_URI=metaRedirectUri(), HOME = staffOrigin(request) || REDIRECT_URI;
  const user = await getChatGPTUser(), role = user ? await getRole(user.email) : null;
  if (!user || !canManageRoles(role)) return NextResponse.redirect(new URL("/?meta=unauthorized", HOME));
  const url = new URL(request.url), code = url.searchParams.get("code"), state = url.searchParams.get("state"), error = url.searchParams.get("error_description");
  const cookieStore = await cookies(), expectedState = cookieStore.get("meta_oauth_state")?.value;
  if (error) return NextResponse.redirect(new URL(`/connections?meta=error&message=${encodeURIComponent(error)}`, HOME));
  if (!code || !state || state !== expectedState) return NextResponse.redirect(new URL("/?meta=invalid-state", HOME));
  try {
    const setting = await env.DB!.prepare("SELECT encrypted_value AS encryptedValue FROM meta_settings WHERE key = 'app_secret'").first<{ encryptedValue: string }>();
    if (!setting) throw new Error("Meta App Secret is not configured");
    const appSecret = await decryptValue(setting.encryptedValue);
    const tokenUrl = new URL(`${GRAPH}/oauth/access_token`);
    tokenUrl.searchParams.set("client_id", APP_ID); tokenUrl.searchParams.set("client_secret", appSecret); tokenUrl.searchParams.set("redirect_uri", REDIRECT_URI); tokenUrl.searchParams.set("code", code);
    const tokenResponse = await fetch(tokenUrl, { cache: "no-store" });
    const token = await tokenResponse.json() as { access_token?: string; token_type?: string; expires_in?: number; error?: { message?: string } };
    if (!tokenResponse.ok || !token.access_token) throw new Error(token.error?.message || "Meta did not return an access token");
    const pages = await listPages(token.access_token);
    const requestedPage = cookieStore.get("meta_oauth_page")?.value;
    const selected = requestedPage ? pages.filter(page => page.id === requestedPage) : pages;
    if (!selected.length) throw new Error(requestedPage ? `Page ${requestedPage} was not granted. Existing connections are unchanged. Check the app Login configuration and Page permissions.` : "None of the selected planner Pages were granted. Authorize Local Alike, CPOT, แม่สาน้อย, or Local Aroi. Existing connections are unchanged.");
    const expiresAt = token.expires_in ? new Date(Date.now() + token.expires_in * 1000).toISOString() : null;
    for (const page of selected) await savePage(page, page.access_token || token.access_token, user.email, expiresAt);
    const response = NextResponse.redirect(new URL("/connections?meta=connected", HOME)); response.cookies.delete("meta_oauth_state"); response.cookies.delete("meta_oauth_page"); return response;
  } catch (caught) {
    const message = caught instanceof Error ? shown(caught) : "Meta connection failed";
    return NextResponse.redirect(new URL(`/connections?meta=error&message=${encodeURIComponent(message)}`, HOME));
  }
}
