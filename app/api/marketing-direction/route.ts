import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {directionCaps} from '@/lib/marketing-direction/access';
import {DirectionError,shapeFor,COUNTING_METHOD,STARTER_PRIORITIES,STARTER_AUDIENCES,STARTER_PILLARS,REVIEW_QUESTIONS,MILESTONE_TYPES,AUDIENCE_CATEGORIES,BRANDS,PILLAR_COLORS} from '@/lib/marketing-direction/model';
import {listRecords,listLinks,readSettings,saveRecord,setLink,history,readRecord} from '@/lib/marketing-direction/store';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store, private'};
const failure=(e:unknown)=>{if(!(e instanceof DirectionError))console.error('marketing direction api failed',e instanceof Error?e.message:'unknown');return NextResponse.json({error:e instanceof DirectionError?e.message:'Marketing Direction is unavailable right now. Try again.'},{status:e instanceof DirectionError?e.status:502,headers});};
async function who(){const user=await getChatGPTUser();if(!user)throw new DirectionError('Sign in required.',401);const email=user.email.trim().toLowerCase(),can=await directionCaps(email);if(!can.view)throw new DirectionError('Marketing Direction is not available for your account.',403);return {email,can};}

export async function GET(request:Request){
 try{
  const {can}=await who(),params=new URL(request.url).searchParams,recordId=params.get('history');
  if(recordId){const record=await readRecord(recordId);if(!record)throw new DirectionError('This record no longer exists.',404);const versions=await history(recordId);return NextResponse.json({versions:versions.map(v=>({...v,data:shapeFor({...record,data:v.data},can).data}))},{headers});}
  const [records,links,settings]=await Promise.all([listRecords(),listLinks(),readSettings()]);
  return NextResponse.json({can,settings,links,records:records.filter(r=>r.kind!=='settings').map(r=>shapeFor(r,can)),meta:{counting:COUNTING_METHOD,priorities:STARTER_PRIORITIES,audiences:STARTER_AUDIENCES,pillars:STARTER_PILLARS,questions:REVIEW_QUESTIONS,milestoneTypes:MILESTONE_TYPES,audienceCategories:AUDIENCE_CATEGORIES,brands:BRANDS,colors:PILLAR_COLORS}},{headers});
 }catch(e){return failure(e);}
}
export async function POST(request:Request){
 try{
  if(request.headers.get('origin')!==new URL(request.url).origin)throw new DirectionError('Open this action from the Back Office.',403);
  const {email,can}=await who(),body=await request.json().catch(()=>null) as Record<string,unknown>|null;if(!body)throw new DirectionError('Invalid request.');
  if(body.action==='link'){await setLink(email,can,body as never);return NextResponse.json({ok:true,links:await listLinks()},{headers});}
  if(body.action==='save'){const record=await saveRecord(email,can,body as never);return NextResponse.json({record:shapeFor(record,can)},{headers});}
  throw new DirectionError('Unknown action.');
 }catch(e){return failure(e);}
}
