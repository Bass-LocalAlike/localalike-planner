import {pageAccess} from '@/lib/access';
import {taskList} from '@/lib/assignments/task-store';
import {requestContext} from '@/lib/assignments/request-context';
import {executionWork} from '@/lib/work/execution';
import {NextResponse} from 'next/server';
import {GET as work} from '../route';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {workStudioResponse} from '@/lib/work/studio-response';
import type {WorkFeed} from '@/lib/work/model';
export async function GET(request:Request){const params=new URL(request.url).searchParams,browser=params.get('projection')==='browser';if(params.get('native')==='1'){
 try{const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required.'},{status:401});if(!(await pageAccess(user.email,'marketing.tasks')).view||!(await pageAccess(user.email,'workspace.tasks')).view)return NextResponse.json(workStudioResponse({items:[],sources:[],scope:'marketing',observedAt:new Date().toISOString()},user.email,browser),{headers:{'Cache-Control':'no-store'}});
 const items=(await taskList(user.email,await requestContext(user.email),'marketing')).map(executionWork);return NextResponse.json(workStudioResponse({items,sources:[{id:'native-tasks',label:'Accepted request tasks',state:'ready',count:items.length}],scope:'marketing',observedAt:new Date().toISOString()},user.email,browser),{headers:{'Cache-Control':'no-store'}});}catch{return NextResponse.json({error:'Linked tasks could not be loaded.'},{status:503,headers:{'Cache-Control':'no-store'}});}}
 const response=await work(request);if(!response.ok)return response;const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required.'},{status:401});return NextResponse.json(workStudioResponse(await response.json() as WorkFeed,user.email,browser),{headers:{'Cache-Control':'no-store'}});}
