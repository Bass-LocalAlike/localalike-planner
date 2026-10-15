import { NextResponse } from 'next/server';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { pageAccess } from '@/lib/access';
import type { PageKey } from '@/lib/page-permissions';
import type { Source } from '@/lib/studio/model';
const keys:Record<Source,PageKey>={Planner:'marketing.content_studio',Tracker:'marketing.tasks',Project:'marketing.projects',Exhibition:'marketing.exhibitions'};
async function call(body:Record<string,unknown>){
 const url=process.env.PLANNER_WRITE_URL,secret=process.env.PLANNER_WRITE_SECRET;
 if(!url||!secret)throw new Error('Studio connection is not configured');
 for(let attempt=0;attempt<2;attempt++){
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({...body,secret}),cache:'no-store'});
  let result:{ok?:boolean;error?:string};
  try{result=await response.json();}catch{
   if(attempt===0)continue;
   throw new Error('Google Sheets is temporarily unavailable. Please refresh and try again.');
  }
  if(!response.ok||!result.ok)throw new Error(result.error||'The source did not confirm this request');
  return result;
 }
 throw new Error('Google Sheets did not respond');
}
export async function GET(){try{const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required'},{status:401});const permissions=await Promise.all(Object.entries(keys).map(async([source,key])=>({source,access:await pageAccess(user.email,key)})));const joinAccess=await pageAccess(user.email,'marketing.join_tour');const projectAccess=permissions.find(p=>p.source==='Project')!.access;const allowed=permissions.filter(p=>p.access.view||p.source==='Project'&&joinAccess.view).map(p=>p.source);if(!allowed.length)return NextResponse.json({error:'You do not have access to Studio sources'},{status:403});const result=await call({action:'v4.studio',sheets:allowed,currentUserEmail:user.email}) as {tables?:Record<string,{schema:{headers:string[]};rows:Array<{values:string[]}>}>};if(!projectAccess.view&&result.tables?.Project){const t=result.tables.Project,i=t.schema.headers.indexOf('Project Type');t.rows=t.rows.filter(row=>row.values[i]==='Join Tour');}return NextResponse.json({...result,currentUser:{email:user.email},permissions:Object.fromEntries(permissions.map(p=>[p.source,p.source==='Project'&&!projectAccess.view?joinAccess:p.access]))},{headers:{'Cache-Control':'no-store'}});}catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Could not load Studio'},{status:502});}}
export async function POST(request:Request){try{const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required'},{status:401});const body=await request.json() as {sheet:Source;id?:string;changes?:Record<string,unknown>;expectedValues?:Record<string,string>;requestId?:string;intent?:string};const key=keys[body.sheet];if(!key)return NextResponse.json({error:'Unknown source'},{status:400});const permission=await pageAccess(user.email,key);if(!permission.edit&&body.sheet==='Project'){const join=await pageAccess(user.email,'marketing.join_tour');if(join.edit){const result=await call({action:'v4.studio',sheets:['Project']}) as {tables:{Project:{schema:{headers:string[]};rows:Array<{id:string;values:string[]}>}}};const table=result.tables.Project,index=table.schema.headers.indexOf('Project Type');const current=body.id?table.rows.find(row=>row.id===body.id)?.values[index]:body.changes?.['Project Type'];if(current==='Join Tour'&&(!body.changes?.['Project Type']||body.changes['Project Type']==='Join Tour'))permission.edit=true;}}if(!permission.edit)return NextResponse.json({error:'This record is read only for your account'},{status:403});return NextResponse.json(await call({action:'v4.writeRecord',sheet:body.sheet,id:body.id,changes:body.changes,expectedValues:body.expectedValues,requestId:body.requestId,intent:body.intent}));}catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Could not save record'},{status:502});}}
