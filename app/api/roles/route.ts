import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canManageRoles, getRole, listMembers, OWNER_EMAIL } from "@/lib/access";

async function manager() {
  const user = await getChatGPTUser();
  if (!user) return null;
  const role = await getRole(user.email);
  return canManageRoles(role) ? user : null;
}

export async function GET() {
  const user = await manager();
  if (!user) return NextResponse.json({ error: "Owner or Admin access required" }, { status: 403 });
  return NextResponse.json({ members: await listMembers() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await manager();
  if (!user) return NextResponse.json({ error: "Owner or Admin access required" }, { status: 403 });
  const body = await request.json().catch(() => null) as { email?: string; role?: string } | null;
  const email = body?.email?.trim().toLowerCase() ?? "";
  const role = body?.role;
  if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
  if (email === OWNER_EMAIL) return NextResponse.json({ error: "The Owner role cannot be changed" }, { status: 400 });
  if (!role || !["admin", "editor", "viewer"].includes(role)) return NextResponse.json({ error: "Choose a valid role" }, { status: 400 });
  const now = new Date().toISOString();
  await env.DB.prepare("INSERT INTO members (email, role, added_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET role = excluded.role, added_by = excluded.added_by, updated_at = excluded.updated_at")
    .bind(email, role, user.email, now, now).run();
  return NextResponse.json({ ok: true, members: await listMembers() });
}

export async function DELETE(request: Request) {
  const user = await manager();
  if (!user) return NextResponse.json({ error: "Owner or Admin access required" }, { status: 403 });
  const email = new URL(request.url).searchParams.get("email")?.trim().toLowerCase() ?? "";
  if (!email || email === OWNER_EMAIL) return NextResponse.json({ error: "The Owner cannot be removed" }, { status: 400 });
  await env.DB.prepare("DELETE FROM members WHERE email = ?").bind(email).run();
  return NextResponse.json({ ok: true, members: await listMembers() });
}
