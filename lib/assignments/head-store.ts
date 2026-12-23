import {env} from 'cloudflare:workers';
import {createHash} from 'node:crypto';
import {OWNER_EMAIL} from '../access';
import {projectScope} from '../project-access-policy';
import {callStudio} from '../studio/server';
import type {TeamIdentity} from '../team-directory';
import {MAX_DEPARTMENT_LEADS,leadLimitReached,parseAcceptanceDepartments,type HeadPolicyView} from './head-policy';
import type {Actor,Department} from './model';
export class HeadPolicyError extends Error{constructor(message:string,public status=400){super(message);}}
type Row={email:string;revision:number;member_version:string;departments_json:string};
type Account={role:string;permissions_json:string|null;updated_at:string|null;created_at:string|null};
let ready=false;
async function database(){if(!env.DB)throw new HeadPolicyError('Access storage is unavailable.',503);const db=env.DB;if(!ready){await db.batch([
 db.prepare('CREATE TABLE IF NOT EXISTS assignment_head_policies (email TEXT PRIMARY KEY,revision INTEGER NOT NULL,member_version TEXT NOT NULL,departments_json TEXT NOT NULL,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL)'),
 db.prepare('CREATE TABLE IF NOT EXISTS assignment_head_receipts (request TEXT PRIMARY KEY,email TEXT NOT NULL,actor TEXT NOT NULL,fingerprint TEXT NOT NULL,revision INTEGER NOT NULL,before_json TEXT NOT NULL,after_json TEXT NOT NULL,recorded_at TEXT NOT NULL)'),
 ]);ready=true;}return db;}
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const normalized=(email:string)=>email.trim().toLowerCase();
const versionFor=(email:string,account:Account|null)=>email===OWNER_EMAIL?'immutable-owner':account?hash({role:account.role,permissions_json:account.permissions_json,updated_at:account.updated_at,created_at:account.created_at}):'';
async function accountVersion(email:string){if(email===OWNER_EMAIL)return {version:'immutable-owner',account:null};const db=await database(),account=await db.prepare('SELECT role,permissions_json,updated_at,created_at FROM members WHERE email=?').bind(email).first<Account>();return {version:versionFor(email,account),account};}
function eligibility(email:string,people:TeamIdentity[],account:Account|null){if(email===OWNER_EMAIL)return '';if(!account)return 'Sign-in access is not enabled.';try{if(projectScope(account.permissions_json?JSON.parse(account.permissions_json):null)!==null)return 'Selected-project-only accounts cannot accept department-wide work.';}catch{return 'Account access could not be verified.';}const matches=people.filter(p=>normalized(p.email)===email);return matches.length!==1?'A unique directory account is required.':matches[0].status.trim().toLowerCase()!=='active'?'The directory account must be Active.':'';}
function departments(row:Row|null|undefined){try{return parseAcceptanceDepartments(JSON.parse(row?.departments_json||'[]'));}catch{return [];}}
export async function listHeadPolicies():Promise<HeadPolicyView[]>{const db=await database();const [accounts,directory,stored]=await Promise.all([db.prepare('SELECT email,role,permissions_json,updated_at,created_at FROM members').all<Account&{email:string}>(),callStudio({action:'v4.teamDirectory'}) as unknown as Promise<{people:TeamIdentity[]}>,db.prepare('SELECT email,revision,member_version,departments_json FROM assignment_head_policies').all<Row>()]);if(!Array.isArray(directory.people))throw new HeadPolicyError('Directory could not be verified.',503);const policies=new Map((stored.results||[]).map(r=>[r.email,r])),members=new Map((accounts.results||[]).map(a=>[a.email,a]));const emails=new Set([OWNER_EMAIL,...members.keys(),...directory.people.map(p=>normalized(p.email)),...policies.keys()]);
 return [...emails].filter(Boolean).sort().map(email=>{const account=members.get(email)||null,person=directory.people.find(p=>normalized(p.email)===email),row=policies.get(email),reason=eligibility(email,directory.people,account),version=versionFor(email,account),stale=!!row&&row.member_version!==version;return {email,name:person?.name||email,role:email===OWNER_EMAIL?'owner':account?.role||'custom',revision:row?.revision||0,departments:departments(row),effective:!reason&&!stale&&!!departments(row).length,eligible:!reason,reason:reason||(stale?'Account access changed. Confirm head acceptance again.':'')};});}
