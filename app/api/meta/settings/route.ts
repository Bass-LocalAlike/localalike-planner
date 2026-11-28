import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getRole, OWNER_EMAIL } from "@/lib/access";
import { encryptValue } from "@/lib/secure-value";

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user || user.email.toLowerCase() !== OWNER_EMAIL || await getRole(user.email) !== "owner") return NextResponse.json({ error: "Only the site owner can configure Meta" }, { status: 403 });
  const body = await request.json().catch(() => null) as { appSecret?: string } | null;
  const appSecret = body?.appSecret?.trim() ?? "";
  if (appSecret.length < 16) return NextResponse.json({ error: "Enter the complete Meta App Secret" }, { status: 400 });
  const encrypted = await encryptValue(appSecret), now = new Date().toISOString();
  await env.DB!.prepare("INSERT INTO meta_settings (key, encrypted_value, updated_by, updated_at) VALUES ('app_secret', ?, ?, ?) ON CONFLICT(key) DO UPDATE SET encrypted_value = excluded.encrypted_value, updated_by = excluded.updated_by, updated_at = excluded.updated_at").bind(encrypted, user.email, now).run();
  return NextResponse.json({ ok: true });
}
