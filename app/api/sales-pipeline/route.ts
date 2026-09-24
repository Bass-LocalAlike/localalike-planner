import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canEditPlanner, getRole } from "@/lib/access";

type PipelineRow = { row: number; values: Record<string, string> };

async function access() {
  const user = await getChatGPTUser();
  return user ? { user, role: await getRole(user.email) } : { user: null, role: null };
}

function endpoint() {
  const url = process.env.SALES_PIPELINE_URL;
  const secret = process.env.SALES_PIPELINE_SECRET;
  if (!url || !secret) throw new Error("Sales Pipeline connection is not configured");
  const target = new URL(url);
  target.searchParams.set("secret", secret);
  return target.toString();
}

export async function GET() {
  try {
    const { user, role } = await access();
    if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    if (!role) return NextResponse.json({ error: "Access not assigned" }, { status: 403 });
    const response = await fetch(endpoint(), { cache: "no-store", redirect: "follow" });
    const result = await response.json() as { ok?: boolean; error?: string; rows?: PipelineRow[]; headers?: string[]; editableHeaders?: string[] };
    if (!response.ok || !result.ok || !Array.isArray(result.rows)) throw new Error(result.error || "Sales 2026 did not return pipeline data");
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to read Sales Pipeline" }, { status: 502 });
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, role } = await access();
    if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    if (!canEditPlanner(role)) return NextResponse.json({ error: "Your role has view-only access" }, { status: 403 });
    const body = await request.json() as { row?: unknown; changes?: unknown };
    const row = Number(body.row);
    if (!Number.isInteger(row) || row <= 13) return NextResponse.json({ error: "Invalid Pipeline Tour row" }, { status: 400 });
    if (!body.changes || typeof body.changes !== "object" || Array.isArray(body.changes)) return NextResponse.json({ error: "No changes supplied" }, { status: 400 });
    const response = await fetch(endpoint(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ row, changes: body.changes }), cache: "no-store", redirect: "follow" });
    const result = await response.json() as { ok?: boolean; error?: string; item?: PipelineRow };
    if (!response.ok || !result.ok || !result.item) throw new Error(result.error || "Sales 2026 did not confirm the update");
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update Sales Pipeline" }, { status: 502 });
  }
}
