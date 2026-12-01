import 'server-only';
import {env} from 'cloudflare:workers';
import {emptyCreative,applyCreativeCommand,type CreativeCommand,type CreativeState,type CreativeVersion} from './creative-model';
import {CreativeError} from './creative-access';
export const creativeSchema='CREATE TABLE IF NOT EXISTS studio_creative (content_id TEXT PRIMARY KEY NOT NULL, revision INTEGER NOT NULL DEFAULT 0, state_json TEXT NOT NULL, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)';
export async function creativeDb(){if(!env.DB)throw new CreativeError('Creative storage is unavailable.',503);await env.DB.prepare(creativeSchema).run();return env.DB;}
export async function loadCreative(id:string){const db=await creativeDb(),row=await db.prepare('SELECT revision,state_json FROM studio_creative WHERE content_id=?').bind(id).first<{revision:number;state_json:string}>();return row?{revision:row.revision,state:JSON.parse(row.state_json) as CreativeState}:{revision:0,state:emptyCreative()};}
export async function saveCreative(id:string,command:CreativeCommand,actor:string,canApprove:boolean,version?:CreativeVersion){
 if(!Number.isInteger(command.revision)||command.revision<0)throw new CreativeError('Refresh the image review.',409);
 const before=await loadCreative(id);if(before.revision!==command.revision)throw new CreativeError('Someone updated this review. Refresh before saving.',409);
 let state:CreativeState;try{state=applyCreativeCommand(before.state,command,actor,canApprove,version);}catch(error){throw new CreativeError(error instanceof Error?error.message:'Invalid review change.');}
 const json=JSON.stringify(state);if(json.length>350000)throw new CreativeError('Review history limit reached.');
 const db=await creativeDb(),now=new Date().toISOString();
 const result=before.revision===0?await db.prepare('INSERT INTO studio_creative (content_id,revision,state_json,updated_by,updated_at) VALUES (?,1,?,?,?) ON CONFLICT(content_id) DO NOTHING').bind(id,json,actor,now).run():await db.prepare('UPDATE studio_creative SET revision=revision+1,state_json=?,updated_by=?,updated_at=? WHERE content_id=? AND revision=?').bind(json,actor,now,id,command.revision).run();
 if(result.meta.changes!==1)throw new CreativeError('Someone updated this review. Refresh before saving.',409);
 return {revision:before.revision+1,state};
}
