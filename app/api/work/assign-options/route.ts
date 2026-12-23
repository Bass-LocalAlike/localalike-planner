// Options for "Add step → Task": people by department or by active project, and AI agents by department.
// Read-only. Accounts limited to selected projects never see the staff directory: they get their projects only.
import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess,getProjectScope} from '@/lib/access';
import {allowsProject} from '@/lib/project-access-policy';
import {callStudio} from '@/lib/studio/server';
import {value,type Dataset} from '@/lib/studio/model';
import {directoryContacts} from '@/lib/workforce/email';
import {agentDepartments} from '@/lib/workforce/task-agent';
import {activeProject,groupDepartments,uniqueContacts,type AssignOptions,type AssignPerson} from '@/lib/work/assign-options';
const headers={'Cache-Control':'private, no-store'};
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
type Directory=Parameters<typeof directoryContacts>[0];

async function contacts(email:string):Promise<AssignPerson[]>{
 const d=await callStudio({action:'v3.readRecords',sheet:'Team Directory',limit:500,includeSchema:true,currentUserEmail:email}) as unknown as Directory;
 return uniqueContacts(directoryContacts(d).map(c=>({name:c.name,email:c.email.toLowerCase()})));
}
async function departmentOf():Promise<(email:string)=>string>{
 const [{allProfiles},{companyRecords}]=await Promise.all([import('@/lib/people/store'),import('@/lib/company/store')]);
 const [profiles,legacy]=await Promise.all([allProfiles().catch(()=>new Map()),companyRecords('directory').catch(()=>[])]);
 const old=new Map((legacy as unknown as Array<{fields:{email?:string;department?:string}}>).filter(r=>r.fields?.email).map(r=>[r.fields.email!.trim().toLowerCase(),r.fields.department||'']));
 return email=>(profiles as Map<string,{department?:string}>).get(email)?.department||old.get(email)||'';
}

export async function GET(request:Request){try{
 const user=await getChatGPTUser();if(!user)return json({error:'Sign in required.'},401);
 const [tasks,marketing]=await Promise.all([pageAccess(user.email,'workspace.tasks'),pageAccess(user.email,'marketing.tasks')]);
 if(!tasks.view&&!marketing.view)return json({error:'Task access required.'},403);
 const scope=await getProjectScope(user.email),project=new URL(request.url).searchParams.get('project');
 if(project){
  // People who can open this project (grants, owners, inherited access) and are in the Team Directory.
  if(project.length>100||!allowsProject(scope,project))return json({error:'Project access is not assigned.'},403);
  const [{listCollaborators},people]=await Promise.all([import('@/lib/projects/function-access-store'),contacts(user.email)]);
  const allowed=new Set((await listCollaborators(project)).collaborators.filter(c=>!c.expired).map(c=>c.email.toLowerCase()));
  return json({people:people.filter(p=>allowed.has(p.email))});
 }
 const data=await callStudio({action:'v4.studio',sheets:['Project','Tracker'],currentUserEmail:user.email}) as unknown as Dataset;
 const t=data.tables.Project;
 const projects=(t?.rows||[]).filter(r=>allowsProject(scope,r.id)&&activeProject(value(t!,r,'Status'))).map(r=>({id:r.id,title:value(t!,r,'Project Name')||value(t!,r,'Event / Exhibition Name')||r.id})).sort((a,b)=>a.title.localeCompare(b.title));
 const staff=scope===null;
 const canAssignAi=staff&&marketing.edit;
 const body:AssignOptions={projects,canAssignAi,departments:staff?groupDepartments(await contacts(user.email),await departmentOf(),canAssignAi?agentDepartments(data):{}):[]};
 return json(body);
}catch{return json({error:'Assignment options could not be loaded. Retry.'},502);}}
