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
 if(b?.method==='tools/list')return reply({tools:[...workforceTools,{name:'sync_approved_meta_kpis',description:'Refresh due, approved Facebook/Instagram KPI links using existing server connections. Preserves targets, approval boundaries, manual channels and audit history. Call again while remaining is positive; each call processes at most six records per project.',inputSchema:{type:'object',properties:{projectId:{type:'string'}},additionalProperties:false}}]});
 if(b?.method==='tools/call'&&workforceTools.some(t=>t.name===b?.params?.name)){try{return reply(await workforceToolCall(b.params.name,b.params.arguments||{},()=>readWorkforce(new Request(new URL('/api/workforce',request.url))),writeWorkforce));}catch{return reply({isError:true,content:[{type:'text',text:'Workforce request failed. Check authentication and task permissions.'}]});}}
 if(b?.method!=='tools/call'||b?.params?.name!=='sync_approved_meta_kpis')return NextResponse.json({jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found'}});
 const user=await getChatGPTUser();if(!user||!canManageRoles(await getRole(user.email)))return reply({isError:true,content:[{type:'text',text:'Signed-in Owner or Admin access is required.'}]});
 try{const requested=b.params.arguments?.projectId;let projects:string[]=[];
 if(requested){if(typeof requested!=='string'||!/^[-A-Za-z0-9_]{1,100}$/.test(requested))throw new Error('Invalid project ID.');const setting=await readMetaState(`meta_auto_project:${encodeURIComponent(requested)}`);if(setting?.enabled)projects=[requested];}
 else{const rows=await env.DB!.prepare("SELECT key FROM meta_settings WHERE key LIKE 'meta_auto_project:%'").all<{key:string}>();for(const row of rows.results||[]){const setting=await readMetaState(row.key);if(setting?.enabled)projects.push(setting.projectId);}}
 const results=[];for(const projectId of projects.slice(0,10))try{const r=await refreshMetaProject(user.email,projectId,{approvedOnly:true});results.push({projectId,results:r.results,remaining:r.remaining});}catch(e){results.push({projectId,error:e instanceof Error?e.message:'Refresh failed'});}
 return reply({content:[{type:'text',text:JSON.stringify({projects:results})}]});
 }catch(e){return reply({isError:true,content:[{type:'text',text:e instanceof Error?e.message:'Meta refresh failed'}]});}}
