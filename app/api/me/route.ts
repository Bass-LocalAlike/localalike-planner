import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getRole } from "@/lib/access";

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const role = await getRole(user.email);
  if (!role) return NextResponse.json({ error: "Access not assigned" }, { status: 403 });
  return NextResponse.json({ user, role }, { headers: { "Cache-Control": "no-store" } });
}
