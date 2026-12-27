import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {callStudio} from '@/lib/studio/server';
import {directory,peopleCaps} from '@/lib/people/directory';
import {listMembers,OWNER_EMAIL} from '@/lib/access';
import {accessRefusal,blocksAccess,cleanProfile,emailOf,reportingLoop} from '@/lib/people/model';
import {orderUnits,PeopleError,saveProfile,saveUnit,seedUnits} from '@/lib/people/store';

const headers={'Cache-Control':'no-store'};
// A person's profile key: their work email, or their directory ID when the directory has no email for them.
const keyOf=(person:{email:string;teamId?:string|null})=>person.email||(person.teamId?'team:'+person.teamId:'');
const failure=(error:unknown)=>NextResponse.json({error:error instanceof PeopleError?error.message:error instanceof Error&&/Duplicate team email/.test(error.message)?error.message:'People directory unavailable.'},{status:error instanceof PeopleError?error.status:502,headers});
async function caller(){const user=await getChatGPTUser();if(!user)throw new PeopleError('Sign in required.',401);return {user,caps:await peopleCaps(user.email)};}

export async function GET(){try{
 const {caps}=await caller();
 if(!caps.see)throw new PeopleError('The people directory is not available for your account.',403);
 const data=await directory(caps);
 // Projects for access: each with its status and lead department, so the list can show active projects by department.
 let projects:{id:string;name:string;active:boolean;department:string}[]=[];
 if(caps.access){const source=await callStudio({action:'v4.studio',sheets:['Project']}) as unknown as {tables:{Project:{rows:{id:string;values:string[]}[];schema:{headers:string[]}}}},table=source.tables.Project,h=table.schema.headers,column=h.indexOf('Project Name'),status=h.indexOf('Status'),type=h.indexOf('Project Type');
  const rows=table.rows.filter(row=>/^PRJ/.test(row.id));
  const settings=await (await import('@/lib/projects/store')).projectSettingsIndex(rows.map(row=>({id:row.id,type:type<0?'':String(row.values[type]||'')}))).then(r=>r.settings as Record<string,{department?:string}>).catch(()=>({} as Record<string,{department?:string}>));
  projects=rows.map(row=>({id:row.id,name:row.values[column]||row.id,active:!/complete|done|cancel|archiv|closed|finished/i.test(String(status<0?'':row.values[status]||'')),department:settings[row.id]?.department||''}));}
 // AI members sit in the same departments as people. If the saved charter cannot be read, people still load.
 const agents=await callStudio({action:'v4.studio',sheets:['Tracker']}).then(async source=>(await import('@/lib/workforce/roster')).aiRoster(source as never)).catch(()=>[]);
 return NextResponse.json({...data,projects,agents,me:caps.email,role:caps.role,can:{access:caps.access,org:caps.org,admin:caps.admin}},{headers});
}catch(error){return failure(error);}}

export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin)throw new PeopleError('Open this action from Planner.',403);
 const {caps}=await caller();
 // Organization facts are HR's to change. Holding access management alone does not include them, and the reverse.
 if(!caps.org)throw new PeopleError('Only people who manage the employee directory can change the organization.',403);
 const body=await request.json().catch(()=>null) as {action?:string;email?:string;fields?:unknown;unit?:Record<string,unknown>;ids?:unknown}|null;
 if(body?.action==='organization'){
  const email=emailOf(body.email);if(!/^\S+@\S+\.\S+$/.test(email)&&!/^team:[\w.-]{1,80}$/.test(email))throw new PeopleError('Choose a person.');
  const patch=cleanProfile(body.fields,'org'),{people}=await directory(caps);
  const current=people.find(person=>keyOf(person)===email);if(!current)throw new PeopleError('Person not found.',404);
  // Inactive and Resigned stop someone signing in, so moving in or out of them is an access change with its own rules.
  if(patch.status!==undefined&&blocksAccess(patch.status)!==blocksAccess(current.status)){
   const member=(await listMembers()).find(m=>m.email.toLowerCase()===email);
   const refused=accessRefusal({email:caps.email,role:caps.role,permissions:null},OWNER_EMAIL,{email,role:member?.role},null);
   if(refused)throw new PeopleError(refused,403);
   if(member&&!blocksAccess(patch.status)&&!caps.access&&!caps.admin)throw new PeopleError('Only people who manage access can let a suspended account sign in again.',403);
  }
  if(patch.manager!==undefined&&patch.manager){
   if(!people.some(person=>person.email===patch.manager))throw new PeopleError('Choose a reporting manager from the directory.');
   if(reportingLoop(Object.fromEntries(people.map(person=>[person.email,person.manager])),email,patch.manager))throw new PeopleError('That would make a reporting loop: this manager already reports, directly or indirectly, to this person.',409);
  }
  await saveProfile(email,patch,caps.email,'organization');
 }else if(body?.action==='profile'){
  // The owner and HR can correct someone's name, contact and introduction; the person can still change them in My profile.
  const email=emailOf(body.email),patch=cleanProfile(body.fields,'hr'),{people}=await directory(caps);
  if(!people.some(person=>keyOf(person)===email))throw new PeopleError('Person not found.',404);
  await saveProfile(email,patch,caps.email,'profile');
 }else if(body?.action==='unit'){await seedUnits(caps.email);await saveUnit(body.unit||{},caps.email);}
 else if(body?.action==='seed'){await seedUnits(caps.email);}
 else if(body?.action==='order'){if(!Array.isArray(body.ids)||body.ids.some(id=>typeof id!=='string'))throw new PeopleError('Check the order.');await orderUnits(body.ids as string[],caps.email);}
 else throw new PeopleError('Unknown action.');
 return NextResponse.json({ok:true,...await directory(caps)},{headers});
}catch(error){return failure(error instanceof Error&&!(error instanceof PeopleError)&&/^(Only an administrator|Not an organization|Not a profile|Choose|Enter|List|Check)/.test(error.message)?new PeopleError(error.message):error);}}
