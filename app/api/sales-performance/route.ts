import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";

const TARGET_SHEETS = { yearly: "Y: Target", monthly: "M: Target" } as const;

async function access() {
  const user = await getChatGPTUser();
  return user ? { user, permission: await pageAccess(user.email,"sales.performance") } : { user: null, permission: null };
}

function endpoint(sheet: string) {
  const url = process.env.SALES_PIPELINE_URL;
  const secret = process.env.SALES_PIPELINE_SECRET;
  if (!url || !secret) throw new Error("Sales connection is not configured");
  const target = new URL(url);
  target.searchParams.set("secret", secret);
  target.searchParams.set("sheet", sheet);
  return target.toString();
}

async function read(sheet: string) {
  const response = await fetch(endpoint(sheet), { cache: "no-store", redirect: "follow" });
  const result = await response.json() as { ok?: boolean; error?: string; sheet?: string; rows?: unknown[] };
  if (!response.ok || !result.ok || result.sheet !== sheet || !Array.isArray(result.rows)) {
    throw new Error(result.error || `Sales connector did not return ${sheet}`);
  }
  return result;
}

export async function GET() {
  try {
    const { user, permission } = await access();
    if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    if (!permission?.view) return NextResponse.json({ error: "You do not have access to Sales Performance" }, { status: 403 });
    const [yearly, monthly] = await Promise.all([read(TARGET_SHEETS.yearly), read(TARGET_SHEETS.monthly)]);
    return NextResponse.json({ yearly, monthly, refreshedAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load sales performance" }, { status: 502 });
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, permission } = await access();
    if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    if (!permission?.edit) return NextResponse.json({ error: "Sales Performance is read only for your account" }, { status: 403 });
    const body = await request.json() as { row?: unknown; changes?: unknown };
    const row = Number(body.row);
    if (!Number.isInteger(row) || row < 4) return NextResponse.json({ error: "Invalid monthly target row" }, { status: 400 });
    if (!body.changes || typeof body.changes !== "object" || Array.isArray(body.changes)) return NextResponse.json({ error: "No changes supplied" }, { status: 400 });
    const response = await fetch(endpoint(TARGET_SHEETS.monthly), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ sheet: TARGET_SHEETS.monthly, row, changes: body.changes }),
      cache: "no-store",
      redirect: "follow",
    });
    const result = await response.json() as { ok?: boolean; error?: string; item?: unknown };
    if (!response.ok || !result.ok || !result.item) throw new Error(result.error || "Monthly target update was not confirmed");
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update monthly targets" }, { status: 502 });
  }
}
