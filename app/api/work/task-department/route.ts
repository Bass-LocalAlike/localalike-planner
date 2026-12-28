// Change the department an existing task belongs to (when it is reassigned through Department › person).
// Requires Task Tracker edit access. The change is kept in the task's department history.
import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {callStudio} from '@/lib/studio/server';
import type {Dataset} from '@/lib/studio/model';
import {isDepartment,setTaskDepartment} from '@/lib/work/task-departments';
const headers={'Cache-Control':'private, no-store'};
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});

export async function POST(request:Request){try{
 const user=await getChatGPTUser();if(!user)return json({error:'Sign in required.'},401);
 if(!(await pageAccess(user.email,'marketing.tasks')).edit)return json({error:'Task Tracker edit access is required.'},403);
 const body=await request.json().catch(()=>null) as {task?:unknown;department?:unknown}|null;
 if(!body||typeof body.task!=='string'||!isDepartment(body.department))return json({error:'Choose a task and a department.'},400);
 // Only a task that exists in the Task Tracker this person can open gets a department.
 const data=await callStudio({action:'v4.studio',sheets:['Tracker'],currentUserEmail:user.email}) as unknown as Dataset;
 if(!data.tables?.Tracker?.rows.some(row=>row.id===body.task))return json({error:'This task is not available. Refresh and try again.'},404);
 if(!await setTaskDepartment(body.task,body.department,user.email))return json({error:'Choose a task and a department.'},400);
 return json({ok:true});
}catch{return json({error:'The task’s department could not be saved. Retry.'},502);}}
