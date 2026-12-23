// People & Access storage. Additive D1 tables, created on first use; nothing here touches `members`,
// the Team Directory or any HR record. A person's permanent id is issued once and never reused.
import {env} from 'cloudflare:workers';
import {randomUUID} from 'node:crypto';
import {DEFAULT_DEPARTMENTS,emailOf,emptyProfile,type OrgUnit,type Profile} from './model';

export class PeopleError extends Error{constructor(message:string,public status=400){super(message)}}
let ready:Promise<unknown>|null=null;
export async function peopleDb(){
 if(!env.DB)throw new PeopleError('People storage is unavailable.',503);
 const db=env.DB;
 ready??=db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS people_profiles (email TEXT PRIMARY KEY,person_id TEXT NOT NULL UNIQUE,data TEXT NOT NULL,photo_version INTEGER NOT NULL DEFAULT 0,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS people_photos (person_id TEXT PRIMARY KEY,mime TEXT NOT NULL,data TEXT NOT NULL,updated_at TEXT NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS people_org_units (id TEXT PRIMARY KEY,name TEXT NOT NULL,parent TEXT NOT NULL DEFAULT \'\',kind TEXT NOT NULL,sort INTEGER NOT NULL DEFAULT 0,archived INTEGER NOT NULL DEFAULT 0,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS people_audit (id INTEGER PRIMARY KEY AUTOINCREMENT,at TEXT NOT NULL,actor TEXT NOT NULL,subject TEXT NOT NULL,kind TEXT NOT NULL,summary TEXT NOT NULL,before_json TEXT,after_json TEXT)'),
  db.prepare('CREATE INDEX IF NOT EXISTS people_audit_subject ON people_audit(subject,id)'),
 ]).catch(error=>{ready=null;throw error;});
 await ready;
 return db;
}
type Row={email:string;person_id:string;data:string;photo_version:number;updated_at:string};
function read(row:Row):Profile{
 let data:Partial<Profile>={};try{data=JSON.parse(row.data)||{};}catch{}
 return {...emptyProfile(row.email,row.person_id),...data,id:row.person_id,email:row.email,photo:row.photo_version||0,updatedAt:row.updated_at};
}
export async function allProfiles(){
 const db=await peopleDb(),result=await db.prepare('SELECT email,person_id,data,photo_version,updated_at FROM people_profiles').all<Row>();
 return new Map((result.results||[]).map(row=>[row.email,read(row)]));
}
/** Issues ids for people who have none yet. An existing id is never replaced. */
export async function ensureProfiles(emails:string[],actor:string){
 const db=await peopleDb(),now=new Date().toISOString(),list=[...new Set(emails.map(emailOf).filter(Boolean))];
 for(let i=0;i<list.length;i+=40)await db.batch(list.slice(i,i+40).map(email=>db.prepare('INSERT INTO people_profiles (email,person_id,data,photo_version,updated_by,updated_at) VALUES (?,?,?,0,?,?) ON CONFLICT(email) DO NOTHING').bind(email,'P-'+randomUUID(),'{}',actor,now)));
}
export async function profileOf(email:string,actor?:string){
 const key=emailOf(email),db=await peopleDb();
 let row=await db.prepare('SELECT email,person_id,data,photo_version,updated_at FROM people_profiles WHERE email=?').bind(key).first<Row>();
 if(!row&&actor){await ensureProfiles([key],actor);row=await db.prepare('SELECT email,person_id,data,photo_version,updated_at FROM people_profiles WHERE email=?').bind(key).first<Row>();}
 return row?read(row):null;
}
export async function audit(actor:string,subject:string,kind:string,summary:string,before?:unknown,after?:unknown){
 const db=await peopleDb();
 await db.prepare('INSERT INTO people_audit (at,actor,subject,kind,summary,before_json,after_json) VALUES (?,?,?,?,?,?,?)').bind(new Date().toISOString(),emailOf(actor),emailOf(subject),kind,summary.slice(0,400),before===undefined?null:JSON.stringify(before).slice(0,60000),after===undefined?null:JSON.stringify(after).slice(0,60000)).run();
}
export type AuditEntry={id:number;at:string;actor:string;subject:string;kind:string;summary:string;before:unknown;after:unknown};
export async function history(subject:string,limit=100):Promise<AuditEntry[]>{
 const db=await peopleDb(),result=await db.prepare('SELECT id,at,actor,subject,kind,summary,before_json,after_json FROM people_audit WHERE subject=? ORDER BY id DESC LIMIT ?').bind(emailOf(subject),Math.min(200,limit)).all<{id:number;at:string;actor:string;subject:string;kind:string;summary:string;before_json:string|null;after_json:string|null}>();
 const parse=(raw:string|null)=>{try{return raw?JSON.parse(raw):null;}catch{return null;}};
 return (result.results||[]).map(row=>({id:row.id,at:row.at,actor:row.actor,subject:row.subject,kind:row.kind,summary:row.summary,before:parse(row.before_json),after:parse(row.after_json)}));
}
/** Merges a cleaned patch into one profile and records what changed. */
export async function saveProfile(email:string,patch:Partial<Profile>,actor:string,kind:'profile'|'organization'){
 const before=await profileOf(email,actor);if(!before)throw new PeopleError('Person not found.',404);
 const db=await peopleDb(),changed:Record<string,{before:unknown;after:unknown}>={};
 for(const [key,value] of Object.entries(patch))if(JSON.stringify((before as Record<string,unknown>)[key])!==JSON.stringify(value))changed[key]={before:(before as Record<string,unknown>)[key],after:value};
 if(!Object.keys(changed).length)return before;
 const {id,email:key,photo,updatedAt,...data}={...before,...patch};void id;void photo;void updatedAt;
 const now=new Date().toISOString();
 const saved=await db.prepare('UPDATE people_profiles SET data=?,updated_by=?,updated_at=? WHERE email=? AND updated_at=?').bind(JSON.stringify(data),emailOf(actor),now,key,before.updatedAt).run();
 if(!saved.meta.changes)throw new PeopleError('This profile changed. Reload and try again.',409);
 await audit(actor,key,kind,(kind==='profile'?'Profile':'Organization')+' updated: '+Object.keys(changed).join(', '),Object.fromEntries(Object.entries(changed).map(([k,v])=>[k,v.before])),Object.fromEntries(Object.entries(changed).map(([k,v])=>[k,v.after])));
 return {...before,...patch,updatedAt:now};
}
export async function setPhoto(email:string,image:{mime:string;data:string}|null,actor:string){
 const profile=await profileOf(email,actor);if(!profile)throw new PeopleError('Person not found.',404);
 const db=await peopleDb(),now=new Date().toISOString(),version=image?Date.now():0;
 await db.batch([
  image?db.prepare('INSERT INTO people_photos (person_id,mime,data,updated_at) VALUES (?,?,?,?) ON CONFLICT(person_id) DO UPDATE SET mime=excluded.mime,data=excluded.data,updated_at=excluded.updated_at').bind(profile.id,image.mime,image.data,now):db.prepare('DELETE FROM people_photos WHERE person_id=?').bind(profile.id),
  db.prepare('UPDATE people_profiles SET photo_version=?,updated_by=?,updated_at=? WHERE email=?').bind(version,emailOf(actor),now,profile.email),
 ]);
 await audit(actor,profile.email,'profile',image?'Profile photo updated':'Profile photo removed');
 return {...profile,photo:version,updatedAt:now};
}
export async function photoOf(id:string){
 const db=await peopleDb();
 return db.prepare('SELECT mime,data FROM people_photos WHERE person_id=?').bind(id).first<{mime:string;data:string}>();
}

