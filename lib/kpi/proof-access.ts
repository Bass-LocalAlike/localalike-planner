import 'server-only';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {directProjects,getProjectScope} from '@/lib/access';
import {marketingDatabase} from '@/lib/marketing/database';
import {callStudio} from '@/lib/studio/server';
import type {KpiPermissions} from './model';
export async function kpiProofAccess(id:string,write=false){
 const user=await getChatGPTUser();if(!user)throw Error('Sign in required.');
 if(!id||id.length>200)throw Error('Invalid KPI record.');
 const [row]=await marketingDatabase().unsafe("SELECT r.cell_values,d.definition FROM marketing_runtime.records r JOIN marketing_runtime.table_definitions d USING(dataset_id,table_name) WHERE r.dataset_id='live' AND r.table_name='KPI Records' AND r.record_id=$1",[id]);
 if(!row)throw Error('KPI record unavailable.');const headers=row.definition.headers as string[],projectId=String(row.cell_values[headers.indexOf('Project ID')]||'');if(!projectId)throw Error('KPI project unavailable.');
 if((await directProjects?.(user.email))?.includes(projectId))throw Error("Restricted project.");
 const scope=await getProjectScope(user.email);if(scope!==null&&!scope.includes(projectId))throw Error('KPI project access denied.');
 const {permissions}=await callStudio({action:'kpi.permissions',actorEmail:user.email,projectId},1) as {permissions:KpiPermissions};
 if(!permissions?.view||write&&!permissions.report)throw Error('KPI reporting access required.');return {scope:projectId,actor:user.email,recordId:id};
}
