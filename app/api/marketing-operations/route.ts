import {queuedWrite} from '@/lib/save-receipts';
import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess,getProjectScope } from "@/lib/access";
import type { PageKey } from "@/lib/page-permissions";

const MODULES={
 projects:{key:"marketing.projects",sheets:["Project"]},
 exhibitions:{key:"marketing.exhibitions",sheets:["Exhibition"]},
 joinTours:{key:"marketing.join_tour",sheets:["Project"]},
 assets:{key:"marketing.assets",sheets:["Asset"]},
 ideas:{key:"marketing.ideation",sheets:["Ideas"]},
 tasks:{key:"marketing.tasks",sheets:["Tracker"]},
 team:{key:"marketing.team",sheets:["Team Directory","Team Performance"]},
 operationLog:{key:"marketing.operation_log",sheets:["Operation Log"]},
 leads:{key:"marketing.leads",sheets:["Leads"]},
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

function configuration(){const url=process.env.PLANNER_WRITE_URL,secret=process.env.PLANNER_WRITE_SECRET;if(!url||!secret)throw new Error("Marketing Operations connection is not configured");return {url,secret}}
async function call(body:Record<string,unknown>,attempts=2){const {url,secret}=configuration();let last="Google Sheets did not respond";for(let attempt=0;attempt<attempts;attempt++){try{const response=await fetch(url,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({...body,secret}),cache:"no-store"});const result=await response.json() as AppsResult;if(result.ok)return result;last=result.error||`Google Sheets returned ${response.status}`}catch(error){last=error instanceof Error?error.message:last}}throw new Error(last)}
function selected(request:Request){const url=new URL(request.url),moduleName=url.searchParams.get("module") as ModuleName|null,moduleConfig=moduleName&&MODULES[moduleName];if(!moduleConfig)throw new Error("Unknown Marketing Operations module");const sheet=url.searchParams.get("sheet")||moduleConfig.sheets[0]||"";if(moduleConfig.sheets.length&&!moduleConfig.sheets.some(allowedSheet=>allowedSheet===sheet))throw new Error("Sheet is not assigned to this module");return {url,moduleName:moduleName!,moduleConfig,sheet}}
async function access(request:Request,write=false){const user=await getChatGPTUser();if(!user)return {error:NextResponse.json({error:"Sign in required"},{status:401})};if(await getProjectScope(user.email)!==null)return {error:NextResponse.json({error:'Use the selected project in Projects & Campaigns.'},{status:403})};const {moduleConfig}=selected(request),permission=await pageAccess(user.email,moduleConfig.key);if(write?!permission.edit:!permission.view)return {error:NextResponse.json({error:write?"This page is read only for your account":"You do not have access to this page"},{status:403})};return {user,moduleConfig}}

export async function GET(request:Request){
 try{
  const allowed=await access(request);if("error" in allowed)return allowed.error;
  const {url,moduleName,sheet}=selected(request);
  if(moduleName==="overview"){
   try{return NextResponse.json(await call({action:"v3.overview"}),{headers:{"Cache-Control":"no-store"}})}catch(error){
    if(!String(error instanceof Error?error.message:error).includes("Unsupported API action"))throw error;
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
   try{result=await call({action:"v3.readRecords",sheet,search,offset,limit,includeSchema:true,filters:{"Project Type":"Join Tour"}})}catch(error){
    if(!String(error instanceof Error?error.message:error).includes("Unsupported API action"))throw error;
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
  try{return NextResponse.json(await call(body),{headers:{"Cache-Control":"no-store"}})}catch(error){
   if(!String(error instanceof Error?error.message:error).includes("Unsupported API action"))throw error;
   const legacy=await call({action:"readTable",sheet,offset,limit,includeSchema:true});
   return NextResponse.json({...legacy,apiVersion:"marketing-operations-v2",upgradeRequired:true},{headers:{"Cache-Control":"no-store"}});
  }
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Unable to load Marketing Operations"},{status:502})}
}

export async function POST(request:Request){
 try{
  const allowed=await access(request,true);if("error" in allowed)return allowed.error;
  const {moduleName,sheet}=selected(request),body=await request.json() as {row?:number;id?:string;changes?:Record<string,unknown>;expectedId?:string;expectedValues?:Record<string,string>;requestId?:string;command?:string;remarks?:string};
  if(moduleName==="operationLog"&&body.command==="resolve")return NextResponse.json(await call({action:"v3.resolveOperationLog",id:body.id,remarks:body.remarks}));
  if(!body.changes||typeof body.changes!=="object"||Array.isArray(body.changes))return NextResponse.json({error:"No valid changes supplied"},{status:400});
  if(moduleName==="assets"){
   const fieldByHeader=new Map<string,string>(ASSET_FIELDS.map(([header,field])=>[header,field])),changes=Object.fromEntries(Object.entries(body.changes).flatMap(([header,value])=>{const field=fieldByHeader.get(header);return field&&field!=="assetId"?[[field,value]]:[]}));
   return NextResponse.json(await queuedWrite(request,allowed.user.email,moduleName+":"+sheet,body,()=>call({action:body.row?"writeAsset":"createAsset",row:body.row,changes},1)));
  }
  if(moduleName==="joinTours"&&!body.row)body.changes["Project Type"]="Join Tour";
  const command={action:"v3.writeRecord",sheet,row:body.row,id:body.id,changes:body.changes,expectedId:body.expectedId,expectedValues:body.expectedValues,requestId:body.requestId};
  return NextResponse.json(await queuedWrite(request,allowed.user.email,moduleName+':'+sheet,body,async()=>{try{return await call(command,1)}catch(error){
   if(!String(error instanceof Error?error.message:error).includes('Unsupported API action'))throw error;
   return await call({action:'writeTable',sheet,row:body.row,changes:body.changes,expectedId:body.expectedId,expectedValues:body.expectedValues},1);
  }}));
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Unable to save Marketing Operations record"},{status:502})}
}
