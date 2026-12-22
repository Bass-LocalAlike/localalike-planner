import {editorSections} from '../project-access-policy';
import 'server-only';
import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess,getProjectScope,directProjects} from '@/lib/access';
import {callStudio} from './server';
import {projectCategory,value,type Dataset} from './model';
import {projectKind} from './project-scope';
import {projectGrant} from '@/lib/projects/function-access-store';
import {canChange,canSee,type Levels,type ProjectFunction} from '@/lib/projects/function-access';
/** The functions each project panel serves, for collaborators on a project grant. Anything not listed stays closed to them. */
const PANEL_FUNCTIONS:Record<string,ProjectFunction[]>={'/api/studio/project-team':['team'],'/api/studio/project-settings':['timeline','partners','documents','content'],'/api/projects/links':['content','tasks'],'/api/projects/finance':['budget','finance']};
export class TeamError extends Error {constructor(message:string,readonly status=400){super(message);}}
export async function projectTeamAccess(request:Request,write=false){const user=await getChatGPTUser();if(!user)throw new TeamError('Sign in required.',401);if(write&&request.headers.get('origin')!==new URL(request.url).origin)throw new TeamError('Open the team map from Planner.',403);const q=new URL(request.url).searchParams,id=q.get('project')||'',kind=projectKind(q.get('kind'));if(!id||id.length>100||!kind)throw new TeamError('Choose a saved project.');const sections=editorSections(await directProjects?.(user.email)||[],id),direct=sections.edit;
 let levels:Levels|null=null;
 if(direct){
  // Project grants follow per-function access (lib/projects/function-access). Each panel names the functions it serves.
  const grant=await projectGrant(user.email,id);
  if(!grant||grant.expired)throw new TeamError('Project access is not assigned.',403);
  levels=grant.levels;
  const need=PANEL_FUNCTIONS[new URL(request.url).pathname];
  if(!need||!need.some(f=>write?canChange(levels,f):canSee(levels,f)))throw new TeamError('Restricted section.',403);
 }
 const scope=await getProjectScope(user.email);if(!direct&&scope!==null&&!scope.includes(id))throw new TeamError('Project access is not assigned.',403);const legacyPermission=await pageAccess(user.email,kind==='Join-Tour'?'marketing.join_tour':kind==='Exhibitions'?'marketing.exhibitions':'marketing.projects');const organization=await pageAccess(user.email,'workspace.projects');const permission={...legacyPermission,view:!!direct||legacyPermission.view||organization.view,edit:direct?!!levels&&PANEL_FUNCTIONS[new URL(request.url).pathname]!.some(f=>canChange(levels,f)):legacyPermission.edit||organization.edit};if(write?!permission.edit:!permission.view)throw new TeamError('Project access is not assigned.',403);const data=await callStudio({action:'v4.studio',sheets:['Project'],currentUserEmail:user.email},2,undefined,direct?id:undefined) as unknown as Dataset,t=data.tables.Project,matches=t?.rows.filter(r=>r.id===id)||[];if(!t||matches.length!==1||projectCategory(value(t,matches[0],'Project Type'))!==kind)throw new TeamError('Project unavailable or duplicated.',404);if(!env.DB)throw new TeamError('Team storage is unavailable.',503);await env.DB.prepare('CREATE TABLE IF NOT EXISTS project_team_maps (project_id TEXT NOT NULL, kind TEXT NOT NULL, revision INTEGER NOT NULL, people_json TEXT NOT NULL, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(project_id,kind))').run();return {id,kind,user,direct,levels,permission,projectType:value(t,matches[0],'Project Type'),db:env.DB};}