type UnitRow={id:string;name:string;parent:string;kind:string;sort:number;archived:number};
export async function orgUnits():Promise<OrgUnit[]>{
 const db=await peopleDb(),result=await db.prepare('SELECT id,name,parent,kind,sort,archived FROM people_org_units ORDER BY sort,name').all<UnitRow>();
 return (result.results||[]).map(row=>({id:row.id,name:row.name,parent:row.parent,kind:row.kind==='team'?'team':'department',sort:row.sort,archived:!!row.archived}));
}
/** The first time anyone manages the structure, the company's existing departments become editable units. */
export async function seedUnits(actor:string,names:readonly string[]=DEFAULT_DEPARTMENTS){
 const db=await peopleDb(),count=await db.prepare('SELECT COUNT(*) AS n FROM people_org_units').first<{n:number}>();
 if(count?.n)return;
 const now=new Date().toISOString();
 await db.batch(names.map((name,index)=>db.prepare('INSERT INTO people_org_units (id,name,parent,kind,sort,archived,updated_by,updated_at) VALUES (?,?,\'\',\'department\',?,0,?,?)').bind('U-'+randomUUID(),name,index,emailOf(actor),now)));
}
export async function saveUnit(input:{id?:string;name?:string;parent?:string;kind?:string;sort?:number;archived?:boolean},actor:string){
 const db=await peopleDb(),units=await orgUnits(),now=new Date().toISOString(),who=emailOf(actor);
 const name=typeof input.name==='string'?input.name.trim().slice(0,60):undefined;
 if(name!==undefined&&!name)throw new PeopleError('Name the department or team.');
 const before=input.id?units.find(unit=>unit.id===input.id):undefined;
 if(input.id&&!before)throw new PeopleError('Department not found.',404);
 const kind=before?.kind||(input.kind==='team'?'team':'department'),parent=input.parent===undefined?before?.parent||'':String(input.parent);
 if(kind==='team'&&!units.some(unit=>unit.id===parent&&unit.kind==='department'))throw new PeopleError('Choose the department this team belongs to.');
 if(kind==='department'&&parent)throw new PeopleError('A department sits directly under the company.');
 const finalName=name??before!.name;
 if(units.some(unit=>unit.id!==input.id&&!unit.archived&&unit.kind===kind&&unit.parent===parent&&unit.name.toLowerCase()===finalName.toLowerCase()))throw new PeopleError('That name is already used here.',409);
 if(before){
  const next={name:finalName,parent,sort:Number.isInteger(input.sort)?Number(input.sort):before.sort,archived:input.archived===undefined?before.archived:!!input.archived};
  await db.prepare('UPDATE people_org_units SET name=?,parent=?,sort=?,archived=?,updated_by=?,updated_at=? WHERE id=?').bind(next.name,next.parent,next.sort,next.archived?1:0,who,now,before.id).run();
  // People carry the department by name, so a rename follows them; an archive leaves their record as it was.
  if(next.name!==before.name){
   const rows=await db.prepare('SELECT email,data FROM people_profiles').all<{email:string;data:string}>(),field=kind==='team'?'team':'department';
   const moved=(rows.results||[]).flatMap(row=>{let data:Record<string,unknown>={};try{data=JSON.parse(row.data)||{};}catch{}const same=(value:unknown)=>String(value||'').toLowerCase()===before.name.toLowerCase(),others=Array.isArray(data.otherDepartments)?data.otherDepartments as unknown[]:[],inOthers=field==='department'&&others.some(same);return same(data[field])||inOthers?[db.prepare('UPDATE people_profiles SET data=?,updated_by=?,updated_at=? WHERE email=?').bind(JSON.stringify({...data,...(same(data[field])?{[field]:next.name}:{}),...(inOthers?{otherDepartments:others.map(item=>same(item)?next.name:item)}:{})}),who,now,row.email)]:[];});
   for(let i=0;i<moved.length;i+=40)await db.batch(moved.slice(i,i+40));
  }
  await audit(actor,'organization','organization',(kind==='team'?'Team':'Department')+' "'+before.name+'" '+(next.archived&&!before.archived?'archived':next.name!==before.name?'renamed to "'+next.name+'"':'updated'),before,next);
 }else{
  const id='U-'+randomUUID(),sort=units.filter(unit=>unit.kind===kind&&unit.parent===parent).length;
  await db.prepare('INSERT INTO people_org_units (id,name,parent,kind,sort,archived,updated_by,updated_at) VALUES (?,?,?,?,?,0,?,?)').bind(id,finalName,parent,kind,sort,who,now).run();
  await audit(actor,'organization','organization',(kind==='team'?'Team':'Department')+' "'+finalName+'" created',null,{id,name:finalName,parent,kind});
 }
 return orgUnits();
}
export async function orderUnits(ids:string[],actor:string){
 const db=await peopleDb(),units=await orgUnits(),now=new Date().toISOString();
 if(ids.some(id=>!units.some(unit=>unit.id===id)))throw new PeopleError('Department not found.',404);
 await db.batch(ids.map((id,index)=>db.prepare('UPDATE people_org_units SET sort=?,updated_by=?,updated_at=? WHERE id=?').bind(index,emailOf(actor),now,id)));
 await audit(actor,'organization','organization','Departments reordered',null,ids);
 return orgUnits();
}
