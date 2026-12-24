import {getRole} from '@/lib/access';
import {readRespondentQuestions} from '@/lib/workforce/respondent';
import {queue} from '@/lib/workforce/service';
import {controlTask} from '@/lib/workforce/controls';
import {accessibleTaskRows} from '@/lib/workforce/source-access';
import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {callStudio} from '@/lib/studio/server';
import {syncInbox,updateInbox} from '@/lib/workforce/inbox-store';
import {taskNotices,noticeTaskAccess} from '@/lib/workforce/notices';
import type {TeamIdentity} from '@/lib/team-directory';
import {value,type Dataset} from '@/lib/studio/model';
import {publishingNotices} from '@/lib/studio/publishing/notices';
import {approvalNotices} from '@/lib/approvals/notices';
import type {TaskNotice} from '@/lib/workforce/notices';
const headers={'Cache-Control':'no-store'};
export async function GET(){const observedAt=Date.now();try{
 const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required'},{status:401,headers});
 if(!(await pageAccess(user.email,'marketing.tasks')).view){if(!await getRole(user.email))return NextResponse.json({error:'Company access required'},{status:403,headers});const questions=await readRespondentQuestions(user.email),active=questions.filter(q=>!q.paused&&['open','clarifying'].includes(q.status)),notices=active.map(q=>({id:q.taskId+':question:'+q.ref+':'+(q.deadline||'')+':'+(q.snoozeUntil||''),threadId:q.taskId+':question:'+q.ref,taskId:q.taskId,questionRef:q.ref,profile:q.profile,category:'needs' as const,tone:'question' as const,kind:'question' as const,title:'Needs your answer',detail:q.question.length<=180?q.question:'Open your linked question to respond.',href:'/?aiQuestions=1',overdue:!!q.deadline&&Date.parse(q.deadline)<Date.now(),deadline:q.deadline,deferredUntil:q.snoozeUntil}));const allowedQ=new Set(questions.map(q=>q.taskId));const approvalAlerts=await approvalNotices(user.email,observedAt).catch(()=>[]);for(const alert of approvalAlerts)allowedQ.add(alert.taskId);(notices as TaskNotice[]).unshift(...approvalAlerts);try{return NextResponse.json(await syncInbox(user.email,notices,allowedQ,observedAt),{headers});}catch{return NextResponse.json({notices,history:[],syncAvailable:false},{headers});}}
 const [data,directory]=await Promise.all([callStudio({action:'v4.studio',sheets:['Tracker','Planner','Project'],currentUserEmail:user.email}),callStudio({action:'v4.teamDirectory',currentUserEmail:user.email})]) as unknown as [Dataset,{people:TeamIdentity[]}];
 if(!data.tables.Tracker||!Array.isArray(directory.people))throw Error('Source unavailable');
 const policy=controlTask(queue(data.tables.Tracker))?.assignment;data.tables.Tracker.rows=await accessibleTaskRows(data,user.email);
 const notices=taskNotices(data.tables.Tracker,directory.people,user.email,new Date(),data.completedStatuses||[],true,policy);
 const allowed=noticeTaskAccess(data.tables.Tracker,directory.people,user.email);
 if(data.tables.Planner&&(await pageAccess(user.email,'marketing.content_studio')).view){
  const alerts=await publishingNotices(data.tables.Planner,user.email,observedAt).catch(()=>[]);
  for(const alert of alerts)allowed.add(alert.taskId);
  notices.unshift(...alerts);
  // Publishing schedules: in-app notices only, for the people whose step blocks a planned post (24h, 4h, missed).
  const {planNotices}=await import('@/lib/studio/publishing/plan-service');
  const planner=data.tables.Planner,titleOf=(id:string)=>{const row=planner.rows.find(r=>r.id===id);return row?value(planner,row,'Content Title'):'';};
  const plans=(await planNotices(user.email,observedAt).catch(()=>[])).map(n=>({...n,title:titleOf(n.taskId)?titleOf(n.taskId)+' ('+n.taskId+')'+n.title.slice(n.taskId.length):n.title}));
  for(const alert of plans)allowed.add(alert.taskId);
  notices.unshift(...plans);
 }
 const approvalAlerts=await approvalNotices(user.email,observedAt).catch(()=>[]);for(const alert of approvalAlerts)allowed.add(alert.taskId);notices.unshift(...approvalAlerts);
 try{return NextResponse.json(await syncInbox(user.email,notices,allowed,observedAt),{headers});}catch{return NextResponse.json({notices,history:[],syncAvailable:false},{headers});}
 }catch{return NextResponse.json({error:'Task updates could not be refreshed. Existing tasks are preserved.'},{status:502,headers});}}

export async function POST(request:Request){const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required'},{status:401,headers});if(!(await pageAccess(user.email,'marketing.tasks')).view&&!await getRole(user.email))return NextResponse.json({error:'Company access required'},{status:403,headers});if(request.headers.get('origin')!==new URL(request.url).origin)return NextResponse.json({error:'Open your inbox from Planner.'},{status:403,headers});if(!request.headers.get('content-type')?.includes('application/json'))return NextResponse.json({error:'JSON required'},{status:415,headers});try{const raw=await request.text();if(raw.length>1500)return NextResponse.json({error:'Request too large'},{status:413,headers});return NextResponse.json(await updateInbox(user.email,JSON.parse(raw)),{headers});}catch{return NextResponse.json({error:'This inbox change was not confirmed. Refresh and try again.'},{status:409,headers});}}
