import {shown} from '@/lib/shown-error';
import {NextResponse} from 'next/server';import {env} from 'cloudflare:workers';import {pageAccess} from '@/lib/access';
import {access,ownIdea,field,headers,ideaCall,owners} from '@/lib/ideas/server';
import {setLink} from '@/lib/marketing-direction/store';
type Content={id:string;row:number;values:string[]};
export async function POST(request:Request){let savedContentId='';try{
 const who=await access(request,true),{user}=who;if(!(await pageAccess(user.email,'marketing.content_studio')).edit)throw Error('Content editing permission is required.');
 const body=await request.json() as {ideaId:string;changes:Record<string,string>;requestId:string},current=await ownIdea(body.ideaId,owners(who,true));
 if(field(current.data,current.idea,'Archived At'))throw Error('Restore this idea before creating content.');
 if(!/^(approved|planned)$/i.test(field(current.data,current.idea,'Evaluation Status')))throw Error('Approve this idea before creating content in Studio.');
 if(field(current.data,current.idea,'Content ID'))throw Error('This idea already has linked content. Use View linked content.');
 if(!/^[\w-]{16,128}$/.test(body.requestId))throw Error('A stable request ID is required.');
 const schema=await ideaCall<{headers:string[]}>({action:'v3.schema',sheet:'Planner'}),ref=['Idea ID','Source Idea ID','Related Idea ID'].find(name=>schema.headers?.includes(name));
 const job=await env.DB!.prepare('SELECT content_id AS contentId,status FROM idea_conversions WHERE idea_id = ?').bind(body.ideaId).first<{contentId:string|null;status:string}>();
 let result:Content|undefined;
 if(job?.contentId){result=(await ideaCall<{rows:Content[]}>({action:'v3.readRecords',sheet:'Planner',id:job.contentId,limit:1,includeSchema:false})).rows[0];if(!result)throw Error('The previously created content is unavailable. The owner must inspect its permanent ID before continuing.');}
 if(!result&&ref){const existing=await ideaCall<{rows:Content[];total:number}>({action:'v3.readRecords',sheet:'Planner',filters:{[ref]:body.ideaId},limit:2,includeSchema:false});if(existing.total>1)throw Error('Multiple content records reference this idea. The owner must resolve them before linking.');result=existing.rows[0];}
 if(!result){
  const changes={...body.changes,...(ref?{[ref]:body.ideaId}:{})};await ideaCall({action:'v4.validateRecord',sheet:'Planner',changes});
  const reserved=await env.DB!.prepare("INSERT OR IGNORE INTO idea_conversions (idea_id,request_id,status) VALUES (?,?,'pending')").bind(body.ideaId,body.requestId).run();
  if(!reserved.meta.changes)throw Error('A previous content creation needs inspection. Refresh and check Studio before trying again.');
  result=await ideaCall<Content>({action:'v4.writeRecord',sheet:'Planner',changes,requestId:body.requestId});
 }
 if(!result?.id)throw Error('Studio did not confirm the new content ID. Do not create another copy.');savedContentId=result.id;
 await env.DB!.prepare("INSERT INTO idea_conversions (idea_id,request_id,status,content_id) VALUES (?,?,'content_created',?) ON CONFLICT(idea_id) DO UPDATE SET status='content_created',content_id=excluded.content_id").bind(body.ideaId,body.requestId,result.id).run();
 await ideaCall({action:'ideas.write',sheet:'Ideas',id:body.ideaId,changes:{'Content ID':result.id},expectedUpdatedAt:current.idea.updatedAt,requestId:body.requestId+'-link'});
 await env.DB!.prepare("UPDATE idea_conversions SET status='done' WHERE idea_id = ?").bind(body.ideaId).run();
 // A team idea's direction and pillars carry over to the new content, so Marketing Direction counts it without re-classifying.
 // This only adds links; it never schedules, approves or publishes the content, and a failure here keeps the content.
 if(current.board.team){try{const plan=await env.DB!.prepare('SELECT direction_id AS directionId,pillars FROM idea_plans WHERE idea_id=?').bind(body.ideaId).first<{directionId:string;pillars:string}>();const title=field(current.data,current.idea,'Idea Title');for(const recordId of [plan?.directionId||'',...(plan?JSON.parse(plan.pillars) as string[]:[])].filter(Boolean))await setLink(who.email,{edit:true},{recordId,type:'content',targetId:result.id,title});}catch(e){console.warn('Idea strategy was not carried to content:',e instanceof Error?e.message:e);}}
 return NextResponse.json(result,{headers});
 }catch(e){return NextResponse.json({error:(e instanceof Error?shown(e):'Content creation was not confirmed.')+(savedContentId?' Content '+savedContentId+' is already saved. Retry linking from this idea; do not create another copy.':'')},{status:400,headers});}}
