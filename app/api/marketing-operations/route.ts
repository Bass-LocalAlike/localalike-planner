import {shown} from "@/lib/shown-error";
import {callStudio} from '@/lib/studio/server';
import {queuedWrite} from '@/lib/save-receipts';
import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess,getProjectScope } from "@/lib/access";
import type { PageKey } from "@/lib/page-permissions";
import { projectCategory,value,type Dataset,type RecordRow } from "@/lib/studio/model";

const MODULES={
 projects:{key:"marketing.projects",sheets:["Project"]},
 exhibitions:{key:"marketing.exhibitions",sheets:["Exhibition"]},
 joinTours:{key:"marketing.join_tour",sheets:["Project"]},
 assets:{key:"marketing.assets",sheets:["Asset"]},
 tasks:{key:"marketing.tasks",sheets:["Tracker"]},
 team:{key:"marketing.team",sheets:["Team Directory"]}, // Team Performance is retired from the app; its stored rows are kept.
 operationLog:{key:"marketing.operation_log",sheets:["Operation Log"]},

 competition:{key:"marketing.competition",sheets:["Competitors","Competitor Activity"]},
 calendar:{key:"marketing.calendar",sheets:[]},
 overview:{key:"marketing.overview",sheets:[]},
} as const satisfies Record<string,{key:PageKey;sheets:readonly string[]}>;

type ModuleName=keyof typeof MODULES;
type AppsResult={ok?:boolean;error?:string;apiVersion?:string;[key:string]:unknown};
const ASSET_FIELDS=[
 ["Check","check"],["Date Created","dateCreated"],["Asset ID","assetId"],["Region","region"],["Province","province"],["Village","village"],
 ["Asset Type","assetType"],["Asset Style + Activity / Subject","assetStyle"],["Asset Name","assetName"],["Asset Link","assetLink"],
 ["Preview / Thumbnail","previewThumbnail"],["Tags","tags"],["Credit","credit"],["Remark","remark"],["About","about"],
] as const;

async function call(body:Record<string,unknown>,attempts=2){return callStudio(body,attempts) as Promise<AppsResult>;}
type ProjectRow={row:number;id?:string;values:string[]};
const MOVED="This record moved or changed. Refresh and try again.";
/** True when the caller names a different record than the one the server found at that row or ID. */
const moved=(body:{id?:string;expectedId?:string},target:{id?:string})=>[body.id,body.expectedId].some(id=>id!==undefined&&id!==null&&String(id)!==""&&String(id)!==String(target.id||""));
/**
 * Projects & Campaigns and Join Tours both read the Project sheet. Join Tours serves Join Tour rows only. Projects serves a row
 * whose type belongs to another page (Join Tour, Exhibition) only to someone who also holds that page: the rule /api/studio applies.
 */
async function projectTypeRule(email:string,moduleName:ModuleName,write:boolean){
 if(moduleName==="joinTours")return {all:false,allows:(type:string)=>projectCategory(type)==="Join-Tour"};
 const org=await pageAccess(email,"workspace.projects"),held=async(key:PageKey)=>{const page=await pageAccess(email,key);return write?org.edit||page.edit:org.view||page.view;};
 const [exhibitions,joinTours]=await Promise.all([held("marketing.exhibitions"),held("marketing.join_tour")]);
 return {all:exhibitions&&joinTours,allows:(type:string)=>{const category=projectCategory(type);return category==="Exhibitions"?exhibitions:category==="Join-Tour"?joinTours:true;}};
}
const SOURCE_PAGE=500,SOURCE_PAGES=200;
/**
 * Every Project row this person may see, each exactly once, with the position of its Project Type, so rows can be checked before paging or saving.
 * The source is read to its end in fixed steps: rows hidden from this person may be dropped from a page after the source cut it, so a short
 * (even empty) page never ends the read and never shifts the next step. Only the source saying there is no more does.
 */
