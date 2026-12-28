import {personalFollowups} from '@/lib/assignments/responsibilities';
import {teamDepartmentsFor} from './team';
import {taskList,taskResponsibilities} from '@/lib/assignments/task-store';
import {requestContext} from '@/lib/assignments/request-context';
import {executionWork} from './execution';
import {GET as studio} from '@/app/api/studio/route';
import {salesWork} from '@/lib/website/sales-work';
import {pageAccess,OWNER_EMAIL,getRole} from '@/lib/access';
import {callStudio} from '@/lib/studio/server';
import type {TeamIdentity} from '@/lib/team-directory';
import {isoDate,value,type Dataset} from '@/lib/studio/model';
import {COMPANY_MODULES,COMPANY_PATHS} from '@/lib/company/modules';
import {companyRecords} from '@/lib/company/store';
import {WORK_VIEWS} from './config';
import {isTaskWork,marketingWork,personalWork,uniqueWork,workDate,type WorkItem,type WorkSource,type WorkFeed} from './model';
import type {PageKey} from '@/lib/page-permissions';
import {approvalWork,readRequestsOrApprovals} from './requests-approvals';
import type {ProfileId} from '@/lib/workforce/model';
const root='https://planner.localalike.com';
const masterSources:Record<string,{module:string;permission:PageKey;label:string}>={sales:{module:'pipeline',permission:'sales.pipeline',label:'Sales pipeline'},itineraries:{module:'operationsItinerary',permission:'project.operation',label:'Itineraries'},operations:{module:'operation',permission:'project.operation',label:'Tour operations & follow-ups'},projects:{module:'projects',permission:'project.performance',label:'Project operations'}};
const companyDepartments:Record<string,'central'|'operations'|'marketing'|'finance'>={bookings:'operations',partners:'operations',incidents:'operations',budgets:'finance',expenses:'finance',leave:'central',policies:'central',documents:'central',chats:'marketing',reports:'marketing',engagement:'marketing',campaign:'marketing',outsource:'marketing',ads:'marketing',partnerships:'marketing'};
export async function readWork(scope:string,email:string,options:{tasksOnly?:boolean;attention?:'all'|'tasks'|'followups'|'review'}={}):Promise<WorkFeed>{
 const config=Object.prototype.hasOwnProperty.call(WORK_VIEWS,scope)?WORK_VIEWS[scope]:undefined;if(!config)throw Error('Unknown work view.');
 if(scope==='requests'||scope==='approvals'){
  const views=await import('@/lib/assignments/request-views');
  const deadlines=new Map<string,string>();
  let agents=new Map<string,ProfileId>();
  return readRequestsOrApprovals(scope,email,{
   // AI work sent for approval gets its shared step first (recovery for work submitted before this ran).
   approvals:async()=>{
    try{
     const data=await callStudio({action:'v4.studio',sheets:['Tracker'],currentUserEmail:email}) as unknown as Dataset;
     const tracker=data.tables?.Tracker;
     if(tracker)for(const row of tracker.rows){
      const deadline=isoDate(value(tracker,row,'Deadline'));
      if(deadline)deadlines.set(row.id,deadline);
     }
     const {syncAiApprovals}=await import('@/lib/approvals/ai-sync');
     const tasks=await syncAiApprovals(data);
     agents=new Map([...tasks.values()].map(t=>[t.id,t.profile]));
    }catch{/* Existing steps still load. */}
    return (await import('@/lib/approvals/store')).personApprovals(email);
   },
   deadlineOf:task=>deadlines.get(task),
   agentOf:task=>agents.get(task),
   requests:async()=>(await import('@/lib/assignments/request-store')).listRequests(email,null) as unknown as Promise<{requests:import('@/lib/assignments/request-views').ViewRequest[];nextCursor:unknown}>,
   status:views.status,finished:views.finished,
   // AI work waiting for a human decision: the same review notices the inbox shows this person.
   aiReviews:async()=>{const response=await(await import('@/app/api/task-notifications/route')).GET();if(!response.ok)throw Error('AI reviews unavailable.');const b=await response.json() as {notices?:Array<{kind?:string;taskId:string;href:string;title?:string;profile?:ProfileId}>};
    return (b.notices||[]).filter(n=>n.kind==='approval').map(n=>({key:'ai-review:'+n.taskId,kind:'work.approval',label:'Needs your decision',department:'marketing' as const,title:(n.title||n.taskId).replace(/^Ready for your review · /,''),status:'Needs your decision',owner:'',start:'',end:'',responsibility:'review' as const,...(n.profile?{aiAgent:n.profile,reviewProfile:n.profile}:{}),reviewHref:n.href,source:{system:'Marketing',table:'Tracker',id:n.taskId,href:n.href}}));},
   // Company records submitted for review, in modules this person can open (the previous Approvals list).
   companyApprovals:async()=>[...await (await import('@/lib/pricing/access')).pricingApprovals(email).then(rows=>rows.map((r):WorkItem=>({key:'pricing:'+r.id,kind:'pricing.approval',label:'Products & Pricing',department:'finance',title:r.title,status:'Needs your decision',owner:r.by,start:r.due,end:r.due,responsibility:'review',source:{system:'Pricing',table:r.type,id:r.id,href:'/products-pricing?view=approvals&request='+encodeURIComponent(r.id)}}))),...(await Promise.all(Object.entries(COMPANY_MODULES).filter(([,m])=>!m.readOnly&&m.approval).map(async([key,m])=>{if(!(await pageAccess(email,m.key)).view)return [];return (await companyRecords(key,email)).filter(row=>['Submitted','Needs review'].includes(row.status)).map(row=>{const date=workDate(row.fields.date||row.fields.startDate||row.fields.reviewDate||'');return {key:'company:'+key+':'+row.id,kind:'company.'+key,label:m.title,department:(companyDepartments[key]||'central') as WorkItem['department'],title:row.title,status:row.status,owner:row.fields.owner||row.createdBy||'',start:date,end:date,responsibility:'review' as const,source:{system:'Company',table:key,id:row.id,href:COMPANY_PATHS[key]+'?record='+encodeURIComponent(row.id)}};});}))).flat()],
  });
 }
 const salesRole=scope==='team'?await getRole(email):null;
 const teamDepartments=scope==='team'?await teamDepartmentsFor(email):undefined;
 const tasksOnly=scope==='team'||scope==='personal'&&options.tasksOnly===true;
 const sources:WorkSource[]=[],items:WorkItem[]=[];
 const permitted=async(key:PageKey)=>(await pageAccess(email,key)).view;
 const accept=async(id:string,label:string,load:()=>Promise<WorkItem[]>)=>{try{const rows=await load();items.push(...rows);sources.push({id,label,state:'ready',count:rows.length});}catch{sources.push({id,label,state:'unavailable',count:0});}};
 const json=async<T,>(r:Response):Promise<T>=>{if(!r.ok)throw Error('Source unavailable.');return r.json() as Promise<T>;};
 // Marketing timeline tasks carry the department they were assigned to (saved with the task), so they also show on that department's hub.
 const stamped=async(list:WorkItem[])=>{try{const {taskDepartments,withTaskDepartment}=await import('./task-departments');const saved=await taskDepartments(list.filter(i=>i.source.system==='Marketing'&&i.source.table==='Tracker').map(i=>i.source.id));return list.map(i=>withTaskDepartment(i,saved));}catch{return list;}};
 if(scope==='team'&&!teamDepartments?.length){
  // Owners and Sales heads can read program tasks without a general team grant. Keep other team sources closed.
  if((email.trim().toLowerCase()===OWNER_EMAIL||salesRole==='sales_head')&&await permitted('workspace.tasks')&&await permitted('sales.pipeline')){
   await accept('program-tasks','Program tasks',async()=>(await import('./program-tasks')).programWork(email,true));
  }
  return {items:uniqueWork(items),sources,scope,teamDepartments:[],observedAt:new Date().toISOString()};
 }
 if((scope==='personal'||scope==='team'&&salesRole!=='sales_staff'&&(salesRole==='sales_head'||teamDepartments?.includes('sales')))&&await permitted('workspace.tasks')&&await permitted('sales.pipeline')){
  await accept('program-tasks','Program tasks',async()=>(await import('./program-tasks')).programWork(email,scope==='team'));
 }
 if(await permitted('workspace.tasks'))await accept('native-tasks','Accepted request tasks',async()=>(await taskList(email,await requestContext(email),scope==='team'?teamDepartments?.[0]:scope==='personal'||scope==='executive'?undefined:config.department,teamDepartments)).map(executionWork));
 await Promise.all(config.sources.map(async source=>{
  if(scope==='team'&&!(source==='marketing'?teamDepartments?.includes('marketing'):source==='projects'?teamDepartments?.includes('projects'):source==='operations'?teamDepartments?.includes('operations'):false))return;
  if(tasksOnly&&['sales','itineraries','company'].includes(source))return;
  if(source==='marketing'){
   if(tasksOnly&&!await permitted('marketing.tasks'))return;
   if(!(await Promise.all(['marketing.content_studio','marketing.tasks','marketing.projects','marketing.exhibitions','marketing.join_tour'].map(key=>permitted(key as PageKey)))).some(Boolean))return;
   await accept(source,'Marketing',async()=>stamped(marketingWork(await json<Dataset>(await studio(new Request(root+'/api/studio'))))));
  }else if(source==='company'){
   await Promise.all(Object.entries(COMPANY_MODULES).filter(([key,c])=>!c.readOnly&&companyDepartments[key]&&(scope==='personal'||scope==='executive'||companyDepartments[key]===config.department)).map(async([key,c])=>{
    if(!await permitted(c.key))return;
    await accept('company:'+key,c.title,async()=>(await companyRecords(key,email)).map(row=>{const start=workDate(row.fields.date||row.fields.startDate||row.fields.reviewDate||''),end=workDate(row.fields.endDate||'');return {key:'company:'+key+':'+row.id,kind:'company.'+key,label:c.title,department:companyDepartments[key],title:row.title,status:row.status,owner:row.fields.owner||row.fields.employee||'',start,end:start&&(end>=start?end:start)||'',source:{system:'Company',table:key,id:row.id,href:COMPANY_PATHS[key]+'?record='+encodeURIComponent(row.id)}};}));
   }));
  }else{const s=masterSources[source];if(!s||!await permitted(s.permission))return;await accept(source,s.label,()=>salesWork(source as 'sales'|'itineraries'|'operations'|'projects'));}
 }));
 // AI tasks sit in the marketing timeline but belong on their agent's department hub (the same list staff use),
 // and on Marketing too when linked to a saved marketing record.
 const hubs=(item:WorkItem)=>item.departments||[item.department];
 const wantsAi=scope==='team'?!teamDepartments?.includes('marketing'):!config.sources.includes('marketing');
 if(wantsAi&&await permitted('marketing.tasks'))await accept('ai-tasks','Tasks assigned to this department',async()=>(await stamped(marketingWork(await json<Dataset>(await studio(new Request(root+'/api/studio')))))).filter(i=>(!!i.aiAgent||!!i.taskDepartment)&&hubs(i).some(d=>scope==='team'?!!teamDepartments?.includes(d):d===config.department)));
 let result=uniqueWork(items);
 if(config.department&&scope!=='executive')result=result.filter(item=>!(item.aiAgent||item.taskDepartment)||hubs(item).includes(config.department!));
 if(scope==='team')result=result.filter(item=>hubs(item).some(d=>teamDepartments?.includes(d)||(d==='sales'&&item.kind==='program.task'&&salesRole==='sales_head'))&&isTaskWork(item));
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
   // Shared approval steps waiting for my decision sit under Needs approval, once, instead of as ordinary assigned tasks.
   try{const me=email.trim().toLowerCase(),active=(await(await import('@/lib/approvals/store')).personApprovals(email)).filter(a=>a.approver.trim().toLowerCase()===me&&a.state==='active'),ids=new Set(active.map(a=>a.task));
    // AI work with an approval step is listed once, as that step (keeping the agent's head), not also as an AI-chat review.
    for(let i=reviews.length-1;i>=0;i--)if(reviews[i].key.startsWith('source-review:')&&ids.has(reviews[i].source.id))reviews.splice(i,1);
    reviews.push(...active.map(a=>{const agent=items.find(i=>i.source.table==='Tracker'&&i.source.id===a.task)?.aiAgent;return {...approvalWork(a,'approver'),key:'review:approval:'+a.task,originalRef:'marketing:Tracker:'+a.task,...(agent?{aiAgent:agent}:{})};}) as typeof reviews);
    for(let i=assigned.length-1;i>=0;i--)if(assigned[i].source.system==='Marketing'&&assigned[i].source.table==='Tracker'&&ids.has(assigned[i].source.id))assigned.splice(i,1);
   }catch{sources.push({id:'approval-steps',label:'Approval steps',state:'unavailable',count:0});}
   const intake:WorkItem[]=directIncoming.requests.filter(r=>!r.execution.length&&!['declined','withdrawn'].includes(r.state)).map(r=>({key:'request:'+r.id,kind:'work.request',responsibility:'intake',label:'Awaiting acceptance',department:r.origin.receivingDepartment,title:r.brief.outcome,status:r.state,owner:email,ownerEmail:email,start:r.brief.requestedDate,end:r.brief.requestedDate,origin:r.origin,requestId:r.id,source:{system:'Local Alike',table:'Requests',id:r.id,href:'/my-requests?request='+encodeURIComponent(r.id)}}));
   if(process.env.EXTERNAL_COLLABORATION_ENABLED==='true')try{const external=await(await import('@/lib/sharing/work')).externalReviewWork(email);duties.push(...external);sources.push({id:'external-reviews',label:'External reviews',state:'ready',count:external.length});}catch{sources.push({id:'external-reviews',label:'External reviews',state:'unavailable',count:0});}
   assigned.push(...intake as typeof assigned);
   const all=[...assigned,...duties,...reviews];counts={all:all.length,assigned:assigned.length,followups:duties.length,review:reviews.length};result=options.attention==='tasks'?assigned:options.attention==='followups'?duties:options.attention==='review'?reviews:all;
  }
 }
 // Counts describe the returned scope, not another person's hidden work.
 return {items:result,sources:sources.sort((a,b)=>a.label.localeCompare(b.label)).map(s=>({...s,count:result.filter(item=>s.id==='external-reviews'?item.kind==='work.external-review':s.id==='program-tasks'?item.kind==='program.task':s.id==='native-tasks'?item.kind==='work.task':s.id==='ai-tasks'?!!item.aiAgent||!!item.taskDepartment:s.id==='marketing'?item.source.system==='Marketing':s.id.startsWith('company:')?item.source.table===s.id.slice(8)&&item.source.system==='Company':s.id==='sales'?item.kind==='sales-master.booking':s.id==='itineraries'?item.kind==='sales-master.itinerary':['sales-master.tour','sales-master.followup'].includes(item.kind)).length})),scope,...(counts?{counts}:{}),...(teamDepartments?{teamDepartments}:{}),observedAt:new Date().toISOString()};
}
