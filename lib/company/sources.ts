import {GET as studio} from '@/app/api/studio/route';
import {GET as marketing} from '@/app/api/marketing-operations/route';
import {GET as workforce} from '@/app/api/workforce/route';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {callStudio} from '@/lib/studio/server';
import {value} from '@/lib/studio/model';
import {isMyTask} from '@/lib/studio/task-owner';
import type {TeamIdentity} from '@/lib/team-directory';
import {entries,type Dataset} from '@/lib/studio/model';
import {pendingQuestions} from '@/lib/workforce/controls';
import {isRoutineTask} from '@/lib/workforce/review';
import type {Assignment} from '@/lib/workforce/model';
import type {MasterTable} from '@/lib/sales-master/model';
import {journeySources} from '@/lib/website/journey-model';
import {companyRecords} from './store';
import {COMPANY_MODULES,COMPANY_PATHS,type SourceRecord} from './modules';
type Reply={error?:string;schema?:{headers:string[]};headers?:string[];rows?:Array<{id?:string;row:number;values:string[]}>;sheet?:string;tables?:Record<string,MasterTable>;canControl?:boolean;tasks?:Array<{id:string;title:string;assignment:Assignment}>};
export async function companySources(module:string){const kinds=COMPANY_MODULES[module].sources;const results=await Promise.all(kinds.map(async kind=>{try{let rows:SourceRecord[]=[];let r:Response;
 if(['companyApprovals','companyWork'].includes(kind)){const user=await getChatGPTUser();if(!user)throw Error('Sign in required');const groups=await Promise.all(Object.entries(COMPANY_MODULES).filter(([,m])=>!m.readOnly&&(kind!=='companyApprovals'||m.approval)).map(async([key,m])=>{if(!(await pageAccess(user.email,m.key)).view)return [];return (await companyRecords(key,user.email)).filter(row=>kind!=='companyApprovals'||['Submitted','Needs review'].includes(row.status)).map(row=>({id:row.id,title:row.title,status:row.status,owner:row.fields.owner||row.createdBy,href:COMPANY_PATHS[key]+'?record='+encodeURIComponent(row.id),source:m.title}));}));rows=groups.flat();
 }else if(['studio','projects','content','partnerships'].includes(kind)){
 r=await studio(new Request('https://planner.localalike.com/api/studio'));const b=await r.json() as Reply;if(!r.ok)throw Error(b.error||'Source unavailable');
 rows=entries(b as unknown as Dataset).filter(e=>kind==='studio'||kind==='projects'&&e.source==='Project'||kind==='content'&&e.source==='Planner'&&/ads|advert|paid/i.test(e.title+' '+value((b as unknown as Dataset).tables.Planner!,e.record,'Content Type'))).map(e=>({id:e.record.id,title:e.title,status:e.status,date:e.start,href:'/studio?item='+encodeURIComponent(e.source+':'+e.record.id),source:e.source}));
 if(kind==='partnerships'){const p=await marketing(new Request('https://planner.localalike.com/api/marketing-operations?module=projects&limit=100'));const b=await p?.json() as Reply;if(!p?.ok)throw Error(b.error);const h=b.schema?.headers||b.headers||[];rows=(b.rows||[]).filter((r:{values:string[]})=>r.values[h.indexOf('Project Type')]==='Long-Term Partnership').map((r:{id?:string;row:number;values:string[]})=>({id:r.id||String(r.row),title:r.values[h.indexOf('Project Name')]||r.id||String(r.row),status:r.values[h.indexOf('Status')]||'',href:'/long-term-partnerships',source:'Project'}));}
 }else if(kind==='tasks'){
 const user=await getChatGPTUser();if(!user||!(await pageAccess(user.email,'marketing.tasks')).view)throw Error('Task access required.');const [data,directory]=await Promise.all([callStudio({action:'v4.studio',sheets:['Tracker'],currentUserEmail:user.email}),callStudio({action:'v4.teamDirectory',currentUserEmail:user.email})]) as unknown as [Dataset,{people:TeamIdentity[]}];const table=data.tables.Tracker;if(!table||!Array.isArray(directory.people))throw Error('Task source unavailable');const mine=directory.people.filter(p=>p.email.toLowerCase()===user.email.toLowerCase());const names=(mine.length===1?mine:[]).filter(p=>p.email.toLowerCase()===user.email.toLowerCase()&&directory.people.filter(q=>q.name.toLowerCase()===p.name.toLowerCase()).length===1).map(p=>p.name);rows=table.rows.filter(row=>isMyTask(value(table,row,'Assigned Email'),value(table,row,'Assigned To'),user.email,names)).map(row=>({id:row.id,title:value(table,row,'Task Description')||row.id,status:value(table,row,'Status'),date:value(table,row,'Deadline'),href:'/studio?types=Tasks&item='+encodeURIComponent('Tracker:'+row.id),source:'Tracker'}));
 }else if(kind==='workforce'){
 r=await workforce(new Request('https://planner.localalike.com/api/workforce'));const b=await r.json() as Reply;if(!r.ok)throw Error(b.error);if(b.canControl)rows=(b.tasks||[]).filter((t:{title:string;assignment:Assignment;id:string})=>!isRoutineTask(t)&&(t.assignment.state==='review'||pendingQuestions(t.assignment).length>0)).map((t:{id:string;title:string;assignment:Assignment})=>({id:t.id,title:t.title,status:t.assignment.state==='review'?'Needs approval':'Needs your answer',href:'/ai-workforce?task='+encodeURIComponent(t.id),source:'AI Workforce'}));
 }else if(['sales','bookings'].includes(kind)){
 // The website's own records (D1): Sales' open trips, or paid bookings. Same page access the old Sales modules needed.
 const user=await getChatGPTUser();if(!user)throw Error('Sign in required');
 const keys=kind==='sales'?(['sales.pipeline','website.bookings'] as const):(['project.operation'] as const);
 if(!(await Promise.all(keys.map(k=>pageAccess(user.email,k)))).every(p=>p.view))throw Error('This workspace is not available for your account');
 const {readJourney}=await import('@/lib/website/journey');const {journey,orders}=await readJourney();rows=journeySources(kind as 'sales'|'bookings',journey,orders);
 }else{
 const name=kind==='team'?'team':kind==='assets'?'assets':kind==='incidents'?'operationLog':'leads';const result=await marketing(new Request('https://planner.localalike.com/api/marketing-operations?module='+name+'&limit=100'));if(!result)throw Error('Source unavailable');r=result;const b=await r.json() as Reply;if(!r.ok)throw Error(b.error);const h=b.schema?.headers||b.headers||[];rows=(b.rows||[]).map((row:{id?:string;row:number;values:string[]})=>{const pick=(names:string[])=>{for(const n of names){const i=h.indexOf(n);if(i>=0&&row.values[i])return row.values[i];}return '';};return {id:row.id||String(row.row),title:pick(['Name','Member Name','Asset Name','Lead Name','Company','Issue','Description'])||row.id||String(row.row),status:pick(['Status']),owner:pick(['Email','Owner','Assigned To']),href:kind==='team'?'/team':kind==='assets'?'/assets':kind==='incidents'?'/operation-log':'/leads',source:b.sheet||name};});
 }
 return {kind,rows,error:''};}catch(e){return {kind,rows:[] as SourceRecord[],error:e instanceof Error?e.message:'Source unavailable'};}}));return results;}
