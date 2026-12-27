import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {getRole,listMembers,OWNER_EMAIL,pageAccess} from '@/lib/access';
import {HeadPolicyError,listHeadPolicies,saveHeadPolicy} from '@/lib/assignments/head-store';
const headers={'Cache-Control':'no-store'};
async function manager(){const user=await getChatGPTUser();if(!user)throw new HeadPolicyError('Sign in required.',401);if(!(await pageAccess(user.email,'settings.roles')).edit)throw new HeadPolicyError('Access management permission required.',403);return user;}
const failure=(e:unknown)=>NextResponse.json({error:e instanceof HeadPolicyError?e.message:'Head acceptance settings are unavailable.'},{status:e instanceof HeadPolicyError?e.status:502,headers});
export async function GET(){try{await manager();return NextResponse.json({policies:await listHeadPolicies()},{headers});}catch(e){return failure(e);}}
export async function POST(request:Request){try{const user=await manager();if(request.headers.get('origin')!==new URL(request.url).origin)throw new HeadPolicyError('Open access settings from Planner.',403);const body=await request.json();if(!body||typeof body!=='object'||Array.isArray(body))throw new HeadPolicyError('Check the acceptance settings.');
 // Heading a department is authority over its work: an access manager cannot take it or change an Admin's. Owner and Admin can set anyone's.
 const role=await getRole(user.email);
 if(role!=='owner'&&role!=='admin'){
  const target=typeof (body as {email?:unknown}).email==='string'?(body as {email:string}).email.trim().toLowerCase():'';
  if(target===user.email.trim().toLowerCase())throw new HeadPolicyError('You cannot make yourself a department head. Ask the Owner or an Admin.',403);
  if(target===OWNER_EMAIL||(await listMembers()).find(m=>m.email.toLowerCase()===target)?.role==='admin')throw new HeadPolicyError('Only the Owner or an Admin can change an Admin.',403);
 }
 return NextResponse.json(await saveHeadPolicy(body as Record<string,unknown>,user.email),{headers});}catch(e){return failure(e);}}
