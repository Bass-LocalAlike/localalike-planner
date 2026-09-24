import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canEditPlanner, getRole } from "@/lib/access";

const number = (value: string) => Number(String(value || "0").replace(/,/g, "")) || 0;
const shortDate = (value: string) => { if (!value) return "Unscheduled"; const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-US", { month: "short", day: "2-digit", timeZone: "Asia/Bangkok" }); };
const dateInput = (value: string) => { if (!value || value.toLowerCase() === "unscheduled") return ""; const date = new Date(value); if (Number.isNaN(date.getTime())) return ""; const parts = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Bangkok" }).formatToParts(date); const get = (type: string) => parts.find((part) => part.type === type)?.value || ""; return `${get("year")}-${get("month")}-${get("day")}`; };
const plannerItem = (row: number, r: string[]) => ({ row, date: shortDate(r[0]), publishDate: dateInput(r[0]), mark: r[1] || "", status: r[2] || "Planning", project: r[3] || "", platform: (r[4] || "").replace(": Local Alike", "").replace(": Project", ""), type: r[5] || "", topic: r[6] || "", words: r[7] || "", briefLink: r[8] || "", caption: r[9] || "", norteStatus: r[10] || "", bilingualReview: r[11] || "", callToAction: r[12] || "", finalUrl: r[13] || "", noAds: r[14] || "", facebookPostLink: r[15] || "", instagramPostLink: r[16] || "", assignedBy: r[17] || "", note: r[18] || "", views: 0, viewers: "", interactions: 0, clicks: 0, spent: "" });

async function currentRole() { const user = await getChatGPTUser(); return user ? { user, role: await getRole(user.email) } : { user: null, role: null }; }
async function readPlanner(writeUrl:string,secret:string){
  let lastError="Google Sheets did not respond";
  for(let attempt=0;attempt<3;attempt++){
    try{
      const response=await fetch(writeUrl,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({secret,action:"read"}),cache:"no-store"});
      const result=await response.json() as {ok?:boolean;error?:string;rows?:Array<{row:number;values:string[]}>};
      if(response.ok&&result.ok&&result.rows)return result.rows;
      lastError=result.error||`Sheet returned ${response.status}`;
    }catch(error){lastError=error instanceof Error?error.message:lastError}
  }
  throw new Error(lastError);
}

export async function GET() {
  try {
    const { user, role } = await currentRole();
    if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    if (!role) return NextResponse.json({ error: "Access not assigned" }, { status: 403 });
    const writeUrl = process.env.PLANNER_WRITE_URL, secret = process.env.PLANNER_WRITE_SECRET;
    if (!writeUrl || !secret) throw new Error("Planner connection is not configured");
    const rows=await readPlanner(writeUrl,secret);
    return NextResponse.json({ items: rows.map(({ row, values }) => plannerItem(row, values)), syncedAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to read planner" }, { status: 502 }); }
}

const WRITABLE_FIELDS = new Set(["date", "mark", "status", "project", "platform", "type", "topic", "words", "briefLink", "caption", "norteStatus", "bilingualReview", "callToAction", "finalUrl", "noAds", "facebookPostLink", "instagramPostLink", "assignedBy", "note", "views", "viewers", "interactions", "clicks", "spent"]);

export async function PATCH(request: Request) {
  const { user, role } = await currentRole();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  if (!canEditPlanner(role)) return NextResponse.json({ error: "Your role has view-only access" }, { status: 403 });
  const writeUrl = process.env.PLANNER_WRITE_URL, secret = process.env.PLANNER_WRITE_SECRET;
  if (!writeUrl || !secret) return NextResponse.json({ error: "Planner writing is not configured" }, { status: 503 });
  try {
    const body = await request.json() as { row?: unknown; changes?: unknown }, row = Number(body.row);
    if (!Number.isInteger(row) || row < 2) return NextResponse.json({ error: "Invalid planner row" }, { status: 400 });
    if (!body.changes || typeof body.changes !== "object" || Array.isArray(body.changes)) return NextResponse.json({ error: "No valid changes were supplied" }, { status: 400 });
    const changes = Object.fromEntries(Object.entries(body.changes).filter(([key, value]) => WRITABLE_FIELDS.has(key) && (typeof value === "string" || typeof value === "number")));
    if (!Object.keys(changes).length) return NextResponse.json({ error: "No editable fields were supplied" }, { status: 400 });
    const response = await fetch(writeUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ secret, action: "write", row, changes }), cache: "no-store" });
    const result = await response.json().catch(() => null) as { ok?: boolean; error?: string; updated?: number; row?: number; values?: string[] } | null;
    if (!response.ok || !result?.ok) throw new Error(result?.error || `Google Sheets returned ${response.status}`);
    if (result.row !== row || !result.updated || !Array.isArray(result.values) || result.values.length < 24) throw new Error("Google Sheets did not confirm the saved row. Please try again.");
    return NextResponse.json({ ok: true, row: result.row, item: plannerItem(result.row, result.values) });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update planner" }, { status: 502 }); }
}
