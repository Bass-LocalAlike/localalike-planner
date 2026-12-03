import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {callStudio} from '@/lib/studio/server';
import {syncInbox,updateInbox} from '@/lib/workforce/inbox-store';
import {taskNotices,noticeTaskAccess} from '@/lib/workforce/notices';
import type {TeamIdentity} from '@/lib/team-directory';
import type {Dataset} from '@/lib/studio/model';
const headers={'Cache-Control':'no-store'};
export async function GET(){const observedAt=Date.now();try{
 const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required'},{status:401,headers});
 if(!(await pageAccess(user.email,'marketing.tasks')).view)return NextResponse.json({error:'Task access required'},{status:403,headers});
 const [data,directory]=await Promise.all([callStudio({action:'v4.studio',sheets:['Tracker'],currentUserEmail:user.email}),callStudio({action:'v4.teamDirectory',currentUserEmail:user.email})]) as unknown as [Dataset,{people:TeamIdentity[]}];
 if(!data.tables.Tracker||!Array.isArray(directory.people))throw Error('Source unavailable');
 const notices=taskNotices(data.tables.Tracker,directory.people,user.email,new Date(),data.completedStatuses||[],true);try{return NextResponse.json(await syncInbox(user.email,notices,noticeTaskAccess(data.tables.Tracker,directory.people,user.email),observedAt),{headers});}catch{return NextResponse.json({notices,history:[],syncAvailable:false},{headers});}
 }catch{return NextResponse.json({error:'Task updates could not be refreshed. Existing tasks are preserved.'},{status:502,headers});}}

export async function POST(request:Request){const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required'},{status:401,headers});if(!(await pageAccess(user.email,'marketing.tasks')).view)return NextResponse.json({error:'Task access required'},{status:403,headers});if(request.headers.get('origin')!==new URL(request.url).origin)return NextResponse.json({error:'Open your inbox from Planner.'},{status:403,headers});if(!request.headers.get('content-type')?.includes('application/json'))return NextResponse.json({error:'JSON required'},{status:415,headers});try{const raw=await request.text();if(raw.length>1500)return NextResponse.json({error:'Request too large'},{status:413,headers});return NextResponse.json(await updateInbox(user.email,JSON.parse(raw)),{headers});}catch{return NextResponse.json({error:'This inbox change was not confirmed. Refresh and try again.'},{status:409,headers});}}
