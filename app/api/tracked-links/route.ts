import {shown} from "@/lib/shown-error";
import {createHash,randomUUID} from "node:crypto";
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

export async function GET(request:Request){try{const {user,allowed}=await access();if(!user)return NextResponse.json({error:"Sign in required"},{status:401});if(!allowed)return NextResponse.json({error:"Access not assigned"},{status:403});if(new URL(request.url).searchParams.get('mode')==='associations')return NextResponse.json({choices:await availableLinkAssociations(user.email)},{headers:{'Cache-Control':'no-store'}});return NextResponse.json(payload(await listTrackedLinks()),{headers:{"Cache-Control":"no-store"}});}catch(error){return NextResponse.json({error:error instanceof Error?shown(error):'Could not load links'},{status:502});}}

export async function POST(request:Request){try{
  const {user,allowed}=await access(true);if(!user)return NextResponse.json({error:"Sign in required"},{status:401});if(!allowed)return NextResponse.json({error:"View-only access"},{status:403});
  const body=await request.json() as Record<string,unknown>, destinationUrl=clean(body.destinationUrl);
  if(!validUrl(destinationUrl))return NextResponse.json({error:"Enter a valid http or https destination URL"},{status:400});
  const title=clean(body.title);if(!title||title.length>160)return NextResponse.json({error:'Add a title of up to 160 characters'},{status:400});
  const requestId=clean(body.requestId)||randomUUID();if(!/^[a-zA-Z0-9._:-]{8,100}$/.test(requestId))return NextResponse.json({error:'Invalid request ID'},{status:400});
  const creationKey=createHash('sha256').update(user.email.toLowerCase()+':'+requestId).digest('hex');
  const requestHash=createHash('sha256').update(JSON.stringify([title,destinationUrl,...['slug','utmSource','utmMedium','utmCampaign','utmContent','utmTerm','associationType','associationId','plannerRow'].map(k=>body[k]??null)])).digest('hex');
  await ensureLinkAssociations();
  const previous=await linkDb().prepare('SELECT link_id AS id,request_hash AS hash FROM tracked_link_details WHERE creation_key=?').bind(creationKey).first<{id:number;hash:string}>();
  if(previous){if(previous.hash!==requestHash)return NextResponse.json({error:'This request belongs to different link details. Start a new link.'},{status:409});const rows=await listTrackedLinks();return NextResponse.json({...payload(rows),createdLink:payload(rows).links.find(l=>l.id===previous.id)},{status:200});}
  const hasAssociation=!!body.plannerRow||!!body.associationId||(body.associationType!==undefined&&body.associationType!=='none');
  let association;try{association=chooseLinkAssociation(body,hasAssociation?await availableLinkAssociations(user.email):[]);}catch(error){return NextResponse.json({error:error instanceof Error?shown(error):'Invalid association'},{status:400});}
  const slug=normalizeSlug(clean(body.slug))||`lnk-${creationKey.slice(0,12)}`;
  if(!slug)return NextResponse.json({error:"Enter a valid slug"},{status:400});
  const exists=await linkDb().prepare("SELECT id FROM tracked_links WHERE slug = ?").bind(slug).first();if(exists)return NextResponse.json({error:"That slug is already in use"},{status:409});
  const now=new Date().toISOString(),plannerRow=association?.type==='content'?association.row:null;
  const insert=linkDb().prepare(`INSERT INTO tracked_links (slug,destination_url,utm_source,utm_medium,utm_campaign,utm_content,utm_term,planner_row,campaign,content,channel,active,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(slug,destinationUrl,clean(body.utmSource)||'direct',clean(body.utmMedium)||'qr',clean(body.utmCampaign)||association?.id||'general',clean(body.utmContent)||slug,clean(body.utmTerm)||null,plannerRow,association?.campaign||clean(body.campaign)||null,association?.title||clean(body.content)||null,association?.channel||clean(body.channel)||null,1,user.email,now,now);
  const metadata=linkDb().prepare("INSERT INTO tracked_link_details (link_id,title,association_kind,association_title,creation_key,request_hash) SELECT id,?,?,?,?,? FROM tracked_links WHERE slug=?").bind(title,association?.type||null,association?.title||null,creationKey,requestHash,slug);
  const statements=[insert,metadata];if(association)statements.push(linkDb().prepare("INSERT INTO tracked_link_associations (link_id,record_type,record_id) SELECT id,?,? FROM tracked_links WHERE slug=?").bind(association.type==='content'?'content':'project',association.id,slug));
  await linkDb().batch(statements);
  const rows=await listTrackedLinks();return NextResponse.json({...payload(rows),createdLink:payload(rows).links.find(l=>l.slug===slug)},{status:201});
}catch(error){return NextResponse.json({error:error instanceof Error?shown(error):"Could not create link"},{status:502});}}

export async function PATCH(request:Request){
  const {user,allowed}=await access(true);if(!user)return NextResponse.json({error:"Sign in required"},{status:401});if(!allowed)return NextResponse.json({error:"View-only access"},{status:403});
  const body=await request.json() as Record<string,unknown>,id=Number(body.id);if(!Number.isInteger(id))return NextResponse.json({error:"Invalid link"},{status:400});
  if(body.title!==undefined){const title=clean(body.title);if(!title||title.length>160)return NextResponse.json({error:'Add a title of up to 160 characters'},{status:400});await ensureLinkAssociations();const existing=await linkDb().prepare('SELECT id FROM tracked_links WHERE id=?').bind(id).first();if(!existing)return NextResponse.json({error:'Link not found'},{status:404});await linkDb().prepare('INSERT INTO tracked_link_details (link_id,title) VALUES (?,?) ON CONFLICT(link_id) DO UPDATE SET title=excluded.title').bind(id,title).run();}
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
