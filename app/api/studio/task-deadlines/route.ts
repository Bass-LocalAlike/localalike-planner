import {listDeadlineRules,saveDeadlineRule} from '@/lib/studio/task-deadline-store';
import {CreativeError} from '@/lib/studio/creative-access';

const headers={'Cache-Control':'private, no-store'};
const failure=(error:unknown)=>Response.json({error:error instanceof CreativeError?error.message:'Task deadlines are unavailable.'},{status:error instanceof CreativeError?error.status:502,headers});

export async function GET(request:Request){
 try{return Response.json(await listDeadlineRules(new URL(request.url).searchParams.get('content')||''),{headers});}
 catch(error){return failure(error);}
}

export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'Open task deadlines from Planner.'},{status:403,headers});
 try{
  const text=await request.text();
  if(text.length>4096)throw new CreativeError('Request too large.',413);
  const {content,task,days,destination}=JSON.parse(text) as Record<string,unknown>;
  return Response.json(await saveDeadlineRule(String(content||''),task,days,destination??''),{headers});
 }catch(error){return failure(error);}
}