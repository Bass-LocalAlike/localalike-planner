// Links & QR storage. Every read and write here is scoped to one owner: the signed-in person's own email, taken from the session and never from the request.
// The public redirect (app/go) does not come through this file's ownership checks: a short link works for anyone.
import {createHash} from 'node:crypto';
import {oncePerDatabase} from '@/lib/once-per-database';
import {ensureLinkAssociations,linkDb,trackingBaseUrl} from '@/lib/tracked-links';
import type {LinkAssociation} from '@/lib/link-associations';
import {aliasProblem,CATEGORY_COLORS,cleanCategory,cleanDescription,cleanDestination,cleanName,cleanTags,cleanUtm,DEFAULT_CATEGORIES,destinationHost,fillDays,finalDestination,normalizeAlias,redirectChanges,shortCode,sourceOf,suggestAlias,UTM_FIELDS,type Category,type ManagedLink,type Utm} from './model';

export class LinkError extends Error{constructor(message:string,public status=400,public extra:Record<string,unknown>={}){super(message);}}
const now=()=>new Date().toISOString();
/** Who a link belongs to. A link made before ownership was recorded belongs to the account stored as its creator; one with no usable creator belongs to nobody until it is reconciled. */
const OWNER="COALESCE(b.owner, CASE WHEN l.created_by LIKE '%_@_%' THEN lower(trim(l.created_by)) ELSE '' END)";

export async function ensureLinks(){
 await ensureLinkAssociations();
 const db=linkDb();
 await oncePerDatabase(db,'link_library_v1',async()=>{
  await db.batch([
   db.prepare("CREATE TABLE IF NOT EXISTS link_library (link_id INTEGER PRIMARY KEY, owner TEXT NOT NULL, owner_source TEXT NOT NULL DEFAULT 'creator', category_id TEXT, tags TEXT NOT NULL DEFAULT '[]', description TEXT NOT NULL DEFAULT '', favorite INTEGER NOT NULL DEFAULT 0, archived_at TEXT, revision INTEGER NOT NULL DEFAULT 1)"),
   db.prepare('CREATE INDEX IF NOT EXISTS link_library_owner ON link_library(owner)'),
   db.prepare('CREATE TABLE IF NOT EXISTS link_categories (id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, color TEXT NOT NULL, sort INTEGER NOT NULL)'),
   db.prepare('CREATE INDEX IF NOT EXISTS link_categories_owner ON link_categories(owner,sort)'),
   db.prepare('CREATE TABLE IF NOT EXISTS link_prefs (owner TEXT PRIMARY KEY, seeded INTEGER NOT NULL DEFAULT 0)'),
   db.prepare('CREATE TABLE IF NOT EXISTS link_revisions (id INTEGER PRIMARY KEY AUTOINCREMENT, link_id INTEGER NOT NULL, at TEXT NOT NULL, actor TEXT NOT NULL, summary TEXT NOT NULL, before_json TEXT NOT NULL, after_json TEXT NOT NULL)'),
   db.prepare('CREATE INDEX IF NOT EXISTS link_revisions_link ON link_revisions(link_id,id)'),
   db.prepare('CREATE TABLE IF NOT EXISTS link_click_facts (click_id INTEGER PRIMARY KEY, link_id INTEGER NOT NULL, device TEXT, country TEXT)'),
   db.prepare('CREATE INDEX IF NOT EXISTS link_click_facts_link ON link_click_facts(link_id)'),
  ]);
  await adopt();
 });
}
/** Records the owner of every link that has none yet, from the creator stored when it was made. Nothing is guessed: a link without a usable creator is kept with no owner. */
export async function adopt(){
 await linkDb().prepare("INSERT OR IGNORE INTO link_library (link_id,owner,owner_source) SELECT id, CASE WHEN created_by LIKE '%_@_%' THEN lower(trim(created_by)) ELSE '' END, CASE WHEN created_by LIKE '%_@_%' THEN 'creator' ELSE 'unresolved' END FROM tracked_links").run();
}

