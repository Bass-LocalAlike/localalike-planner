import {shown} from '@/lib/shown-error';
import {env} from 'cloudflare:workers';
import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {callUGC,noStore,type UGCRow} from '@/lib/ugc/server';
import {draftItems} from '@/lib/ugc/draft';
async function access(request:Request,write=false){
 const user=await getChatGPTUser();if(!user)throw Error('Sign in required.');
 const permission=await pageAccess(user.email,'marketing.ugc');if(write?!permission.edit:!permission.view)throw Error('UGC access required.');
 if(write&&request.headers.get('origin')!==new URL(request.url).origin)throw Error('Open this action from Planner.');
 if(!env.DB)throw Error('Draft storage is unavailable.');return user;
}
export async function GET(request:Request){try{
 const user=await access(request),id=new URL(request.url).searchParams.get('collaborationId')||'';
 await callUGC({action:'getCollaboration',collaborationId:id},user.email);
 const row=await env.DB!.prepare('SELECT items_json,updated_at,updated_by FROM ugc_deliverable_drafts WHERE collaboration_id = ?').bind(id).first<{items_json:string;updated_at:string;updated_by:string}>();
 return NextResponse.json({draft:row?{items:JSON.parse(row.items_json),updatedAt:row.updated_at,updatedBy:row.updated_by}:null},{headers:noStore});
 }catch(e){return NextResponse.json({error:e instanceof Error?shown(e):'Could not load draft.'},{status:403,headers:noStore});}}
export async function PUT(request:Request){try{
 const user=await access(request,true),raw=await request.text();if(raw.length>850000)throw Error('Draft is too large.');
 const body=JSON.parse(raw) as {collaborationId:string;items:unknown;expectedUpdatedAt:string|null},items=draftItems(body.items);
 const result=await callUGC({action:'getCollaboration',collaborationId:body.collaborationId},user.email) as {collaboration:UGCRow};
 if(result.collaboration['Confirmed Date'])throw Error('This collaboration is already confirmed. Edit its saved deliverables instead.');
 const updatedAt=new Date().toISOString(),json=JSON.stringify(items);
 const statement=body.expectedUpdatedAt
 ?env.DB!.prepare('UPDATE ugc_deliverable_drafts SET items_json = ?,updated_by = ?,updated_at = ? WHERE collaboration_id = ? AND updated_at = ?').bind(json,user.email,updatedAt,body.collaborationId,body.expectedUpdatedAt)
 :env.DB!.prepare('INSERT OR IGNORE INTO ugc_deliverable_drafts (collaboration_id,items_json,updated_by,updated_at) VALUES (?,?,?,?)').bind(body.collaborationId,json,user.email,updatedAt);
 const saved=await statement.run();
 if(saved.meta.changes!==1)return NextResponse.json({error:'Someone else saved a newer draft. Reopen the collaboration to load it before editing.'},{status:409,headers:noStore});
 return NextResponse.json({draft:{items,updatedAt,updatedBy:user.email}},{headers:noStore});
 }catch(e){return NextResponse.json({error:e instanceof Error?shown(e):'Could not save draft.'},{status:403,headers:noStore});}}
