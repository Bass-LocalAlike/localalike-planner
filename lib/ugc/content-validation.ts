import {pageAccess} from '@/lib/access';
import {callUGC,type UGCCapabilities} from './server';
import {creatorIds,formatCreatorIds} from './integration';
import {value,type Dataset} from '../studio/model';
export async function validateContentCreators(email:string,data:Dataset,id:string|undefined,changes:Record<string,unknown>){
 const table=data.tables.Planner,current=id?table?.rows.find(r=>r.id===id):undefined;
 if('UGC Deliverable ID' in changes&&String(changes['UGC Deliverable ID']||'')!==String(current&&table?value(table,current,'UGC Deliverable ID'):''))throw Error('Deliverable links require the verified reciprocal-link workflow. This write is not enabled yet.');
 if(!('Creator IDs' in changes))return;
 if(!(await pageAccess(email,'marketing.ugc')).edit)throw Error('UGC edit access is required to change creator relationships.');const capabilities=await callUGC<UGCCapabilities>({action:'getCapabilities'},email);if(!capabilities.permissions.marketing)throw Error('UGC Marketing permission is required to change creator relationships.');
 const ids=creatorIds(changes['Creator IDs']);
 if(ids.length>50)throw Error('Select at most 50 creators per content record.');
 await Promise.all(ids.map(creatorId=>callUGC({action:'getCreator',creatorId},email)));
 const deliverable=current&&table?value(table,current,'UGC Deliverable ID'):'';
 if(deliverable){const original=creatorIds(value(table!,current!,'Creator IDs'));if(original.some(id=>!ids.includes(id)))throw Error('Unlink the deliverable before removing its creator.');}
 changes['Creator IDs']=formatCreatorIds(ids);
}