type Row={id:number;slug:string;destinationUrl:string;utmSource:string|null;utmMedium:string|null;utmCampaign:string|null;utmContent:string|null;utmTerm:string|null;active:number;createdAt:string;updatedAt:string;campaign:string|null;content:string|null;title:string|null;associationTitle:string|null;categoryId:string|null;tags:string|null;description:string|null;favorite:number|null;archivedAt:string|null;revision:number|null;totalClicks:number;lastClicked:string|null};
const SELECT=`SELECT l.id,l.slug,l.destination_url AS destinationUrl,l.utm_source AS utmSource,l.utm_medium AS utmMedium,l.utm_campaign AS utmCampaign,l.utm_content AS utmContent,l.utm_term AS utmTerm,l.active,l.created_at AS createdAt,l.updated_at AS updatedAt,l.campaign,l.content,
 d.title,d.association_title AS associationTitle,b.category_id AS categoryId,b.tags,b.description,b.favorite,b.archived_at AS archivedAt,b.revision,
 (SELECT COUNT(*) FROM tracked_link_clicks c WHERE c.link_id=l.id) AS totalClicks,(SELECT MAX(c.clicked_at) FROM tracked_link_clicks c WHERE c.link_id=l.id) AS lastClicked
 FROM tracked_links l LEFT JOIN link_library b ON b.link_id=l.id LEFT JOIN tracked_link_details d ON d.link_id=l.id`;
function shape(row:Row):ManagedLink{
 const utm=Object.fromEntries(UTM_FIELDS.map(([key])=>[key,String(row[key]??'')])) as Utm;
 let tags:string[]=[];try{tags=cleanTags(JSON.parse(row.tags||'[]'));}catch{tags=[];}
 let finalUrl=row.destinationUrl;try{finalUrl=finalDestination(row.destinationUrl,utm);}catch{/* an old stored address that no longer parses is shown as it is */}
 return {id:row.id,slug:row.slug,shortUrl:`${trackingBaseUrl()}/${row.slug}`,name:row.title||row.content||row.campaign||row.slug,destinationUrl:row.destinationUrl,finalUrl,host:destinationHost(row.destinationUrl),description:row.description||'',categoryId:row.categoryId||'',tags,favorite:!!row.favorite,archived:!!row.archivedAt,active:!!row.active,revision:row.revision||1,createdAt:row.createdAt,updatedAt:row.updatedAt,totalClicks:Number(row.totalClicks)||0,lastClicked:row.lastClicked,linkedTo:row.associationTitle||'',...utm};
}
export async function listOwn(owner:string){await ensureLinks();const result=await linkDb().prepare(`${SELECT} WHERE ${OWNER}=? ORDER BY l.created_at DESC,l.id DESC`).bind(owner).all<Row>();return (result.results??[]).map(shape);}
/** A link the person does not own is reported exactly like one that does not exist. */
export async function getOwn(owner:string,id:number){await ensureLinks();if(!Number.isSafeInteger(id)||id<1)throw new LinkError('Link not found',404);const row=await linkDb().prepare(`${SELECT} WHERE l.id=? AND ${OWNER}=?`).bind(id,owner).first<Row>();if(!row)throw new LinkError('Link not found',404);return shape(row);}
export async function ownerOf(id:number){await ensureLinks();const row=await linkDb().prepare(`SELECT ${OWNER} AS owner FROM tracked_links l LEFT JOIN link_library b ON b.link_id=l.id WHERE l.id=?`).bind(id).first<{owner:string}>();return row?.owner||'';}

export async function aliasState(value:string){
 await ensureLinks();const alias=normalizeAlias(value),problem=aliasProblem(alias);
 if(problem)return {alias,available:false,reason:problem};
 // An alias is never handed out twice: links are archived or switched off, not removed, so a used address stays taken.
 const taken=await linkDb().prepare('SELECT 1 AS x FROM tracked_links WHERE slug=?').bind(alias).first();
 return {alias,available:!taken,reason:taken?'That address is already in use.':''};
}
async function freeAlias(name:string,seed:string){
 const base=suggestAlias(name);
 if(base)for(const candidate of [base,...[2,3,4,5,6,7,8,9].map(n=>base+'-'+n)])if((await aliasState(candidate)).available)return candidate;
 for(let n=0;n<6;n++){const candidate=shortCode(seed+':'+n);if((await aliasState(candidate)).available)return candidate;}
 throw new LinkError('Could not find a free short address. Type one yourself.',409);
}

