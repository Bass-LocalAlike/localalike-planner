// Itinerary requests on D1. Sales (sales.itinerary) requests, assigns, reviews and hands over; Operations
// (project.operation) accepts, prepares versions and submits — the same split the retired Sales store enforced.
import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {getRole,pageAccess} from '@/lib/access';
import {importOldItineraries,itineraryAction,itineraryBoard} from '@/lib/website/itineraries';
import {ItineraryError,type Workspace} from '@/lib/website/itinerary-model';

const headers={'Cache-Control':'private, no-store'};
const KEYS:Record<Workspace,'sales.itinerary'|'project.operation'>={salesItinerary:'sales.itinerary',operationsItinerary:'project.operation'};
async function access(request:Request,edit:boolean){
 const user=await getChatGPTUser();if(!user)throw new ItineraryError('Sign in required.',401);
 const workspace=new URL(request.url).searchParams.get('module') as Workspace;
 if(!(workspace in KEYS))throw new ItineraryError('Unknown workspace.');
 const p=await pageAccess(user.email,KEYS[workspace]);
 if(edit?!p.edit:!p.view)throw new ItineraryError('This workspace is not available for your account.',403);
 const role=await getRole(user.email);
 return {user,workspace,p,role,manager:['owner','admin','project_head'].includes(role||'')};
}
const failure=(e:unknown)=>{if(!(e instanceof ItineraryError))console.error('Itinerary request failed',e instanceof Error?e.name:'Unknown');return NextResponse.json({error:e instanceof ItineraryError?e.message:'Itineraries could not be loaded. Try again.'},{status:e instanceof ItineraryError?e.status:502,headers});};

export async function GET(request:Request){
 try{const {p,manager}=await access(request,false);return NextResponse.json({...await itineraryBoard(),canEdit:p.edit,canManage:manager,storageProvider:'d1'},{headers});}
 catch(e){return failure(e);}
}

export async function POST(request:Request){
 try{
  if(request.headers.get('origin')!==new URL(request.url).origin)throw new ItineraryError('Open this action from Planner.',403);
  if(Number(request.headers.get('content-length')||0)>40000)throw new ItineraryError('Request too large.',413);
  const {user,workspace,manager,role}=await access(request,true),body=await request.json().catch(()=>({})) as Record<string,unknown>;
  if(body.action==='itinerary.import'){if(workspace!=='salesItinerary')throw new ItineraryError('Copy itineraries from Sales.',403);return NextResponse.json(await importOldItineraries(user.email,role),{headers});}
  return NextResponse.json(await itineraryAction(workspace,user.email,manager,body),{headers});
 }catch(e){return failure(e);}
}
