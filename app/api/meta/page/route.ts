import {shown} from '@/lib/shown-error';
import { NextResponse } from 'next/server';
import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { canManageRoles, getRole } from '@/lib/access';
import { connectedPages, graph, publicPage, savePage } from '@/lib/meta/connections';
import { decryptValue, encryptValue } from '@/lib/secure-value';
export async function POST(request:Request){
 const user=await getChatGPTUser(),role=user?await getRole(user.email):null;
 if(!user||!canManageRoles(role))return NextResponse.json({error:'Owner or Admin access required'},{status:403});
 const body=await request.json().catch(()=>null) as {pageId?:string;accessToken?:string}|null,id=String(body?.pageId||'');
 if(!/^\d+$/.test(id))return NextResponse.json({error:'Enter a numeric Facebook Page ID'},{status:400});
 try{
 if(body?.accessToken){
  const token=String(body.accessToken).trim(),setting=await env.DB!.prepare("SELECT encrypted_value AS value FROM meta_settings WHERE key = 'app_secret'").first<{value:string}>();
  if(!setting)throw new Error('Configure the app secret first');
  const secret=await decryptValue(setting.value),debug=await graph('debug_token',`1426024552882115|${secret}`,{input_token:token});
  if(!debug.data?.is_valid||String(debug.data.app_id)!=='1426024552882115')throw new Error('Use a valid token issued by Local Alike Performance');
  const scopes=debug.data.scopes||[];if(!['pages_read_engagement','read_insights'].every(scope=>scopes.includes(scope)))throw new Error('Token needs pages_read_engagement and read_insights');
  const page=await graph(id,token,{fields:'id,name,access_token'});
  // Verify actual insights access before saving; no grant is inferred from a Page ID.
  await graph(`${id}/insights`,page.access_token||token,{metric:'page_post_engagements',period:'day',since:String(Math.floor(Date.now()/1000)-86400*7)});
  await savePage(page,page.access_token||token,user.email,debug.data.expires_at?new Date(debug.data.expires_at*1000).toISOString():null);
  return NextResponse.json({ok:true,page:publicPage(page)});
 }
 const page=(await connectedPages()).find(page=>page.id===id);if(!page)return NextResponse.json({error:'Authorize this Page first'},{status:409});
 const token=page.access_token!,profile=await graph(id,token,{fields:'id,name,followers_count'}),warnings:string[]=[];
 async function optional(path:string,params:Record<string,string>){try{return await graph(path,token,params)}catch(error){warnings.push(error instanceof Error?shown(error):'Metric unavailable');return null}}
 const [engagement,posts,videos]=await Promise.all([
 optional(`${id}/insights`,{metric:'page_post_engagements',period:'day',since:String(Math.floor(Date.now()/1000)-86400*28)}),
 optional(`${id}/published_posts`,{fields:'id,message,created_time,permalink_url',limit:'100'}),
 optional(`${id}/videos`,{fields:'id,title,created_time,permalink_url',limit:'100'})]);
 const result={pageId:id,name:profile.name,followers:profile.followers_count??null,engagement:engagement?.data||null,posts:posts?.data||null,videos:videos?.data||null,hasMorePosts:!!posts?.paging?.next,hasMoreVideos:!!videos?.paging?.next,warnings,syncedAt:new Date().toISOString(),source:'meta',targets:id==='926565724135069'?{followers:180000,promotionalVideos:30,viewsPerPromotionalVideo:10000,staticPosts:30,staticPostsApproximate:true}:null};
 await env.DB!.prepare('INSERT INTO meta_settings (key, encrypted_value, updated_by, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET encrypted_value=excluded.encrypted_value, updated_by=excluded.updated_by, updated_at=excluded.updated_at').bind(`page_sync:${id}`,await encryptValue(JSON.stringify(result)),user.email,result.syncedAt).run();
 return NextResponse.json(result,{headers:{'Cache-Control':'no-store'}});
 }catch(error){return NextResponse.json({error:error instanceof Error?shown(error):'Page sync failed'},{status:502})}
}

// Read-only adapter for KPI consumers; goals never overwrite retrieved actuals.
export async function GET(request:Request){
 const user=await getChatGPTUser(),role=user?await getRole(user.email):null;
 if(!user||!canManageRoles(role))return NextResponse.json({error:'Owner or Admin access required'},{status:403});
 const id=new URL(request.url).searchParams.get('pageId')||'';
 if(!/^\d+$/.test(id))return NextResponse.json({error:'Page ID required'},{status:400});
 const row=await env.DB!.prepare('SELECT encrypted_value AS value FROM meta_settings WHERE key = ?').bind(`page_sync:${id}`).first<{value:string}>();
 if(!row)return NextResponse.json({error:'No successful sync recorded for this Page'},{status:404});
 try{const snapshot=JSON.parse(await decryptValue(row.value));return NextResponse.json({...snapshot,achievement:snapshot.targets&&snapshot.followers!==null?{followers:snapshot.followers/snapshot.targets.followers*100}:null},{headers:{'Cache-Control':'no-store'}})}catch{return NextResponse.json({error:'Stored Page snapshot is unavailable'},{status:502})}
}
