import {env} from 'cloudflare:workers';
import {oncePerDatabase} from '../once-per-database';
import {createHash} from 'node:crypto';
import {inboxNotice,type InboxNotice} from './inbox-model';
import type {TaskNotice} from './notices';
async function database(){if(!env.DB)throw Error('Inbox sync unavailable');const db=env.DB;await oncePerDatabase(db,'notification_inbox',async()=>{await db.prepare('CREATE TABLE IF NOT EXISTS notification_inbox (member TEXT NOT NULL,thread TEXT NOT NULL,task TEXT NOT NULL,version TEXT NOT NULL,payload TEXT NOT NULL,seen TEXT NOT NULL DEFAULT \'\',dismissed TEXT NOT NULL DEFAULT \'\',deferred INTEGER NOT NULL DEFAULT 0,resolved INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL,PRIMARY KEY(member,thread))').run();await db.prepare('CREATE INDEX IF NOT EXISTS notification_inbox_member_updated ON notification_inbox(member,updated)').run();});return db;}
const member=(email:string)=>createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
type Row={thread:string;task:string;version:string;payload:string;seen:string;dismissed:string;deferred:number;resolved:number;updated:number};
export async function syncInbox(email:string,source:TaskNotice[],allowed:Set<string>,now=Date.now()){
 const db=await database(),actor=member(email),active=new Set<string>();
 for(const input of source){const n=inboxNotice(input);if(!allowed.has(n.taskId)||active.has(n.threadId))continue;active.add(n.threadId);await db.prepare('INSERT INTO notification_inbox (member,thread,task,version,payload,updated) VALUES (?,?,?,?,?,?) ON CONFLICT(member,thread) DO UPDATE SET task=excluded.task,version=excluded.version,payload=excluded.payload,resolved=0,updated=excluded.updated WHERE excluded.updated>=notification_inbox.updated').bind(actor,n.threadId,n.taskId,n.id,JSON.stringify(n),now).run();}
 const all=await db.prepare('SELECT thread,task,version,payload,seen,dismissed,deferred,resolved,updated FROM notification_inbox WHERE member=? ORDER BY updated DESC LIMIT 500').bind(actor).all<Row>();
 const notices:InboxNotice[]=[],history:InboxNotice[]=[];
 for(const row of all.results||[]){if(!allowed.has(row.task))continue;let n:InboxNotice;try{n=JSON.parse(row.payload);}catch{continue;}const resolved=row.updated>now?!!row.resolved:!active.has(row.thread);if(resolved&&!row.resolved)await db.prepare('UPDATE notification_inbox SET resolved=1,updated=? WHERE member=? AND thread=? AND updated<=?').bind(now,actor,row.thread,now).run();n={...n,read:row.seen===row.version,dismissed:row.dismissed===row.version,history:resolved||row.dismissed===row.version,restoreable:!resolved&&row.dismissed===row.version};if(n.history){history.push(n);continue;}const until=Math.max(row.deferred,Date.parse(n.deferredUntil||'')||0);if(until>now){n.deferredUntil=new Date(until).toISOString();n.history=true;n.restoreable=row.deferred>now&&!(Date.parse(n.deferredUntil||'')>row.deferred);history.push(n);continue;}notices.push(n);}
 return {notices:notices.sort((a,b)=>Number(b.overdue)-Number(a.overdue)||Number(b.category==='needs')-Number(a.category==='needs')),history:history.slice(0,100),syncAvailable:true};
}
export async function updateInbox(email:string,body:{threadId?:unknown;version?:unknown;action?:unknown;hours?:unknown;until?:unknown},now=Date.now()){
 if(typeof body.threadId!=='string'||body.threadId.length>300||typeof body.version!=='string'||body.version.length>500)throw Error('Choose an existing inbox item.');
 const db=await database(),actor=member(email),row=await db.prepare('SELECT thread,task,version,payload,seen,dismissed,deferred,resolved,updated FROM notification_inbox WHERE member=? AND thread=?').bind(actor,body.threadId).first<Row>();if(!row||row.version!==body.version)throw Error('This item changed. Refresh your inbox.');
 const notice=JSON.parse(row.payload) as InboxNotice;
 if(body.action==='read')await db.prepare('UPDATE notification_inbox SET seen=? WHERE member=? AND thread=? AND version=?').bind(row.version,actor,row.thread,row.version).run();
 else if(body.action==='dismiss'){if(notice.category==='needs'&&!row.resolved)throw Error('Answer or review this decision; reading does not resolve it.');await db.prepare('UPDATE notification_inbox SET dismissed=? WHERE member=? AND thread=? AND version=?').bind(row.version,actor,row.thread,row.version).run();}
 else if(body.action==='defer'){if(row.resolved||!Number.isFinite(body.until)||Number(body.until)<=now||Number(body.until)>now+72*3600000+60000)throw Error('Choose a future reminder.');await db.prepare('UPDATE notification_inbox SET deferred=? WHERE member=? AND thread=? AND version=?').bind(Number(body.until),actor,row.thread,row.version).run();}
 else if(body.action==='restore'){if(row.resolved)throw Error('This update is no longer current.');await db.prepare('UPDATE notification_inbox SET dismissed=\'\',deferred=0 WHERE member=? AND thread=? AND version=?').bind(actor,row.thread,row.version).run();}
 else throw Error('Unsupported inbox action.');return {ok:true};
}
