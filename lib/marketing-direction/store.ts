import {env} from 'cloudflare:workers';
import {oncePerDatabase} from '../once-per-database';
import {DirectionError,KINDS,LINK_TYPES,NEEDS_APPROVER,NEXT,STATUSES,DEFAULT_SETTINGS,cleanData,id,type Data,type DirectionRecord,type Kind,type Link,type LinkType,type Review,type Settings,type Status} from './model';
type DB=D1Database;
// Additive tables only, prefixed md_. Every save also writes a version row, so earlier targets, approvals and reasons stay readable.
const SCHEMA=[
 'CREATE TABLE IF NOT EXISTS md_records (id TEXT PRIMARY KEY,kind TEXT NOT NULL,status TEXT NOT NULL,data TEXT NOT NULL,revision INTEGER NOT NULL,created_at TEXT NOT NULL,created_by TEXT NOT NULL,updated_at TEXT NOT NULL,updated_by TEXT NOT NULL)',
 'CREATE INDEX IF NOT EXISTS md_records_kind ON md_records(kind)',
 'CREATE TABLE IF NOT EXISTS md_versions (id TEXT PRIMARY KEY,record_id TEXT NOT NULL,revision INTEGER NOT NULL,status TEXT NOT NULL,data TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL,UNIQUE(record_id,revision))',
 'CREATE TABLE IF NOT EXISTS md_links (record_id TEXT NOT NULL,type TEXT NOT NULL,target_id TEXT NOT NULL,title TEXT NOT NULL,created_by TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(record_id,type,target_id))',
 'CREATE INDEX IF NOT EXISTS md_links_target ON md_links(type,target_id)',
];
export async function directionDb(db:DB|undefined=env.DB as DB|undefined):Promise<DB>{if(!db)throw new DirectionError('Marketing Direction storage is unavailable.',503);await oncePerDatabase(db,'marketing-direction-v1',()=>db.batch(SCHEMA.map(s=>db.prepare(s))));return db;}
const now=()=>new Date().toISOString();
type Row={id:string;kind:Kind;status:Status;data:string;revision:number;created_at:string;created_by:string;updated_at:string;updated_by:string};
const toRecord=(r:Row):DirectionRecord=>({id:r.id,kind:r.kind,status:r.status,data:JSON.parse(r.data) as Data,revision:r.revision,createdAt:r.created_at,createdBy:r.created_by,updatedAt:r.updated_at,updatedBy:r.updated_by});
const PREFIX:Record<Kind,string>={direction:'DIR',audience:'AUD',pillar:'PIL',milestone:'MIL',review:'REV',decision:'DEC',settings:'SET'};

export async function listRecords(db?:DB){const d=await directionDb(db);return ((await d.prepare('SELECT * FROM md_records ORDER BY created_at').all<Row>()).results||[]).map(toRecord);}
export async function readRecord(recordId:string,db?:DB){const d=await directionDb(db);const r=await d.prepare('SELECT * FROM md_records WHERE id=?').bind(recordId).first<Row>();return r?toRecord(r):null;}
export async function readSettings(db?:DB):Promise<Settings>{const r=await readRecord('SET-GLOBAL',db);return r?{...DEFAULT_SETTINGS,...(r.data as Settings)}:DEFAULT_SETTINGS;}
export async function listLinks(db?:DB):Promise<Link[]>{const d=await directionDb(db);return ((await d.prepare('SELECT record_id AS recordId,type,target_id AS targetId,title FROM md_links').all<Link>()).results||[]);}
export async function history(recordId:string,db?:DB){const d=await directionDb(db);return ((await d.prepare('SELECT revision,status,data,reason,actor,at FROM md_versions WHERE record_id=? ORDER BY revision DESC LIMIT 50').bind(recordId).all<{revision:number;status:string;data:string;reason:string;actor:string;at:string}>()).results||[]).map(v=>({...v,data:JSON.parse(v.data)}));}

export type SaveInput={id?:string;kind:Kind;expectedRevision?:number;data?:unknown;status?:Status;reason?:string};
export type SaveCaps={edit:boolean;approve:boolean;kpi:boolean;budget:boolean};
/**
 * Creates or changes one record. Stale saves are refused (409). Approved and active directions need a reason for any change,
 * and the version used until now stays in md_versions for reporting. KPI and budget fields a person cannot see are kept as stored.
 */
