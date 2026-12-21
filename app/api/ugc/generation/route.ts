import {shown} from '@/lib/shown-error';
import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {generationStatus,previewGeneration,startGeneration,advanceGeneration} from '@/lib/ugc/generation-server';
import {noStore} from '@/lib/ugc/server';
export const maxDuration=300;
const failure=(e:unknown)=>NextResponse.json({error:e instanceof Error?shown(e):'Generation not confirmed. Resume the saved request.'},{status:400,headers:noStore});
export async function GET(request:Request){try{const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required.'},{status:401,headers:noStore});const id=new URL(request.url).searchParams.get('collaborationId')||'';return NextResponse.json(await generationStatus(user.email,id),{headers:noStore});}catch(e){return failure(e);}}
export async function POST(request:Request){try{
 const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required.'},{status:401,headers:noStore});
 if(request.headers.get('origin')!==new URL(request.url).origin)throw Error('Open generation from Planner.');
 const b=await request.json() as Record<string,unknown>,id=String(b.collaborationId||'');
 const result=b.mode==='preview'?await previewGeneration(user.email,id,String(b.owner||'')):b.mode==='start'?await startGeneration(user.email,id,String(b.token||'')):b.mode==='step'?await advanceGeneration(user.email,id,String(b.requestId||'')):null;
 if(!result)throw Error('Unsupported generation action.');return NextResponse.json(result,{headers:noStore});
 }catch(e){return failure(e);}}
