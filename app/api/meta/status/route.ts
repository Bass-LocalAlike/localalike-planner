import {shown} from '@/lib/shown-error';
import { NextResponse } from 'next/server';
import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { canManageRoles, getRole } from '@/lib/access';
import { connectedPages, graph, publicPage, metaBudget } from '@/lib/meta/connections';
export async function GET(){
 const user=await getChatGPTUser(),role=user?await getRole(user.email):null;
 if(!user||!canManageRoles(role))return NextResponse.json({error:'Owner or Admin access required'},{status:403});
 const saved=await env.DB!.prepare("SELECT encrypted_value AS value FROM meta_settings WHERE key = 'app_secret'").first<{value:string}>();
 let configured=false;
 if(saved?.value)try{
  const {decryptValue}=await import('@/lib/secure-value');
  configured=!!(await decryptValue(saved.value));
 }catch{ /* An unreadable secret must allow the owner to reconnect. */ }
 const budget=await metaBudget();
 const pages=await connectedPages();
 const assets=await Promise.all(pages.map(async page=>{
  let health=budget.paused?'deferred':'valid',issue=budget.paused?'Live check deferred to protect publishing':'';if(!budget.paused)try{await graph(page.id,page.access_token!,{fields:'id,name'})}catch(error){health='needs_authorization';issue=error instanceof Error?shown(error):'Unable to check Page'}
  const snapshot=await env.DB!.prepare('SELECT encrypted_value AS value FROM meta_settings WHERE key = ?').bind(`page_sync:${page.id}`).first<{value:string}>();
  let lastSync=null;if(snapshot)try{const {decryptValue}=await import('@/lib/secure-value');lastSync=JSON.parse(await decryptValue(snapshot.value)).syncedAt}catch{}
  return {...publicPage(page),health,issue,expiresAt:page.expiresAt,lastSync,permissions:page.tasks||[],updatedAt:page.updatedAt};
 }));
 return NextResponse.json({configured,budget,connection:assets.length?{connectedBy:pages[0].connectedBy,assets,updatedAt:pages[0].updatedAt}:null},{headers:{'Cache-Control':'no-store'}});
}