// ---- categories ----
const id=(prefix:string)=>prefix+crypto.randomUUID().replace(/-/g,'').slice(0,12);
export async function categories(owner:string):Promise<Category[]>{
 await ensureLinks();const db=linkDb();
 const seeded=await db.prepare('SELECT seeded FROM link_prefs WHERE owner=?').bind(owner).first<{seeded:number}>();
 if(!seeded?.seeded){
  // Starting categories are given once. After that the list is the person's own, including an empty one.
  await db.batch([db.prepare('INSERT INTO link_prefs (owner,seeded) VALUES (?,1) ON CONFLICT(owner) DO UPDATE SET seeded=1 WHERE seeded=0').bind(owner),...DEFAULT_CATEGORIES.map((name,index)=>db.prepare('INSERT INTO link_categories (id,owner,name,color,sort) SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM link_categories WHERE owner=? AND name=?)').bind(id('c_'),owner,name,CATEGORY_COLORS[index%CATEGORY_COLORS.length],index,owner,name))]);
 }
 const rows=await db.prepare('SELECT id,name,color,sort FROM link_categories WHERE owner=? ORDER BY sort,name').bind(owner).all<Category>();return rows.results??[];
}
export async function saveCategory(owner:string,input:{id?:unknown;name?:unknown;color?:unknown}){
 const list=await categories(owner),{name,color}=cleanCategory(input),own=list.find(item=>item.id===input.id);
 if(input.id&&!own)throw new LinkError('Category not found',404);
 if(list.some(item=>item.id!==own?.id&&item.name.toLowerCase()===name.toLowerCase()))throw new LinkError('You already have a category with that name.',409);
 if(!own&&list.length>=40)throw new LinkError('You can keep up to 40 categories.',400);
 if(own)await linkDb().prepare('UPDATE link_categories SET name=?,color=? WHERE id=? AND owner=?').bind(name,color,own.id,owner).run();
 else await linkDb().prepare('INSERT INTO link_categories (id,owner,name,color,sort) VALUES (?,?,?,?,?)').bind(id('c_'),owner,name,color,Math.max(-1,...list.map(item=>item.sort))+1).run();
}
/** Removing a category never removes a link: its links become uncategorized. */
export async function removeCategory(owner:string,categoryId:string){await categories(owner);const db=linkDb();await db.batch([db.prepare('UPDATE link_library SET category_id=NULL WHERE owner=? AND category_id=?').bind(owner,categoryId),db.prepare('DELETE FROM link_categories WHERE owner=? AND id=?').bind(owner,categoryId)]);}
export async function orderCategories(owner:string,ids:unknown){const list=await categories(owner),wanted=(Array.isArray(ids)?ids:[]).map(String).filter(value=>list.some(item=>item.id===value));if(!wanted.length)return;const db=linkDb();await db.batch(wanted.map((value,index)=>db.prepare('UPDATE link_categories SET sort=? WHERE id=? AND owner=?').bind(index,value,owner)));}
async function ownCategory(owner:string,value:unknown){const wanted=String(value||'');if(!wanted)return null;if(!(await categories(owner)).some(item=>item.id===wanted))throw new LinkError('Choose one of your own categories.',400);return wanted;}

