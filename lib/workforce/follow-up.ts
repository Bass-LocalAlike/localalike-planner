import type {Assignment} from './model';

type SourceTask={id:string;title:string;brief?:string;parentId?:string;parentSource?:string;assignment:Assignment};
type Parent={id:string;source:string;title:string};

/** Build an editable new assignment; never copy execution or approval state. */
export function followUpDraft(task:SourceTask,parents:Parent[]){
 const linked=parents.find(p=>p.id===task.parentId&&p.source===task.parentSource);
 const nextAction=(task.assignment.lifecycle?.nextAction||task.assignment.planning?.nextAction||'').slice(0,500);
 const sections=[
  `Continue from task ${task.id}: ${task.title}`,
  linked?`Related ${linked.source==='Project'?'project':'content'}: ${linked.title} (${linked.id})`:'',
  nextAction?`Suggested next action:\n${nextAction}`:'',
  task.assignment.deliverable?.text?`Previous saved outcome:\n${task.assignment.deliverable.text.slice(0,2000)}`:'',
  !task.assignment.deliverable?.text&&task.assignment.lifecycle?.reason?`Previous saved result:\n${task.assignment.lifecycle.reason.slice(0,2000)}`:'',
  task.assignment.deliverable?.url?`Previous deliverable: ${task.assignment.deliverable.url.slice(0,1000)}`:'',
  task.brief?`Previous brief and acceptance criteria:\n${task.brief.slice(0,2500)}`:'',
 ];
 return {title:`Follow-up: ${task.title}`.slice(0,200),brief:sections.filter(Boolean).join('\n\n').slice(0,6000),parent:linked?`${linked.source}:${linked.id}`:'',nextAction};
}
