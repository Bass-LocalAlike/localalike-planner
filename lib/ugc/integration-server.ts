import {verifyRelationshipBackend} from './relationship-server';
import {pageAccess} from '@/lib/access';
import {callStudio} from '@/lib/studio/server';
import {entries,projectCategory,value,type Dataset} from '@/lib/studio/model';
import {callUGC,type UGCPage,type UGCRow,type UGCCapabilities} from './server';
import {buildIntegration,type IntegrationIndex} from './integration';
async function pages(action:string,email:string){const out:UGCRow[]=[];let offset=0;for(let n=0;n<50;n++){const p=await callUGC<UGCPage>({action,offset,limit:200},email);out.push(...p.records);if(p.nextOffset==null)return out;if(p.nextOffset<=offset)throw Error('The UGC page cursor did not advance.');offset=p.nextOffset;}throw Error('The UGC index exceeds the supported page limit. No partial index is used for linking.');}
export async function integrationIndex(email:string):Promise<IntegrationIndex>{
 const [ugc,content,projects,exhibitions,tours,tasks]=await Promise.all(['marketing.ugc','marketing.content_studio','marketing.projects','marketing.exhibitions','marketing.join_tour','marketing.tasks'].map(key=>pageAccess(email,key as Parameters<typeof pageAccess>[1])));
 if(!ugc.view)throw Error('UGC access is required.');
 const cap=await callUGC<UGCCapabilities>({action:'getCapabilities'},email);
 if(!cap.permissions.staff)throw Error('UGC staff access is required.');
 const sources=[...(content.view?['Planner']:[]),...(projects.view||exhibitions.view||tours.view?['Project']:[])];
 const [creators,collaborations,data]=await Promise.all([pages('getCreators',email),pages('getCollaborations',email),sources.length?callStudio({action:'v4.studio',sheets:sources}) as unknown as Promise<Dataset>:Promise.resolve({tables:{},completedStatuses:[],syncedAt:''} as Dataset)]);
 if(data.tables.Project){const t=data.tables.Project;t.rows=t.rows.filter(row=>{const kind=projectCategory(value(t,row,'Project Type'));return kind==='Projects'?projects.view:kind==='Exhibitions'?exhibitions.view:kind==='Join-Tour'?tours.view:false;});}
 const deliverables:UGCRow[]=[];
 for(let offset=0;offset<collaborations.length;offset+=8){const group=collaborations.slice(offset,offset+8);const results=await Promise.all(group.map(c=>callUGC<{deliverables:UGCRow[]}>({action:'getCollaboration',collaborationId:c['Collaboration ID']},email)));for(const result of results)deliverables.push(...result.deliverables);}
 const index=buildIntegration(data,creators,collaborations,deliverables);
 const creatorField=data.tables.Planner?.schema.fields.find(f=>f.name==='Creator IDs');index.capabilities.creatorLinks=ugc.edit&&content.edit&&cap.permissions.marketing&&!!creatorField?.editable&&!creatorField.formulaControlled;
 // Cross-sheet writes stay gated until their manually installed handlers are verified.
 index.capabilities.projectLinks=ugc.edit&&cap.permissions.marketing&&cap.writeActions.includes('setCollaborationProject');
 index.capabilities.deliverableLinks=await verifyRelationshipBackend(email,index);
 index.capabilities.generation=index.capabilities.creatorLinks&&index.capabilities.deliverableLinks&&tasks.view&&tasks.edit;
 return index;
}
