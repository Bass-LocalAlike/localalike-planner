import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canEditPlanner, getRole } from "@/lib/access";

const shortDate = (value: string) => { if (!value) return "Unscheduled"; const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-US", { month: "short", day: "2-digit", timeZone: "Asia/Bangkok" }); };
const dateInput = (value: string) => { if (!value || value.toLowerCase() === "unscheduled") return ""; const date = new Date(value); if (Number.isNaN(date.getTime())) return ""; const parts = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Bangkok" }).formatToParts(date); const get = (type: string) => parts.find((part) => part.type === type)?.value || ""; return `${get("year")}-${get("month")}-${get("day")}`; };
const headerKey=(value:string)=>String(value||"").trim().toLowerCase().replace(/[^a-z0-9]+/g,"");
const isFacebookUrl=(value:string)=>/^https?:\/\/(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.com)\//i.test(value.trim());
const isInstagramUrl=(value:string)=>/^https?:\/\/(?:www\.)?instagram\.com\/(?:p|reel|reels|tv)\//i.test(value.trim());
function plannerItem(row:number,r:string[],headers:string[]=[]){
 const columns=new Map(headers.map((header,index)=>[headerKey(header),r[index]||""]));
 const value=(names:string[],fallback:number)=>{for(const name of names){const found=columns.get(headerKey(name));if(found!==undefined)return found}return r[fallback]||""};
 // Keep the legacy positions for older Apps Script deployments, but recognize the
 // exact sheet headers and recover social links even if columns were inserted/moved.
 const urls=r.map(String).map(item=>item.trim()).filter(/^https?:\/\//i.test.bind(/^https?:\/\//i));
 const facebookPostLink=value(["FB Post","Facebook Post"],15)||urls.find(isFacebookUrl)||"";
 const instagramPostLink=value(["IG Post","Instagram Post"],16)||urls.find(isInstagramUrl)||"";
 const date=value(["Publish Date","Date"],0);
 return {row,date:shortDate(date),publishDate:dateInput(date),mark:value(["Mark"],1),status:value(["Prior/Status","Status"],2)||"Planning",project:value(["Project"],3),platform:value(["Platform"],4).replace(": Local Alike","").replace(": Project",""),type:value(["Content Type","Type"],5),topic:value(["Topic / Campaign","Topic","Campaign"],6),words:value(["Words on Images/Videos","Words"],7),briefLink:value(["Brief or Raw Assets Link","Brief Link"],8),caption:value(["Caption"],9),norteStatus:value(["Norté Status","Norte Status"],10),bilingualReview:value(["Bilingual Review"],11),callToAction:value(["Call to Action"],12),finalUrl:value(["Final URL"],13),noAds:value(["No Ads"],14),facebookPostLink,instagramPostLink,assignedBy:value(["Assigned by","Assigned By"],17),note:value(["Note"],18),views:null,viewers:null,interactions:null,clicks:null,spent:null};
}

async function currentRole() { const user = await getChatGPTUser(); return user ? { user, role: await getRole(user.email) } : { user: null, role: null }; }
async function readPlanner(writeUrl:string,secret:string){
  let lastError="Google Sheets did not respond";
  for(let attempt=0;attempt<3;attempt++){
    try{
      const response=await fetch(writeUrl,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({secret,action:"read"}),cache:"no-store"});
      const result=await response.json() as {ok?:boolean;error?:string;headers?:string[];rows?:Array<{row:number;values:string[]}>};
      if(response.ok&&result.ok&&result.rows)return {rows:result.rows,headers:result.headers||[]};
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
    const {rows,headers}=await readPlanner(writeUrl,secret);
    return NextResponse.json({ items: rows.map(({ row, values }) => plannerItem(row, values,headers)), syncedAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } });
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
