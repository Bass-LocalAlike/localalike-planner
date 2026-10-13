import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { linkDb, trackingBaseUrl } from "@/lib/tracked-links";

export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
  const user=await getChatGPTUser();if(!user)return NextResponse.json({error:"Sign in required"},{status:401});if(!(await pageAccess(user.email,"marketing.link_tracker")).view)return NextResponse.json({error:"Link Tracker access required"},{status:403});
  const id=Number((await params).id);if(!Number.isInteger(id))return NextResponse.json({error:"Invalid link"},{status:400});
  const link=await linkDb().prepare("SELECT id,slug,destination_url AS destinationUrl,utm_source AS utmSource,utm_medium AS utmMedium,utm_campaign AS utmCampaign,utm_content AS utmContent,utm_term AS utmTerm,campaign,content,channel,active,created_at AS createdAt FROM tracked_links WHERE id=?").bind(id).first();if(!link)return NextResponse.json({error:"Link not found"},{status:404});
  const daily=await linkDb().prepare("SELECT substr(clicked_at,1,10) AS date,COUNT(*) AS clicks,COUNT(DISTINCT visitor_hash) AS uniqueClicks FROM tracked_link_clicks WHERE link_id=? GROUP BY substr(clicked_at,1,10) ORDER BY date DESC LIMIT 30").bind(id).all();
  const referrers=await linkDb().prepare("SELECT COALESCE(NULLIF(referrer,''),'Direct / unknown') AS referrer,COUNT(*) AS clicks FROM tracked_link_clicks WHERE link_id=? GROUP BY referrer ORDER BY clicks DESC LIMIT 8").bind(id).all();
  return NextResponse.json({link:{...link,active:Boolean(link.active),trackingUrl:`${trackingBaseUrl()}/${link.slug}`},daily:daily.results??[],referrers:referrers.results??[]});
}
