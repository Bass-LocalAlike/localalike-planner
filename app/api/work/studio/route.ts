import {pageAccess} from '@/lib/access';
import {taskList} from '@/lib/assignments/task-store';
import {requestContext} from '@/lib/assignments/request-context';
import {executionWork} from '@/lib/work/execution';
import {NextResponse} from 'next/server';
import {GET as work} from '../route';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {workStudioResponse} from '@/lib/work/studio-response';
import type {WorkFeed} from '@/lib/work/model';
import type {Dataset} from '@/lib/studio/model';
import {attachApprovals} from '@/lib/approvals/engine';
export async function GET(request:Request){const params=new URL(request.url).searchParams,browser=params.get('projection')==='browser';if(params.get('native')==='1'){
 try{const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required.'},{status:401});if(!(await pageAccess(user.email,'marketing.tasks')).view||!(await pageAccess(user.email,'workspace.tasks')).view)return NextResponse.json(workStudioResponse({items:[],sources:[],scope:'marketing',observedAt:new Date().toISOString()},user.email,browser),{headers:{'Cache-Control':'no-store'}});
 const items=(await taskList(user.email,await requestContext(user.email),'marketing')).map(executionWork);return NextResponse.json(workStudioResponse({items,sources:[{id:'native-tasks',label:'Accepted request tasks',state:'ready',count:items.length}],scope:'marketing',observedAt:new Date().toISOString()},user.email,browser),{headers:{'Cache-Control':'no-store'}});}catch{return NextResponse.json({error:'Linked tasks could not be loaded.'},{status:503,headers:{'Cache-Control':'no-store'}});}}
 const response=await work(request);if(!response.ok)return response;const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required.'},{status:401});const data=workStudioResponse(await response.json() as WorkFeed,user.email,browser);
 // Same labels as Studio: AI tasks carry their agent, approval steps their state, so cards look the same everywhere.
 // My Work rows are views (id VIEW-…): the real task ID is in "Original ID". AI rows already carry their agent from the feed.
 if('tables' in data){const t=(data as unknown as Dataset).tables.Tracker,at=t?.schema.headers.indexOf('Original ID')??-1;if(at>=0)await attachApprovals(data as unknown as Dataset,row=>String(row.values[at]||''));}
 return NextResponse.json(data,{headers:{'Cache-Control':'no-store'}});}
