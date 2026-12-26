import {channelName,readAttribution} from "@/lib/performance/attribution";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getPermissions } from "@/lib/access";
import { canEdit, canView } from "@/lib/page-permissions";
import { companyDb } from "@/lib/company/store";
import { financeClaims, financeState } from "@/lib/company/project-finance-store";
import { BreakEvenError, confirmInputs, markCost } from "@/lib/performance/break-even-store";
import { validProjectId } from "@/lib/projects/trip-links-model";
import { requests, privateHeaders as headers } from "@/lib/website/requests";
import { orderTable } from "@/lib/website/orders";
import { tripTypes } from "@/lib/projects/trip-links-store";
import {trafficSchema,outcomesSQL,type Traffic,type Outcome,visitSchema,type Visit} from "@/lib/performance/visits";
import { activitySQL, reportSQL,type Fact } from "@/lib/performance/report";
import { departureFinanceReport } from "@/lib/performance/departure-finance-store";

import { programKeys } from "@/lib/programs/program-trip-links";
import { programTripLinks } from "@/lib/programs/program-trip-links-store";

export async function GET(request:Request){
 const user=await getChatGPTUser();
 if(!user) return Response.json({}, {status:401,headers});
 const p=await getPermissions(user.email);
 if(!p) return Response.json({}, {status:403,headers});
 const money=canView(p,"finance.invoices");
 const sales=canView(p,"sales.pipeline") && canView(p,"website.bookings");
 if(!money && !sales && !canView(p,"operations.bookings") && !canView(p,"marketing.overview")) return Response.json({}, {status:403,headers});
 try {
  const db=await requests();
  await Promise.all([orderTable(),tripTypes(db)]);
  const program=new URL(request.url).searchParams.get("program");
  await db.prepare(visitSchema).run();
  await db.prepare(trafficSchema).run();
  const {results}=await db.prepare(program?activitySQL(true):reportSQL).all<Omit<Fact,"campaign"> & {attribution:string}>();
  const traffic=(await db.prepare(program?"SELECT slug,source,views,day since FROM program_traffic_day WHERE views>0":"SELECT slug,source,sum(views) views,min(day) since FROM program_traffic_day GROUP BY slug,source").all<Traffic>()).results;
  const outcomes=program?[]:(await db.prepare(outcomesSQL).all<Outcome>()).results;
  const visits=(await db.prepare(program?"SELECT slug,day,views,seconds,deep FROM performance_program_day":"SELECT slug,sum(views) views,sum(seconds) seconds,sum(deep) deep FROM performance_program_day GROUP BY slug").all<Visit>()).results;
  // Departure finance shows payments, Project costs and profit, so it needs the same Finance views as those pages:
  // invoices, expenses and budgets (the Project finance page hides profit without budgets). A problem leaves it out.
  const departures=money&&canView(p,"finance.expenses")&&canView(p,"finance.budgets")?await departureFinanceReport(db).catch(()=>null):null;
  const keys=program===null?null:new Set(program?programKeys(program,await programTripLinks(db)):[]);
  const matches=({slug}:{slug:string})=>!keys||keys.has(slug);
  // Unlinked IDs have no program attribution. Only the global report can show them.
  if(keys&&departures){
    departures.departures=departures.departures.filter(d=>keys.has(d.tripSlug));
    departures.unlinked=[];
    const ids=new Set(departures.departures.map(d=>d.projectId));
    departures.costs=Object.fromEntries(Object.entries(departures.costs).filter(([id])=>ids.has(id)));
  }
  return Response.json({money,traffic:traffic.filter(matches),outcomes:outcomes.filter(matches),visits:visits.filter(matches),departures,canMarkCosts:!!departures&&canEdit(p,"finance.expenses"),rows:results.filter(matches).map(({attribution,...r})=>{
    const tag=readAttribution(attribution);
    return {...r,channel:channelName(tag?.source),tag:tag?.campaign,value:money?r.value:null,campaign:tag?[tag.source,tag.medium,tag.campaign].filter(Boolean).join(" / "):"Unattributed"};
  })},{headers});
 }catch{return Response.json({}, {status:503,headers});}
}

/**
 * Finance marks a departure Project's costs as fixed or per-person and confirms the price per person for break-even.
 * Needs Finance expenses edit plus the views that show departure finance. Records inputs only; no money moves.
 */
export async function POST(request:Request){
 const user=await getChatGPTUser();
 if(!user) return Response.json({error:"Sign in required."},{status:401,headers});
 const p=await getPermissions(user.email);
 if(!p||!canEdit(p,"finance.expenses")||!canView(p,"finance.invoices")||!canView(p,"finance.budgets")) return Response.json({error:"Finance expenses edit access is needed to mark costs."},{status:403,headers});
 if(request.headers.get("origin")!==new URL(request.url).origin) return Response.json({error:"Open this from Planner."},{status:403,headers});
 try{
  const body=(await request.json().catch(()=>({}))) as {action?:unknown;projectId?:unknown;expenseId?:unknown;behaviour?:unknown;people?:unknown;price?:unknown};
  const projectId=String(body.projectId||"");
  if(!validProjectId(projectId)) return Response.json({error:"Unknown Project."},{status:400,headers});
  const db=await companyDb(),[state,claims]=await Promise.all([financeState(db),financeClaims(db)]),expenses=claims.filter(c=>c.module==="expenses");
  if(body.action==="mark") await markCost(db,state,expenses,{projectId,expenseId:String(body.expenseId||""),behaviour:body.behaviour,people:body.people},user.email);
  else if(body.action==="confirm") await confirmInputs(db,state,expenses,{projectId,pricePerPersonSatang:body.price},user.email);
  else return Response.json({error:"Unknown action."},{status:400,headers});
  return Response.json({ok:true},{headers});
 }catch(e){return e instanceof BreakEvenError?Response.json({error:e.message},{status:e.status,headers}):Response.json({error:"Could not save. Try again."},{status:503,headers});}
}