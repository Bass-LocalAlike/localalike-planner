import {shown} from '@/lib/shown-error';
import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {callStudio} from '@/lib/studio/server';
import {entries,type Dataset} from '@/lib/studio/model';
import {taskLate,todayInBangkok} from '@/lib/studio/actions';
import {taskWorkflow} from '@/lib/studio/workflow';
import {fallbackDraft} from '@/lib/studio/reminders';
export async function GET(request:Request){
 const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required'},{status:401});if(!(await pageAccess(user.email,'marketing.tasks')).edit)return NextResponse.json({error:'Task edit access is required to send reminders.'},{status:403});
 try{const params=new URL(request.url).searchParams,taskId=params.get('taskId')||'',waitingId=params.get('waitingId')||'';if(!taskId)return NextResponse.json({error:'Select an overdue task.'},{status:400});
  try{return NextResponse.json(await callStudio({action:'v4.reminderPreview',taskId,waitingId,actorEmail:user.email},1),{headers:{'Cache-Control':'no-store'}});}catch(error){if(!/Unsupported.*action|reminder.*not.*installed/i.test(error instanceof Error?shown(error):''))throw error;}
  const data=await callStudio({action:'v4.studio',sheets:['Planner','Tracker','Project']}) as unknown as Dataset,all=entries(data),matches=all.filter(e=>e.source==='Tracker'&&e.record.id===taskId);if(matches.length!==1||!taskLate(data,matches[0].record))throw new Error('This task is no longer overdue, or its ID is not unique. Refresh the records.');
  const waiting=waitingId?all.find(e=>e.source==='Tracker'&&e.record.id===waitingId):undefined;if(waitingId&&(!waiting||!taskWorkflow(data,waiting).previous.some(e=>e.record.id===taskId)))throw new Error('The previous-task relationship changed. Refresh the records.');
  const directory=await callStudio({action:'v3.readRecords',sheet:'Team Directory',limit:5000}) as unknown as {headers:string[];rows:Array<{values:string[]}>},name=directory.headers.indexOf('Display Name'),email=directory.headers.findIndex(h=>/^(email|email address)$/i.test(h));const team=directory.rows.map(r=>({name:r.values[name]||'',email:r.values[email]||''})).filter(p=>p.name);
  return NextResponse.json(fallbackDraft(data,matches[0],waiting,team,todayInBangkok()),{headers:{'Cache-Control':'no-store'}});
 }catch(error){return NextResponse.json({error:error instanceof Error?shown(error):'The reminder draft is unavailable. Refresh and try again.'},{status:400});}
}
export async function POST(request:Request){
 const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return NextResponse.json({error:'Open Planner to send reminders.'},{status:403});
 const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required'},{status:401});if(!(await pageAccess(user.email,'marketing.tasks')).edit)return NextResponse.json({error:'Task edit access is required to send reminders.'},{status:403});
 try{const body=await request.json() as {draftId?:string;requestId?:string;subject?:string;body?:string;assignerEmail?:string};if(!body.draftId||!body.requestId||!body.subject?.startsWith('[No-Reply]')||!body.body?.trim()||body.body.length>15000||body.subject.length>250)throw new Error('Review the draft, subject and assigner before sending.');
  const result=await callStudio({action:'v4.sendReminder',draftId:body.draftId,requestId:body.requestId,subject:body.subject,body:body.body,assignerEmail:body.assignerEmail,actorEmail:user.email},1);return NextResponse.json(result,{headers:{'Cache-Control':'no-store'}});
 }catch(error){return NextResponse.json({error:error instanceof Error?shown(error):'Sending was not confirmed. Keep this draft and check Last notified before retrying.'},{status:400});}
}
