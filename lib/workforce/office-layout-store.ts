import {env} from 'cloudflare:workers';
import {DEFAULT_LAYOUT} from '../../app/workforce/office-layout-model';
import {validateOfficeLayout} from './office-layout';
export class LayoutError extends Error{constructor(message:string,public status=400){super(message);}}
async function database(){if(!env.DB)throw new LayoutError('Office layout storage is unavailable.',503);const db=env.DB;await db.prepare('CREATE TABLE IF NOT EXISTS office_layout (id TEXT PRIMARY KEY,revision INTEGER NOT NULL,layout_json TEXT NOT NULL,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL)').run();await db.prepare('CREATE TABLE IF NOT EXISTS office_layout_receipts (request_id TEXT PRIMARY KEY,revision INTEGER NOT NULL,layout_json TEXT NOT NULL,actor TEXT NOT NULL,updated_at TEXT NOT NULL)').run();await db.prepare("INSERT OR IGNORE INTO office_layout (id,revision,layout_json,updated_by,updated_at) VALUES ('main',0,?,'','')").bind(JSON.stringify(DEFAULT_LAYOUT)).run();return db;}
export async function readOfficeLayout(){const db=await database(),row=await db.prepare("SELECT revision,layout_json FROM office_layout WHERE id='main'").first<{revision:number;layout_json:string}>();if(!row)throw new LayoutError('Office layout is unavailable.',503);return {revision:row.revision,layout:JSON.parse(row.layout_json)};}
export async function saveOfficeLayout(actor:string,body:{revision?:unknown;requestId?:unknown;layout?:unknown}){
 if(!body||typeof body!=='object'||Array.isArray(body))throw new LayoutError('Invalid layout request.');
 if(!Number.isSafeInteger(body.revision)||Number(body.revision)<0||typeof body.requestId!=='string'||!/^[-a-zA-Z0-9]{16,80}$/.test(body.requestId))throw new LayoutError('Reload the layout before saving.');
 const db=await database(),old=await db.prepare('SELECT revision,layout_json,actor FROM office_layout_receipts WHERE request_id=?').bind(body.requestId).first<{revision:number;layout_json:string;actor:string}>();
 let layout;try{layout=validateOfficeLayout(body.layout);}catch(error){throw new LayoutError(error instanceof Error?error.message:'Check the office layout.');}const json=JSON.stringify(layout),revision=Number(body.revision)+1,at=new Date().toISOString();
 if(old){if(old.actor!==actor||old.layout_json!==json||old.revision!==revision)throw new LayoutError('This save reference belongs to a different layout.',409);return {layout,revision};}
 await db.batch([
  db.prepare("INSERT OR IGNORE INTO office_layout_receipts (request_id,revision,layout_json,actor,updated_at) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM office_layout WHERE id='main' AND revision=?)").bind(body.requestId,revision,json,actor,at,body.revision),
  db.prepare("UPDATE office_layout SET revision=?,layout_json=?,updated_by=?,updated_at=? WHERE id='main' AND revision=? AND EXISTS (SELECT 1 FROM office_layout_receipts WHERE request_id=? AND revision=? AND layout_json=? AND actor=?)").bind(revision,json,actor,at,body.revision,body.requestId,revision,json,actor),
 ]);
 const receipt=await db.prepare('SELECT revision,layout_json,actor FROM office_layout_receipts WHERE request_id=?').bind(body.requestId).first<{revision:number;layout_json:string;actor:string}>();if(!receipt||receipt.actor!==actor||receipt.layout_json!==json||receipt.revision!==revision)throw new LayoutError('Someone changed the office. Reload their layout before saving yours.',409);return {layout,revision};
}
