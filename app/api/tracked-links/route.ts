import {availableLinkAssociations} from "@/lib/link-association-source";
import {chooseLinkAssociation} from "@/lib/link-associations";
import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { ensureLinkAssociations, linkDb, listTrackedLinks, normalizeSlug, trackingBaseUrl } from "@/lib/tracked-links";

async function access(write=false) { const user=await getChatGPTUser(); const permission=user?await pageAccess(user.email,"marketing.link_tracker"):null; return {user,allowed:!!permission&&(write?permission.edit:permission.view)}; }
const clean=(value:unknown)=>typeof value==="string"?value.trim():"";
const validUrl=(value:string)=>{try{const url=new URL(value);return ["http:","https:"].includes(url.protocol)}catch{return false}};
const payload=(rows:Awaited<ReturnType<typeof listTrackedLinks>>)=>({baseUrl:trackingBaseUrl(),links:rows.map(row=>({...row,active:Boolean(row.active),trackingUrl:`${trackingBaseUrl()}/${row.slug}`}))});

export async function GET(request:Request){try{const {user,allowed}=await access();if(!user)return NextResponse.json({error:"Sign in required"},{status:401});if(!allowed)return NextResponse.json({error:"Access not assigned"},{status:403});if(new URL(request.url).searchParams.get('mode')==='associations')return NextResponse.json({choices:await availableLinkAssociations(user.email)},{headers:{'Cache-Control':'no-store'}});return NextResponse.json(payload(await listTrackedLinks()),{headers:{"Cache-Control":"no-store"}});}catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Could not load links'},{status:502});}}

export async function POST(request:Request){try{
  const {user,allowed}=await access(true);if(!user)return NextResponse.json({error:"Sign in required"},{status:401});if(!allowed)return NextResponse.json({error:"View-only access"},{status:403});
  const body=await request.json() as Record<string,unknown>, destinationUrl=clean(body.destinationUrl);
  if(!validUrl(destinationUrl))return NextResponse.json({error:"Enter a valid http or https destination URL"},{status:400});
  const required=["utmSource","utmMedium","utmCampaign","utmContent"] as const;
  if(required.some(key=>!clean(body[key])))return NextResponse.json({error:"Source, medium, campaign, and content are required"},{status:400});
  const hasAssociation=!!body.plannerRow||!!body.associationId||(body.associationType!==undefined&&body.associationType!=='none');
  let association;try{association=chooseLinkAssociation(body,hasAssociation?await availableLinkAssociations(user.email):[]);}catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Invalid association'},{status:400});}
  await ensureLinkAssociations();
  let slug=normalizeSlug(clean(body.slug));
  if(!slug){const url=new URL(destinationUrl),base=normalizeSlug(url.pathname.split("/").filter(Boolean).pop()||url.hostname.split(".")[0]||"link");const rows=await linkDb().prepare("SELECT slug FROM tracked_links WHERE slug LIKE ?").bind(`${base}-%`).all<{slug:string}>();const nums=(rows.results??[]).map(row=>Number(row.slug.match(/-(\d+)$/)?.[1]||0));slug=`${base}-${String(Math.max(0,...nums)+1).padStart(2,"0")}`;}
  if(!slug)return NextResponse.json({error:"Enter a valid slug"},{status:400});
  const exists=await linkDb().prepare("SELECT id FROM tracked_links WHERE slug = ?").bind(slug).first();if(exists)return NextResponse.json({error:"That slug is already in use"},{status:409});
  const now=new Date().toISOString(),plannerRow=association?.type==='content'?association.row:null;
  const insert=linkDb().prepare(`INSERT INTO tracked_links (slug,destination_url,utm_source,utm_medium,utm_campaign,utm_content,utm_term,planner_row,campaign,content,channel,active,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(slug,destinationUrl,clean(body.utmSource),clean(body.utmMedium),clean(body.utmCampaign),clean(body.utmContent),clean(body.utmTerm)||null,plannerRow,association?.campaign||clean(body.campaign)||null,association?.title||clean(body.content)||null,association?.channel||clean(body.channel)||null,1,user.email,now,now);
  await linkDb().batch(association?[insert,linkDb().prepare("INSERT INTO tracked_link_associations (link_id,record_type,record_id) SELECT id,?,? FROM tracked_links WHERE slug=?").bind(association.type,association.id,slug)]:[insert]);
  return NextResponse.json(payload(await listTrackedLinks()),{status:201});
}catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Could not create link"},{status:502});}}

export async function PATCH(request:Request){
  const {user,allowed}=await access(true);if(!user)return NextResponse.json({error:"Sign in required"},{status:401});if(!allowed)return NextResponse.json({error:"View-only access"},{status:403});
  const body=await request.json() as Record<string,unknown>,id=Number(body.id);if(!Number.isInteger(id))return NextResponse.json({error:"Invalid link"},{status:400});
  if(typeof body.active==="boolean")await linkDb().prepare("UPDATE tracked_links SET active = ?, updated_at = ? WHERE id = ?").bind(body.active?1:0,new Date().toISOString(),id).run();
  return NextResponse.json(payload(await listTrackedLinks()));
}

export async function DELETE(request:Request){
  const {user,allowed}=await access(true);if(!user)return NextResponse.json({error:"Sign in required"},{status:401});if(!allowed)return NextResponse.json({error:"View-only access"},{status:403});
  const body=await request.json() as Record<string,unknown>,id=Number(body.id);if(!Number.isInteger(id))return NextResponse.json({error:"Invalid link"},{status:400});
  const existing=await linkDb().prepare("SELECT id FROM tracked_links WHERE id = ?").bind(id).first();if(!existing)return NextResponse.json({error:"Link not found"},{status:404});
  await linkDb().prepare("DELETE FROM tracked_links WHERE id = ?").bind(id).run();
  return NextResponse.json(payload(await listTrackedLinks()));
}
