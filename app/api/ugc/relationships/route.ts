import {shown} from '@/lib/shown-error';
import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {integrationIndex} from '@/lib/ugc/integration-server';
import {writeRelationship} from '@/lib/ugc/relationship-server';
import {noStore} from '@/lib/ugc/server';
export async function POST(request:Request){try{
 const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required.'},{status:401,headers:noStore});
 if(request.headers.get('origin')!==new URL(request.url).origin)throw Error('Open this action from Planner.');
 const owner=request.headers.get('X-Save-Owner');if(owner&&owner.toLowerCase()!==user.email.toLowerCase())throw Error('Sign in with the account that queued this relationship.');
 const permissions=await Promise.all(['marketing.ugc','marketing.content_studio'].map(k=>pageAccess(user.email,k as Parameters<typeof pageAccess>[1])));if(permissions.some(p=>!p.view||!p.edit))throw Error('UGC and content edit access are required.');
 const body=await request.json() as Record<string,unknown>;
 return NextResponse.json(await writeRelationship(user.email,await integrationIndex(user.email),body),{headers:noStore});
 }catch(e){return NextResponse.json({error:e instanceof Error?shown(e):'Relationship not confirmed. Retain and retry the same request.'},{status:400,headers:noStore});}}
