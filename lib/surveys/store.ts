import {env} from 'cloudflare:workers';
import {oncePerDatabase} from '../once-per-database';
import {OWNER_EMAIL} from '../access';
import {SurveyError,DEFAULT_TEMPLATES,cleanQuestions,availability,instanceId,validDate,bangkokDate,cleanAnswers,detectIssues,cleanReview,versionHash,publicName,metrics,completionRate,DEFAULT_ROUTING,CONSENT_VERSION,MEDIA_LIMIT,MEDIA_TYPES,REVIEW_STATES,PLACEMENTS,type Template,type TemplateKind,type Answers,type ResponseRow,type ReviewState,type PublicReview,type Availability} from './model';
type DB=D1Database;
const SCHEMA=[
 'CREATE TABLE IF NOT EXISTS survey_templates (id TEXT PRIMARY KEY,data TEXT NOT NULL,revision INTEGER NOT NULL,updated_at TEXT NOT NULL,updated_by TEXT NOT NULL)',
 "CREATE TABLE IF NOT EXISTS survey_instances (id TEXT PRIMARY KEY,template_id TEXT NOT NULL,version INTEGER NOT NULL,kind TEXT NOT NULL DEFAULT 'trip',trip_slug TEXT NOT NULL,trip_title TEXT NOT NULL,community TEXT NOT NULL DEFAULT '',start_date TEXT NOT NULL,end_date TEXT NOT NULL,share_token TEXT NOT NULL UNIQUE,manual TEXT NOT NULL DEFAULT '',cancelled INTEGER NOT NULL DEFAULT 0,template_override INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)",
 'CREATE TABLE IF NOT EXISTS survey_invites (token_hash TEXT PRIMARY KEY,instance_id TEXT NOT NULL,participant TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(instance_id,participant))',
 'CREATE TABLE IF NOT EXISTS survey_responses (id TEXT PRIMARY KEY,instance_id TEXT NOT NULL,template_id TEXT NOT NULL,version INTEGER NOT NULL,identified INTEGER NOT NULL,participant TEXT,completed INTEGER NOT NULL,answers TEXT NOT NULL,language TEXT NOT NULL,source TEXT NOT NULL,client_key TEXT NOT NULL UNIQUE,secret_hash TEXT NOT NULL,contact TEXT,submitted_at TEXT NOT NULL)',
 'CREATE UNIQUE INDEX IF NOT EXISTS survey_one_per_participant ON survey_responses(instance_id,participant) WHERE participant IS NOT NULL',
 'CREATE INDEX IF NOT EXISTS survey_responses_instance ON survey_responses(instance_id,submitted_at)',
 'CREATE TABLE IF NOT EXISTS survey_media (id TEXT PRIMARY KEY,response_id TEXT NOT NULL,key TEXT NOT NULL,type TEXT NOT NULL,kind TEXT NOT NULL,size INTEGER NOT NULL,client_key TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL,removed INTEGER NOT NULL DEFAULT 0)',
 "CREATE TABLE IF NOT EXISTS survey_reviews (id TEXT PRIMARY KEY,response_id TEXT NOT NULL UNIQUE,instance_id TEXT NOT NULL,trip_slug TEXT NOT NULL,trip_title TEXT NOT NULL,community TEXT NOT NULL,text TEXT NOT NULL,display_name TEXT NOT NULL,name TEXT NOT NULL,location TEXT NOT NULL,rating INTEGER,show_rating INTEGER NOT NULL,media TEXT NOT NULL,approved_media TEXT NOT NULL DEFAULT '[]',status TEXT NOT NULL,version_hash TEXT NOT NULL,approved_hash TEXT NOT NULL DEFAULT '',approved_by TEXT NOT NULL DEFAULT '',approved_at TEXT NOT NULL DEFAULT '',published_at TEXT NOT NULL DEFAULT '',featured INTEGER NOT NULL DEFAULT 0,placements TEXT NOT NULL DEFAULT '[]',revision INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)",
 'CREATE TABLE IF NOT EXISTS survey_consents (id TEXT PRIMARY KEY,review_id TEXT NOT NULL,type TEXT NOT NULL,wording_version TEXT NOT NULL,display_name TEXT NOT NULL,version_hash TEXT NOT NULL,media TEXT NOT NULL,granted_at TEXT NOT NULL,withdrawn_at TEXT NOT NULL DEFAULT \'\')',
 "CREATE TABLE IF NOT EXISTS survey_cases (id TEXT PRIMARY KEY,response_id TEXT NOT NULL,instance_id TEXT NOT NULL,category TEXT NOT NULL,priority TEXT NOT NULL,department TEXT NOT NULL,reason TEXT NOT NULL,status TEXT NOT NULL,owner TEXT NOT NULL DEFAULT '',due TEXT NOT NULL DEFAULT '',contact_ok INTEGER NOT NULL DEFAULT 0,request_id TEXT NOT NULL DEFAULT '',resolution TEXT NOT NULL DEFAULT '',history TEXT NOT NULL DEFAULT '[]',revision INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(response_id,category))",
 'CREATE TABLE IF NOT EXISTS survey_audit (id TEXT PRIMARY KEY,at TEXT NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,ref TEXT NOT NULL,detail TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS survey_settings (id TEXT PRIMARY KEY,data TEXT NOT NULL,updated_at TEXT NOT NULL,updated_by TEXT NOT NULL)',
];
export async function surveyDb(db:DB|undefined=env.DB as DB|undefined):Promise<DB>{if(!db)throw new SurveyError('Survey storage is unavailable.',503);await oncePerDatabase(db,'survey-schema-v1',()=>db.batch(SCHEMA.map(s=>db.prepare(s))));return db;}
const now=()=>new Date().toISOString();
const rid=(p:string)=>p+'-'+crypto.randomUUID().replace(/-/g,'').slice(0,16).toUpperCase();
const token=()=>[...crypto.getRandomValues(new Uint8Array(20))].map(b=>b.toString(16).padStart(2,'0')).join('');
export async function sha(v:string){const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v));return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('');}
const json=<T,>(v:unknown,fallback:T):T=>{try{return v?JSON.parse(String(v)) as T:fallback;}catch{return fallback;}};
const audit=(db:DB,actor:string,action:string,ref:string,detail:unknown)=>db.prepare('INSERT INTO survey_audit (id,at,actor,action,ref,detail) VALUES (?,?,?,?,?,?)').bind(rid('AUD'),now(),actor,action,ref,JSON.stringify(detail??{}));
export const isOwner=(email:string)=>email.trim().toLowerCase()===OWNER_EMAIL;

