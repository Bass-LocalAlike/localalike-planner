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
import {activeProject,groupDepartments,uniqueContacts,withExternal,type AssignOptions,type AssignPerson,type Membership} from '@/lib/work/assign-options';
const headers={'Cache-Control':'private, no-store'};
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
type Directory=Parameters<typeof directoryContacts>[0];
type Profiles=Map<string,{displayName?:string;department?:string;otherDepartments?:string[];team?:string}>;

async function contacts(email:string):Promise<AssignPerson[]>{
 const d=await callStudio({action:'v3.readRecords',sheet:'Team Directory',limit:500,includeSchema:true,currentUserEmail:email}) as unknown as Directory;
 return uniqueContacts(directoryContacts(d).map(c=>({name:c.name,email:c.email.toLowerCase()})));
}
async function profiles():Promise<Profiles>{const {allProfiles}=await import('@/lib/people/store');return await allProfiles().catch(()=>new Map()) as Profiles;}
/** Everyone who can open a project, except the company owner, who reaches every project. Expired grants are left out. */
async function projectPeople(project:string,includeOwner:boolean){
 const [{listCollaborators},{OWNER_EMAIL}]=await Promise.all([import('@/lib/projects/function-access-store'),import('@/lib/access')]);
 return (await listCollaborators(project)).collaborators.filter(c=>!c.expired&&(includeOwner||c.email.toLowerCase()!==OWNER_EMAIL)).map(c=>c.email.toLowerCase());
}
/** Saved department (profile first, then the Employee Directory) and department heads. */
async function savedMemberships(people:Profiles):Promise<Membership[]>{
 const [{companyRecords},{listHeadPolicies}]=await Promise.all([import('@/lib/company/store'),import('@/lib/assignments/head-store')]);
 const [legacy,heads]=await Promise.all([companyRecords('directory').catch(()=>[]),listHeadPolicies().catch(()=>[])]);
 const out:Membership[]=[];
 const old=new Map((legacy as unknown as Array<{fields:{email?:string;department?:string}}>).filter(r=>r.fields?.email).map(r=>[r.fields.email!.trim().toLowerCase(),r.fields.department||'']));
 for(const email of new Set([...people.keys(),...old.keys()])){
  const department=people.get(email)?.department||old.get(email)||'';if(department)out.push({email,department,role:'member',...(people.get(email)?.team?{team:people.get(email)!.team}:{})});
  for(const other of people.get(email)?.otherDepartments||[])out.push({email,department:other,role:'member'});
 }
 for(const head of heads)if(head.effective)for(const department of head.departments)out.push({email:head.email,department,role:'lead'});
 return out;
}
const nameOf=(people:Profiles)=>(email:string)=>people.get(email)?.displayName||'';

export async function GET(request:Request){try{
 const user=await getChatGPTUser();if(!user)return json({error:'Sign in required.'},401);
 const [tasks,marketing]=await Promise.all([pageAccess(user.email,'workspace.tasks'),pageAccess(user.email,'marketing.tasks')]);
 if(!tasks.view&&!marketing.view)return json({error:'Task access required.'},403);
 const scope=await getProjectScope(user.email),project=new URL(request.url).searchParams.get('project');
 if(project){
  // Everyone who can open this project, including external and project-only members outside the Team Directory.
  if(project.length>100||!allowsProject(scope,project))return json({error:'Project access is not assigned.'},403);
  const [emails,directory,people]=await Promise.all([projectPeople(project,true),contacts(user.email),profiles()]);
  const allowed=new Set(emails);
  return json({people:withExternal(directory.filter(p=>allowed.has(p.email)),emails,nameOf(people)).filter(p=>allowed.has(p.email))});
 }
 const data=await callStudio({action:'v4.studio',sheets:['Project','Tracker'],currentUserEmail:user.email}) as unknown as Dataset;
 const t=data.tables.Project;
 const active=(t?.rows||[]).filter(r=>allowsProject(scope,r.id)&&activeProject(value(t!,r,'Status')));
 const projects=active.map(r=>({id:r.id,title:value(t!,r,'Project Name')||value(t!,r,'Event / Exhibition Name')||r.id})).sort((a,b)=>a.title.localeCompare(b.title));
 const staff=scope===null;
 const canAssignAi=staff&&marketing.edit;
 if(!staff)return json({projects,canAssignAi,departments:[]} satisfies AssignOptions);
 // People on a project are listed under the department responsible for that project.
 const {projectSettingsIndex}=await import('@/lib/projects/store');
 const people=await profiles();
 const [directory,saved,settings]=await Promise.all([contacts(user.email),savedMemberships(people),projectSettingsIndex(active.map(r=>({id:r.id,type:value(t!,r,'Project Type')}))).catch(()=>({settings:{} as Record<string,{department?:string}>}))]);
 const {departmentAlias}=await import('@/lib/work/team-policy');
 for(const p of projects){const d=departmentAlias(settings.settings[p.id]?.department);if(d)(p as {department?:string}).department=d;}
 const viaProject=(await Promise.all(projects.map(async p=>{const department=settings.settings[p.id]?.department;if(!department)return [];return (await projectPeople(p.id,false).catch(()=>[])).map(email=>({email,department,role:'project' as const,via:p.title}));}))).flat();
 const everyone=withExternal(directory,viaProject.map(m=>m.email),nameOf(people));
 const body:AssignOptions={projects,canAssignAi,departments:groupDepartments(everyone,[...saved,...viaProject],canAssignAi?agentDepartments(data):{})};
 return json(body);
}catch{return json({error:'Assignment options could not be loaded. Retry.'},502);}}
