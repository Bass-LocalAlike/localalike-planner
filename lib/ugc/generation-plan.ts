import {isoDate,value,type Dataset,type Table} from '../studio/model';
import {creatorIds} from './integration';
import {contentProjectId} from '../studio/project-scope';
import type {UGCRow} from './server';

export type GenerationStep={key:string;kind:'content'|'relationship'|'task';deliverableId:string;contentId:string;changes:Record<string,string>;marker:string;state:'planned'|'running'|'done';resultId?:string;reused?:boolean};
export type GenerationPlan={collaborationId:string;source:string;owner:string;steps:GenerationStep[];existing:string[];warnings:string[]};
export const generationMarker=(id:string,kind:string)=>`[UGC-GENERATION:v1:${id}:${kind}]`;
export function generationSource(collaboration:UGCRow,deliverables:UGCRow[]){
 const fields=['Deliverable ID','Collaboration ID','Creator ID','Quantity','Platform','Content Type','Content Brief','Due Date','Status','Verification Status'];
 return JSON.stringify({collaboration:Object.fromEntries(['Collaboration ID','Creator ID','Project ID','Experience / Tour','Confirmed Date','Approval Status','Collaboration Status'].map(k=>[k,String(collaboration[k]??'')])),deliverables:deliverables.map(d=>Object.fromEntries(fields.map(k=>[k,String(d[k]??'')]))).sort((a,b)=>a['Deliverable ID'].localeCompare(b['Deliverable ID']))});
}
const norm=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
export function generationTaskRole(table:Table,row:Table['rows'][number]){
 const marker=value(table,row,'Remarks').match(/^\[UGC-GENERATION:v1:[A-Za-z0-9_-]+:(collection|verification)\]/);if(marker)return marker[1];
 const stage=norm(value(table,row,'Workflow Stage')),title=norm(value(table,row,'Task Description'));
 if(['collectperformancereport','performancecollection'].includes(stage)||title==='collectcreatorperformancereport')return 'collection';
 if(['verifyperformanceandusagerights','performanceverification','rightsreview'].includes(stage)||title==='verifycreatorperformanceandusagerights')return 'verification';
 return '';
}
function field(table:Table,name:string){const matches=table.schema.fields.filter(f=>f.name===name);if(matches.length!==1||!matches[0].editable||matches[0].formulaControlled||matches[0].id)throw Error(`Generation requires an editable ${table.sheet} ${name} field.`);return matches[0];}
function choice(table:Table,name:string,desired:string,alternatives:string[]=[]){const f=field(table,name);if(!f.options?.length)return desired;return [desired,...alternatives].map(s=>f.options!.find(o=>norm(o)===norm(s))).find(Boolean)||'';}
function unique(table:Table,id:string){const rows=table.rows.filter(r=>r.id===id);if(rows.length!==1)throw Error(`Record ${id} is missing or duplicated.`);return rows[0];}
export function buildGenerationPlan(data:Dataset,collaboration:UGCRow,deliverables:UGCRow[],owner:string):GenerationPlan{
 const id=String(collaboration['Collaboration ID']||''),creator=String(collaboration['Creator ID']||''),projectId=String(collaboration['Project ID']||'');
 if(!id||!creator||!collaboration['Confirmed Date']||collaboration['Approval Status']!=='Approved')throw Error('Confirm an approved collaboration before generating content and tasks.');
 if(/^(cancelled|canceled|rejected)$/i.test(String(collaboration['Collaboration Status']||'')))throw Error('Cancelled or rejected collaborations cannot generate work.');
 if(!projectId)throw Error('Associate this collaboration with a permitted project first.');
 const p=data.tables.Planner,t=data.tables.Tracker,projects=data.tables.Project;if(!p||!t||!projects)throw Error('Content, task and project data are required.');
 for(const table of [p,t,projects]){const ids=table.rows.map(r=>r.id).filter(Boolean);if(new Set(ids).size!==ids.length)throw Error(`${table.sheet} has duplicate permanent IDs. Review the source before generation.`);}
 const project=unique(projects,projectId),projectName=value(projects,project,'Project Name');
 if(projects.rows.filter(r=>value(projects,r,'Project Name')===projectName).length!==1)throw Error('Project names are ambiguous. Resolve the project association before generation.');
 for(const name of ['Note','Topic / Campaign','Creator IDs','Project'])field(p,name);
 for(const name of ['Remarks','Task Description','Related Record Type','Content Reference / Planner Row','Assigned To'])field(t,name);
 if(!owner||choice(t,'Assigned To',owner)!==owner)throw Error('Select an existing task owner.');
 if(!deliverables.length||deliverables.length>20)throw Error('Generate between one and twenty confirmed deliverables at a time.');
 if(new Set(deliverables.map(d=>d['Deliverable ID'])).size!==deliverables.length)throw Error('Duplicate deliverable IDs need review.');
 const plan:GenerationPlan={collaborationId:id,source:generationSource(collaboration,deliverables),owner,steps:[],existing:[],warnings:[]};
 for(const d of [...deliverables].sort((a,b)=>String(a['Deliverable ID']).localeCompare(String(b['Deliverable ID'])))){
  const did=String(d['Deliverable ID']||'');if(!/^[A-Za-z0-9_-]+$/.test(did)||String(d['Collaboration ID'])!==id||String(d['Creator ID'])!==creator)throw Error('Deliverable identity does not match this collaboration.');
  if(Number(d.Quantity||1)!==1)throw Error(`${did}: review the historical quantity split before generation.`);
  if(/^(cancelled|canceled|rejected)$/i.test(String(d.Status||''))||d['Verification Status']==='Rejected'){plan.warnings.push(`${did}: cancelled or rejected deliverable skipped.`);continue;}
  const claims=p.rows.filter(r=>value(p,r,'UGC Deliverable ID')===did),saved=String(d['Content ID']||'');
  if(claims.length>1)throw Error(`${did}: multiple content records claim this deliverable.`);
  let contentId=saved||claims[0]?.id||'';
  if(contentId){const row=unique(p,contentId);if(saved!==contentId||claims[0]?.id!==contentId||value(p,row,'UGC Deliverable ID')!==did||!creatorIds(value(p,row,'Creator IDs')).includes(creator))throw Error(`${did}: reconcile the existing relationship before generation.`);if(contentProjectId(data,row)!==projectId)throw Error(`${did}: existing content belongs to a different project.`);plan.existing.push(contentId);}
  else{
   const marker=generationMarker(did,'content');if(p.rows.some(r=>value(p,r,'Note').includes(marker)))throw Error(`${did}: an earlier generation needs recovery.`);
   const title=`${String(collaboration['Experience / Tour'])} · ${String(d['Content Type']||'Creator content')}`;
   const changes:Record<string,string>={Note:marker+'\n'+String(d['Content Brief']||''),'Topic / Campaign':title,'Creator IDs':creator,Project:projectName};
   if(choice(p,'Project',projectName)!==projectName)throw Error('The associated project is unavailable in the content project dropdown.');
   for(const [name,desired,aliases] of [['Platform',String(d.Platform||''),({Instagram:['IG'],Facebook:['FB'],YouTube:['YT']} as Record<string,string[]>)[String(d.Platform)]||[]],['Content Type',String(d['Content Type']||''),String(d['Content Type']).includes('Reel')?['Reel','Short Video','Video']:[]]] as Array<[string,string,string[]]>){
    const mapped=choice(p,name,desired,aliases);if(mapped)changes[name]=mapped;else plan.warnings.push(`${did}: ${name} is not mapped and will be left blank. Source: ${desired}.`);
   }
   const date=isoDate(String(d['Due Date']||'').slice(0,10));if(date)changes['Publish Date']=date;
   plan.steps.push({key:did+':content',kind:'content',deliverableId:did,contentId:'',changes,marker,state:'planned'});
   plan.steps.push({key:did+':relationship',kind:'relationship',deliverableId:did,contentId:'',changes:{},marker:'',state:'planned'});
  }
  if(d['Verification Status']==='Verified'){plan.warnings.push(`${did}: verified reporting follow-ups will not be recreated.`);continue;}
  for(const [role,stage,title] of [['collection','Collect performance report','Collect creator performance report'],['verification','Verify performance and usage rights','Verify creator performance and usage rights']]){
   const marker=generationMarker(did,role),matches=t.rows.filter(r=>value(t,r,'Remarks').includes(marker));
   const equivalent=contentId?t.rows.filter(r=>value(t,r,'Content Reference / Planner Row')===contentId&&value(t,r,'Related Record Type')==='Content'&&generationTaskRole(t,r)===role):[];
   const candidates=[...new Map([...matches,...equivalent].map(r=>[r.id,r])).values()];
   if(candidates.length>1)throw Error(`${did}: duplicate follow-up tasks need review.`);
   const existing=candidates[0];if(existing){if(!contentId||value(t,existing,'Content Reference / Planner Row')!==contentId||value(t,existing,'Related Record Type')!=='Content')throw Error(`${did}: generated task has a conflicting parent.`);plan.existing.push(existing.id);continue;}
   const changes:Record<string,string>={Remarks:marker,'Task Description':title,'Related Record Type':'Content','Assigned To':owner};
   const mapped=choice(t,'Workflow Stage',stage,role==='collection'?['Performance collection','Follow-up']:['Performance verification','Rights review','Follow-up']);if(mapped)changes['Workflow Stage']=mapped;else plan.warnings.push(`${did}: follow-up task stage will be blank; its task description and generation marker identify the work.`);
   const status=choice(t,'Status','Not Started',['To Do','Pending','Open']);if(status)changes.Status=status;
   const date=isoDate(String(d['Due Date']||'').slice(0,10));if(date)changes.Deadline=date;
   plan.steps.push({key:did+':'+role,kind:'task',deliverableId:did,contentId,changes,marker,state:'planned'});
  }
 }
 return plan;
}
