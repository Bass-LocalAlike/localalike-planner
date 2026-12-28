import 'server-only';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess,getProjectScope,directProjects} from '@/lib/access';
import {isReadAction} from '@/lib/marketing/store.mjs';
import type {SourceProjectPolicy} from './visibility-policy';
export async function sourceVisibility(body:Record<string,unknown>,viewerEmail?:string):Promise<SourceProjectPolicy|null>{const read=isReadAction(String(body.action));let actor=viewerEmail||String(body.actorEmail||body.currentUserEmail||'');if(!actor)try{actor=(await getChatGPTUser())?.email||'';}catch{}const permission=actor?await pageAccess(actor,'workspace.projects'):{view:false,edit:false};let restricted=actor?await directProjects(actor):[];
 // KPI reads for a project grant with KPIs: View may see that project's KPI rows; every other read stays restricted.
 if(read&&String(body.action).startsWith('kpi.')&&restricted.length){const {projectGrant}=await import('./function-access-store');const open:string[]=[];for(const id of restricted){const g=await projectGrant(actor,id);if(g&&!g.expired&&g.levels.kpis!=='hide')open.push(id);}if(open.length){restricted=restricted.filter(id=>!open.includes(id));const scope=await getProjectScope(actor);return {restricted,scope:scope===null?null:[...new Set([...scope,...open])],blocked:new Set(),names:new Set(),positions:new Set()};}}
 if(!restricted.length&&(read?permission.view:permission.edit))return null;
 return {restricted,scope:actor?await getProjectScope(actor):[],blocked:new Set(),names:new Set(),positions:new Set()};}
export function visibleSourceResult<T>(result:T,body:Record<string,unknown>,policy:Awaited<ReturnType<typeof sourceVisibility>>):T{if(!policy||!policy.blocked.size)return result;const value=structuredClone(result) as Record<string,any>;
 const scrub=(schema:any)=>{for(const field of schema?.fields||[])if(['Project','Preference ID','Campaign / Project ID'].includes(field.name)&&Array.isArray(field.options))field.options=field.options.filter((option:string)=>!policy.names.has(option)&&!policy.blocked.has(option));};
 if(value.tables){for(const [name,table]of Object.entries(value.tables) as Array<[string,any]>){if(name==='Project')table.rows=table.rows.filter((row:any)=>!policy.blocked.has(row.id));scrub(table.schema);}}
 for(const key of ['events','items','projects'])if(Array.isArray(value[key]))value[key]=value[key].filter((row:any)=>!policy.blocked.has(row.id||row.recordId||row['Project ID']));
 // The source already leaves hidden projects out before it cuts a page, so its total and hasMore describe only what this person may see and are kept:
 // replacing the total with this page's length told the caller a longer list had ended. If a hidden row still reaches this point it is dropped here,
 // and the total then falls back to the rows served, so it never counts a project the person cannot see. Callers that need every row
 // read on while hasMore is set, in fixed steps (see projectRows in /api/marketing-operations).
 if(body.sheet==='Project'&&Array.isArray(value.rows)){const served=value.rows.length;value.rows=value.rows.filter((row:any)=>!policy.blocked.has(row.id)&&!policy.positions.has(row.row));if(value.rows.length!==served&&typeof value.total==='number')value.total=value.rows.length;}
 for(const key of ['kpis','records','projects','budgetAllocations'])if(Array.isArray(value[key])&&String(body.action).startsWith('kpi.'))value[key]=value[key].filter((row:any)=>!policy.blocked.has(row.projectId||row.id));scrub(value.schema);if(value.fields)scrub(value);if(value.dropdowns?.Project)value.dropdowns.Project=value.dropdowns.Project.filter((option:string)=>!policy.names.has(option));return value as T;
}
