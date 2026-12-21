import { NextResponse } from "next/server";
import { destinationWithUtm, linkDb, normalizeSlug } from "@/lib/tracked-links";
import { deviceOf } from "@/lib/links/model";
import { ensureLinks } from "@/lib/links/store";

/** The public short link. It needs no sign-in and knows nothing about who owns the link. */
export async function GET(request:Request,{params}:{params:Promise<{slug:string}>}){
  const slug=normalizeSlug((await params).slug),link=await linkDb().prepare("SELECT id,destination_url AS destinationUrl,utm_source AS utmSource,utm_medium AS utmMedium,utm_campaign AS utmCampaign,utm_content AS utmContent,utm_term AS utmTerm,active FROM tracked_links WHERE slug=?").bind(slug).first<Record<string,unknown>>();
  // Single-segment go host forwards redirects only. Keep proposal tokens out of click analytics.
  if(!link && /^itinerary-[a-f0-9]{32}$/.test(slug)){
    return new Response(null,{status:302,headers:{Location:"https://planner.localalike.com/proposal/"+slug.slice(10),"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex"}})
  }
  if(!link||!link.active)return NextResponse.json({error:"This tracking link is unavailable"},{status:404});
  // Counting the click must never stop the visitor: if anything here fails, they are still sent on.
  try{
    const headers=request.headers,identity=`${headers.get("cf-connecting-ip")||headers.get("x-forwarded-for")||"unknown"}|${headers.get("user-agent")||"unknown"}`,hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(identity)))).map(byte=>byte.toString(16).padStart(2,"0")).join("");
    const click=await linkDb().prepare("INSERT INTO tracked_link_clicks (link_id,visitor_hash,referrer,clicked_at) VALUES (?,?,?,?)").bind(link.id,hash,headers.get("referer")||null,new Date().toISOString()).run();
    // Only a device class and a country code are kept; no address and no browser string.
    const clickId=Number(click.meta?.last_row_id);
    if(clickId>0){await ensureLinks();await linkDb().prepare("INSERT OR IGNORE INTO link_click_facts (click_id,link_id,device,country) VALUES (?,?,?,?)").bind(clickId,link.id,deviceOf(headers.get("user-agent")),(headers.get("cf-ipcountry")||"").toUpperCase().slice(0,2)||null).run();}
  }catch(error){console.error("link click not recorded",error instanceof Error?error.message:error);}
  return NextResponse.redirect(destinationWithUtm(link),302);
}
