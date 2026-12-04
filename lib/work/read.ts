import {teamDepartmentsFor} from './team';
import {taskList} from '@/lib/assignments/task-store';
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
const companyDepartments:Record<string,'central'|'operations'|'marketing'>={bookings:'operations',partners:'operations',incidents:'operations',budgets:'central',expenses:'central',leave:'central',policies:'central',documents:'central',chats:'marketing',reports:'marketing',engagement:'marketing',campaign:'marketing',outsource:'marketing',ads:'marketing',partnerships:'marketing'};
export async function readWork(scope:string,email:string,options:{tasksOnly?:boolean}={}):Promise<WorkFeed>{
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
    await accept('company:'+key,c.title,async()=>(await companyRecords(key)).map(row=>{const start=workDate(row.fields.date||row.fields.startDate||row.fields.reviewDate||''),end=workDate(row.fields.endDate||'');return {key:'company:'+key+':'+row.id,kind:'company.'+key,label:c.title,department:companyDepartments[key],title:row.title,status:row.status,owner:row.fields.owner||row.fields.employee||'',start,end:start&&(end>=start?end:start)||'',source:{system:'Company',table:key,id:row.id,href:COMPANY_PATHS[key]+'?record='+encodeURIComponent(row.id)}};}));
   }));
  }else{const s=masterSources[source];if(!s||!await permitted(s.permission))return;await accept(source,s.label,async()=>masterWork((await json<{tables:Record<string,MasterTable>}>(await master(new Request(root+'/api/sales-master?module='+s.module)))).tables as Record<string,MasterTable>,source as 'sales'|'itineraries'|'operations'|'projects'));}
 }));
 let result=uniqueWork(items);
 if(scope==='team')result=result.filter(item=>teamDepartments?.includes(item.department)&&isTaskWork(item));
 if(scope==='personal'){
  // Use a unique saved directory mapping, never a session display name or role.
  let names:string[]=[];
  if(sources.some(s=>s.id==='marketing'&&s.state==='ready'))try{const directory=await callStudio({action:'v4.teamDirectory',currentUserEmail:email}) as unknown as {people:TeamIdentity[]};const mine=directory.people.filter(p=>p.email.trim().toLowerCase()===email.trim().toLowerCase());if(mine.length===1&&mine[0].name.trim()&&directory.people.filter(p=>p.name.trim().toLowerCase()===mine[0].name.trim().toLowerCase()).length===1)names=[mine[0].name];}catch{/* Email-based ownership remains available. */}
  result=personalWork(result,email,names);
  if(tasksOnly)result=result.filter(isTaskWork);
 }
 // Counts describe the returned scope, not another person's hidden work.
 return {items:result,sources:sources.sort((a,b)=>a.label.localeCompare(b.label)).map(s=>({...s,count:result.filter(item=>s.id==='native-tasks'?item.kind==='work.task':s.id==='marketing'?item.source.system==='Marketing':s.id.startsWith('company:')?item.source.table===s.id.slice(8)&&item.source.system==='Company':s.id==='sales'?item.kind==='sales-master.booking':s.id==='itineraries'?item.kind==='sales-master.itinerary':['sales-master.tour','sales-master.followup'].includes(item.kind)).length})),scope,...(teamDepartments?{teamDepartments}:{}),observedAt:new Date().toISOString()};
}
