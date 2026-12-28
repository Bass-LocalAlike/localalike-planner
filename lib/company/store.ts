import {env} from 'cloudflare:workers';
import {createHash} from 'node:crypto';
import {validateExpenseDetail,expenseAmounts,thb} from '../projects/expense-detail';
import {COMPANY_MODULES,validateRecord,namedInRecord,ownsRecord,type CompanyRecord} from './modules';
export class CompanyError extends Error{constructor(message:string,public status=400){super(message)}}
export async function companyDb(){if(!env.DB)throw new CompanyError('Company storage is unavailable.',503);await env.DB.prepare('CREATE TABLE IF NOT EXISTS company_records (id TEXT PRIMARY KEY,module TEXT NOT NULL,revision INTEGER NOT NULL,payload TEXT NOT NULL,updated_at TEXT NOT NULL)').run();await env.DB.prepare('CREATE INDEX IF NOT EXISTS company_records_module ON company_records(module,updated_at)').run();return env.DB;}
/**
 * Leave and expense entries are personal. Everyone's are seen only by an Owner or Admin (who decide them),
 * by Finance for expenses (Invoices & Payments view) and by HR for leave (Employee Directory edit). Everyone else sees their own.
 */
export async function seesAllCompany(module:string,email:string){
 const personal=COMPANY_MODULES[module]?.personal;if(!personal)return true;
 const access=await import('@/lib/access');
 if(access.canManageRoles(await access.getRole(email)))return true;
 return (await access.pageAccess(email,personal.seeAll))[personal.level]===true;
}
export async function companyRecords(module:string,email?:string){
 const excluded=email?await (await import('@/lib/access')).directProjects(email):[];const all=!email||await seesAllCompany(module,email);const db=await companyDb();const result=await db.prepare('SELECT payload FROM company_records WHERE module=? ORDER BY updated_at DESC LIMIT 1000').bind(module).all<{payload:string}>();return (result.results||[]).map(r=>JSON.parse(r.payload) as CompanyRecord).filter(row=>!excluded.includes(row.fields.project?.trim())&&(all||namedInRecord(row,email!)));}
