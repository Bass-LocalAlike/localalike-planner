import {env} from 'cloudflare:workers';
import {oncePerDatabase} from '../once-per-database';
import {createHash} from 'node:crypto';
import {HUMAN_COLORS,PRESENCE_TTL,presencePosition,sessionId,type OfficePerson} from './presence';
export async function presenceDb(){if(!env.DB)throw Error('Office presence is unavailable.');const db=env.DB;await oncePerDatabase(db,'office_presence',async()=>{await db.prepare('CREATE TABLE IF NOT EXISTS office_presence (member TEXT NOT NULL,session TEXT NOT NULL,name TEXT NOT NULL,color TEXT NOT NULL,x REAL NOT NULL,z REAL NOT NULL,joined INTEGER NOT NULL,seen INTEGER NOT NULL,PRIMARY KEY(member,session))').run();await db.prepare('CREATE INDEX IF NOT EXISTS office_presence_seen ON office_presence(seen)').run();});return db;}
export async function officePresence(user:{email:string;displayName:string},body:Record<string,unknown>,now=Date.now()){
 const db=await presenceDb(),session=sessionId(body.session),id=createHash('sha256').update(user.email.trim().toLowerCase()).digest('hex').slice(0,24);
 await db.prepare('DELETE FROM office_presence WHERE seen<=?').bind(now-PRESENCE_TTL).run();
 if(body.action==='leave')await db.prepare('DELETE FROM office_presence WHERE member=? AND session=?').bind(id,session).run();
 else if(body.action==='heartbeat'){
  const p=presencePosition(body.position),name=(user.displayName.includes('@')?'Team member':user.displayName).replace(/[\u0000-\u001f]/g,'').trim().slice(0,60)||'Team member',color=HUMAN_COLORS[parseInt(id.slice(0,4),16)%HUMAN_COLORS.length];
  await db.prepare('INSERT INTO office_presence (member,session,name,color,x,z,joined,seen) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(member,session) DO UPDATE SET name=excluded.name,color=excluded.color,x=excluded.x,z=excluded.z,seen=excluded.seen').bind(id,session,name,color,p.x,p.z,now,now).run();
 }else throw Error('Unknown presence action.');
 const rows=await db.prepare('SELECT member,name,color,x,z,joined,seen FROM office_presence WHERE seen>? ORDER BY seen DESC LIMIT 200').bind(now-PRESENCE_TTL).all<{member:string;name:string;color:string;x:number;z:number;joined:number;seen:number}>();
 const unique=new Map<string,OfficePerson>();for(const r of rows.results||[]){const prior=unique.get(r.member);if(prior){prior.joinedAt=Math.min(prior.joinedAt,r.joined);continue;}unique.set(r.member,{id:r.member,name:r.name,color:r.color,x:r.x,z:r.z,joinedAt:r.joined,seenAt:r.seen,self:r.member===id});}
 return {people:[...unique.values()],observedAt:now};
}
