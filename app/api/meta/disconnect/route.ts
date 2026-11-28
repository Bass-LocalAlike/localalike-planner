import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canManageRoles, getRole } from "@/lib/access";

export async function DELETE() {
  const user = await getChatGPTUser(), role = user ? await getRole(user.email) : null;
  if (!user || !canManageRoles(role)) return NextResponse.json({ error: "Owner or Admin access required" }, { status: 403 });
  await env.DB!.prepare("DELETE FROM meta_connections").run();
  return NextResponse.json({ ok: true });
}
