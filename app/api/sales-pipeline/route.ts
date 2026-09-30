import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canEditPlanner, getRole } from "@/lib/access";

type PipelineRow = { row: number; values: Record<string, string> };

async function access() {
  const user = await getChatGPTUser();
  return user ? { user, role: await getRole(user.email) } : { user: null, role: null };
}

function endpoint(sheetName: string) {
  const url = process.env.SALES_PIPELINE_URL;
  const secret = process.env.SALES_PIPELINE_SECRET;
  if (!url || !secret) throw new Error("Sales Pipeline connection is not configured");
  const target = new URL(url);
  target.searchParams.set("secret", secret);
  target.searchParams.set("sheet", sheetName);
  return target.toString();
}

function requestedSheet(request: Request) {
  const source = new URL(request.url).searchParams.get("source");
  return source === "winning" ? "Winning Tour" : source === "itinerary" ? "Itinerary" : "Pipeline Tour";
}

export async function GET(request: Request) {
  try {
    const { user, role } = await access();
    if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    if (!role) return NextResponse.json({ error: "Access not assigned" }, { status: 403 });
    const sheetName = requestedSheet(request);
    const response = await fetch(endpoint(sheetName), { cache: "no-store", redirect: "follow" });
    const result = await response.json() as { ok?: boolean; error?: string; sheet?: string; rows?: PipelineRow[]; headers?: string[]; editableHeaders?: string[] };
    if (!response.ok || !result.ok || !Array.isArray(result.rows)) throw new Error(result.error || "Sales 2026 did not return pipeline data");
    if (result.sheet !== sheetName) throw new Error(`Sales connector must be updated to support the ${sheetName} tab`);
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
    if (!Number.isInteger(row) || row < 2) return NextResponse.json({ error: "Invalid sales row" }, { status: 400 });
    if (!body.changes || typeof body.changes !== "object" || Array.isArray(body.changes)) return NextResponse.json({ error: "No changes supplied" }, { status: 400 });
    const sheetName = requestedSheet(request);
    const response = await fetch(endpoint(sheetName), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ row, changes: body.changes, sheet: sheetName }), cache: "no-store", redirect: "follow" });
    const result = await response.json() as { ok?: boolean; error?: string; item?: PipelineRow };
    if (!response.ok || !result.ok || !result.item) throw new Error(result.error || "Sales 2026 did not confirm the update");
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update Sales Pipeline" }, { status: 502 });
  }
}

export async function POST(request: Request) {
  try {
    const { user, role } = await access();
    if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    if (!canEditPlanner(role)) return NextResponse.json({ error: "Your role has view-only access" }, { status: 403 });

    const body = await request.json() as Record<string, unknown>;
    const action = String(body.action || "");
    if (action !== "getMoveToWinningPreview" && action !== "moveToWinning") {
      return NextResponse.json({ error: "Unsupported Pipeline action" }, { status: 400 });
    }
    const row = Number(body.row);
    if (!Number.isInteger(row) || row < 2) return NextResponse.json({ error: "Invalid Pipeline row" }, { status: 400 });
    if (action === "getMoveToWinningPreview") {
      const target = new URL(endpoint("Pipeline Tour"));
      target.searchParams.set("action", action);
      target.searchParams.set("pipelineRow", String(row));
      const response = await fetch(target.toString(), { cache: "no-store", redirect: "follow" });
      const result = await response.json() as { ok?: boolean; error?: string };
      if (!response.ok || result.ok === false || result.error) {
        return NextResponse.json({ error: result.error || "Sales 2026 did not return the Winning preview" }, { status: response.ok ? 502 : response.status });
      }
      return NextResponse.json(result, { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } });
    }

    const response = await fetch(endpoint("Pipeline Tour"), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ ...body, action, row, pipelineRow: row, sheet: "Pipeline Tour", requestedBy: user.email }),
      cache: "no-store",
      redirect: "follow",
    });
    const result = await response.json() as { ok?: boolean; error?: string; duplicate?: boolean; alreadyExists?: boolean; exists?: boolean; moved?: boolean };
    const duplicate = Boolean(result.duplicate || result.alreadyExists || result.exists || result.moved);
    if ((!response.ok || result.ok === false || result.error) && !duplicate) {
      return NextResponse.json({ error: result.error || "Sales 2026 did not complete the Pipeline action" }, { status: response.ok ? 502 : response.status });
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to complete the Pipeline action" }, { status: 502 });
  }
}
