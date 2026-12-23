// Change the department an existing task belongs to (when it is reassigned through Department › person).
// Requires Task Tracker edit access. The change is kept in the task's department history.
import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {setTaskDepartment} from '@/lib/work/task-departments';
const headers={'Cache-Control':'private, no-store'};
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});

export async function POST(request:Request){try{
 const user=await getChatGPTUser();if(!user)return json({error:'Sign in required.'},401);
 if(!(await pageAccess(user.email,'marketing.tasks')).edit)return json({error:'Task Tracker edit access is required.'},403);
 const body=await request.json().catch(()=>null) as {task?:unknown;department?:unknown}|null;
 if(!body||!await setTaskDepartment(body.task,body.department,user.email))return json({error:'Choose a task and a department.'},400);
 return json({ok:true});
}catch{return json({error:'The task’s department could not be saved. Retry.'},502);}}