// ---- create ----
export type CreateInput={name?:unknown;destinationUrl?:unknown;alias?:unknown;categoryId?:unknown;tags?:unknown;description?:unknown;requestId?:unknown}&Record<string,unknown>;
export async function createLink(owner:string,input:CreateInput,association:LinkAssociation|null){
 await ensureLinks();const db=linkDb();
 const name=cleanName(input.name),destinationUrl=cleanDestination(input.destinationUrl),utm=cleanUtm(input),tags=cleanTags(input.tags),description=cleanDescription(input.description);
 const requestId=String(input.requestId||'');if(!/^[a-zA-Z0-9._:-]{8,100}$/.test(requestId))throw new LinkError('Invalid request ID');
 // The same request sent twice (a double click, a retry after a lost answer) returns the link it already made.
 const creationKey=createHash('sha256').update(owner+':'+requestId).digest('hex');
 const requestHash=createHash('sha256').update(JSON.stringify([name,destinationUrl,String(input.alias||''),utm,String(input.categoryId||''),tags,description,association?.type||null,association?.id||null])).digest('hex');
 const previous=await db.prepare('SELECT link_id AS id,request_hash AS hash FROM tracked_link_details WHERE creation_key=?').bind(creationKey).first<{id:number;hash:string}>();
 if(previous){if(previous.hash!==requestHash)throw new LinkError('This request belongs to different link details. Start a new link.',409);return {link:await getOwn(owner,previous.id),created:false};}
 const categoryId=await ownCategory(owner,input.categoryId);
 let slug=normalizeAlias(String(input.alias||''));
 if(String(input.alias||'').trim()){const state=await aliasState(slug);if(!state.available)throw new LinkError(state.reason,state.reason.includes('in use')?409:400);}
 else slug=await freeAlias(name,creationKey);
 const at=now(),plannerRow=association?.type==='content'?association.row:null;
 const statements=[
  db.prepare('INSERT INTO tracked_links (slug,destination_url,utm_source,utm_medium,utm_campaign,utm_content,utm_term,planner_row,campaign,content,channel,active,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,?,?)').bind(slug,destinationUrl,utm.utmSource,utm.utmMedium,utm.utmCampaign,utm.utmContent,utm.utmTerm||null,plannerRow,association?.campaign||null,association?.title||null,association?.channel||null,owner,at,at),
  db.prepare('INSERT INTO tracked_link_details (link_id,title,association_kind,association_title,creation_key,request_hash) SELECT id,?,?,?,?,? FROM tracked_links WHERE slug=?').bind(name,association?.type||null,association?.title||null,creationKey,requestHash,slug),
  db.prepare("INSERT INTO link_library (link_id,owner,owner_source,category_id,tags,description) SELECT id,?,'creator',?,?,? FROM tracked_links WHERE slug=?").bind(owner,categoryId,JSON.stringify(tags),description,slug),
 ];
 if(association)statements.push(db.prepare('INSERT INTO tracked_link_associations (link_id,record_type,record_id) SELECT id,?,? FROM tracked_links WHERE slug=?').bind(association.type==='content'?'content':'project',association.id,slug));
 try{await db.batch(statements);}catch(error){if(/UNIQUE|constraint/i.test(String(error)))throw new LinkError('That address is already in use.',409);throw error;}
 const row=await db.prepare('SELECT id FROM tracked_links WHERE slug=?').bind(slug).first<{id:number}>();
 return {link:await getOwn(owner,row!.id),created:true};
}

