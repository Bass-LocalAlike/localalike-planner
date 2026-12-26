import {readAttribution} from "@/lib/performance/attribution";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getPermissions } from "@/lib/access";
import { canView } from "@/lib/page-permissions";
import { requests, privateHeaders as headers } from "@/lib/website/requests";
import { orderTable } from "@/lib/website/orders";
import { tripTypes } from "@/lib/projects/trip-links-store";
import {visitSchema,type Visit} from "@/lib/performance/visits";
import { reportSQL,type Fact } from "@/lib/performance/report";

export async function GET(){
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
  const {results}=await db.prepare(reportSQL).all<Omit<Fact,"campaign"> & {attribution:string}>();
  await db.prepare(visitSchema).run();
  const visits=(await db.prepare("SELECT slug,sum(views) views,sum(seconds) seconds,sum(deep) deep FROM performance_program_day GROUP BY slug").all<Visit>()).results;
  return Response.json({money,visits,rows:results.map(({attribution,...r})=>{
    const tag=readAttribution(attribution);
    return {...r,value:money?r.value:null,campaign:tag?[tag.source,tag.medium,tag.campaign].filter(Boolean).join(" / "):"Unattributed"};
  })},{headers});
 }catch{return Response.json({}, {status:503,headers});}
}