// ---------- Templates ----------
function seed(t:typeof DEFAULT_TEMPLATES[number]):Template{return {id:t.id,name:t.name,kind:t.kind,status:'active',master:t.master,current:1,versions:[{version:1,questions:t.questions,collectDays:7,publicReviews:t.publicReviews,createdAt:'2026-12-22T00:00:00.000Z',createdBy:'system'}],updatedAt:'2026-12-22T00:00:00.000Z',updatedBy:'system'};}
export async function listTemplates(db?:DB):Promise<(Template&{revision:number})[]>{const d=await surveyDb(db);const rows=(await d.prepare('SELECT data,revision FROM survey_templates').all<{data:string;revision:number}>()).results;const stored=new Map(rows.map(r=>{const t=json<Template>(r.data,null as unknown as Template);return [t.id,{...t,revision:r.revision}];}));
 return [...DEFAULT_TEMPLATES.filter(t=>!stored.has(t.id)).map(t=>({...seed(t),revision:0})),...stored.values()];}
export async function readTemplate(id:string,db?:DB){return (await listTemplates(db)).find(t=>t.id===id)||null;}
export async function saveTemplate(actor:string,body:{id?:string;expectedRevision:number;name?:string;kind?:TemplateKind;questions?:unknown;collectDays?:number;publicReviews?:boolean;status?:'active'|'archived';duplicateOf?:string},db?:DB){
 const d=await surveyDb(db),at=now();let current=body.id?await readTemplate(body.id,d):null;
 if(body.duplicateOf){const src=await readTemplate(body.duplicateOf,d);if(!src)throw new SurveyError('Template not found.',404);const v=src.versions.find(x=>x.version===src.current)!;current=null;body={...body,id:undefined,name:body.name||src.name+' (copy)',kind:src.kind,questions:v.questions,collectDays:v.collectDays,publicReviews:v.publicReviews,expectedRevision:0};}
 if(body.id&&!current)throw new SurveyError('Template not found.',404);
 if(current&&current.revision!==Number(body.expectedRevision))throw new SurveyError('Someone else changed this template. Reload and try again.',409);
 const base=current?current.versions.find(x=>x.version===current!.current)!:null;
 const questions=body.questions!==undefined?cleanQuestions(body.questions):base?.questions;if(!questions)throw new SurveyError('Add questions.');
 const collectDays=Math.max(1,Math.min(60,Math.floor(Number(body.collectDays??base?.collectDays??7))));
 const publicReviews=body.publicReviews??base?.publicReviews??false;
 const changed=!base||JSON.stringify(base.questions)!==JSON.stringify(questions)||base.collectDays!==collectDays||base.publicReviews!==publicReviews;
 const kind=(body.kind||current?.kind||'custom') as TemplateKind;
 const next:Template={id:current?.id||rid('tpl').toLowerCase(),name:String(body.name??current?.name??'').trim().slice(0,120)||'Untitled survey',kind,status:body.status||current?.status||'active',master:current?.master,current:changed?(current?.current||0)+1:current!.current,versions:changed?[...(current?.versions||[]),{version:(current?.current||0)+1,questions,collectDays,publicReviews,createdAt:at,createdBy:actor}]:current!.versions,updatedAt:at,updatedBy:actor};
 // Earlier versions stay: responses keep pointing at the version they answered.
 const rev=(current?.revision||0)+1;
 const res=current&&current.revision>0?await d.prepare('UPDATE survey_templates SET data=?,revision=?,updated_at=?,updated_by=? WHERE id=? AND revision=?').bind(JSON.stringify(next),rev,at,actor,next.id,current.revision).run():await d.prepare('INSERT OR IGNORE INTO survey_templates (id,data,revision,updated_at,updated_by) VALUES (?,?,?,?,?)').bind(next.id,JSON.stringify(next),rev,at,actor).run();
 if(!res.meta.changes)throw new SurveyError('Someone else changed this template. Reload and try again.',409);
 await audit(d,actor,'template.save',next.id,{version:next.current}).run();return {...next,revision:rev};
}
const KIND_TEMPLATE:Record<string,string>={'join-tour':'tpl-standard','private-tour':'tpl-private','corporate-csr':'tpl-corporate',community:'tpl-community',product:'tpl-product',event:'tpl-event'};

