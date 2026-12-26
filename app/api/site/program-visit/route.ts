import { recordVisit, visitSchema } from "@/lib/performance/visits";
import { requests, today } from "@/lib/website/requests";
import { allowed } from "@/lib/website/rate";
import { publicSite } from "@/lib/website/store";

export async function POST(req:Request) {
 const end=(status:number)=>new Response(null,{status});
 if(req.headers.get("origin")!==new URL(req.url).origin || req.headers.get("sec-gpc")==="1")return end(403);
 const length=Number(req.headers.get("content-length"));
 if(!length||length>1024)return end(413);
 try{
  const body=await req.json() as Record<string,unknown> | null;
  if(body?.optIn!==true||typeof body.slug!=="string"||!body.slug||body.slug.length>180||
    typeof body.seconds!=="number"||!Number.isInteger(body.seconds)||body.seconds<0||body.seconds>3600||typeof body.deep!=="boolean")return end(400);
  if(!await allowed(req,"program-visit",120,3600000))return end(429);
  const {site}=await publicSite();
  if(!site.trips.some(t=>t.slug===body.slug))return end(404);
  const db=await requests();
  await db.prepare(visitSchema).run();
  await db.prepare(recordVisit).bind(today(),body.slug,body.seconds,Number(body.deep)).run();
  return end(204);
 }catch{return end(400)}
}
