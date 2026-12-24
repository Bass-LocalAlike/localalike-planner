import {getChatGPTUser} from '@/app/chatgpt-auth';
import {CreativeError,studioAssetAccess} from '@/lib/studio/creative-access';
import {destinationOverview,saveDestinations} from '@/lib/studio/destination-store';
import {currentVersion} from '@/lib/studio/creative-model';
import {evaluateContentPlans,evaluateDestination,loadPlanContext,planEvents,planRows} from '@/lib/studio/publishing/plan-service';
import type {Destination} from '@/lib/studio/destinations';

const headers={'Cache-Control':'private, no-store'};
const failure=(error:unknown)=>Response.json({error:error instanceof CreativeError?error.message:'The publishing schedule is unavailable.'},{status:error instanceof CreativeError?error.status:502,headers});
const asset=(content:string,key:string)=>'/api/studio/assets/file?content='+encodeURIComponent(content)+'&key='+encodeURIComponent(key);

/** Read-only: evaluates the plan for display. Actions (queue, invalidate, missed) run on saves and in the scheduler. */
async function overview(content:string,withPackage=false){
 const access=await studioAssetAccess(content,false);
 const ctx=await loadPlanContext(content),now=Date.now();
 const results=ctx.versions.filter(d=>d.plannedAt||ctx.jobs.some(j=>j.payload.destinationId===d.id&&j.status!=='cancelled')||d.pageId).map(d=>({destination:d,evaluation:evaluateDestination(ctx,d,now)}));
 const rows=planRows(ctx,results);
 const media=withPackage?Object.fromEntries(rows.map(r=>[r.id,r.assets.map(id=>{const a=ctx.creative.state.assets.find(x=>x.id===id);if(!a)return null;const v=currentVersion(a);
  return {id,name:v.name,width:v.width,height:v.height,video:v.mediaType==='video',preview:asset(content,v.mediaType==='video'?v.original:v.preview),version:v.id};}).filter(Boolean)])):undefined;
 return {
  content,title:ctx.title,project:ctx.project,cta:ctx.cta,revision:ctx.revision,writable:access.writable,canApprove:!!access.canApprove,
  rows,events:await planEvents(content),
  tasks:ctx.tasks.map(t=>({id:t.id,title:t.title,owner:t.owner,done:t.done,cancelled:t.cancelled,approval:!!t.approval})),
  steps:ctx.steps.map(s=>({task:s.task,state:s.state,approver:s.approverName,destinations:s.destinations})),
  ...(media?{media}:{}),
 };
}

export async function GET(request:Request){
 try{
  const params=new URL(request.url).searchParams,content=params.get('content')||'';
  if(!/^[\w-]{1,100}$/.test(content))throw new CreativeError('Choose content.',400);
  return Response.json(await overview(content,params.get('package')==='1'),{headers});
 }catch(error){return failure(error);}
}

type Change=Partial<Pick<Destination,'plannedAt'|'autoPublish'|'ctaUrl'|'promoEndsAt'|'rightsConfirmed'|'rightsNote'|'optionalTasks'|'resolvedTasks'|'planCancelled'|'pageId'|'account'|'format'>>;
const EDITABLE=['plannedAt','autoPublish','ctaUrl','promoEndsAt','rightsConfirmed','rightsNote','optionalTasks','resolvedTasks','planCancelled','pageId','account','format'] as const;

/**
 * Edit one destination's plan, or add a platform. Saved through the destination store (same permissions, revision
 * check and account rules), then evaluated at once: a material change invalidates approval, a ready plan is queued.
 */
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'Open the schedule from Planner.'},{status:403,headers});
 try{
  const text=await request.text();if(text.length>20000)throw new CreativeError('Request too large.',413);
  const body=JSON.parse(text) as {content:string;revision:number;destination?:string;changes?:Change;add?:{channel:string;pageId:string;account:string;format:string}};
  const content=String(body.content||'');
  if(!/^[\w-]{1,100}$/.test(content))throw new CreativeError('Choose content.',400);
  const current=await destinationOverview(content);
  let versions:Destination[]=current.versions.map(v=>({...v}));
  if(body.add){
   const {channel,pageId,account,format}=body.add;
   if(!['Facebook','Instagram'].includes(channel)||!/^\d{1,64}$/.test(pageId))throw new CreativeError('Choose a connected Facebook Page or Instagram account.');
   if(versions.some(v=>v.channel===channel&&v.pageId===pageId))throw new CreativeError('That account already has a destination.',409);
   const caption=versions.find(v=>v.channel===channel)?.caption||'';
   versions.push({id:channel.toLowerCase()+'-'+Math.random().toString(36).slice(2,8),channel,account:String(account||'').slice(0,120),pageId,language:channel==='Facebook'?'Thai':'English',
    format:['Photo','Carousel','Video','Reel'].includes(format)?format:'Photo',caption,copy:'',assets:[],mediaUrl:'',liveUrl:'',autoPublish:true});
  }
  if(body.destination&&body.changes){
   const target=versions.find(v=>v.id===body.destination);if(!target)throw new CreativeError('Destination not found.',404);
   for(const key of EDITABLE){
    if(!(key in body.changes))continue;
    const next=body.changes[key];
    if(next===undefined||next===null||next===''||next===false){delete (target as Record<string,unknown>)[key];continue;}
    (target as Record<string,unknown>)[key]=next;
   }
  }
  // Undefined fields drop out of JSON, so a cleared value is cleared in the saved record too.
  versions=JSON.parse(JSON.stringify(versions));
  await saveDestinations(content,Number(body.revision),versions);
  const user=await getChatGPTUser();
  await evaluateContentPlans(content,user?.email||'planner').catch(()=>null);
  return Response.json(await overview(content),{headers});
 }catch(error){return failure(error);}
}
