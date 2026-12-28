import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {canManageRoles,getRole,pageAccess} from '@/lib/access';
import {HeadPolicyError,listHeadPolicies,saveHeadPolicy} from '@/lib/assignments/head-store';
const headers={'Cache-Control':'no-store'};
// Reading the list needs access management. Setting or changing a department head is an Admin decision.
async function manager(){const user=await getChatGPTUser();if(!user)throw new HeadPolicyError('Sign in required.',401);if(!(await pageAccess(user.email,'settings.roles')).edit)throw new HeadPolicyError('Access management permission required.',403);return user;}
const failure=(e:unknown)=>NextResponse.json({error:e instanceof HeadPolicyError?e.message:'Head acceptance settings are unavailable.'},{status:e instanceof HeadPolicyError?e.status:502,headers});
export async function GET(){try{const user=await manager();return NextResponse.json({policies:await listHeadPolicies(),canEdit:canManageRoles(await getRole(user.email))},{headers});}catch(e){return failure(e);}}
export async function POST(request:Request){try{const user=await manager();if(request.headers.get('origin')!==new URL(request.url).origin)throw new HeadPolicyError('Open access settings from Planner.',403);const body=await request.json();if(!body||typeof body!=='object'||Array.isArray(body))throw new HeadPolicyError('Check the acceptance settings.');
 // Heading a department is authority over its work: only an Owner or Admin sets or changes it. An access manager can read the list.
 if(!canManageRoles(await getRole(user.email)))throw new HeadPolicyError('Only an Admin can set or change department heads.',403);
 return NextResponse.json(await saveHeadPolicy(body as Record<string,unknown>,user.email),{headers});}catch(e){return failure(e);}}