async function projectRows(extra:Record<string,unknown>={}){
 const rows:ProjectRow[]=[],seen=new Set<number>();let first:AppsResult|undefined;
 for(let step=0;;step++){
  if(step>=SOURCE_PAGES)throw new Error("There are too many project records to list at once. Narrow the search and try again.");
  const page=await call({action:"v3.readRecords",sheet:"Project",includeSchema:true,...extra,offset:step*SOURCE_PAGE,limit:SOURCE_PAGE});first??=page;
  for(const row of Array.isArray(page.rows)?page.rows as ProjectRow[]:[]){if(seen.has(row.row))continue;seen.add(row.row);rows.push(row);}
  if(!page.hasMore)break;
 }
 const headers=((first!.headers||(first!.schema as {headers?:string[]}|undefined)?.headers||[]) as string[]),column=headers.findIndex(header=>String(header).trim().toLowerCase()==="project type");
 if(column<0)throw new Error("Project Type column is missing from Project");
 return {result:first!,rows,type:(row:ProjectRow)=>String(row.values[column]||"")};
}
function selected(request:Request){const url=new URL(request.url),moduleName=url.searchParams.get("module") as ModuleName|null,moduleConfig=moduleName&&MODULES[moduleName];if(!moduleConfig)throw new Error("Unknown Marketing Operations module");const sheet=url.searchParams.get("sheet")||moduleConfig.sheets[0]||"";if((moduleConfig.sheets.length||sheet)&&!moduleConfig.sheets.some(allowedSheet=>allowedSheet===sheet))throw new Error("Sheet is not assigned to this module");return {url,moduleName:moduleName!,moduleConfig,sheet}}
async function access(request:Request,write=false){const user=await getChatGPTUser();if(!user)return {error:NextResponse.json({error:"Sign in required"},{status:401})};if(await getProjectScope(user.email)!==null)return {error:NextResponse.json({error:'Use the selected project in Projects & Campaigns.'},{status:403})};const {moduleConfig}=selected(request),permission=await pageAccess(user.email,moduleConfig.key);if(write?!permission.edit:!permission.view)return {error:NextResponse.json({error:write?"This page is read only for your account":"You do not have access to this page"},{status:403})};return {user,moduleConfig}}

export async function GET(request:Request){
 try{
  const allowed=await access(request);if("error" in allowed)return allowed.error;
  const {url,moduleName,sheet}=selected(request);
  if(moduleName==="overview"){
   try{return NextResponse.json(await call({action:"v3.overview"}),{headers:{"Cache-Control":"no-store"}})}catch(error){
    if(!String(error instanceof Error?shown(error):error).includes("Unsupported API action"))throw error;
    const names=["Project","Planner","Tracker","Exhibition","Operation Log","Leads"] as const,values:Record<string,number>={};
    for(const name of names){try{const result=await call({action:"readTable",sheet:name,offset:0,limit:500});values[name]=Array.isArray(result.rows)?result.rows.length:0}catch{values[name]=0}}
    return NextResponse.json({ok:true,apiVersion:"marketing-operations-v2",upgradeRequired:true,summary:{activeProjects:values.Project||0,content:values.Planner||0,openTasks:values.Tracker||0,openIssues:values["Operation Log"]||0,exhibitions:values.Exhibition||0,joinTours:0,leads:values.Leads||0}},{headers:{"Cache-Control":"no-store"}});
   }
  }
  if(moduleName==="calendar")return NextResponse.json(await call({action:"readCalendar",start:url.searchParams.get("start")||"",end:url.searchParams.get("end")||""}),{headers:{"Cache-Control":"no-store"}});
  if(moduleName==="assets"){
   const result=await call({action:"readAsset",search:url.searchParams.get("q")||""}),assets=Array.isArray(result.assets)?result.assets as Array<Record<string,unknown>>:[];
   const rows=assets.map(asset=>({row:Number(asset.row),id:String(asset.assetId||""),values:ASSET_FIELDS.map(([,field])=>String(asset[field]??""))}));
   const schema={headers:ASSET_FIELDS.map(([header])=>header),fields:ASSET_FIELDS.map(([name],index)=>({column:index+1,name,editable:name!=="Asset ID",id:name==="Asset ID",type:/date/i.test(name)?"date":"text"}))};
   return NextResponse.json({ok:true,sheet:"Asset",rows,total:rows.length,offset:0,limit:rows.length||25,schema,apiVersion:result.apiVersion||"asset-v2"},{headers:{"Cache-Control":"no-store"}});
  }
  const offset=Math.max(0,Number(url.searchParams.get("offset"))||0),limit=Math.min(100,Math.max(1,Number(url.searchParams.get("limit"))||25));
  if(moduleName==="joinTours"){
   const search=(url.searchParams.get("q")||"").trim().toLowerCase();
   let result:AppsResult;
   try{const {result:first,rows}=await projectRows({search,filters:{"Project Type":"Join Tour"}});result={...first,rows:rows.slice(offset,offset+limit),total:rows.length,offset,limit,hasMore:offset+limit<rows.length}}catch(error){
    if(!String(error instanceof Error?shown(error):error).includes("Unsupported API action"))throw error;
    // Legacy reads cannot filter before pagination; collect every page first.
    const records:Array<{row:number;id?:string;values:string[]}>=[];
    let pageOffset=0;
    do{
     const page=await call({action:"readTable",sheet,offset:pageOffset,limit:500,includeSchema:true});
     result=page;
     const pageRows=Array.isArray(page.rows)?page.rows as typeof records:[];
     records.push(...pageRows);
     if(!pageRows.length)break;
     pageOffset+=pageRows.length;
     const count=typeof page.total==="number"?page.total:typeof page.lastRow==="number"?Math.max(0,page.lastRow-1):null;
     if(count!==null&&pageOffset>=count)break;
    }while(true);
    const schema=result!.schema as {headers?:string[];fields?:Array<{name:string;column:number}>}|undefined;
    const headers=(result!.headers||schema?.headers) as string[]|undefined;
    const index=headers?.findIndex(header=>header.trim().toLowerCase()==="project type")??-1;
    const column=index>=0?index:(schema?.fields?.find(field=>field.name.trim().toLowerCase()==="project type")?.column??0)-1;
    if(column<0)throw new Error("Project Type column is missing from Project");
    const matching=records.filter(record=>String(record.values[column]||"").trim().toLowerCase()==="join tour"&&(!search||record.values.join(" ").toLowerCase().includes(search)));
    result={...result!,rows:matching.slice(offset,offset+limit),total:matching.length,offset,limit,upgradeRequired:true};
   }
   return NextResponse.json(result,{headers:{"Cache-Control":"no-store"}});
  }
  const body={action:"v3.readRecords",sheet,search:url.searchParams.get("q")||"",offset,limit,includeSchema:true,sort:{field:url.searchParams.get("sort")||"",direction:url.searchParams.get("direction")==="desc"?"desc":"asc"}};
  if(sheet==="Project"){
   // Rows of a type this person holds no page for, and projects hidden from them, are left out before paging: every row they may see is served exactly once.
   const rule=await projectTypeRule(allowed.user.email,moduleName,false);
   const {result,rows,type}=await projectRows({search:body.search,sort:body.sort}),kept=rule.all?rows:rows.filter(row=>rule.allows(type(row)));
   return NextResponse.json({...result,rows:kept.slice(offset,offset+limit),total:kept.length,offset,limit,hasMore:offset+limit<kept.length},{headers:{"Cache-Control":"no-store"}});
  }
  try{return NextResponse.json(await call(body),{headers:{"Cache-Control":"no-store"}})}catch(error){
   if(!String(error instanceof Error?shown(error):error).includes("Unsupported API action"))throw error;
   const legacy=await call({action:"readTable",sheet,offset,limit,includeSchema:true});
   return NextResponse.json({...legacy,apiVersion:"marketing-operations-v2",upgradeRequired:true},{headers:{"Cache-Control":"no-store"}});
  }
 }catch(error){return NextResponse.json({error:error instanceof Error?shown(error):"Unable to load Marketing Operations"},{status:502})}
}

