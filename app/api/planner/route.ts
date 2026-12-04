import {callStudio} from '@/lib/studio/server';
import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";

const shortDate = (value: string) => { if (!value) return "Unscheduled"; const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-US", { month: "short", day: "2-digit", timeZone: "Asia/Bangkok" }); };
const dateInput = (value: string) => { if (!value || value.toLowerCase() === "unscheduled") return ""; const date = new Date(value); if (Number.isNaN(date.getTime())) return ""; const parts = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Bangkok" }).formatToParts(date); const get = (type: string) => parts.find((part) => part.type === type)?.value || ""; return `${get("year")}-${get("month")}-${get("day")}`; };
const headerKey=(value:string)=>String(value||"").trim().toLowerCase().replace(/[^a-z0-9]+/g,"");
const isFacebookUrl=(value:string)=>/^https?:\/\/(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.com)\//i.test(value.trim());
const isInstagramUrl=(value:string)=>/^https?:\/\/(?:www\.)?instagram\.com\/(?:p|reel|reels|tv)\//i.test(value.trim());
const PLANNER_FIELD_HEADERS={date:"Publish Date",mark:"Mark",status:"Prior/Status",project:"Project",platform:"Platform",type:"Content Type",topic:"Topic / Campaign",words:"Words on Images/Videos",briefLink:"Brief or Raw Assets Link",caption:"Caption",norteStatus:"Norté Status",bilingualReview:"Bilingual Review",callToAction:"Call to Action",finalUrl:"Final URL",noAds:"No Ads",facebookPostLink:"FB Post",instagramPostLink:"IG Post",assignedBy:"Assigned by",note:"Note"} as const;
function plannerItem(row:number,r:string[],headers:string[]=[]){
 const columns=new Map(headers.map((header,index)=>[headerKey(header),r[index]||""]));
 const value=(names:string[],fallback:number)=>{for(const name of names){const found=columns.get(headerKey(name));if(found!==undefined)return found}return r[fallback]||""};
 // Keep the legacy positions for older Apps Script deployments, but recognize the
 // exact sheet headers and recover social links even if columns were inserted/moved.
 const urls=r.map(String).map(item=>item.trim()).filter(/^https?:\/\//i.test.bind(/^https?:\/\//i));
 const facebookPostLink=value(["FB Post","Facebook Post"],15)||urls.find(isFacebookUrl)||"";
 const instagramPostLink=value(["IG Post","Instagram Post"],16)||urls.find(isInstagramUrl)||"";
 const date=value(["Publish Date","Date"],0);
 const platform=value(["Platform"],4),platforms=platform.split(",").map(item=>item.trim()).filter((item,index,all)=>item&&all.indexOf(item)===index);
 return {row,id:value(["ID"],1),preferenceId:value(["Preference ID"],5),date:shortDate(date),publishDate:dateInput(date),mark:value(["Mark"],1),status:value(["Prior/Status","Status"],2)||"Planning",project:value(["Project"],3),platform:platforms.join(", "),platforms,type:value(["Content Type","Type"],5),topic:value(["Topic / Campaign","Topic","Campaign"],6),words:value(["Words on Images/Videos","Words"],7),briefLink:value(["Brief or Raw Assets Link","Brief Link"],8),caption:value(["Caption"],9),norteStatus:value(["Norté Status","Norte Status"],10),bilingualReview:value(["Bilingual Review"],11),callToAction:value(["Call to Action"],12),finalUrl:value(["Final URL"],13),noAds:value(["No Ads"],14),facebookPostLink,instagramPostLink,assignedBy:value(["Assigned by","Assigned By"],17),note:value(["Note"],18),views:null,viewers:null,interactions:null,clicks:null,spent:null};
}

type SourceDropdown={options?:unknown;colors?:unknown;optionColors?:unknown};
function plannerDropdowns(value:unknown){
 if(!value||typeof value!=="object"||Array.isArray(value))return {};
 const fieldByHeader=new Map(Object.entries(PLANNER_FIELD_HEADERS).map(([field,header])=>[headerKey(header),field]));
 return Object.fromEntries(Object.entries(value as Record<string,SourceDropdown>).flatMap(([header,config])=>{
  const field=fieldByHeader.get(headerKey(header));
  if(!field||!config||typeof config!=="object"||!Array.isArray(config.options))return [];
  const options=config.options.map(option=>String(option??"").trim()).filter((option,index,all)=>option&&all.indexOf(option)===index);
  const sourceColors=config.colors??config.optionColors;
  const colors:Array<[string,string]>=Array.isArray(sourceColors)?options.flatMap((option,index)=>typeof sourceColors[index]==="string"?[[option,sourceColors[index] as string]]:[]):sourceColors&&typeof sourceColors==="object"?Object.entries(sourceColors as Record<string,unknown>).flatMap(([option,color])=>typeof color==="string"?[[option,color]]:[]):[];
  return [[field,{header,options,colors:Object.fromEntries(colors)}]];
 }));
}

async function currentAccess() { const user = await getChatGPTUser(); return user ? { user, access: await pageAccess(user.email,"marketing.content_studio") } : { user: null, access: null }; }
async function readPlanner(writeUrl:string,secret:string){
  if(process.env.MARKETING_STORAGE_PROVIDER==='supabase'){const result=await callStudio({action:'read'}) as {rows:Array<{row:number;values:string[]}>;headers:string[];dropdowns?:unknown};return {rows:result.rows,headers:result.headers,dropdowns:plannerDropdowns(result.dropdowns)};}
  let lastError="Google Sheets did not respond";
  for(let attempt=0;attempt<3;attempt++){
    try{
      const response=await fetch(writeUrl,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({secret,action:"read"}),cache:"no-store"});
      const result=await response.json() as {ok?:boolean;error?:string;headers?:string[];rows?:Array<{row:number;values:string[]}>;dropdowns?:unknown};
      if(response.ok&&result.ok&&result.rows)return {rows:result.rows,headers:result.headers||[],dropdowns:plannerDropdowns(result.dropdowns)};
      lastError=result.error||`Sheet returned ${response.status}`;
    }catch(error){lastError=error instanceof Error?error.message:lastError}
  }
  throw new Error(lastError);
}

export async function GET() {
  try {
    const { user, access } = await currentAccess();
    if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    if (!access?.view) return NextResponse.json({ error: "You do not have access to Content Studio" }, { status: 403 });
    const writeUrl = process.env.PLANNER_WRITE_URL, secret = process.env.PLANNER_WRITE_SECRET;
    if (process.env.MARKETING_STORAGE_PROVIDER!=='supabase'&&(!writeUrl || !secret)) throw new Error("Planner connection is not configured");
    const {rows,headers,dropdowns}=await readPlanner(writeUrl||'',secret||'');
    return NextResponse.json({ items: rows.map(({ row, values }) => plannerItem(row, values,headers)), dropdowns, dropdownsReady:Object.keys(dropdowns).length>0, syncedAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to read planner" }, { status: 502 }); }
}

const WRITABLE_FIELDS = new Set(["date", "mark", "status", "project", "platform", "type", "topic", "words", "briefLink", "caption", "norteStatus", "bilingualReview", "callToAction", "finalUrl", "noAds", "facebookPostLink", "instagramPostLink", "assignedBy", "note"]);

export async function PATCH(request: Request) {
  const { user, access } = await currentAccess();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  if (!access?.edit) return NextResponse.json({ error: "Content Studio is read only for your account" }, { status: 403 });
  const writeUrl = process.env.PLANNER_WRITE_URL, secret = process.env.PLANNER_WRITE_SECRET;
  if (process.env.MARKETING_STORAGE_PROVIDER!=='supabase'&&(!writeUrl || !secret)) return NextResponse.json({ error: "Planner writing is not configured" }, { status: 503 });
  try {
    const body = await request.json() as { row?: unknown; changes?: unknown;requestId?:string }, row = Number(body.row);
    if (!Number.isInteger(row) || row < 2) return NextResponse.json({ error: "Invalid planner row" }, { status: 400 });
    if (!body.changes || typeof body.changes !== "object" || Array.isArray(body.changes)) return NextResponse.json({ error: "No valid changes were supplied" }, { status: 400 });
    const changes = Object.fromEntries(Object.entries(body.changes).filter(([key, value]) => WRITABLE_FIELDS.has(key) && (typeof value === "string" || typeof value === "number" || key === "platform" && Array.isArray(value) && value.every(item=>typeof item==="string"))));
    if (!Object.keys(changes).length) return NextResponse.json({ error: "No editable fields were supplied" }, { status: 400 });
    const result = await callStudio({action:'write',row,changes,actorEmail:user.email,requestId:body.requestId||'legacy-planner:'+crypto.randomUUID()}) as {ok?:boolean;error?:string;updated?:number;row?:number;headers?:string[];values?:string[]};
    if(!result.ok)throw new Error(result.error||'The database did not confirm this save');
    if (result.row !== row || !result.updated || !Array.isArray(result.values) || result.values.length < 19) throw new Error("The database did not confirm the saved row. Please retry the original request.");
    return NextResponse.json({ ok: true, row: result.row, item: plannerItem(result.row, result.values,result.headers||[]) });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update planner" }, { status: 502 }); }
}