// ---- edit ----
export type Patch={name?:unknown;destinationUrl?:unknown;categoryId?:unknown;tags?:unknown;description?:unknown;favorite?:unknown;archived?:unknown;active?:unknown;revision?:unknown;confirm?:unknown}&Record<string,unknown>;
/** Saves the owner's changes. The short address itself cannot be changed here, so printed codes keep working. A change to where the link goes must be confirmed and is written to the history. */
export async function updateLink(owner:string,linkId:number,patch:Patch){
 const before=await getOwn(owner,linkId),db=linkDb();
 const expected=Number(patch.revision);
 if(!Number.isInteger(expected))throw new LinkError('Reload this link before saving.',409);
 if(expected!==before.revision)throw new LinkError('This link was changed somewhere else. Reload to see the latest version before saving.',409,{latest:before});
 const has=(key:string)=>patch[key]!==undefined;
 const utm=cleanUtm({...before,...Object.fromEntries(UTM_FIELDS.filter(([key])=>has(key)).map(([key])=>[key,patch[key]]))});
 const after={...before,...utm,name:has('name')?cleanName(patch.name):before.name,destinationUrl:has('destinationUrl')?cleanDestination(patch.destinationUrl):before.destinationUrl,categoryId:has('categoryId')?(await ownCategory(owner,patch.categoryId))||'':before.categoryId,tags:has('tags')?cleanTags(patch.tags):before.tags,description:has('description')?cleanDescription(patch.description):before.description,favorite:has('favorite')?!!patch.favorite:before.favorite,archived:has('archived')?!!patch.archived:before.archived,active:has('active')?!!patch.active:before.active};
 const changes=redirectChanges(before,after),sensitive=changes.filter(change=>change.key==='destinationUrl'||change.key==='active');
 if(sensitive.length&&patch.confirm!==true)throw new LinkError('Confirm the change to where this link goes.',428,{needsConfirm:true,changes});
 const at=now(),guard='EXISTS (SELECT 1 FROM link_library WHERE link_id=? AND owner=? AND revision=?)',g=[linkId,owner,expected];
 // One transaction. Every statement depends on the revision still being the one the person saw; the last one moves it on. If another save got there first, nothing here applies.
 const result=await db.batch([
  db.prepare("INSERT OR IGNORE INTO link_library (link_id,owner,owner_source) VALUES (?,?,'creator')").bind(linkId,owner),
  db.prepare(`UPDATE tracked_links SET destination_url=?,utm_source=?,utm_medium=?,utm_campaign=?,utm_content=?,utm_term=?,active=?,updated_at=? WHERE id=? AND ${guard}`).bind(after.destinationUrl,after.utmSource,after.utmMedium,after.utmCampaign,after.utmContent,after.utmTerm||null,after.active?1:0,at,linkId,...g),
  db.prepare(`INSERT INTO tracked_link_details (link_id,title) SELECT ?,? WHERE ${guard} ON CONFLICT(link_id) DO UPDATE SET title=excluded.title`).bind(linkId,after.name,...g),
  db.prepare(`INSERT INTO link_revisions (link_id,at,actor,summary,before_json,after_json) SELECT ?,?,?,?,?,? WHERE ? AND ${guard}`).bind(linkId,at,owner,changes.map(change=>change.label).join(', '),JSON.stringify(Object.fromEntries(changes.map(change=>[change.key,change.before]))),JSON.stringify(Object.fromEntries(changes.map(change=>[change.key,change.after]))),changes.length?1:0,...g),
  db.prepare('UPDATE link_library SET category_id=?,tags=?,description=?,favorite=?,archived_at=?,revision=revision+1 WHERE link_id=? AND owner=? AND revision=?').bind(after.categoryId||null,JSON.stringify(after.tags),after.description,after.favorite?1:0,after.archived?(before.archived?await archivedAt(linkId):at):null,...g),
 ]);
 if(!result[4]?.meta?.changes)throw new LinkError('This link was changed somewhere else. Reload to see the latest version before saving.',409,{latest:await getOwn(owner,linkId)});
 return getOwn(owner,linkId);
}
async function archivedAt(linkId:number){return (await linkDb().prepare('SELECT archived_at AS at FROM link_library WHERE link_id=?').bind(linkId).first<{at:string|null}>())?.at||now();}

/** One action on several of the person's own links. Ids that are not theirs are skipped without saying so. */
export async function bulk(owner:string,ids:unknown,action:{categoryId?:unknown;archived?:unknown;favorite?:unknown}){
 await ensureLinks();await adopt();
 const list=[...new Set((Array.isArray(ids)?ids:[]).map(Number).filter(value=>Number.isSafeInteger(value)&&value>0))].slice(0,200);if(!list.length)throw new LinkError('Choose at least one link.');
 const marks=list.map(()=>'?').join(','),db=linkDb(),at=now();
 if(action.categoryId!==undefined){const categoryId=await ownCategory(owner,action.categoryId);await db.prepare(`UPDATE link_library SET category_id=?,revision=revision+1 WHERE owner=? AND link_id IN (${marks})`).bind(categoryId,owner,...list).run();}
 else if(typeof action.archived==='boolean')await db.prepare(`UPDATE link_library SET archived_at=CASE WHEN ? THEN COALESCE(archived_at,?) ELSE NULL END,revision=revision+1 WHERE owner=? AND link_id IN (${marks})`).bind(action.archived?1:0,at,owner,...list).run();
 else if(typeof action.favorite==='boolean')await db.prepare(`UPDATE link_library SET favorite=?,revision=revision+1 WHERE owner=? AND link_id IN (${marks})`).bind(action.favorite?1:0,owner,...list).run();
 else throw new LinkError('Nothing to change.');
}