export async function POST(request:Request){
 try{
  const allowed=await access(request,true);if("error" in allowed)return allowed.error;if(!allowed.moduleConfig.sheets.length)return NextResponse.json({error:"This page is read only"},{status:403});
  const {moduleName,sheet}=selected(request),body=await request.json() as {row?:number;id?:string;changes?:Record<string,unknown>;expectedId?:string;expectedValues?:Record<string,string>;requestId?:string;command?:string;remarks?:string};
  if(moduleName==="operationLog"&&body.command==="resolve")return NextResponse.json(await call({action:"v3.resolveOperationLog",id:body.id,remarks:body.remarks,actorEmail:allowed.user.email,requestId:body.requestId||'resolve:'+crypto.randomUUID()}));
  if(!body.changes||typeof body.changes!=="object"||Array.isArray(body.changes))return NextResponse.json({error:"No valid changes supplied"},{status:400});
  if(moduleName==="assets"){
   const fieldByHeader=new Map<string,string>(ASSET_FIELDS.map(([header,field])=>[header,field])),changes=Object.fromEntries(Object.entries(body.changes).flatMap(([header,value])=>{const field=fieldByHeader.get(header);return field&&field!=="assetId"?[[field,value]]:[]}));
   return NextResponse.json(await queuedWrite(request,allowed.user.email,moduleName+":"+sheet,body,()=>call({action:body.row?"writeAsset":"createAsset",row:body.row,changes,actorEmail:allowed.user.email,requestId:body.requestId||'asset:'+crypto.randomUUID()},1)));
  }
  if(moduleName==="joinTours"&&!body.row)body.changes["Project Type"]="Join Tour";
  if(sheet==="Project"){
   // The saved row, and any new Project Type, must be of a type this page (and this person) may change.
   const rule=await projectTypeRule(allowed.user.email,moduleName,true),refused=NextResponse.json({error:"This record belongs to another page, or its type is not yours to change."},{status:403});
   const hasRow=body.row!==undefined&&body.row!==null&&(body.row as unknown)!=="";
   if(hasRow||body.id){
    const {rows,type}=await projectRows(),target=hasRow?rows.find(row=>row.row===Number(body.row)):rows.find(row=>row.id===String(body.id));
    if(!target)return NextResponse.json({error:"Record not found. Refresh and try again."},{status:404});
    if(!rule.allows(type(target)))return refused;
    // The check and the save must be about the same record, even if rows moved in between: the save is pinned to the row the server found, never to an ID the caller sent.
    if(moved(body,target))return NextResponse.json({error:MOVED},{status:409});
    body.expectedId=target.id||undefined;
   }
   const types=Object.entries(body.changes).filter(([name])=>name.toLowerCase().replace(/[^a-z0-9]/g,"")==="projecttype").map(([,value])=>String(value??""));
   if(types.some(type=>!rule.allows(type))||(!hasRow&&!body.id&&!types.length&&!rule.allows("")))return refused;
  }
  const requestId=body.requestId||'marketing:'+crypto.randomUUID();
  if(sheet==="Tracker"){
   // A task saved here follows the same rules as a task saved in Studio: approval steps are decided in Review only, completing a task
   // runs the workflow order check, AI Workforce history in Remarks is not overwritten, and approvals are re-evaluated after the save.
   const guards=await import("@/lib/studio/tracker-guards"),data=await call({action:"v4.studio",sheets:["Tracker"]}) as unknown as Dataset,table=data.tables?.Tracker;
   if(!table)return NextResponse.json({error:"Task data is unavailable. Refresh and try again."},{status:502});
   const plain=(name:string)=>name.toLowerCase().replace(/[^a-z0-9]/g,""),header=new Map(table.schema.headers.map(name=>[plain(name),name]));
   body.changes=Object.fromEntries(Object.entries(body.changes).map(([name,value])=>[header.get(plain(name))||name,value]));
   const hasRow=body.row!==undefined&&body.row!==null&&(body.row as unknown)!=="";
   let target:RecordRow|undefined;
   if(hasRow||body.id){
    target=hasRow?table.rows.find(row=>row.row===Number(body.row)):table.rows.find(row=>row.id===String(body.id));
    if(!target)return NextResponse.json({error:"Record not found. Refresh and try again."},{status:404});
    if(moved(body,target))return NextResponse.json({error:MOVED},{status:409});
    body.expectedId=target.id||undefined;body.id=target.id||undefined;
   }
   const refusal=guards.workforceRemarksRefusal(target?value(table,target,"Remarks"):"",body.changes);
   if(refusal)return NextResponse.json({error:refusal},{status:403});
   const write={sheet:"Tracker",id:body.id,changes:body.changes};
   try{await guards.assertApprovalGuards(write)}catch(error){if((error as {status?:number})?.status!==409)throw error;return NextResponse.json({error:error instanceof Error?error.message:"Approval step open"},{status:409})}
   const completing=/^(completed|done)$/i.test(String(body.changes.Status||"").trim());
   if(completing&&target&&!target.id)return NextResponse.json({error:"This task has no permanent ID yet. Complete it from Studio."},{status:409});
   const cascade=guards.completesWorkflow(write);
   // Studio sends the task's place in its workflow with a completion. This page sends only the fields it changed, so the place is read here, from the row just checked.
   const place=cascade&&target?Object.fromEntries(["Related Record Type","Content Reference / Planner Row","Workflow Stage","Sequence"].map(name=>[name,value(table,target!,name)])):{};
   const command=cascade?{action:"v4.completeWorkflow",taskCompletionAllowed:true,sheet,id:body.id,changes:body.changes,expectedValues:{...place,...body.expectedValues},requestId,actorEmail:allowed.user.email,actorName:allowed.user.fullName||allowed.user.displayName||allowed.user.email}:{action:"v3.writeRecord",sheet,row:body.row,id:body.id,changes:body.changes,expectedId:body.expectedId,expectedValues:body.expectedValues,requestId,actorEmail:allowed.user.email};
   const saved=await queuedWrite(request,allowed.user.email,moduleName+':'+sheet,body,()=>call(command,1));
   await guards.afterTaskWrite({sheet:"Tracker",id:body.id||(saved as {id?:string})?.id},allowed.user.email);
   return NextResponse.json(saved);
  }
  const command={action:"v3.writeRecord",sheet,row:body.row,id:body.id,changes:body.changes,expectedId:body.expectedId,expectedValues:body.expectedValues,requestId,actorEmail:allowed.user.email};
  return NextResponse.json(await queuedWrite(request,allowed.user.email,moduleName+':'+sheet,body,async()=>{try{return await call(command,1)}catch(error){
   if(!String(error instanceof Error?shown(error):error).includes('Unsupported API action'))throw error;
   return await call({action:'writeTable',sheet,row:body.row,changes:body.changes,expectedId:body.expectedId,expectedValues:body.expectedValues},1);
  }}));
 }catch(error){return NextResponse.json({error:error instanceof Error?shown(error):"Unable to save Marketing Operations record"},{status:502})}
}
