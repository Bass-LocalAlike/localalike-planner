// Sales Performance, read from the website's D1 records (bookings, proposals, targets). The retired Sales store is
// read only by the one-time "copy targets" action, run by a person.
import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {getRole,pageAccess} from '@/lib/access';
import {importOldTargets,salesPerformance,saveTarget,TargetError} from '@/lib/website/sales-performance';

const headers={'Cache-Control':'private, no-store'};
async function access(edit:boolean){
 const user=await getChatGPTUser();if(!user)throw new TargetError('Sign in required.',401);
 const p=await pageAccess(user.email,'sales.performance');
 if(edit?!p.edit:!p.view)throw new TargetError('Sales Performance is not available for your account.',403);
 return {user,p};
}
const failure=(e:unknown)=>NextResponse.json({error:e instanceof TargetError?e.message:'Sales Performance could not be loaded. Try again.'},{status:e instanceof TargetError?e.status:502,headers});

export async function GET(){
 try{
  const {user,p}=await access(false),data=await salesPerformance();
  return NextResponse.json({...data,canEdit:p.edit,canManage:['owner','admin','project_head'].includes(await getRole(user.email)||''),storageProvider:'d1'},{headers});
 }catch(e){return failure(e);}
}

export async function POST(request:Request){
 try{
  if(request.headers.get('origin')!==new URL(request.url).origin)throw new TargetError('Open this action from Planner.',403);
  if(Number(request.headers.get('content-length')||0)>4000)throw new TargetError('Request too large.',413);
  const {user}=await access(true),body=await request.json().catch(()=>({})) as Record<string,unknown>;
  if(body.action==='target.save'){await saveTarget(user.email,body);return NextResponse.json({ok:true},{headers});}
  if(body.action==='target.import')return NextResponse.json(await importOldTargets(user.email),{headers});
  throw new TargetError('Choose an action.');
 }catch(e){return failure(e);}
}

export async function PATCH(){return NextResponse.json({error:'Manage targets from Sales Performance.'},{status:409,headers});}
