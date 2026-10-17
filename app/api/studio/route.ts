import { NextResponse } from 'next/server';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { pageAccess } from '@/lib/access';
import type { PageKey } from '@/lib/page-permissions';
import {dateWindow} from '@/lib/studio/date-window';
import type {Dataset} from '@/lib/studio/model';
import type { Table,Source } from '@/lib/studio/model';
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
export async function GET(request:Request){try{const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required'},{status:401});const permissions=await Promise.all(Object.entries(keys).map(async([source,key])=>({source,access:await pageAccess(user.email,key)})));const assignAccess=await pageAccess(user.email,'marketing.assign');const params=new URL(request.url).searchParams;const assigning=params.get('mode')==='assign';const joinAccess=await pageAccess(user.email,'marketing.join_tour');const projectAccess=permissions.find(p=>p.source==='Project')!.access;const allowed=permissions.filter(p=>p.access.view||p.source==='Project'&&joinAccess.view).map(p=>p.source);if(!allowed.length&&!(assigning&&assignAccess.edit))return NextResponse.json({error:'You do not have access to Studio sources'},{status:403});if(params.get('mode')==='team'){
  if(!permissions.find(p=>p.source==='Tracker')?.access.edit)return NextResponse.json({error:'Task assignment is not available for your account'},{status:403});
  const result=await call({action:'v3.readRecords',sheet:'Team Directory',limit:500,includeSchema:false}) as {headers:string[];rows:Array<{values:string[]}>};
  const name=result.headers.indexOf('Display Name'),email=result.headers.findIndex(h=>/^(email|email address)$/i.test(h));
  return NextResponse.json({team:result.rows.map(row=>({name:row.values[name]||'',email:row.values[email]||''})).filter(person=>person.name)},{headers:{'Cache-Control':'no-store'}});
 }
 if((params.get('mode')==='create'||assigning)&&params.get('source')!=='Tracker'){
  const source=params.get('source') as Source;
  if(!keys[source])return NextResponse.json({error:'Unknown source'},{status:400});
  if(!(assigning&&assignAccess.edit)&&(!allowed.includes(source)||!permissions.find(p=>p.source===source)?.access.edit&&!(source==='Project'&&joinAccess.edit)))return NextResponse.json({error:'You cannot create this record type'},{status:403});
  const schema=await call({action:'v3.schema',sheet:source}) as unknown as Table['schema'];
  return NextResponse.json({tables:{[source]:{sheet:source,schema,rows:[]}},currentUser:{email:user.email},assigneeNames:[],completedStatuses:['completed','done','posted'],syncedAt:new Date().toISOString(),permissions:{[source]:{view:true,edit:true}}},{headers:{'Cache-Control':'no-store'}});
 }
 const result=await call({action:'v4.studio',sheets:allowed,currentUserEmail:user.email}) as {tables?:Record<string,{schema:{headers:string[]};rows:Array<{values:string[]}>}>};if(!projectAccess.view&&result.tables?.Project){const t=result.tables.Project,i=t.schema.headers.indexOf('Project Type');t.rows=t.rows.filter(row=>row.values[i]==='Join Tour');}const scoped=params.has('start')||params.has('unscheduled')?dateWindow(result as unknown as Dataset,params.get('start')||'',params.get('end')||'',params.get('unscheduled')==='1'):result;return NextResponse.json({...scoped,currentUser:{email:user.email},permissions:Object.fromEntries(permissions.map(p=>[p.source,p.source==='Project'&&!projectAccess.view?joinAccess:p.access]))},{headers:{'Cache-Control':'no-store'}});}catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Could not load Studio'},{status:502});}}
export async function POST(request:Request){try{const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required'},{status:401});const body=await request.json() as {sheet:Source;id?:string;changes?:Record<string,unknown>;expectedValues?:Record<string,string>;requestId?:string;intent?:string;externalAssignment?:boolean};const key=keys[body.sheet];if(!key)return NextResponse.json({error:'Unknown source'},{status:400});const permission=await pageAccess(user.email,key);const external=body.externalAssignment===true&&!body.id&&body.sheet!=='Tracker';if(external&&(await pageAccess(user.email,'marketing.assign')).edit)permission.edit=true;if(!permission.edit&&body.sheet==='Project'){const join=await pageAccess(user.email,'marketing.join_tour');if(join.edit){const result=await call({action:'v4.studio',sheets:['Project']}) as {tables:{Project:{schema:{headers:string[]};rows:Array<{id:string;values:string[]}>}}};const table=result.tables.Project,index=table.schema.headers.indexOf('Project Type');const current=body.id?table.rows.find(row=>row.id===body.id)?.values[index]:body.changes?.['Project Type'];if(current==='Join Tour'&&(!body.changes?.['Project Type']||body.changes['Project Type']==='Join Tour'))permission.edit=true;}}if(!permission.edit)return NextResponse.json({error:'This record is read only for your account'},{status:403});if(external&&body.sheet==='Planner'&&body.changes?.['Prior/Status'])return NextResponse.json({error:'Content status is managed by the marketing team'},{status:403});if(external&&['Planner','Exhibition'].includes(body.sheet)){const schema=await call({action:'v3.schema',sheet:body.sheet}) as unknown as Table['schema'];const field=schema.fields.find(f=>f.name==='Assigned by'&&f.editable&&!f.formulaControlled);if(field){const sender=user.fullName||user.email;body.changes={...body.changes,'Assigned by':!field.options?.length||field.options.includes(sender)?sender:body.changes?.['Assigned by']||''};}}return NextResponse.json(await call({action:'v4.writeRecord',sheet:body.sheet,id:body.id,changes:body.changes,expectedValues:body.expectedValues,requestId:body.requestId,intent:body.intent}));}catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Could not save record'},{status:502});}}
