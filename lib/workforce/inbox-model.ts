import type {ProfileId} from './model';
import type {TaskNotice} from './notices';
export type InboxNotice=TaskNotice&{threadId:string;category:'needs'|'updates';tone:'question'|'approval'|'blocker'|'overdue'|'update';profile?:ProfileId;deadline?:string;deadlineLabel?:string;deferredUntil?:string;read?:boolean;history?:boolean;dismissed?:boolean;restoreable?:boolean};
export function inboxNotice(n:TaskNotice):InboxNotice{return {...n,threadId:n.threadId||n.taskId+':'+(n.questionRef?'question:'+n.questionRef:n.kind==='approval'?'approval':n.kind==='result'?'update':'task'),category:n.category||((n.questionRef||n.kind==='approval'||!n.kind)?'needs':'updates'),tone:n.overdue?'overdue':n.tone||((n.questionRef)?'question':n.kind==='approval'?'approval':'update')};}