// ---- history and analytics ----
export async function history(owner:string,linkId:number){await getOwn(owner,linkId);const rows=await linkDb().prepare('SELECT id,at,actor,summary,before_json AS beforeJson,after_json AS afterJson FROM link_revisions WHERE link_id=? ORDER BY id DESC LIMIT 50').bind(linkId).all<{id:number;at:string;actor:string;summary:string;beforeJson:string;afterJson:string}>();return (rows.results??[]).map(row=>({id:row.id,at:row.at,actor:row.actor,summary:row.summary,before:safe(row.beforeJson),after:safe(row.afterJson)}));}
const safe=(text:string)=>{try{return JSON.parse(text) as Record<string,string>;}catch{return {};}};
export async function analytics(owner:string,linkId:number,range:{range:string;from:string;to:string}){
 const link=await getOwn(owner,linkId),db=linkDb();
 // Clicks are stored in UTC; days are counted in Bangkok time.
 const DAY="substr(datetime(c.clicked_at,'+7 hours'),1,10)",where=`c.link_id=? AND ${DAY}>=? AND ${DAY}<=?`,args=[linkId,range.from,range.to];
 const [total,daily,referrers,devices,countries]=await Promise.all([
  db.prepare(`SELECT COUNT(*) AS clicks,COUNT(DISTINCT c.visitor_hash) AS visitors,COUNT(f.click_id) AS described FROM tracked_link_clicks c LEFT JOIN link_click_facts f ON f.click_id=c.id WHERE ${where}`).bind(...args).first<{clicks:number;visitors:number;described:number}>(),
  db.prepare(`SELECT ${DAY} AS date,COUNT(*) AS clicks FROM tracked_link_clicks c WHERE ${where} GROUP BY 1 ORDER BY 1`).bind(...args).all<{date:string;clicks:number}>(),
  db.prepare(`SELECT COALESCE(c.referrer,'') AS referrer,COUNT(*) AS clicks FROM tracked_link_clicks c WHERE ${where} GROUP BY 1 ORDER BY 2 DESC LIMIT 200`).bind(...args).all<{referrer:string;clicks:number}>(),
  db.prepare(`SELECT COALESCE(f.device,'unknown') AS name,COUNT(*) AS clicks FROM tracked_link_clicks c JOIN link_click_facts f ON f.click_id=c.id WHERE ${where} GROUP BY 1 ORDER BY 2 DESC`).bind(...args).all<{name:string;clicks:number}>(),
  db.prepare(`SELECT COALESCE(NULLIF(f.country,''),'Unknown') AS name,COUNT(*) AS clicks FROM tracked_link_clicks c JOIN link_click_facts f ON f.click_id=c.id WHERE ${where} GROUP BY 1 ORDER BY 2 DESC LIMIT 12`).bind(...args).all<{name:string;clicks:number}>(),
 ]);
 const sources=new Map<string,number>();for(const row of referrers.results??[])sources.set(sourceOf(row.referrer),(sources.get(sourceOf(row.referrer))||0)+Number(row.clicks));
 const clicks=Number(total?.clicks)||0,described=Number(total?.described)||0;
 return {link,range,clicks,visitors:Number(total?.visitors)||0,daily:fillDays(range.from,range.to,daily.results??[]),sources:[...sources].map(([name,count])=>({name,clicks:count})).sort((a,b)=>b.clicks-a.clicks).slice(0,8),
  // Device and country are recorded only for clicks made after this tool was released. Older clicks have none, and nothing is invented for them.
  described,devices:described?devices.results??[]:null,countries:described?countries.results??[]:null};
}

// ---- reconciliation (Owner account only; the caller checks that) ----
export async function unresolved(){await ensureLinks();await adopt();const rows=await linkDb().prepare("SELECT l.id,l.slug,l.created_by AS createdBy,l.created_at AS createdAt FROM tracked_links l JOIN link_library b ON b.link_id=l.id WHERE b.owner='' ORDER BY l.id").all<{id:number;slug:string;createdBy:string;createdAt:string}>();return rows.results??[];}
export async function assignOwner(linkId:number,email:string,by:string){
 const owner=email.trim().toLowerCase();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(owner))throw new LinkError('Enter the owner’s work email.');
 const db=linkDb(),result=await db.prepare("UPDATE link_library SET owner=?,owner_source=? WHERE link_id=? AND owner=''").bind(owner,'reconciled by '+by,linkId).run();
 if(!result.meta?.changes)throw new LinkError('That link already has an owner.',409);
 await db.prepare("INSERT INTO link_revisions (link_id,at,actor,summary,before_json,after_json) VALUES (?,?,?,'Owner recorded','{}',?)").bind(linkId,now(),by,JSON.stringify({owner})).run();
}
