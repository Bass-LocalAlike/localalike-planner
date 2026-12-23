import {personalFollowups} from '@/lib/assignments/responsibilities';
import {teamDepartmentsFor} from './team';
import {taskList,taskResponsibilities} from '@/lib/assignments/task-store';
import {requestContext} from '@/lib/assignments/request-context';
import {executionWork} from './execution';
import {GET as studio} from '@/app/api/studio/route';
import {GET as master} from '@/app/api/sales-master/route';
import {pageAccess} from '@/lib/access';
import {callStudio} from '@/lib/studio/server';
import type {TeamIdentity} from '@/lib/team-directory';
import type {Dataset} from '@/lib/studio/model';
import type {MasterTable} from '@/lib/sales-master/model';
import {COMPANY_MODULES,COMPANY_PATHS} from '@/lib/company/modules';
import {companyRecords} from '@/lib/company/store';
import {WORK_VIEWS} from './config';
import {isTaskWork,marketingWork,masterWork,personalWork,uniqueWork,workDate,type WorkItem,type WorkSource,type WorkFeed} from './model';
import type {PageKey} from '@/lib/page-permissions';
const root='https://planner.localalike.com';
const masterSources:Record<string,{module:string;permission:PageKey;label:string}>={sales:{module:'pipeline',permission:'sales.pipeline',label:'Sales pipeline'},itineraries:{module:'operationsItinerary',permission:'project.operation',label:'Itineraries'},operations:{module:'operation',permission:'project.operation',label:'Tour operations & follow-ups'},projects:{module:'projects',permission:'project.performance',label:'Project operations'}};
const companyDepartments:Record<string,'central'|'operations'|'marketing'|'finance'>={bookings:'operations',partners:'operations',incidents:'operations',budgets:'finance',expenses:'finance',leave:'central',policies:'central',documents:'central',chats:'marketing',reports:'marketing',engagement:'marketing',campaign:'marketing',outsource:'marketing',ads:'marketing',partnerships:'marketing'};
export async function readWork(scope:string,email:string,options:{tasksOnly?:boolean;attention?:'all'|'tasks'|'followups'|'review'}={}):Promise<WorkFeed>{
 const config=Object.prototype.hasOwnProperty.call(WORK_VIEWS,scope)?WORK_VIEWS[scope]:undefined;if(!config)throw Error('Unknown work view.');
 const teamDepartments=scope==='team'?await teamDepartmentsFor(email):undefined;
 const tasksOnly=scope==='team'||scope==='personal'&&options.tasksOnly===true;
 const sources:WorkSource[]=[],items:WorkItem[]=[];
 const permitted=async(key:PageKey)=>(await pageAccess(email,key)).view;
 const accept=async(id:string,label:string,load:()=>Promise<WorkItem[]>)=>{try{const rows=await load();items.push(...rows);sources.push({id,label,state:'ready',count:rows.length});}catch{sources.push({id,label,state:'unavailable',count:0});}};
 const json=async<T,>(r:Response):Promise<T>=>{if(!r.ok)throw Error('Source unavailable.');return r.json() as Promise<T>;};
 if(scope==='team'&&!teamDepartments?.length)return {items:[],sources:[],scope,teamDepartments:[],observedAt:new Date().toISOString()};
 if(await permitted('workspace.tasks'))await accept('native-tasks','Accepted request tasks',async()=>(await taskList(email,await requestContext(email),scope==='team'?teamDepartments?.[0]:scope==='personal'||scope==='executive'?undefined:config.department,teamDepartments)).map(executionWork));
 await Promise.all(config.sources.map(async source=>{
  if(scope==='team'&&!(source==='marketing'?teamDepartments?.includes('marketing'):source==='projects'?teamDepartments?.includes('projects'):source==='operations'?teamDepartments?.includes('operations'):false))return;
  if(tasksOnly&&['sales','itineraries','company'].includes(source))return;
  if(source==='marketing'){
   if(tasksOnly&&!await permitted('marketing.tasks'))return;
   if(!(await Promise.all(['marketing.content_studio','marketing.tasks','marketing.projects','marketing.exhibitions','marketing.join_tour'].map(key=>permitted(key as PageKey)))).some(Boolean))return;
   await accept(source,'Marketing',async()=>marketingWork(await json<Dataset>(await studio(new Request(root+'/api/studio')))));
  }else if(source==='company'){
   await Promise.all(Object.entries(COMPANY_MODULES).filter(([key,c])=>!c.readOnly&&companyDepartments[key]&&(scope==='personal'||scope==='executive'||companyDepartments[key]===config.department)).map(async([key,c])=>{
    if(!await permitted(c.key))return;
    await accept('company:'+key,c.title,async()=>(await companyRecords(key,email)).map(row=>{const start=workDate(row.fields.date||row.fields.startDate||row.fields.reviewDate||''),end=workDate(row.fields.endDate||'');return {key:'company:'+key+':'+row.id,kind:'company.'+key,label:c.title,department:companyDepartments[key],title:row.title,status:row.status,owner:row.fields.owner||row.fields.employee||'',start,end:start&&(end>=start?end:start)||'',source:{system:'Company',table:key,id:row.id,href:COMPANY_PATHS[key]+'?record='+encodeURIComponent(row.id)}};}));
   }));
  }else{const s=masterSources[source];if(!s||!await permitted(s.permission))return;await accept(source,s.label,async()=>masterWork((await json<{tables:Record<string,MasterTable>}>(await master(new Request(root+'/api/sales-master?module='+s.module)))).tables as Record<string,MasterTable>,source as 'sales'|'itineraries'|'operations'|'projects'));}
 }));
 // AI tasks sit in the marketing timeline but belong on their agent's department hub (the same list staff use),
 // and on Marketing too when linked to a saved marketing record.
 const hubs=(item:WorkItem)=>item.departments||[item.department];
 const wantsAi=scope==='team'?!teamDepartments?.includes('marketing'):!config.sources.includes('marketing');
 if(wantsAi&&await permitted('marketing.tasks'))await accept('ai-tasks','AI tasks',async()=>marketingWork(await json<Dataset>(await studio(new Request(root+'/api/studio')))).filter(i=>!!i.aiAgent&&hubs(i).some(d=>scope==='team'?!!teamDepartments?.includes(d):d===config.department)));
 let result=uniqueWork(items);
 if(config.department&&scope!=='executive')result=result.filter(item=>!item.aiAgent||hubs(item).includes(config.department!));
 if(scope==='team')result=result.filter(item=>hubs(item).some(d=>teamDepartments?.includes(d))&&isTaskWork(item));
 let counts:WorkFeed['counts'];
 if(scope==='personal'){
  // Use a unique saved directory mapping, never a session display name or role.
  let names:string[]=[];
  if(sources.some(s=>s.id==='marketing'&&s.state==='ready'))try{const directory=await callStudio({action:'v4.teamDirectory',currentUserEmail:email}) as unknown as {people:TeamIdentity[]};const mine=directory.people.filter(p=>p.email.trim().toLowerCase()===email.trim().toLowerCase());if(mine.length===1&&mine[0].name.trim()&&directory.people.filter(p=>p.name.trim().toLowerCase()===mine[0].name.trim().toLowerCase()).length===1)names=[mine[0].name];}catch{/* Email-based ownership remains available. */}
  result=personalWork(result,email,names);
  if(tasksOnly)result=result.filter(isTaskWork);
  if(options.attention){
   const assigned=result.filter(isTaskWork).map(i=>({...i,responsibility:'execution' as const}));
   const [followups,native,directIncoming,existingReviews]=await Promise.all([personalFollowups(email),taskResponsibilities(email),(await import('@/lib/assignments/request-store')).listRequests(email,[]),(async()=>{try{const response=await(await import('@/app/api/task-notifications/route')).GET();if(!response.ok)throw Error();const b=await response.json() as {notices?:Array<{kind?:string;taskId:string;href:string;profile?:import('@/lib/workforce/model').ProfileId}>};return (b.notices||[]).filter(n=>n.kind==='approval');}catch{sources.push({id:'existing-reviews',label:'Existing reviews',state:'unavailable',count:0});return [];}})()]);
   const duties:WorkItem[]=followups.filter(f=>f.followup.status!=='removed').map(({item,followup:f})=>({...item,key:'followup:'+f.id,originalRef:f.ref,followupId:f.id,kind:'work.followup',responsibility:'followup',label:'Follow-up',status:['completed','closed'].includes(f.status)?'Completed':f.status==='paused'?'Paused':item.status,start:f.status==='active'&&f.nextAt?new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(f.nextAt)):'',end:f.status==='active'&&f.nextAt?new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(f.nextAt)):''}));
   const reviews=native.filter(t=>t.approval?.reviewer===email.trim().toLowerCase()&&t.approval.state==='submitted').map(t=>({...executionWork(t),key:'review:'+t.id,originalRef:'work.task:'+t.id,kind:'work.review',responsibility:'review' as const,label:'Review required'}));
   const sourceReviews:WorkItem[]=existingReviews.flatMap(n=>{const original=items.find(i=>i.source.system==='Marketing'&&i.source.table==='Tracker'&&i.source.id===n.taskId);return original?[{...original,key:'source-review:'+original.key,originalRef:original.key,reviewProfile:n.profile,reviewHref:n.href,kind:'work.review',responsibility:'review',label:'Review required',status:'Submitted for review'}]:[];});
   reviews.push(...sourceReviews as typeof reviews);
   const intake:WorkItem[]=directIncoming.requests.filter(r=>!r.execution.length&&!['declined','withdrawn'].includes(r.state)).map(r=>({key:'request:'+r.id,kind:'work.request',responsibility:'intake',label:'Awaiting acceptance',department:r.origin.receivingDepartment,title:r.brief.outcome,status:r.state,owner:email,ownerEmail:email,start:r.brief.requestedDate,end:r.brief.requestedDate,origin:r.origin,requestId:r.id,source:{system:'Local Alike',table:'Requests',id:r.id,href:'/my-requests?request='+encodeURIComponent(r.id)}}));
   if(process.env.EXTERNAL_COLLABORATION_ENABLED==='true')try{const external=await(await import('@/lib/sharing/work')).externalReviewWork(email);duties.push(...external);sources.push({id:'external-reviews',label:'External reviews',state:'ready',count:external.length});}catch{sources.push({id:'external-reviews',label:'External reviews',state:'unavailable',count:0});}
   assigned.push(...intake as typeof assigned);
   const all=[...assigned,...duties,...reviews];counts={all:all.length,assigned:assigned.length,followups:duties.length,review:reviews.length};result=options.attention==='tasks'?assigned:options.attention==='followups'?duties:options.attention==='review'?reviews:all;
  }
 }
 // Counts describe the returned scope, not another person's hidden work.
 return {items:result,sources:sources.sort((a,b)=>a.label.localeCompare(b.label)).map(s=>({...s,count:result.filter(item=>s.id==='external-reviews'?item.kind==='work.external-review':s.id==='native-tasks'?item.kind==='work.task':s.id==='ai-tasks'?!!item.aiAgent:s.id==='marketing'?item.source.system==='Marketing':s.id.startsWith('company:')?item.source.table===s.id.slice(8)&&item.source.system==='Company':s.id==='sales'?item.kind==='sales-master.booking':s.id==='itineraries'?item.kind==='sales-master.itinerary':['sales-master.tour','sales-master.followup'].includes(item.kind)).length})),scope,...(counts?{counts}:{}),...(teamDepartments?{teamDepartments}:{}),observedAt:new Date().toISOString()};
}
