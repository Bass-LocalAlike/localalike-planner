import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {callStudio} from '@/lib/studio/server';
import {taskNotices} from '@/lib/workforce/notices';
import type {TeamIdentity} from '@/lib/team-directory';
import type {Dataset} from '@/lib/studio/model';
const headers={'Cache-Control':'no-store'};
export async function GET(){try{
 const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required'},{status:401,headers});
 if(!(await pageAccess(user.email,'marketing.tasks')).view)return NextResponse.json({error:'Task access required'},{status:403,headers});
 const [data,directory]=await Promise.all([callStudio({action:'v4.studio',sheets:['Tracker'],currentUserEmail:user.email}),callStudio({action:'v4.teamDirectory',currentUserEmail:user.email})]) as unknown as [Dataset,{people:TeamIdentity[]}];
 if(!data.tables.Tracker||!Array.isArray(directory.people))throw Error('Source unavailable');
 return NextResponse.json({notices:taskNotices(data.tables.Tracker,directory.people,user.email,new Date(),data.completedStatuses||[])},{headers});
 }catch{return NextResponse.json({error:'Task updates could not be refreshed. Existing tasks are preserved.'},{status:502,headers});}}
