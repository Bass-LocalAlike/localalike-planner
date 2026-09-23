import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";

const SPREADSHEET_ID = "1iKA8pPrWGJGWvCdAGvtRuj8myyYHkhJI05n4sbSZbpE";
function parseCsv(input:string){const rows:string[][]=[];let row:string[]=[],cell="",quoted=false;for(let i=0;i<input.length;i++){const c=input[i];if(c==='"'&&quoted&&input[i+1]==='"'){cell+='"';i++}else if(c==='"')quoted=!quoted;else if(c===","&&!quoted){row.push(cell);cell=""}else if((c==="\n"||c==="\r")&&!quoted){if(c==="\r"&&input[i+1]==="\n")i++;row.push(cell);rows.push(row);row=[];cell=""}else cell+=c}if(cell||row.length){row.push(cell);rows.push(row)}return rows}
const number=(value:string)=>Number(String(value||"0").replace(/,/g,""))||0;
const shortDate=(value:string)=>{if(!value)return "Unscheduled";const date=new Date(value);return Number.isNaN(date.getTime())?value:date.toLocaleDateString("en-US",{month:"short",day:"2-digit",timeZone:"Asia/Bangkok"})};
export async function GET(){try{const writeUrl=process.env.PLANNER_WRITE_URL;const secret=process.env.PLANNER_WRITE_SECRET;if(!writeUrl||!secret)throw new Error("Planner connection is not configured");const response=await fetch(writeUrl,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({secret,action:"read"}),cache:"no-store"});const result=await response.json() as {ok?:boolean;error?:string;rows?:Array<{row:number;values:string[]}>};if(!response.ok||!result.ok||!result.rows)throw new Error(result.error||`Sheet returned ${response.status}`);const items=result.rows.map(({row,values:r})=>({row,date:shortDate(r[0]),mark:r[1]||"",status:r[2]||"Planning",project:r[3]||"",platform:(r[4]||"").replace(": Local Alike","").replace(": Project",""),type:r[5]||"",topic:r[6]||"",words:r[7]||"",briefLink:r[8]||"",caption:r[9]||"",norteStatus:r[10]||"",bilingualReview:r[11]||"",callToAction:r[12]||"",finalUrl:r[13]||"",noAds:r[14]||"",assignedBy:r[15]||"",note:r[16]||"",views:number(r[17]),viewers:r[18]||"",interactions:number(r[19]),clicks:number(r[20]),spent:r[21]||""}));return NextResponse.json({items,syncedAt:new Date().toISOString()},{headers:{"Cache-Control":"no-store, no-cache, must-revalidate"}})}catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Unable to read planner"},{status:502})}}

const WRITABLE_FIELDS = new Set(["date","mark","status","project","platform","type","topic","words","briefLink","caption","norteStatus","bilingualReview","callToAction","finalUrl","noAds","assignedBy","note","views","viewers","interactions","clicks","spent"]);

export async function PATCH(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  if (!user.email.toLowerCase().endsWith("@localalike.com")) {
    return NextResponse.json({ error: "Only Local Alike team accounts can edit the planner" }, { status: 403 });
  }

  const writeUrl = process.env.PLANNER_WRITE_URL;
  const secret = process.env.PLANNER_WRITE_SECRET;
  if (!writeUrl || !secret) return NextResponse.json({ error: "Planner writing is not configured" }, { status: 503 });

  try {
    const body = await request.json() as { row?: unknown; changes?: unknown };
    const row = Number(body.row);
    if (!Number.isInteger(row) || row < 2) return NextResponse.json({ error: "Invalid planner row" }, { status: 400 });
    if (!body.changes || typeof body.changes !== "object" || Array.isArray(body.changes)) {
      return NextResponse.json({ error: "No valid changes were supplied" }, { status: 400 });
    }
    const changes = Object.fromEntries(Object.entries(body.changes).filter(([key, value]) => WRITABLE_FIELDS.has(key) && (typeof value === "string" || typeof value === "number")));
    if (!Object.keys(changes).length) return NextResponse.json({ error: "No editable fields were supplied" }, { status: 400 });

    const response = await fetch(writeUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ secret, action: "write", row, changes }),
      cache: "no-store",
    });
    const result = await response.json().catch(() => null) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !result?.ok) throw new Error(result?.error || `Google Sheets returned ${response.status}`);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update planner" }, { status: 502 });
  }
}
