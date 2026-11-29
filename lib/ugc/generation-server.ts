import 'server-only';
import {env} from 'cloudflare:workers';
import {pageAccess} from '@/lib/access';
import {decryptValue,encryptValue} from '@/lib/secure-value';
import {callStudio} from '@/lib/studio/server';
import {contentProjectId} from '@/lib/studio/project-scope';
import {isoDate,value,type Dataset,type Table} from '@/lib/studio/model';
import {integrationIndex} from './integration-server';
import {callUGC,type UGCRow} from './server';
import {writeRelationship} from './relationship-server';
import {buildGenerationPlan,generationSource,generationTaskRole,type GenerationPlan,type GenerationStep} from './generation-plan';
import {runGenerationStep,type GenerationJob} from './generation-run';
type Detail={collaboration:UGCRow;creator:UGCRow;deliverables:UGCRow[]};
type Context={data:Dataset;detail:Detail;index:Awaited<ReturnType<typeof integrationIndex>>;owners:string[]};
const schema='CREATE TABLE IF NOT EXISTS ugc_generation_jobs (collaboration_id TEXT PRIMARY KEY,request_id TEXT NOT NULL UNIQUE,encrypted_job TEXT NOT NULL,lease_id TEXT,lease_until INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL)';
async function database(){if(!env.DB)throw Error('Generation recovery storage is unavailable.');await env.DB.prepare(schema).run();return env.DB;}
async function context(email:string,id:string):Promise<Context>{
 if(!/^[A-Za-z0-9_-]{1,100}$/.test(id))throw Error('Select a collaboration.');
 const access=await Promise.all(['marketing.ugc','marketing.content_studio','marketing.tasks'].map(k=>pageAccess(email,k as Parameters<typeof pageAccess>[1])));
 if(access.some(p=>!p.view||!p.edit))throw Error('UGC, content and task edit access are required.');
 const [index,detail,data,team]=await Promise.all([integrationIndex(email),callUGC<Detail>({action:'getCollaboration',collaborationId:id},email),callStudio({action:'v4.studio',sheets:['Planner','Tracker','Project']},1) as unknown as Promise<Dataset>,callStudio({action:'v3.readRecords',sheet:'Team Directory',limit:500,includeSchema:false},1) as Promise<{headers:string[];rows:Array<{values:string[]}>}>]);
 if(!index.capabilities.creatorLinks||!index.capabilities.deliverableLinks)throw Error(index.relationshipIssue||'The existing creator and reciprocal-link backends must be ready before generation.');
 const projectId=String(detail.collaboration['Project ID']||'');if(!index.projects.some(p=>p.id===projectId))throw Error('Associate this collaboration with a project permitted for your account.');
 if(!index.creators.some(c=>c.id===String(detail.collaboration['Creator ID'])))throw Error('The collaboration creator is unavailable.');
 const ni=team.headers.indexOf('Display Name'),ei=team.headers.findIndex(h=>/^(email|email address)$/i.test(h));
 const native=data.tables.Tracker?.schema.fields.find(f=>f.name==='Assigned To')?.options;
 const names=team.rows.filter(r=>ni>=0&&ei>=0&&r.values[ei]).map(r=>r.values[ni]);
 const owners=names.filter(n=>n&&names.filter(other=>other===n).length===1&&(!native?.length||native.includes(n))).sort();
 return {index,detail,data,owners};
}
async function readJob(id:string){const db=await database(),row=await db.prepare('SELECT encrypted_job FROM ugc_generation_jobs WHERE collaboration_id=?').bind(id).first<{encrypted_job:string}>();return row?JSON.parse(await decryptValue(row.encrypted_job)) as GenerationJob:null;}
function requireActor(job:GenerationJob,email:string){if(job.actor.toLowerCase()!==email.toLowerCase())throw Error('Resume this generation with the staff account that started it: '+job.actor);}
async function planHash(plan:GenerationPlan){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(plan))))].map(b=>b.toString(16).padStart(2,'0')).join('');}
export async function generationStatus(email:string,id:string){const c=await context(email,id),job=await readJob(id);return {owners:c.owners,job:job?{...job,canResume:job.actor.toLowerCase()===email.toLowerCase()}:null};}
export async function previewGeneration(email:string,id:string,owner:string){
 const c=await context(email,id);if(!c.owners.includes(owner))throw Error('Select an existing team member as task owner.');
 const previous=await readJob(id);if(previous)return {job:previous,canResume:previous.actor.toLowerCase()===email.toLowerCase()};
 const plan=buildGenerationPlan(c.data,c.detail.collaboration,c.detail.deliverables,owner);
 const token=await encryptValue(JSON.stringify({actor:email,collaborationId:id,owner,planHash:await planHash(plan),expires:Date.now()+15*60000}));return {plan,token};
}
export async function startGeneration(email:string,id:string,token:string){
 if(token.length>200000)throw Error('Preview is too large.');
 const preview=JSON.parse(await decryptValue(token)) as {actor:string;collaborationId:string;owner:string;planHash:string;expires:number};
 if(preview.actor!==email||!Number.isFinite(preview.expires)||preview.expires<Date.now()||preview.collaborationId!==id)throw Error('Preview expired. Review a fresh preview.');
 const c=await context(email,id);if(!c.owners.includes(preview.owner))throw Error('Task owner is no longer available.');
 const current=buildGenerationPlan(c.data,c.detail.collaboration,c.detail.deliverables,preview.owner);
 if(await planHash(current)!==preview.planHash)throw Error('The source changed after preview. Review the refreshed plan before generating.');
 const db=await database(),job:GenerationJob={requestId:crypto.randomUUID(),actor:email,plan:current,message:'Ready to generate the reviewed plan.',complete:!current.steps.length};
 await db.prepare('INSERT OR IGNORE INTO ugc_generation_jobs (collaboration_id,request_id,encrypted_job,updated_at) VALUES (?,?,?,?)').bind(id,job.requestId,await encryptValue(JSON.stringify(job)),new Date().toISOString()).run();
 const saved=await readJob(id);if(!saved)throw Error('Generation request not confirmed. Reload before continuing.');requireActor(saved,email);return saved;
}
function matches(table:Table,row:Table['rows'][number],changes:Record<string,string>){return Object.entries(changes).every(([k,v])=>{const raw=value(table,row,k);return /Date|Deadline/.test(k)?(row.rawDates?.[k]?.slice(0,10)||isoDate(raw)||raw)===v:raw===v;});}
export async function advanceGeneration(email:string,id:string,requestId:string){
 const c=await context(email,id),db=await database(),initial=await readJob(id);if(!initial||initial.requestId!==requestId)throw Error('Use the saved generation request.');let before:GenerationJob=initial;requireActor(before,email);
 if(before.complete)return before;
 if(generationSource(c.detail.collaboration,c.detail.deliverables)!==before.plan.source)throw Error('The confirmed deliverables changed. Review the saved generation before continuing.');
 if(!c.owners.includes(before.plan.owner))throw Error('The selected task owner is no longer available.');
 const lease=crypto.randomUUID(),now=Date.now();
 const lock=await db.prepare('UPDATE ugc_generation_jobs SET lease_id=?,lease_until=? WHERE collaboration_id=? AND lease_until<? RETURNING request_id').bind(lease,now+360000,id,now).first();
 if(!lock)throw Error('This generation is already running. Wait for its current step before resuming.');
 const save=async(job:GenerationJob)=>{const r=await db.prepare('UPDATE ugc_generation_jobs SET encrypted_job=?,updated_at=? WHERE collaboration_id=? AND lease_id=?').bind(await encryptValue(JSON.stringify(job)),new Date().toISOString(),id,lease).run();if(r.meta.changes!==1)throw Error('Generation ownership changed; reload before continuing.');};
 const freshData=async()=>await callStudio({action:'v4.studio',sheets:['Planner','Tracker','Project']},1) as unknown as Dataset;
 const find=async(step:GenerationStep)=>{
  const data=await freshData(),table=data.tables[step.kind==='content'?'Planner':'Tracker'];if(!table)throw Error('Generation source is unavailable.');
  const rows=table.rows.filter(r=>value(table,r,step.kind==='content'?'Note':'Remarks').includes(step.marker));
  if(rows.length>1)throw Error('Multiple rows claim the generation marker. Review the source.');if(!rows.length){
   if(step.kind==='content'){
    if(c.detail.deliverables.find(d=>d['Deliverable ID']===step.deliverableId)?.['Content ID']||table.rows.some(r=>value(table,r,'UGC Deliverable ID')===step.deliverableId))throw Error('This deliverable was linked outside generation. Review the existing content before continuing.');
   }else if(step.state==='planned'){
    const parent=step.contentId||before.plan.steps.find(s=>s.deliverableId===step.deliverableId&&s.kind==='content')?.resultId||'',role=step.key.split(':').at(-1);
    const existing=table.rows.filter(r=>value(table,r,'Content Reference / Planner Row')===parent&&value(table,r,'Related Record Type')==='Content'&&generationTaskRole(table,r)===role);
    if(existing.length>1)throw Error('Duplicate follow-up tasks need review.');if(existing.length){if(table.rows.filter(r=>r.id===existing[0].id).length!==1)throw Error('Task ID is duplicated.');step.reused=true;return existing[0].id;}
   }
   return null;
  }
  const row=rows[0];if(!row.id||table.rows.filter(r=>r.id===row.id).length!==1)throw Error('Generated record ID is not confirmed.');
  const changes={...step.changes};if(step.kind==='task'){const parent=step.contentId||before.plan.steps.find(s=>s.deliverableId===step.deliverableId&&s.kind==='content')?.resultId||'';changes['Content Reference / Planner Row']=parent;}
  if(!matches(table,row,changes))throw Error('The generated record changed. Review it before resuming.');return row.id;
 };
 try{
  const locked=await readJob(id);if(!locked||locked.requestId!==requestId)throw Error('Generation changed; reload the saved request.');requireActor(locked,email);before=locked;if(before.complete)return before;
  return await runGenerationStep(before,{save,find,create:async(step,contentId,rid)=>{
   const changes={...step.changes};if(step.kind==='task'){
    const data=await freshData(),p=data.tables.Planner,row=p?.rows.find(r=>r.id===contentId),d=c.detail.deliverables.find(d=>d['Deliverable ID']===step.deliverableId);if(!p||!row||d?.['Content ID']!==contentId||contentProjectId(data,row)!==String(c.detail.collaboration['Project ID'])||value(p,row,'UGC Deliverable ID')!==step.deliverableId)throw Error('The linked content changed; review it before creating tasks.');
    changes['Content Reference / Planner Row']=contentId;
   }
   const r=await callStudio({action:'v4.writeRecord',sheet:step.kind==='content'?'Planner':'Tracker',changes,requestId:rid,actorEmail:email},1) as {id?:string};if(!r.id)throw Error('Create acknowledgement is missing. Resume the same request.');return r.id;
  },link:async(step,contentId,rid)=>{
   const index=await integrationIndex(email),d=index.deliverables.find(d=>d.id===step.deliverableId);if(!d)throw Error('Deliverable unavailable.');
   await writeRelationship(email,index,{requestId:rid.replace(/:/g,'_'),intent:'link',contentId,deliverableId:step.deliverableId,expectedCreatorIds:String(c.detail.collaboration['Creator ID']),expectedContentDeliverable:'',expectedDeliverableContent:''});
  }});
 }catch(e){before.message=e instanceof Error?e.message:'Generation needs review. Resume the same request.';await save(before);throw e;}
 finally{await db.prepare('UPDATE ugc_generation_jobs SET lease_id=NULL,lease_until=0 WHERE collaboration_id=? AND lease_id=?').bind(id,lease).run();}
}