export async function saveHeadPolicy(body:Record<string,unknown>,actorEmail:string){const db=await database(),email=typeof body.email==='string'?normalized(body.email):'',actor=normalized(actorEmail),request=body.requestId,expected=body.expectedRevision;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!actor||typeof request!=='string'||!/^[-a-zA-Z0-9]{16,100}$/.test(request)||!Number.isInteger(expected)||Number(expected)<0)throw new HeadPolicyError('Refresh head acceptance settings before saving.');let next:Department[];try{next=parseAcceptanceDepartments(body.departments);}catch{throw new HeadPolicyError('Choose valid departments.');}
 const fingerprint=hash({email,actor,departments:next,expectedRevision:expected}),previous=await db.prepare('SELECT fingerprint,actor FROM assignment_head_receipts WHERE request=?').bind(request).first<{fingerprint:string;actor:string}>();if(previous){if(previous.actor!==actor||previous.fingerprint!==fingerprint)throw new HeadPolicyError('Retry the original acceptance setting unchanged.',409);return {ok:true,replayed:true};}
 const before=await db.prepare('SELECT email,revision,member_version,departments_json FROM assignment_head_policies WHERE email=?').bind(email).first<Row>();if((before?.revision||0)!==expected)throw new HeadPolicyError('Head acceptance changed. Refresh before saving.',409);
 const others=((await db.prepare('SELECT email,revision,member_version,departments_json FROM assignment_head_policies WHERE email<>?').bind(email).all<Row>()).results||[]).map(departments),full=leadLimitReached(next,departments(before),others);
 if(full)throw new HeadPolicyError(full+' already has '+MAX_DEPARTMENT_LEADS+' leads. Remove one first.',409);
 const current=await accountVersion(email);if(email!==OWNER_EMAIL&&!current.account&&!before)throw new HeadPolicyError('Enable sign-in for this account first.',400);
 const directory=await callStudio({action:'v4.teamDirectory'}) as unknown as {people:TeamIdentity[]};if(!Array.isArray(directory.people))throw new HeadPolicyError('Directory could not be verified.',503);const reason=eligibility(email,directory.people,current.account);if(next.length&&reason)throw new HeadPolicyError(reason,400);
 const {version,account}=current,now=new Date().toISOString(),revision=Number(expected)+1,old=JSON.stringify(departments(before)),after=JSON.stringify(next);
 // Bind the grant to the current account access version. Later account edits
 // suspend it until explicitly reconfirmed; deleted/recreated accounts cannot inherit it.
 const fence=email===OWNER_EMAIL||!next.length?'1=1':'EXISTS(SELECT 1 FROM members WHERE email=? AND role=? AND permissions_json IS ? AND updated_at IS ? AND created_at IS ?)';
 const fenceValues=email===OWNER_EMAIL||!next.length?[]:[email,account?.role,account?.permissions_json,account?.updated_at,account?.created_at];
 await db.batch([
 db.prepare('INSERT OR IGNORE INTO assignment_head_receipts(request,email,actor,fingerprint,revision,before_json,after_json,recorded_at) SELECT ?,?,?,?,?,?,?,? WHERE ((?=0 AND NOT EXISTS(SELECT 1 FROM assignment_head_policies WHERE email=?)) OR EXISTS(SELECT 1 FROM assignment_head_policies WHERE email=? AND revision=?)) AND '+fence).bind(request,email,actor,fingerprint,revision,old,after,now,expected,email,email,expected,...fenceValues),
 db.prepare('INSERT INTO assignment_head_policies(email,revision,member_version,departments_json,updated_by,updated_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM assignment_head_receipts WHERE request=? AND actor=? AND fingerprint=? AND revision=?) ON CONFLICT(email) DO UPDATE SET revision=excluded.revision,member_version=excluded.member_version,departments_json=excluded.departments_json,updated_by=excluded.updated_by,updated_at=excluded.updated_at WHERE assignment_head_policies.revision=?').bind(email,revision,version,after,actor,now,request,actor,fingerprint,revision,expected),
 ]);
 const receipt=await db.prepare('SELECT fingerprint,actor FROM assignment_head_receipts WHERE request=?').bind(request).first<{fingerprint:string;actor:string}>();if(!receipt||receipt.fingerprint!==fingerprint||receipt.actor!==actor)throw new HeadPolicyError('Account or head acceptance settings changed. Refresh before saving.',409);return {ok:true};}
/** Caller must pass the authenticated server principal, never browser actor fields. */
export async function acceptanceDepartmentsFor(actor:Actor,readDirectory?:()=>Promise<{people:TeamIdentity[]}>):Promise<Department[]>{if(actor.kind!=='human')return [];const email=normalized(actor.email),db=await database(),row=await db.prepare('SELECT email,revision,member_version,departments_json FROM assignment_head_policies WHERE email=?').bind(email).first<Row>();if(!row)return [];const {version,account}=await accountVersion(email);if(row.member_version!==version)return [];try{const d=readDirectory?await readDirectory():await callStudio({action:'v4.teamDirectory'}) as unknown as {people:TeamIdentity[]};if(!Array.isArray(d.people)||eligibility(email,d.people,account))return [];}catch{return [];}return departments(row);}

/** Fence a receiving decision against a concurrent policy/account edit. Directory eligibility is verified by requestContext first. */
export async function reviewWriteFence(email:string,department:Department){
 const actor=normalized(email),db=await database(),row=await db.prepare('SELECT email,revision,member_version,departments_json FROM assignment_head_policies WHERE email=?').bind(actor).first<Row>(),current=await accountVersion(actor);
 if(!row||row.member_version!==current.version||!departments(row).includes(department))throw new HeadPolicyError('Head acceptance changed. Refresh before deciding.',409);
 let sql='EXISTS(SELECT 1 FROM assignment_head_policies WHERE email=? AND revision=? AND member_version=?)';const values:unknown[]=[actor,row.revision,row.member_version];
 if(actor!==OWNER_EMAIL){const account=current.account;if(!account)throw new HeadPolicyError('Account access changed.',409);sql+=' AND EXISTS(SELECT 1 FROM members WHERE email=? AND role=? AND permissions_json IS ? AND updated_at IS ? AND created_at IS ?)';values.push(actor,account.role,account.permissions_json,account.updated_at,account.created_at);}
 return {sql,values};
}
