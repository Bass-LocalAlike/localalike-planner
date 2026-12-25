import 'server-only';
import {pageAccess} from '@/lib/access';
import {companyRecords} from '@/lib/company/store';
import {GET as studio} from '@/app/api/studio/route';
import {salesCustomers} from '@/lib/website/sales-work';
import {entries,type Dataset} from '@/lib/studio/model';
import {taskList} from '@/lib/assignments/task-store';
import {requestContext} from '@/lib/assignments/request-context';
export type ProjectLinkOption={ref:string;title:string;kind:string;status:string;href:string;parentProjectId?:string};
export async function projectLinkOptions(request:Request,email:string){const options:ProjectLinkOption[]=[],warnings:string[]=[];
 const results=await Promise.allSettled([
  (async()=>{if(!(await pageAccess(email,'workspace.tasks')).view)return;for(const task of await taskList(email,await requestContext(email)))options.push({ref:'work:task:'+task.id,title:task.title,kind:'Department task',status:task.status,href:'/my-tasks?task='+encodeURIComponent(task.id),parentProjectId:task.origin.source?.system==='Marketing'&&task.origin.source.kind==='Project'?task.origin.source.id:undefined});})(),
  (async()=>{const response=await studio(new Request(new URL('/api/studio',request.url),{headers:request.headers}));if(!response.ok)return;const data=await response.json() as Dataset;for(const entry of entries(data))options.push({ref:'marketing:'+entry.source+':'+entry.record.id,title:entry.title,kind:entry.source==='Planner'?'Content':entry.source==='Tracker'?'Artwork / task':entry.category,status:entry.status,href:'/studio?item='+encodeURIComponent(entry.source+':'+entry.record.id)});})(),
  ...(['partners','documents','reports','ads','campaign'] as const).map(async module=>{const key={partners:'operations.partners',documents:'resources.documents',reports:'marketing.reports',ads:'marketing.advertisement',campaign:'marketing.campaign'}[module] as Parameters<typeof pageAccess>[1];if(!(await pageAccess(email,key)).view)return;for(const record of await companyRecords(module,email))options.push({ref:'company:'+module+':'+record.id,title:record.title,kind:module==='partners'?record.fields.kind||'Partner / community':module,status:record.status,href:({partners:'/suppliers-communities',documents:'/shared-documents',reports:'/reports',ads:'/advertisement',campaign:'/campaign'})[module]});}),
  (async()=>{if(!(await pageAccess(email,'sales.pipeline')).view)return;// Website customers (D1); the old Sales store's customer list is retired.
  for(const c of await salesCustomers())options.push({ref:'sales:CUSTOMERS:'+c.profile,title:c.name,kind:'Client / funder',status:'',href:'/pipeline'});})()
 ]);for(const result of results)if(result.status==='rejected')warnings.push('A linked-record source is temporarily unavailable. Existing references are retained.');
 const counts=new Map<string,number>();for(const option of options)counts.set(option.ref,(counts.get(option.ref)||0)+1);return {options:options.filter(o=>counts.get(o.ref)===1),warnings};
}
