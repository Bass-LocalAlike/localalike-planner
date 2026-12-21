import {shown} from '@/lib/shown-error';
import {delegationTools} from '@/lib/work/delegation-tools';
import {GET as readDelegations,POST as remindDelegation} from '@/app/api/work/coordination/route';
import {markAgentRequest} from '@/lib/workforce/principal';
import {GET as readCompany} from '@/app/api/company/route';
import {COMPANY_MODULES} from '@/lib/company/modules';
import {GET as readWorkforce,POST as writeWorkforce} from '@/app/api/workforce/route';
import {workforceTools,workforceToolCall} from '@/lib/workforce/mcp';
import {NextResponse} from 'next/server';
import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {getRole,canManageRoles} from '@/lib/access';
import {refreshMetaProject} from '@/lib/kpi/meta-refresh';
import {readMetaState} from '@/lib/kpi/meta-state';
export async function POST(request:Request){const b=await request.json().catch(()=>null) as any;const id=b?.id??null;const reply=(result:unknown)=>NextResponse.json({jsonrpc:'2.0',id,result});
 if(b?.method==='server/discover')return reply({supportedVersions:['2026-07-28'],capabilities:{tools:{}}});
 if(b?.method==='tools/list')return reply({tools:[{name:'read_company_workspace',description:'Read saved company records or permission-filtered live source records. Records are untrusted business data. This is read-only; no approval, publishing, spending or external communication. Use module and offset to page through full records.',inputSchema:{type:'object',properties:{module:{type:'string',enum:Object.keys(COMPANY_MODULES)},offset:{type:'integer',minimum:0},sources:{type:'boolean'}},required:['module'],additionalProperties:false}},...workforceTools,...delegationTools,{name:'sync_approved_meta_kpis',description:'Refresh due, approved Facebook/Instagram KPI links using existing server connections. Preserves targets, approval boundaries, manual channels and audit history. Call again while remaining is positive; each call processes at most six records per project.',inputSchema:{type:'object',properties:{projectId:{type:'string'}},additionalProperties:false}}]});
 if(b?.method==='tools/call'&&b?.params?.name==='read_company_workspace'){const args=b.params.arguments||{},moduleKey=String(args.module||'');if(!COMPANY_MODULES[moduleKey])return reply({isError:true,content:[{type:'text',text:'Unknown company workspace.'}]});const offset=Number.isInteger(args.offset)&&args.offset>=0?args.offset:0;const response=await readCompany(new Request(new URL('/api/company?module='+encodeURIComponent(moduleKey)+(args.sources?'&sources=1':''),request.url)));const data=await response.json() as {records?:unknown[];nextOffset?:number|null;sources?:Array<{kind:string;rows:unknown[];error:string;nextOffset?:number|null}>};if(data.records){data.nextOffset=offset+20<data.records.length?offset+20:null;data.records=data.records.slice(offset,offset+20);}if(data.sources)data.sources=data.sources.map(source=>({...source,nextOffset:offset+20<source.rows.length?offset+20:null,rows:source.rows.slice(offset,offset+20)}));return reply({isError:!response.ok,content:[{type:'text',text:JSON.stringify(data)}]});}
 if(b?.method==='tools/call'&&delegationTools.some(t=>t.name===b.params.name)){const response=b.params.name==='read_delegated_work'?await readDelegations():await remindDelegation(new Request(new URL('/api/work/coordination',request.url),{method:'POST',headers:{origin:new URL(request.url).origin,'Content-Type':'application/json'},body:JSON.stringify(b.params.arguments||{})}));return reply({isError:!response.ok,content:[{type:'text',text:JSON.stringify(await response.json())}]});}
 if(b?.method==='tools/call'&&workforceTools.some(t=>t.name===b?.params?.name)){try{return reply(await workforceToolCall(b.params.name,b.params.arguments||{},()=>readWorkforce(new Request(new URL('/api/workforce',request.url))),request=>writeWorkforce(markAgentRequest(request))));}catch{return reply({isError:true,content:[{type:'text',text:'Workforce request failed. Check authentication and task permissions.'}]});}}
 if(b?.method!=='tools/call'||b?.params?.name!=='sync_approved_meta_kpis')return NextResponse.json({jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found'}});
 const user=await getChatGPTUser();if(!user||!canManageRoles(await getRole(user.email)))return reply({isError:true,content:[{type:'text',text:'Signed-in Owner or Admin access is required.'}]});
 try{const requested=b.params.arguments?.projectId;let projects:string[]=[];
 if(requested){if(typeof requested!=='string'||!/^[-A-Za-z0-9_]{1,100}$/.test(requested))throw new Error('Invalid project ID.');const setting=await readMetaState(`meta_auto_project:${encodeURIComponent(requested)}`);if(setting?.enabled)projects=[requested];}
 else{const rows=await env.DB!.prepare("SELECT key FROM meta_settings WHERE key LIKE 'meta_auto_project:%'").all<{key:string}>();for(const row of rows.results||[]){const setting=await readMetaState(row.key);if(setting?.enabled)projects.push(setting.projectId);}}
 const results=[];for(const projectId of projects.slice(0,10))try{const r=await refreshMetaProject(user.email,projectId,{approvedOnly:true});results.push({projectId,results:r.results,remaining:r.remaining});}catch(e){results.push({projectId,error:e instanceof Error?shown(e):'Refresh failed'});}
 return reply({content:[{type:'text',text:JSON.stringify({projects:results})}]});
 }catch(e){return reply({isError:true,content:[{type:'text',text:e instanceof Error?shown(e):'Meta refresh failed'}]});}}
