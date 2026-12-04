import type {ExecutionTask} from '../assignments/execution';
import type {WorkItem} from './model';
export function executionWork(task:ExecutionTask):WorkItem{return {key:'work.task:'+task.id,kind:'work.task',label:'Task',department:task.department,title:task.title,status:task.status,owner:task.ownerEmail,ownerEmail:task.ownerEmail,start:task.dueDate,end:task.dueDate,source:{system:'Local Alike',table:'Tasks',id:task.id,href:'/my-tasks?task='+encodeURIComponent(task.id)},parent:{table:'Request',id:task.requestId},origin:task.origin,requestId:task.requestId};}
