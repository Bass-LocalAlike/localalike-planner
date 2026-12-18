import 'server-only';
import {pageAccess} from '@/lib/access';
import {companyRecords} from '@/lib/company/store';
import {GET as studio} from '@/app/api/studio/route';
import {GET as sales} from '@/app/api/sales-master/route';
import {entries,type Dataset} from '@/lib/studio/model';
import {taskList} from '@/lib/assignments/task-store';
import {requestContext} from '@/lib/assignments/request-context';
import type {MasterTable} from '@/lib/sales-master/model';
export type ProjectLinkOption={ref:string;title:string;kind:string;status:string;href:string;parentProjectId?:string};
export async function projectLinkOptions(request:Request,email:string){const options:ProjectLinkOption[]=[],warnings:string[]=[];
 const results=await Promise.allSettled([
  (async()=>{if(!(await pageAccess(email,'workspace.tasks')).view)return;for(const task of await taskList(email,await requestContext(email)))options.push({ref:'work:task:'+task.id,title:task.title,kind:'Department task',status:task.status,href:'/my-tasks?task='+encodeURIComponent(task.id),parentProjectId:task.origin.source?.system==='Marketing'&&task.origin.source.kind==='Project'?task.origin.source.id:undefined});})(),
  (async()=>{const response=await studio(new Request(new URL('/api/studio',request.url),{headers:request.headers}));if(!response.ok)return;const data=await response.json() as Dataset;for(const entry of entries(data))options.push({ref:'marketing:'+entry.source+':'+entry.record.id,title:entry.title,kind:entry.source==='Planner'?'Content':entry.source==='Tracker'?'Artwork / task':entry.category,status:entry.status,href:'/studio?item='+encodeURIComponent(entry.source+':'+entry.record.id)});})(),
  ...(['partners','documents','reports','ads','campaign'] as const).map(async module=>{const key={partners:'operations.partners',documents:'resources.documents',reports:'marketing.reports',ads:'marketing.advertisement',campaign:'marketing.campaign'}[module] as Parameters<typeof pageAccess>[1];if(!(await pageAccess(email,key)).view)return;for(const record of await companyRecords(module,email))options.push({ref:'company:'+module+':'+record.id,title:record.title,kind:module==='partners'?record.fields.kind||'Partner / community':module,status:record.status,href:({partners:'/suppliers-communities',documents:'/shared-documents',reports:'/reports',ads:'/advertisement',campaign:'/campaign'})[module]});}),
  (async()=>{if(!(await pageAccess(email,'sales.pipeline')).view)return;const response=await sales(new Request(new URL('/api/sales-master?module=pipeline',request.url),{headers:request.headers}));if(!response.ok)throw Error();const {tables}=await response.json() as {tables:Record<string,MasterTable>};for(const row of tables.CUSTOMERS?.rows||[])if(row.id)options.push({ref:'sales:CUSTOMERS:'+row.id,title:row.values['Customer Name']||row.values['Company Name']||'Customer',kind:'Client / funder',status:row.values.Status||'',href:'/pipeline'});})()
 ]);for(const result of results)if(result.status==='rejected')warnings.push('A linked-record source is temporarily unavailable. Existing references are retained.');
 const counts=new Map<string,number>();for(const option of options)counts.set(option.ref,(counts.get(option.ref)||0)+1);return {options:options.filter(o=>counts.get(o.ref)===1),warnings};
}