// ---------- Survey instances (one per departure: trip + first day) ----------
export type Instance={id:string;templateId:string;version:number;kind:string;tripSlug:string;tripTitle:string;community:string;startDate:string;endDate:string;shareToken:string;manual:''|'open'|'closed';cancelled:boolean;templateOverride:boolean;createdAt:string;updatedAt:string};
const toInstance=(r:Record<string,unknown>):Instance=>({id:String(r.id),templateId:String(r.template_id),version:Number(r.version),kind:String(r.kind),tripSlug:String(r.trip_slug),tripTitle:String(r.trip_title),community:String(r.community),startDate:String(r.start_date),endDate:String(r.end_date),shareToken:String(r.share_token),manual:String(r.manual) as Instance['manual'],cancelled:!!r.cancelled,templateOverride:!!r.template_override,createdAt:String(r.created_at),updatedAt:String(r.updated_at)});
export async function readInstance(id:string,db?:DB){const d=await surveyDb(db);const r=await d.prepare('SELECT * FROM survey_instances WHERE id=?').bind(id).first<Record<string,unknown>>();return r?toInstance(r):null;}
export async function instanceByToken(tok:string,db?:DB){if(!/^[a-f0-9]{40}$/.test(tok))return null;const d=await surveyDb(db);const r=await d.prepare('SELECT * FROM survey_instances WHERE share_token=?').bind(tok).first<Record<string,unknown>>();return r?toInstance(r):null;}
/** Creates the departure's survey the first time anyone needs it, with the template for its kind. Never duplicates. */
export async function ensureInstance(input:{tripSlug:string;tripTitle:string;startDate:string;endDate?:string;community?:string;kind?:string},db?:DB):Promise<Instance>{
 const d=await surveyDb(db);if(!input.tripSlug||!validDate(input.startDate))throw new SurveyError('A departure needs a trip and a start date.');
 const id=instanceId(input.tripSlug,input.startDate),found=await readInstance(id,d);if(found)return found;
 const kind=input.kind||'join-tour',tpl=await readTemplate(KIND_TEMPLATE[kind]||'tpl-standard',d),at=now();
 const end=input.endDate&&validDate(input.endDate)&&input.endDate>=input.startDate?input.endDate:input.startDate;
 await d.prepare('INSERT OR IGNORE INTO survey_instances (id,template_id,version,kind,trip_slug,trip_title,community,start_date,end_date,share_token,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,tpl!.id,tpl!.current,kind,input.tripSlug,input.tripTitle.slice(0,200),String(input.community||'').slice(0,120),input.startDate,end,token(),at,at).run();
 return (await readInstance(id,d))!;
}
export async function instanceState(i:Instance,db?:DB):Promise<Availability&{collectDays:number}>{const tpl=await readTemplate(i.templateId,db);const v=tpl?.versions.find(x=>x.version===i.version);const collectDays=v?.collectDays??7;return {...availability({startDate:i.startDate,endDate:i.endDate,collectDays,cancelled:i.cancelled,manual:i.manual}),collectDays};}
/** Operations opens or closes collection, cancels, or corrects dates; Marketing may also override the template. Every change is audited. */
export async function updateInstance(actor:string,id:string,change:{manual?:''|'open'|'closed';cancelled?:boolean;startDate?:string;endDate?:string;templateId?:string;tripTitle?:string;community?:string},canTemplate:boolean,db?:DB){
 const d=await surveyDb(db),i=await readInstance(id,d);if(!i)throw new SurveyError('Departure survey not found.',404);
 const next={...i};if(change.manual!==undefined)next.manual=change.manual;if(change.cancelled!==undefined)next.cancelled=change.cancelled;
 if(change.startDate!==undefined){if(!validDate(change.startDate))throw new SurveyError('Choose a valid date.');next.startDate=change.startDate;}
 if(change.endDate!==undefined){if(!validDate(change.endDate))throw new SurveyError('Choose a valid date.');next.endDate=change.endDate;}
 if(next.endDate<next.startDate)next.endDate=next.startDate;
 if(change.tripTitle)next.tripTitle=change.tripTitle.slice(0,200);if(change.community!==undefined)next.community=change.community.slice(0,120);
 if(change.templateId&&change.templateId!==i.templateId){if(!canTemplate)throw new SurveyError('Only Marketing can change the survey template.',403);const t=await readTemplate(change.templateId,d);if(!t||t.status!=='active')throw new SurveyError('Choose an active template.');next.templateId=t.id;next.version=t.current;next.templateOverride=true;}
 // Responses already collected keep their own template version; rescheduling moves the window, not the answers.
 await d.batch([d.prepare('UPDATE survey_instances SET template_id=?,version=?,trip_title=?,community=?,start_date=?,end_date=?,manual=?,cancelled=?,template_override=?,updated_at=? WHERE id=?').bind(next.templateId,next.version,next.tripTitle,next.community,next.startDate,next.endDate,next.manual,next.cancelled?1:0,next.templateOverride?1:0,now(),id),audit(d,actor,'instance.update',id,change)]);
 return next;
}
export async function listInstances(db?:DB){const d=await surveyDb(db);return (await d.prepare('SELECT * FROM survey_instances ORDER BY start_date DESC LIMIT 500').all<Record<string,unknown>>()).results.map(toInstance);}
/** A personal, unguessable invitation for one identified participant (for example a booking owner). */
export async function personalInvite(instance:Instance,participant:string,db?:DB){const d=await surveyDb(db);const tok=token(),h=await sha(tok);
 const existing=await d.prepare('SELECT token_hash FROM survey_invites WHERE instance_id=? AND participant=?').bind(instance.id,participant).first();
 if(existing)await d.prepare('UPDATE survey_invites SET token_hash=? WHERE instance_id=? AND participant=?').bind(h,instance.id,participant).run();
 else await d.prepare('INSERT INTO survey_invites (token_hash,instance_id,participant,created_at) VALUES (?,?,?,?)').bind(h,instance.id,participant,now()).run();
 return tok;}
export async function inviteOf(tok:string,db?:DB){if(!/^[a-f0-9]{40}$/.test(tok))return null;const d=await surveyDb(db);const r=await d.prepare('SELECT instance_id,participant FROM survey_invites WHERE token_hash=?').bind(await sha(tok)).first<{instance_id:string;participant:string}>();return r?{instanceId:r.instance_id,participant:r.participant}:null;}
export async function hasResponded(instanceIdValue:string,participant:string,db?:DB){const d=await surveyDb(db);return !!(await d.prepare('SELECT 1 FROM survey_responses WHERE instance_id=? AND participant=? AND completed=1').bind(instanceIdValue,participant).first());}
export async function eligibleParticipants(instanceIdValue:string,db?:DB){const d=await surveyDb(db);return Number((await d.prepare('SELECT COUNT(*) n FROM survey_invites WHERE instance_id=?').bind(instanceIdValue).first<{n:number}>())?.n||0);}

// ---------- Responses ----------
export async function submitResponse(input:{instance:Instance;participant?:string;answers:unknown;language:string;source:string;clientKey:string;contact?:unknown},db?:DB){
 const d=await surveyDb(db);if(!/^[\w-]{16,80}$/.test(input.clientKey))throw new SurveyError('Refresh the page and try again.');
 // A retried submission (lost connection) returns the first result instead of a second response.
 const prior=await d.prepare('SELECT id FROM survey_responses WHERE client_key=?').bind(input.clientKey).first<{id:string}>();if(prior)return {id:prior.id,secret:'',repeated:true,issues:0};
 // Always the stored departure: a manual open/close, cancellation or new date made since the page loaded wins.
 input={...input,instance:(await readInstance(input.instance.id,d))||input.instance};
 const state=await instanceState(input.instance,d);if(state.state!=='active')throw new SurveyError(state.state==='hidden'?'This survey opens on the trip date.':'This survey is closed.',409);
 if(input.participant&&await hasResponded(input.instance.id,input.participant,d))throw new SurveyError('You have already shared feedback for this trip. Thank you!',409);
 const tpl=await readTemplate(input.instance.templateId,d),v=tpl?.versions.find(x=>x.version===input.instance.version);if(!v)throw new SurveyError('This survey is unavailable.',404);
 const answers=cleanAnswers(v.questions.filter(q=>!q.sensitive||tpl!.kind==='pre-trip'),input.answers,true);
 const c=(input.contact&&typeof input.contact==='object'?input.contact:{}) as Record<string,unknown>;
 const contact=answers.contact==='yes'?JSON.stringify({name:String(c.name||'').slice(0,100),email:String(c.email||'').slice(0,160),phone:String(c.phone||'').slice(0,40),preferred:String(c.preferred||'').slice(0,20)}):null;
 const id=rid('RSP'),secret=token(),at=now(),lang=input.language==='th'?'th':'en';
 const settings=await readSettings(d),issues=tpl!.kind==='pre-trip'?[]:detectIssues(answers,settings.routing);
 const stmts=[d.prepare('INSERT INTO survey_responses (id,instance_id,template_id,version,identified,participant,completed,answers,language,source,client_key,secret_hash,contact,submitted_at) VALUES (?,?,?,?,?,?,1,?,?,?,?,?,?,?)').bind(id,input.instance.id,tpl!.id,v.version,input.participant?1:0,input.participant||null,JSON.stringify(answers),lang,input.source.slice(0,40),input.clientKey,await sha(secret),contact,at),
  ...issues.map(x=>d.prepare('INSERT OR IGNORE INTO survey_cases (id,response_id,instance_id,category,priority,department,reason,status,contact_ok,history,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').bind(rid('CASE'),id,input.instance.id,x.category,x.priority,x.department,x.reason,'new',answers.contact==='yes'?1:0,JSON.stringify([{at,actor:'survey',action:'Created from customer feedback',note:x.reason}]),at,at))];
 try{await d.batch(stmts);}catch(e){if(/UNIQUE/i.test(String(e))){if(input.participant&&await hasResponded(input.instance.id,input.participant,d))throw new SurveyError('You have already shared feedback for this trip. Thank you!',409);const again=await d.prepare('SELECT id FROM survey_responses WHERE client_key=?').bind(input.clientKey).first<{id:string}>();if(again)return {id:again.id,secret:'',repeated:true,issues:0};}throw e;}
 return {id,secret,repeated:false,issues:issues.length};
}
async function responseBySecret(id:string,secret:string,d:DB){if(!/^RSP-[A-Z0-9]{16}$/.test(id)||!/^[a-f0-9]{40}$/.test(secret))return null;const r=await d.prepare('SELECT r.*,i.trip_slug,i.trip_title,i.community FROM survey_responses r JOIN survey_instances i ON i.id=r.instance_id WHERE r.id=? AND r.secret_hash=?').bind(id,await sha(secret)).first<Record<string,unknown>>();return r;}
const toRow=(r:Record<string,unknown>):ResponseRow=>({id:String(r.id),instanceId:String(r.instance_id),templateId:String(r.template_id),version:Number(r.version),identified:!!r.identified,participant:r.participant?String(r.participant):undefined,completed:!!r.completed,answers:json<Answers>(r.answers,{}),submittedAt:String(r.submitted_at),language:String(r.language),source:String(r.source),tripSlug:r.trip_slug?String(r.trip_slug):undefined,community:r.community?String(r.community):undefined});
export async function listResponses(filter:{from?:string;to?:string;instanceId?:string;templateId?:string;version?:number;tripSlug?:string;community?:string;language?:string;source?:string}={},db?:DB){
 const d=await surveyDb(db),where:string[]=[],args:unknown[]=[];
 if(filter.from){where.push('r.submitted_at>=?');args.push(filter.from);}if(filter.to){where.push('r.submitted_at<?');args.push(filter.to+'T99');}
 for(const [k,col] of [['instanceId','r.instance_id'],['templateId','r.template_id'],['tripSlug','i.trip_slug'],['community','i.community'],['language','r.language'],['source','r.source']] as const){const v=filter[k];if(v){where.push(col+'=?');args.push(v);}}
 if(filter.version){where.push('r.version=?');args.push(filter.version);}
 const rows=(await d.prepare('SELECT r.id,r.instance_id,r.template_id,r.version,r.identified,r.participant,r.completed,r.answers,r.language,r.source,r.submitted_at,i.trip_slug,i.trip_title,i.community,i.start_date FROM survey_responses r JOIN survey_instances i ON i.id=r.instance_id'+(where.length?' WHERE '+where.join(' AND '):'')+' ORDER BY r.submitted_at DESC LIMIT 5000').bind(...args).all<Record<string,unknown>>()).results;
 return rows.map(r=>({...toRow(r),tripTitle:String(r.trip_title),startDate:String(r.start_date)}));
}
export async function responseContact(id:string,db?:DB){const d=await surveyDb(db);const r=await d.prepare('SELECT contact FROM survey_responses WHERE id=?').bind(id).first<{contact:string|null}>();return r?.contact?json<Record<string,string>>(r.contact,{}):null;}

// ---------- Review media (private until approved) ----------
export async function addMedia(input:{responseId:string;secret:string;bytes:Uint8Array;type:string;clientKey:string},put:(key:string,bytes:Uint8Array,type:string)=>Promise<void>,db?:DB){
 const d=await surveyDb(db),r=await responseBySecret(input.responseId,input.secret,d);if(!r)throw new SurveyError('This upload link has expired. Your survey is saved.',403);
 if(!/^[\w-]{16,80}$/.test(input.clientKey))throw new SurveyError('Try the upload again.');
 const prior=await d.prepare('SELECT id,kind,size,type FROM survey_media WHERE client_key=?').bind(input.clientKey).first<{id:string;kind:string;size:number;type:string}>();if(prior)return prior;
 const spec=MEDIA_TYPES[input.type];if(!spec)throw new SurveyError('Use a JPEG, PNG or WebP photo, or an MP4 or WebM video.');
 if(input.bytes.byteLength>spec.max)throw new SurveyError(spec.kind==='image'?'Photos can be up to 8 MB.':'Videos can be up to 20 MB.');
 const count=Number((await d.prepare('SELECT COUNT(*) n FROM survey_media WHERE response_id=? AND removed=0').bind(input.responseId).first<{n:number}>())?.n||0);if(count>=MEDIA_LIMIT)throw new SurveyError('Up to three photos or videos in total.');
 const id=rid('MED'),key='survey-media/'+input.responseId+'/'+id;await put(key,input.bytes,input.type);
 await d.prepare('INSERT INTO survey_media (id,response_id,key,type,kind,size,client_key,created_at) VALUES (?,?,?,?,?,?,?,?)').bind(id,input.responseId,key,input.type,spec.kind,input.bytes.byteLength,input.clientKey,now()).run();
 return {id,kind:spec.kind,size:input.bytes.byteLength,type:input.type};
}
export async function removeMedia(responseId:string,secret:string,mediaId:string,db?:DB){const d=await surveyDb(db);if(!await responseBySecret(responseId,secret,d))throw new SurveyError('This link has expired.',403);await d.prepare('UPDATE survey_media SET removed=1 WHERE id=? AND response_id=?').bind(mediaId,responseId).run();}
export async function mediaRecord(id:string,db?:DB){const d=await surveyDb(db);return d.prepare('SELECT id,response_id,key,type,kind,size,removed FROM survey_media WHERE id=?').bind(id).first<{id:string;response_id:string;key:string;type:string;kind:string;size:number;removed:number}>();}

// ---------- Public reviews ----------
export type ReviewRecord={id:string;responseId:string;instanceId:string;tripSlug:string;tripTitle:string;community:string;text:string;displayName:string;name:string;location:string;rating:number|null;showRating:boolean;media:{id:string;kind:string;type:string}[];approvedMedia:string[];status:ReviewState;versionHash:string;approvedHash:string;approvedBy:string;approvedAt:string;publishedAt:string;featured:boolean;placements:string[];revision:number;createdAt:string;updatedAt:string;consents:{type:string;wordingVersion:string;grantedAt:string;withdrawnAt:string}[]};
const toReview=(r:Record<string,unknown>):Omit<ReviewRecord,'consents'>=>({id:String(r.id),responseId:String(r.response_id),instanceId:String(r.instance_id),tripSlug:String(r.trip_slug),tripTitle:String(r.trip_title),community:String(r.community),text:String(r.text),displayName:String(r.display_name),name:String(r.name),location:String(r.location),rating:r.rating==null?null:Number(r.rating),showRating:!!r.show_rating,media:json(r.media,[]),approvedMedia:json(r.approved_media,[]),status:String(r.status) as ReviewState,versionHash:String(r.version_hash),approvedHash:String(r.approved_hash),approvedBy:String(r.approved_by),approvedAt:String(r.approved_at),publishedAt:String(r.published_at),featured:!!r.featured,placements:json(r.placements,[]),revision:Number(r.revision),createdAt:String(r.created_at),updatedAt:String(r.updated_at)});
export async function submitReview(input:{responseId:string;secret:string;review:unknown},db?:DB){
 const d=await surveyDb(db),r=await responseBySecret(input.responseId,input.secret,d);if(!r)throw new SurveyError('This link has expired. Your survey is saved.',403);
 const media=(await d.prepare('SELECT id,kind,type FROM survey_media WHERE response_id=? AND removed=0').bind(input.responseId).all<{id:string;kind:string;type:string}>()).results;
 const clean=cleanReview(input.review,media.length);const chosen=clean.mediaIds.map(id=>media.find(m=>m.id===id)).filter(Boolean) as typeof media;
 if(chosen.length!==clean.mediaIds.length)throw new SurveyError('One of the files did not finish uploading. Remove it or try again.');
 const answers=json<Answers>(r.answers,{}),rating=typeof answers.overall==='number'?answers.overall as number:null,name=publicName(clean);
 const hash=await versionHash({text:clean.text,name,location:clean.location,rating:clean.showRating?rating:null,media:chosen.map(m=>m.id)});
 const existing=await d.prepare('SELECT * FROM survey_reviews WHERE response_id=?').bind(input.responseId).first<Record<string,unknown>>();
 const at=now(),id=existing?String(existing.id):rid('REV');
 // Every submission or change starts at Pending approval; an earlier approval does not carry over to new content.
 const stmts=[existing?d.prepare("UPDATE survey_reviews SET text=?,display_name=?,name=?,location=?,rating=?,show_rating=?,media=?,approved_media='[]',status='pending',version_hash=?,approved_hash='',approved_by='',approved_at='',published_at='',featured=0,revision=revision+1,updated_at=? WHERE id=?").bind(clean.text,clean.displayName,clean.name,clean.location,rating,clean.showRating?1:0,JSON.stringify(chosen),hash,at,id)
  :d.prepare("INSERT INTO survey_reviews (id,response_id,instance_id,trip_slug,trip_title,community,text,display_name,name,location,rating,show_rating,media,status,version_hash,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'pending',?,?,?)").bind(id,input.responseId,String(r.instance_id),String(r.trip_slug),String(r.trip_title),String(r.community),clean.text,clean.displayName,clean.name,clean.location,rating,clean.showRating?1:0,JSON.stringify(chosen),hash,at,at)];
 for(const type of ['review',...(chosen.length?['media','rights']:[]),...(clean.showRating?['rating']:[])])stmts.push(d.prepare('INSERT INTO survey_consents (id,review_id,type,wording_version,display_name,version_hash,media,granted_at) VALUES (?,?,?,?,?,?,?,?)').bind(rid('CON'),id,type,CONSENT_VERSION,name||'Anonymous',hash,JSON.stringify(chosen.map(m=>m.id)),at));
 stmts.push(audit(d,'customer','review.submit',id,{hash}));await d.batch(stmts);return {id,status:'pending' as const};
}
/** Customer withdraws consent with the private link they received: the review stops showing immediately. */
export async function withdrawReview(responseId:string,secret:string,db?:DB){const d=await surveyDb(db),r=await responseBySecret(responseId,secret,d);if(!r)throw new SurveyError('This link has expired. Contact us and we will remove it.',403);const at=now();
 const rev=await d.prepare('SELECT id FROM survey_reviews WHERE response_id=?').bind(responseId).first<{id:string}>();if(!rev)throw new SurveyError('There is no review to withdraw.',404);
 await d.batch([d.prepare("UPDATE survey_reviews SET status='withdrawn',published_at='',featured=0,revision=revision+1,updated_at=? WHERE id=?").bind(at,rev.id),d.prepare("UPDATE survey_consents SET withdrawn_at=? WHERE review_id=? AND withdrawn_at=''").bind(at,rev.id),audit(d,'customer','review.withdraw',rev.id,{})]);return {id:rev.id};}
export async function listReviews(db?:DB){const d=await surveyDb(db);const rows=(await d.prepare('SELECT * FROM survey_reviews ORDER BY created_at DESC LIMIT 1000').all<Record<string,unknown>>()).results;const consents=(await d.prepare('SELECT review_id,type,wording_version,granted_at,withdrawn_at FROM survey_consents ORDER BY granted_at').all<Record<string,unknown>>()).results;
 return rows.map(r=>({...toReview(r),consents:consents.filter(c=>c.review_id===r.id).map(c=>({type:String(c.type),wordingVersion:String(c.wording_version),grantedAt:String(c.granted_at),withdrawnAt:String(c.withdrawn_at)}))})) as ReviewRecord[];}
export async function reviewHistory(id:string,db?:DB){const d=await surveyDb(db);return (await d.prepare('SELECT at,actor,action,detail FROM survey_audit WHERE ref=? ORDER BY at').bind(id).all<{at:string;actor:string;action:string;detail:string}>()).results;}
type ReviewAction={action:'approve'|'publish'|'unpublish'|'reject'|'needs-review'|'archive'|'feature'|'organise';id:string;expectedRevision:number;mediaIds?:string[];placements?:string[];featured?:boolean;note?:string};
const BASS_ONLY=new Set(['approve','publish','feature']);
/** The single gate for public reviews. Approval and publication are refused for anyone but the owner account, whatever the caller. */
export async function decideReview(actor:string,body:ReviewAction,db?:DB){
 const d=await surveyDb(db),email=actor.trim().toLowerCase();if(BASS_ONLY.has(body.action)&&!isOwner(email))throw new SurveyError('Only Bass can approve or publish public reviews.',403);
 const row=await d.prepare('SELECT * FROM survey_reviews WHERE id=?').bind(body.id).first<Record<string,unknown>>();if(!row)throw new SurveyError('Review not found.',404);
 const r=toReview(row);if(r.revision!==Number(body.expectedRevision))throw new SurveyError('This review changed. Reload and try again.',409);
 if(r.status==='withdrawn'&&body.action!=='archive')throw new SurveyError('The customer withdrew this review. It cannot be shown.',409);
 const at=now();let set='',args:unknown[]=[];
 const consentOk=async()=>{const live=(await d.prepare("SELECT type FROM survey_consents WHERE review_id=? AND version_hash=? AND withdrawn_at=''").bind(r.id,r.versionHash).all<{type:string}>()).results.map(c=>c.type);return live;};
 if(body.action==='approve'||body.action==='publish'){
  const live=await consentOk();if(!live.includes('review'))throw new SurveyError('There is no valid publication consent for this version.',409);
  const media=(body.mediaIds||r.approvedMedia).filter(id=>r.media.some(m=>m.id===id));if(media.length&&!(live.includes('media')&&live.includes('rights')))throw new SurveyError('The customer did not consent to showing media. Approve the text only.',409);
  const placements=(body.placements||r.placements).filter(p=>(PLACEMENTS as readonly string[]).includes(p));if(body.action==='publish'&&!placements.length)throw new SurveyError('Choose where the review appears.');
  set="status=?,approved_hash=?,approved_by=?,approved_at=?,approved_media=?,placements=?"+(body.action==='publish'?',published_at=?':'');args=[body.action==='publish'?'published':'approved',r.versionHash,email,at,JSON.stringify(media),JSON.stringify(placements),...(body.action==='publish'?[at]:[])];
 }else if(body.action==='feature'){if(r.status!=='published'&&r.status!=='approved')throw new SurveyError('Approve the review first.',409);set='featured=?';args=[body.featured?1:0];}
 else if(body.action==='unpublish'){set="status='approved',published_at=''";}
 else if(body.action==='reject'){set="status='rejected',published_at='',featured=0";}
 else if(body.action==='needs-review'){set="status='needs-review',published_at='',featured=0";}
 else if(body.action==='archive'){set="status=?,published_at='',featured=0";args=[r.status==='withdrawn'?'withdrawn':'archived'];}
 else if(body.action==='organise'){// Marketing staff prepare: suggested placements only; nothing becomes public.
  const placements=(body.placements||[]).filter(p=>(PLACEMENTS as readonly string[]).includes(p));set='placements=?';args=[JSON.stringify(placements)];}
 else throw new SurveyError('Unknown action.');
 const res=await d.batch([d.prepare('UPDATE survey_reviews SET '+set+',revision=revision+1,updated_at=? WHERE id=? AND revision=?').bind(...args,at,r.id,r.revision),audit(d,email,'review.'+body.action,r.id,{note:body.note||'',media:body.mediaIds,placements:body.placements,hash:r.versionHash})]);
 if(!res[0].meta.changes)throw new SurveyError('This review changed. Reload and try again.',409);
 return (await listReviews(d)).find(x=>x.id===r.id)!;
}
/** Only published reviews whose approved version is the current version and whose consent is still valid. */
export async function publicReviews(filter:{tripSlug?:string;placement?:string;limit?:number}={},db?:DB):Promise<PublicReview[]>{
 const d=await surveyDb(db);const rows=(await d.prepare("SELECT r.* FROM survey_reviews r WHERE r.status='published' AND r.approved_hash=r.version_hash AND r.approved_by=? AND EXISTS (SELECT 1 FROM survey_consents c WHERE c.review_id=r.id AND c.type='review' AND c.version_hash=r.version_hash AND c.withdrawn_at='') ORDER BY r.featured DESC,r.published_at DESC LIMIT 200").bind(OWNER_EMAIL).all<Record<string,unknown>>()).results.map(toReview);
 const mediaOk=new Set((await d.prepare("SELECT review_id FROM survey_consents WHERE type='media' AND withdrawn_at=''").all<{review_id:string}>()).results.map(c=>c.review_id));
 const ratingOk=new Set((await d.prepare("SELECT review_id FROM survey_consents WHERE type='rating' AND withdrawn_at=''").all<{review_id:string}>()).results.map(c=>c.review_id));
 return rows.filter(r=>(!filter.tripSlug||r.tripSlug===filter.tripSlug)&&(!filter.placement||r.placements.includes(filter.placement))).slice(0,filter.limit||12).map(r=>({id:r.id,text:r.text,name:publicName(r),location:r.location,rating:r.showRating&&ratingOk.has(r.id)?r.rating:null,tripSlug:r.tripSlug,tripTitle:r.tripTitle,community:r.community,media:mediaOk.has(r.id)?r.media.filter(m=>r.approvedMedia.includes(m.id)).sort((a,b)=>r.approvedMedia.indexOf(a.id)-r.approvedMedia.indexOf(b.id)).map(m=>({id:m.id,kind:m.kind as 'image'|'video'})):[],featured:r.featured,placements:r.placements,publishedAt:r.publishedAt}));
}
/** Public media is served only while its review is published, approved by the owner and consented. */
export async function publicMedia(mediaId:string,db?:DB){const reviews=await publicReviews({limit:200},db);if(!reviews.some(r=>r.media.some(m=>m.id===mediaId)))return null;return mediaRecord(mediaId,db);}

// ---------- Feedback cases ----------
export const CASE_STATES=['new','assigned','in-progress','resolved','verified','closed'] as const;
export type CaseRecord={id:string;responseId:string;instanceId:string;category:string;priority:string;department:string;reason:string;status:typeof CASE_STATES[number];owner:string;due:string;contactOk:boolean;requestId:string;resolution:string;history:{at:string;actor:string;action:string;note?:string}[];revision:number;createdAt:string;updatedAt:string;tripTitle?:string;startDate?:string};
export async function listCases(filter:{departments?:string[]}={},db?:DB){const d=await surveyDb(db);const rows=(await d.prepare('SELECT c.*,i.trip_title,i.start_date FROM survey_cases c JOIN survey_instances i ON i.id=c.instance_id ORDER BY c.created_at DESC LIMIT 1000').all<Record<string,unknown>>()).results;
 return rows.map(r=>({id:String(r.id),responseId:String(r.response_id),instanceId:String(r.instance_id),category:String(r.category),priority:String(r.priority),department:String(r.department),reason:String(r.reason),status:String(r.status),owner:String(r.owner),due:String(r.due),contactOk:!!r.contact_ok,requestId:String(r.request_id),resolution:String(r.resolution),history:json(r.history,[]),revision:Number(r.revision),createdAt:String(r.created_at),updatedAt:String(r.updated_at),tripTitle:String(r.trip_title),startDate:String(r.start_date)}) as CaseRecord).filter(c=>!filter.departments||filter.departments.includes(c.department));}
export async function updateCase(actor:string,body:{id:string;expectedRevision:number;status?:string;owner?:string;due?:string;department?:string;priority?:string;resolution?:string;note?:string;requestId?:string},db?:DB){
 const d=await surveyDb(db),c=(await listCases({},d)).find(x=>x.id===body.id);if(!c)throw new SurveyError('Case not found.',404);if(c.revision!==Number(body.expectedRevision))throw new SurveyError('This case changed. Reload and try again.',409);
 const next={...c};if(body.status){if(!(CASE_STATES as readonly string[]).includes(body.status))throw new SurveyError('Unknown status.');if(body.status==='closed'&&!c.resolution&&!body.resolution)throw new SurveyError('Add a resolution summary before closing.');next.status=body.status as CaseRecord['status'];}
 if(body.owner!==undefined)next.owner=body.owner.trim().toLowerCase().slice(0,160);if(body.due!==undefined){if(body.due&&!validDate(body.due))throw new SurveyError('Choose a valid date.');next.due=body.due;}
 if(body.department)next.department=body.department.slice(0,40);if(body.priority&&['urgent','high','normal'].includes(body.priority))next.priority=body.priority;if(body.resolution!==undefined)next.resolution=body.resolution.slice(0,4000);if(body.requestId)next.requestId=body.requestId.slice(0,80);
 const at=now(),entry={at,actor,action:body.status?'Status: '+body.status:body.requestId?'Department request '+body.requestId:'Updated',...(body.note?{note:body.note.slice(0,2000)}:{})};
 const res=await d.prepare('UPDATE survey_cases SET status=?,owner=?,due=?,department=?,priority=?,resolution=?,request_id=?,history=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?').bind(next.status,next.owner,next.due,next.department,next.priority,next.resolution,next.requestId,JSON.stringify([...c.history,entry]),at,c.id,c.revision).run();
 if(!res.meta.changes)throw new SurveyError('This case changed. Reload and try again.',409);return {...next,history:[...c.history,entry],revision:c.revision+1,updatedAt:at};
}

// ---------- Settings (routing) ----------
export async function readSettings(db?:DB){const d=await surveyDb(db);const r=await d.prepare("SELECT data FROM survey_settings WHERE id='main'").first<{data:string}>();const s=json<{routing?:Record<string,string>}>(r?.data,{});return {routing:{...DEFAULT_ROUTING,...(s.routing||{})}};}
export async function saveRouting(actor:string,routing:Record<string,string>,db?:DB){const d=await surveyDb(db);const clean=Object.fromEntries(Object.entries(routing).filter(([k,v])=>k in DEFAULT_ROUTING&&/^[a-z-]{2,30}$/.test(v)));await d.batch([d.prepare("INSERT INTO survey_settings (id,data,updated_at,updated_by) VALUES ('main',?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at,updated_by=excluded.updated_by").bind(JSON.stringify({routing:clean}),now(),actor),audit(d,actor,'routing.save','settings',clean)]);return readSettings(d);}

// ---------- Overview ----------
export async function overview(filter:Parameters<typeof listResponses>[0]={},db?:DB){
 const d=await surveyDb(db),rows=await listResponses(filter,d),m=metrics(rows),cases=await listCases({},d),reviews=await listReviews(d);
 const instances=[...new Set(rows.map(r=>r.instanceId))];let eligible=0;for(const i of instances)eligible+=await eligibleParticipants(i,d);
 const byTrip=new Map<string,typeof rows>();for(const r of rows){const k=r.tripTitle||'';byTrip.set(k,[...(byTrip.get(k)||[]),r]);}
 const trend=new Map<string,typeof rows>();for(const r of rows){const k=r.submittedAt.slice(0,10);trend.set(k,[...(trend.get(k)||[]),r]);}
 return {metrics:m,completion:completionRate(rows,eligible),
  trend:[...trend.entries()].sort().map(([day,list])=>{const x=metrics(list);return {day,n:x.responses,average:x.overall.average,csat:x.overall.csat};}),
  trips:[...byTrip.entries()].map(([title,list])=>{const x=metrics(list);return {title,n:x.responses,average:x.overall.average,csat:x.overall.csat,nps:x.nps.score};}).sort((a,b)=>(b.average??0)-(a.average??0)),
  openCases:cases.filter(c=>!['resolved','verified','closed'].includes(c.status)).length,resolvedCases:cases.filter(c=>['resolved','verified','closed'].includes(c.status)).length,urgent:cases.filter(c=>c.priority!=='normal'&&!['resolved','verified','closed'].includes(c.status)).slice(0,6),
  pendingReviews:reviews.filter(r=>r.status==='pending'||r.status==='needs-review').length,publishedReviews:reviews.filter(r=>r.status==='published').length};
}
export {REVIEW_STATES,bangkokDate};
