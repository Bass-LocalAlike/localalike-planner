import {env} from 'cloudflare:workers';
import {createHash} from 'node:crypto';
import type {Dataset} from '../studio/model';
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
export class JournalConflict extends Error {readonly status=409;}
const prefix='[AI-WORKFORCE:v1]\n';
type Head={task:string;revision:number;base_hash:string;metadata:string;event_hashes:string};
let ready:Promise<unknown>|undefined;
async function database(){const db=env.DB;if(!db)throw Error('Conversation database unavailable. Your original save is retained.');ready??=db.batch([
 db.prepare('CREATE TABLE IF NOT EXISTS workforce_journal_heads (task TEXT PRIMARY KEY,revision INTEGER NOT NULL,base_hash TEXT NOT NULL,metadata TEXT NOT NULL,event_hashes TEXT NOT NULL)'),
 db.prepare('CREATE TABLE IF NOT EXISTS workforce_journal_events (task TEXT NOT NULL,event_hash TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(task,event_hash))'),
 db.prepare('CREATE TABLE IF NOT EXISTS workforce_journal_receipts (request TEXT PRIMARY KEY,task TEXT NOT NULL,actor TEXT NOT NULL,fingerprint TEXT NOT NULL,revision INTEGER NOT NULL,metadata TEXT NOT NULL,event_hashes TEXT NOT NULL)'),
]);try{await ready;}catch(e){ready=undefined;throw e;}return db;}
export const journalAvailable=()=>!!env.DB;
const revision=(n:number,base:string)=>'journal:'+n+':'+base;
export async function overlayJournals(data:Dataset){if(!env.DB||!data.tables?.Tracker)return data;const db=await database(),table=data.tables.Tracker,index=table.schema.headers.indexOf('Remarks');if(index<0)return data;
 const heads=await db.prepare('SELECT task,revision,base_hash,metadata,event_hashes FROM workforce_journal_heads').all<Head>(),byTask=new Map((heads.results||[]).map(h=>[h.task,h]));
 const stored=new Map<string,Map<string,unknown>>(),visible=table.rows.filter(row=>byTask.has(row.id)).map(row=>row.id);
 for(let start=0;start<visible.length;start+=80){const ids=visible.slice(start,start+80),records=await db.prepare('SELECT task,event_hash,payload FROM workforce_journal_events WHERE task IN ('+ids.map(()=>'?').join(',')+')').bind(...ids).all<{task:string;event_hash:string;payload:string}>();for(const e of records.results||[]){if(!stored.has(e.task))stored.set(e.task,new Map());stored.get(e.task)!.set(e.event_hash,JSON.parse(e.payload));}}
 for(const row of table.rows){const base=String(row.values[index]||''),head=byTask.get(row.id);if(!base.startsWith(prefix)){if(head)throw Error('Archived task history changed outside the app. Reconcile its history before saving.');continue;}const digest=hash(base);row.workforceBaseRaw=base;row.workforceRevision=revision(head?.revision||0,digest);
 if(!head)continue;if(head.base_hash!==digest)throw Error('Archived task history changed outside the app. Reconcile its history before saving.');
 const events=stored.get(row.id)||new Map(),refs=JSON.parse(head.event_hashes) as string[];
 if(refs.some(ref=>!events.has(ref)))throw Error('Conversation history is incomplete. Your saved records are retained.');
 row.values[index]=prefix+JSON.stringify({...JSON.parse(head.metadata),events:refs.map(ref=>events.get(ref))});
 }return data;}
export async function writeJournal(body:Record<string,unknown>){const db=await database(),task=String(body.id||''),request=String(body.requestId||''),actor=String(body.actorEmail||''),fingerprint=String(body.workforceFingerprint||''),token=String(body.workforceRevision||''),base=String(body.workforceBaseRaw||''),changes=body.changes as Record<string,string>;
 if(!/^T[0-9]+$/.test(task)||!request||!actor||!fingerprint||!base.startsWith(prefix)||!changes?.Remarks?.startsWith(prefix)||Object.keys(changes).some(k=>k!=='Remarks'))throw Error('Invalid conversation write.');
 const parsed=/^journal:(\d+):([a-f0-9]{64})$/.exec(token);if(!parsed||parsed[2]!==hash(base))throw Error('Refresh this conversation before saving.');
 const previous=await db.prepare('SELECT task,actor,fingerprint,revision FROM workforce_journal_receipts WHERE request=?').bind(request).first<{task:string;actor:string;fingerprint:string;revision:number}>();
 if(previous){if(previous.task!==task||previous.actor!==actor||previous.fingerprint!==fingerprint)throw new JournalConflict('Request ID already used for different work.');return {ok:true,id:task,replayed:true};}
 const assignment=JSON.parse(changes.Remarks.slice(prefix.length)),{events,...metadata}=assignment;if(!Array.isArray(events))throw Error('Invalid conversation events.');const payloads=events.map((event:unknown)=>JSON.stringify(event)),refs=payloads.map(hash),next=Number(parsed[1])+1;
 // Content-addressed events are append-only. Staged events from a losing CAS never become visible.
 for(let start=0;start<payloads.length;start+=80)await db.batch(payloads.slice(start,start+80).map((payload:string,i:number)=>db.prepare('INSERT OR IGNORE INTO workforce_journal_events(task,event_hash,payload) VALUES (?,?,?)').bind(task,refs[start+i],payload)));
 const meta=JSON.stringify(metadata),list=JSON.stringify(refs);
 await db.batch([
 db.prepare('INSERT OR IGNORE INTO workforce_journal_receipts(request,task,actor,fingerprint,revision,metadata,event_hashes) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM workforce_journal_heads WHERE task=? AND revision=? AND base_hash=?) OR (?=0 AND NOT EXISTS(SELECT 1 FROM workforce_journal_heads WHERE task=?))').bind(request,task,actor,fingerprint,next,meta,list,task,Number(parsed[1]),parsed[2],Number(parsed[1]),task),
 db.prepare('INSERT INTO workforce_journal_heads(task,revision,base_hash,metadata,event_hashes) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM workforce_journal_receipts WHERE request=? AND task=? AND actor=? AND fingerprint=? AND revision=?) ON CONFLICT(task) DO UPDATE SET revision=excluded.revision,metadata=excluded.metadata,event_hashes=excluded.event_hashes WHERE workforce_journal_heads.revision=? AND workforce_journal_heads.base_hash=excluded.base_hash').bind(task,next,parsed[2],meta,list,request,task,actor,fingerprint,next,Number(parsed[1])),
 ]);
 const receipt=await db.prepare('SELECT task,actor,fingerprint,revision FROM workforce_journal_receipts WHERE request=?').bind(request).first<{task:string;actor:string;fingerprint:string;revision:number}>();if(!receipt||receipt.task!==task||receipt.actor!==actor||receipt.fingerprint!==fingerprint)throw new JournalConflict('This task changed. Refresh before applying your update.');return {ok:true,id:task};}
