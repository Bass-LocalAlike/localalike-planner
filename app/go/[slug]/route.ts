import { NextResponse } from "next/server";
import { destinationWithUtm, linkDb, normalizeSlug } from "@/lib/tracked-links";

export async function GET(request:Request,{params}:{params:Promise<{slug:string}>}){
  const slug=normalizeSlug((await params).slug),link=await linkDb().prepare("SELECT id,destination_url AS destinationUrl,utm_source AS utmSource,utm_medium AS utmMedium,utm_campaign AS utmCampaign,utm_content AS utmContent,utm_term AS utmTerm,active FROM tracked_links WHERE slug=?").bind(slug).first<Record<string,unknown>>();
  // Single-segment go host forwards redirects only. Keep proposal tokens out of click analytics.
  if(!link && /^itinerary-[a-f0-9]{32}$/.test(slug)){
    return new Response(null,{status:302,headers:{Location:"https://planner.localalike.com/proposal/"+slug.slice(10),"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex"}})
  }
  if(!link||!link.active)return NextResponse.json({error:"This tracking link is unavailable"},{status:404});
  const headers=request.headers,identity=`${headers.get("cf-connecting-ip")||headers.get("x-forwarded-for")||"unknown"}|${headers.get("user-agent")||"unknown"}`,hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(identity)))).map(byte=>byte.toString(16).padStart(2,"0")).join("");
  await linkDb().prepare("INSERT INTO tracked_link_clicks (link_id,visitor_hash,referrer,clicked_at) VALUES (?,?,?,?)").bind(link.id,hash,headers.get("referer")||null,new Date().toISOString()).run();
  return NextResponse.redirect(destinationWithUtm(link),302);
}