export async function saveRecord(actor:string,can:SaveCaps,input:SaveInput,db?:DB){
 if(!(KINDS as readonly string[]).includes(input.kind))throw new DirectionError('Unknown record type.');
 if(!can.edit)throw new DirectionError('Editing Marketing Direction is not available for your account.',403);
 const d=await directionDb(db),at=now(),kind=input.kind,reason=String(input.reason||'').trim().slice(0,600);
 const current=input.id?await readRecord(input.id,d):kind==='settings'?await readRecord('SET-GLOBAL',d):null;
 if(input.id&&!current)throw new DirectionError('This record no longer exists.',404);
 if(current&&current.kind!==kind)throw new DirectionError('Record type cannot change.');
 if(current&&current.revision!==Number(input.expectedRevision))throw new DirectionError('Someone else changed this record. Reload to see their version.',409);
 if(kind==='review'&&current&&(current.data as Review).completed)throw new DirectionError('A completed review is a fixed record. Start a new review instead.',409);
 let data=input.data!==undefined?cleanData(kind,input.data):current?.data;
 if(!data)throw new DirectionError('Nothing to save.');
 // KPI and budget fields a person cannot see keep what is stored (or stay empty on a new record), whatever the request says.
 if(kind==='direction'&&input.data!==undefined){const old=(current?.data||{kpis:[],budget:null}) as {kpis:unknown[];budget:number|null},next=data as {kpis:unknown[];budget:number|null};data={...next,kpis:can.kpi?next.kpis:old.kpis,budget:can.budget?next.budget:old.budget} as Data;}
 const from=current?.status||'draft',status=(input.status&&(STATUSES as readonly string[]).includes(input.status)?input.status:from) as Status;
 if(kind==='direction'){
  if(status!==from&&!NEXT[from].includes(status))throw new DirectionError(`A ${from} direction cannot move to ${status}.`);
  if(status!==from&&NEEDS_APPROVER.includes(status)&&!can.approve)throw new DirectionError('Approving or activating a direction needs approval rights.',403);
  if(current&&(from==='approved'||from==='active')&&input.data!==undefined&&!reason)throw new DirectionError('Give a reason for changing an approved direction.');
  if(current&&(from==='approved'||from==='active')&&input.data!==undefined&&!can.approve&&status!=='review')throw new DirectionError('Changes to an approved direction go back to review.',403);
 }
 const recordId=current?.id||(kind==='settings'?'SET-GLOBAL':id(PREFIX[kind])),revision=(current?.revision||0)+1,json=JSON.stringify(data);
 const write=current
  ?d.prepare('UPDATE md_records SET status=?,data=?,revision=?,updated_at=?,updated_by=? WHERE id=? AND revision=?').bind(status,json,revision,at,actor,recordId,current.revision)
  :d.prepare('INSERT INTO md_records (id,kind,status,data,revision,created_at,created_by,updated_at,updated_by) VALUES (?,?,?,?,?,?,?,?,?)').bind(recordId,kind,status,json,revision,at,actor,at,actor);
 const [result]=await d.batch([write,d.prepare('INSERT INTO md_versions (id,record_id,revision,status,data,reason,actor,at) VALUES (?,?,?,?,?,?,?,?)').bind(id('VER'),recordId,revision,status,json,reason||(current?(status!==from?`Status: ${from} → ${status}`:'Edited'):'Created'),actor,at)]);
 if(current&&!result.meta.changes)throw new DirectionError('Someone else changed this record. Reload to see their version.',409);
 return (await readRecord(recordId,d))!;
}
/** Links a strategy record to an existing Studio record by id. The Studio record itself is never changed. */
export async function setLink(actor:string,can:{edit:boolean},input:{recordId:string;type:LinkType;targetId:string;title?:string;remove?:boolean},db?:DB){
 if(!can.edit)throw new DirectionError('Editing Marketing Direction is not available for your account.',403);
 if(!(LINK_TYPES as readonly string[]).includes(input.type))throw new DirectionError('Unknown link type.');
 if(typeof input.targetId!=='string'||!/^[\w:.-]{1,120}$/.test(input.targetId))throw new DirectionError('Select a saved record.');
 const d=await directionDb(db),record=await readRecord(input.recordId,d);if(!record||record.kind==='settings')throw new DirectionError('This record no longer exists.',404);
 if(input.remove){await d.prepare('DELETE FROM md_links WHERE record_id=? AND type=? AND target_id=?').bind(record.id,input.type,input.targetId).run();return;}
 await d.prepare('INSERT INTO md_links (record_id,type,target_id,title,created_by,created_at) VALUES (?,?,?,?,?,?) ON CONFLICT(record_id,type,target_id) DO UPDATE SET title=excluded.title').bind(record.id,input.type,input.targetId,String(input.title||'').slice(0,200),actor,now()).run();
}
