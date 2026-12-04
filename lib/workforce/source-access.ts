import {pageAccess,getProjectScope} from '../access';
import {allowsProject} from '../project-access-policy';
import {projectCategory,value,type Dataset,type RecordRow} from '../studio/model';
/** Filter before returning task text, attachments, questions or notification snippets. */
export async function accessibleTaskRows(data:Dataset,email:string):Promise<RecordRow[]>{
 const table=data.tables.Tracker;if(!table)return [];
 const [scope,content,projects,exhibitions,tours]=await Promise.all([getProjectScope(email),pageAccess(email,'marketing.content_studio'),pageAccess(email,'marketing.projects'),pageAccess(email,'marketing.exhibitions'),pageAccess(email,'marketing.join_tour')]);
 const project=data.tables.Project,planner=data.tables.Planner;
 return table.rows.filter(row=>{const source=value(table,row,'Related Record Type'),id=value(table,row,'Content Reference / Planner Row');if(source==='Content')return scope===null&&content.view&&!!planner?.rows.some(r=>r.id===id);if(source!=='Project'||!allowsProject(scope,id))return false;const parent=project?.rows.find(r=>r.id===id);if(!parent||!project)return false;const kind=projectCategory(value(project,parent,'Project Type'));return kind==='Exhibitions'?exhibitions.view:kind==='Join-Tour'?tours.view:kind==='Projects'?projects.view:false;});
}
