import type {GenerationPlan,GenerationStep} from './generation-plan';
export type GenerationJob={requestId:string;actor:string;plan:GenerationPlan;message:string;complete:boolean};
export interface GenerationPort{
 find(step:GenerationStep):Promise<string|null>;
 create(step:GenerationStep,contentId:string,requestId:string):Promise<string>;
 link(step:GenerationStep,contentId:string,requestId:string):Promise<void>;
 save(job:GenerationJob):Promise<void>;
}
/** One side effect at a time. An uncertain create is reconciled, never blindly repeated. */
export async function runGenerationStep(job:GenerationJob,port:GenerationPort){
 const step=job.plan.steps.find(s=>s.state!=='done');if(!step){job.complete=true;await port.save(job);return job;}
 const content=step.contentId||job.plan.steps.find(s=>s.deliverableId===step.deliverableId&&s.kind==='content')?.resultId||'';
 const suffix=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(step.key)))].map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,32),requestId=job.requestId+'-'+suffix;
 if(step.kind!=='content'&&!content)throw Error('The content create must be recovered before continuing.');
 const wasRunning=step.state==='running';
 if(step.kind==='relationship'){
  step.state='running';job.message='Linking '+step.deliverableId;await port.save(job);
  await port.link(step,content,requestId);
  step.resultId=content;
 }else{
  const found=await port.find(step);
  if(found)step.resultId=found;
  else{
   if(wasRunning)throw Error('The earlier create is not confirmed. Check the original record before retrying; no duplicate was created.');
   step.state='running';job.message='Creating '+step.key;await port.save(job);
   step.resultId=await port.create(step,content,requestId);
   const verified=await port.find(step);if(!verified||verified!==step.resultId)throw Error('Created record readback is not confirmed. Resume this same generation request.');
  }
 }
 step.state='done';job.complete=job.plan.steps.every(s=>s.state==='done');job.message=job.complete?'Content and tasks are generated.':`${job.plan.steps.filter(s=>s.state==='done').length} of ${job.plan.steps.length} steps confirmed.`;
 await port.save(job);return job;
}