export async function saveCompany(module:string,body:Record<string,unknown>,actor:string,manager:boolean,excluded:string[]=[]){
 const config=COMPANY_MODULES[module];if(!config||config.readOnly)throw new CompanyError('This workspace is read only.',403);
 if(typeof body.id!=='string'||!/^COR-[a-f0-9-]{36}$/.test(body.id)||typeof body.requestId!=='string'||!/^[-a-zA-Z0-9]{16,100}$/.test(body.requestId)||!Number.isInteger(body.revision)||Number(body.revision)<0)throw new CompanyError('Refresh this record before saving.');
 const db=await companyDb(),row=await db.prepare('SELECT payload FROM company_records WHERE id=? AND module=?').bind(body.id,module).first<{payload:string}>(),before=row?JSON.parse(row.payload) as CompanyRecord:null;
 const requested=(body.record as {fields?:{project?:unknown}}|undefined)?.fields?.project;
 if(excluded.some(id=>id===before?.fields.project?.trim()||id===String(requested||'').trim()))throw new CompanyError('Restricted project record.',403);
 // A personal entry (leave, expenses): only its owner or an Owner/Admin changes it; only people who can see it comment on it.
 if(before&&config.personal&&!manager&&!ownsRecord(before,actor)){
  if(!namedInRecord(before,actor)&&!await seesAllCompany(module,actor))throw new CompanyError('Record unavailable.',404);
  if(body.action!=='comment')throw new CompanyError('Only the person who created this entry, or an Admin, can change it.',403);
 }
 const fingerprint=createHash('sha256').update(JSON.stringify({actor,body})).digest('hex'),receipt=before?.history.find(e=>e.requestId===body.requestId);
 if(receipt){if(receipt.fingerprint!==fingerprint)throw new CompanyError('Retry the original save unchanged.',409);return before;}
 if((before?.revision||0)!==body.revision)throw new CompanyError('Someone updated this record. Refresh before saving.',409);
 if(body.action!=='save'&&body.action!=='comment')throw new CompanyError('Unknown action.');
 if(before&&before.history.length>=200)throw new CompanyError('History limit reached. Create a linked continuation record.');
 let details;
 if(body.action==='comment'){if(!before||typeof body.comment!=='string'||!body.comment.trim()||body.comment.length>3000)throw new CompanyError('Write a comment of 1–3,000 characters.');details={title:before.title,status:before.status,notes:before.notes,fields:before.fields};}
 else{try{details=validateRecord(module,body.record);}catch(e){throw new CompanyError(e instanceof Error?e.message:'Check the record fields.',400);}}
 const expenseDetail=module==='expenses'?(body.action==='save'&&(body.record as {expenseDetail?:unknown})?.expenseDetail!==undefined?validateExpenseDetail((body.record as {expenseDetail:unknown}).expenseDetail):before?.expenseDetail):undefined;
 if(expenseDetail){const derived=thb(expenseAmounts(expenseDetail).payableSatang);if(details.fields.amount&&Number(details.fields.amount)!==Number(derived))throw new CompanyError('Claim amount must match its cost, VAT and withholding calculation.');details.fields.amount=derived;}
 if(body.action==='save'&&config.approval&&!manager&&(['Approved','Reimbursed'].includes(details.status)||before&&['Approved','Reimbursed'].includes(before.status)))throw new CompanyError('Only an Owner or Admin can make this approval decision or change an approved record.',403);
 const changes:Record<string,{before:string;after:string}>={};if(body.action==='save'){const old={title:before?.title||'',status:before?.status||'',notes:before?.notes||'',...before?.fields},next={title:details.title,status:details.status,notes:details.notes,...details.fields};for(const [key,after] of Object.entries(next)){const previous=(old as Record<string,string>)[key]||'';if(previous!==after)changes[key]={before:previous,after};}}
 if(expenseDetail&&JSON.stringify(before?.expenseDetail)!==JSON.stringify(expenseDetail))changes['Expense detail']={before:JSON.stringify(before?.expenseDetail||null),after:JSON.stringify(expenseDetail)};
 const now=new Date().toISOString();const item:CompanyRecord={id:body.id,module,revision:Number(body.revision)+1,...details,...(expenseDetail?{expenseDetail}:{}),createdBy:before?.createdBy||actor,updatedAt:now,history:[...(before?.history||[]),{at:now,actor,action:String(body.action),text:body.action==='comment'?String(body.comment).trim():(before?'Updated record':'Created record')+' · '+details.status,requestId:body.requestId,fingerprint,...(body.action==='save'?{changes}:{})}]};
 if(JSON.stringify(item).length>900000)throw new CompanyError('Record history is full. Create a linked continuation; the original history is retained.');
 if(module==='expenses'){try{return await (await import('./project-finance-store')).saveExpenseAtomic(db,item,before);}catch(error){const message=error instanceof Error?error.message:'Finance storage unavailable.';throw new CompanyError(message,/changed|unchanged/i.test(message)?409:/unavailable|bridge/i.test(message)?503:400);}}
 const result=before?await db.prepare('UPDATE company_records SET revision=?,payload=?,updated_at=? WHERE id=? AND module=? AND revision=?').bind(item.revision,JSON.stringify(item),now,item.id,module,body.revision).run():await db.prepare('INSERT INTO company_records (id,module,revision,payload,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind(item.id,module,item.revision,JSON.stringify(item),now).run();
 if(result.meta.changes!==1){const latest=await db.prepare('SELECT payload FROM company_records WHERE id=? AND module=?').bind(item.id,module).first<{payload:string}>();if(latest){const found=JSON.parse(latest.payload) as CompanyRecord;if(found.history.some(e=>e.requestId===body.requestId&&e.fingerprint===fingerprint))return found;}throw new CompanyError('This record changed. Refresh and review the latest version.',409);}return item;
}
