import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {getPermissions,getProjectScope,OWNER_EMAIL,pageAccess} from '@/lib/access';
import {mayUseLinks} from '@/lib/links/model';
import {oncePerDatabase} from '@/lib/once-per-database';
import {callStudio} from '@/lib/studio/server';
import {type Board,type BoardItem,type BoardSummary,type Group,type IdeaData,type IdeaLink,get} from './model';
export const headers={'Cache-Control':'no-store, private'};
/** A refusal the person may read. `status` 404 is used for boards that belong to someone else, so nothing confirms they exist. */
export class IdeaError extends Error{constructor(message:string,public status=400){super(message);}}
const missing=()=>new IdeaError('This board is unavailable.',404);

/** The one shared context so far. A team board stores this as its owner; personal boards keep the person's email. */
export const TEAM='team:marketing';
export type TeamAccess={view:boolean;edit:boolean};
/**
 * Marketing team boards follow Ideation (marketing.ideation). Selected-project accounts (external project editors)
 * never reach them, whatever their page settings say.
 */
export async function teamAccess(email:string):Promise<TeamAccess>{
 if(email===OWNER_EMAIL)return {view:true,edit:true};
 if((await getProjectScope(email))!==null)return {view:false,edit:false};
 const page=await pageAccess(email,'marketing.ideation');return {view:page.view,edit:page.edit};
}
/** Whose boards a request may reach: always the person's own; the Marketing boards only with Ideation access. */
export function owners(who:{email:string;team:TeamAccess},write=false){return [who.email,...((write?who.team.edit:who.team.view)?[TEAM]:[])];}
/**
 * Ideas is a personal tool for every staff account. The owner of a personal board is always the signed-in person;
 * nothing in a request can name another owner, and no role sees another person's boards. Team boards are owned by
 * the team context, never by a person, and an idea only reaches one through an explicit share (a copy).
 */
export async function access(request:Request,write=false){
 const user=await getChatGPTUser();if(!user)throw new IdeaError('Sign in required.',401);
 if(!mayUseLinks(await getPermissions(user.email)))throw new IdeaError('Ideas is available to staff accounts.',403);
 if(write){const origin=request.headers.get('origin');if(origin!==new URL(request.url).origin)throw new IdeaError('Open this action from Planner.',403);}
 if(!env.DB)throw new IdeaError('Board storage is unavailable.',503);
 await ensureIdeas();
 const email=user.email.trim().toLowerCase();
 return {user,email,name:user.fullName||user.email,reviewer:email===OWNER_EMAIL,team:await teamAccess(email)};
}
/** Additive tables only. The four original idea_* tables are never altered. */
export function ensureIdeas(){const db=env.DB!;return oncePerDatabase(db,'idea_personal_v1',()=>db.batch([
 db.prepare('CREATE TABLE IF NOT EXISTS idea_board_meta (board_id TEXT PRIMARY KEY, favorite INTEGER NOT NULL DEFAULT 0, archived_at TEXT, deleted_at TEXT, folder TEXT NOT NULL DEFAULT \'\', cover TEXT NOT NULL DEFAULT \'\', updated_at TEXT)'),
 db.prepare('CREATE TABLE IF NOT EXISTS idea_templates (id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, groups_json TEXT NOT NULL, scene_json TEXT NOT NULL, created_at TEXT NOT NULL)'),
 db.prepare('CREATE INDEX IF NOT EXISTS idea_templates_owner ON idea_templates(owner)'),
 db.prepare('CREATE TABLE IF NOT EXISTS idea_files (id TEXT PRIMARY KEY, board_id TEXT NOT NULL, owner TEXT NOT NULL, content_type TEXT NOT NULL, size INTEGER NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL)'),
 db.prepare('CREATE INDEX IF NOT EXISTS idea_files_board ON idea_files(board_id)'),
 db.prepare('CREATE TABLE IF NOT EXISTS idea_links (idea_id TEXT NOT NULL, kind TEXT NOT NULL, board_id TEXT NOT NULL, record_id TEXT NOT NULL, title TEXT NOT NULL DEFAULT \'\', created_at TEXT NOT NULL, PRIMARY KEY (idea_id,kind))'),
 db.prepare('CREATE INDEX IF NOT EXISTS idea_links_board ON idea_links(board_id)'),
]).then(()=>oncePerDatabase(db,'idea_team_v1',()=>db.batch([
 // Who made a team board, so only they or the Owner account can delete it.
 db.prepare('CREATE TABLE IF NOT EXISTS idea_team_boards (board_id TEXT PRIMARY KEY, context TEXT NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL)'),
 // One row per explicit share: the private idea stays where it is; the team gets a copy.
 db.prepare('CREATE TABLE IF NOT EXISTS idea_shares (source_idea TEXT NOT NULL, board_id TEXT NOT NULL, shared_idea TEXT NOT NULL, shared_by TEXT NOT NULL, shared_at TEXT NOT NULL, PRIMARY KEY (source_idea,board_id))'),
 db.prepare('CREATE TABLE IF NOT EXISTS idea_votes (idea_id TEXT NOT NULL, board_id TEXT NOT NULL, voter TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (idea_id,voter))'),
 db.prepare('CREATE INDEX IF NOT EXISTS idea_votes_board ON idea_votes(board_id)'),
 db.prepare('CREATE TABLE IF NOT EXISTS idea_plans (idea_id TEXT PRIMARY KEY, board_id TEXT NOT NULL, direction_id TEXT NOT NULL DEFAULT \'\', pillars TEXT NOT NULL DEFAULT \'[]\', audiences TEXT NOT NULL DEFAULT \'[]\', updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)'),
 db.prepare('CREATE INDEX IF NOT EXISTS idea_plans_board ON idea_plans(board_id)'),
]))));}
export const ideaCall=async<T>(body:Record<string,unknown>)=>await callStudio(body,1) as unknown as T;
const REQUIRED=['Board ID','Idea Group','Updated At','Archived At'];
/** Ideas on the given boards only. Asking for no board returns the table's shape with no rows. */
export async function ideasOn(boardIds:string[],archiveMode='all'){
 const filters={'Board ID':boardIds.length?boardIds:['\u0000none']};
 const first=await ideaCall<IdeaData>({action:'ideas.read',archiveMode,filters,limit:200,offset:0});
 if(!first.schema||!Array.isArray(first.rows)||!REQUIRED.every(h=>first.headers?.includes(h)))throw new IdeaError('The Ideas database structure is unavailable.',502);
 let offset=first.nextOffset;
 while(offset!==null&&offset!==undefined){if(first.rows.length>=5000)throw new IdeaError('This board has too many ideas to open together.',502);const next=await ideaCall<IdeaData>({action:'ideas.read',archiveMode,filters,limit:200,offset});first.rows.push(...next.rows);if(next.nextOffset!==null&&next.nextOffset<=offset)throw new IdeaError('The Ideas source returned invalid pages.',502);offset=next.nextOffset;}
 // Belt and braces: the filter is applied by the source, and checked again here.
 const column=first.headers.indexOf('Board ID'),wanted=new Set(boardIds);first.rows=first.rows.filter(row=>wanted.has(row.values[column]||''));
 return first;
}
/** Ideas that sit on no board, or on a board that no longer exists. Only the Owner account reviews these. */
export async function strayIdeas(){
 const known=new Set(((await env.DB!.prepare('SELECT id FROM idea_boards').all<{id:string}>()).results||[]).map(row=>row.id));
 const first=await ideaCall<IdeaData>({action:'ideas.read',archiveMode:'all',limit:200,offset:0});let offset=first.nextOffset;
 while(offset!==null&&offset!==undefined&&first.rows.length<5000){const next=await ideaCall<IdeaData>({action:'ideas.read',archiveMode:'all',limit:200,offset});first.rows.push(...next.rows);if(next.nextOffset!==null&&next.nextOffset<=offset)break;offset=next.nextOffset;}
 const column=first.headers.indexOf('Board ID');first.rows=first.rows.filter(row=>!known.has(row.values[column]||''));return first;
}
type Row={id:string;name:string;description:string;owner:string;groups_json:string;version:number;created_at:string;favorite:number|null;archived_at:string|null;folder:string|null;cover:string|null;updated_at:string|null};
type Owner=string|string[];
const list=(owner:Owner)=>[...new Set((Array.isArray(owner)?owner:[owner]).map(o=>o.trim().toLowerCase()))];
const SELECT=(n:number)=>'SELECT b.id,b.name,b.description,b.owner,b.groups_json,b.version,b.created_at,m.favorite,m.archived_at,m.folder,m.cover,m.updated_at FROM idea_boards b LEFT JOIN idea_board_meta m ON m.board_id=b.id WHERE lower(trim(b.owner)) IN ('+Array(n).fill('?').join(',')+') AND m.deleted_at IS NULL';
const toBoard=(r:Row):Board=>({id:r.id,name:r.name,description:r.description,owner:r.owner,groups:JSON.parse(r.groups_json) as Group[],version:r.version,...(r.owner.trim().toLowerCase()===TEAM?{team:true}:{})});
export async function boardRows(owner:Owner){const o=list(owner);return (await env.DB!.prepare(SELECT(o.length)+' ORDER BY b.created_at DESC').bind(...o).all<Row>()).results||[];}
export async function boards(owner:Owner){return (await boardRows(owner)).map(toBoard);}
export async function board(id:unknown,owner:Owner){
 if(typeof id!=='string'||!/^[\w-]{1,80}$/.test(id))throw missing();
 const o=list(owner),row=await env.DB!.prepare(SELECT(o.length)+' AND b.id=?').bind(...o,id).first<Row>();if(!row)throw missing();return toBoard(row);
}
export async function touch(boardId:string){await env.DB!.prepare('INSERT INTO idea_board_meta (board_id,updated_at) VALUES (?,?) ON CONFLICT(board_id) DO UPDATE SET updated_at=excluded.updated_at').bind(boardId,new Date().toISOString()).run();}
/** The My Boards list: names, counts and a few rectangles for the thumbnail. No idea text leaves the server here. */
export async function summaries(owner:Owner):Promise<BoardSummary[]>{
 const rows=await boardRows(owner);if(!rows.length)return [];
 const ids=rows.map(row=>row.id),marks=ids.map(()=>'?').join(','),db=env.DB!;
 const [positions,scenes,data]=await Promise.all([
  db.prepare(`SELECT board_id AS boardId,idea_id AS ideaId,x,y FROM idea_positions WHERE board_id IN (${marks})`).bind(...ids).all<{boardId:string;ideaId:string;x:number;y:number}>(),
  db.prepare(`SELECT board_id AS boardId,scene_json AS json FROM idea_scenes WHERE board_id IN (${marks})`).bind(...ids).all<{boardId:string;json:string}>(),
  ideasOn(ids,'active'),
 ]);
 return rows.map(row=>{
  const b=toBoard(row),mine=data.rows.filter(idea=>get(data,idea,'Board ID')===row.id),live=new Map(mine.map(idea=>[idea.id,get(data,idea,'Idea Group')]));
  let items:BoardItem[]=[];try{items=JSON.parse(scenes.results?.find(scene=>scene.boardId===row.id)?.json||'[]');}catch{/* an unreadable scene only costs the thumbnail */}
  const sizes=new Map(items.filter(item=>item.kind==='note').map(item=>[item.text,item]));
  const preview=[...(positions.results||[]).filter(p=>p.boardId===row.id&&live.has(p.ideaId)).map(p=>({x:p.x,y:p.y,w:sizes.get(p.ideaId)?.width||250,h:sizes.get(p.ideaId)?.height||180,c:b.groups.find(group=>group.name===live.get(p.ideaId))?.color||'#fff0aa'})),
   ...items.filter(item=>['frame','rectangle','circle','image','link','text'].includes(item.kind)).map(item=>({x:item.x,y:item.y,w:item.width,h:item.height,c:item.kind==='frame'?'':item.kind==='image'||item.kind==='link'?'#cbd5e1':item.color}))].slice(0,80);
  const edited=[row.updated_at||'',row.created_at,...mine.map(idea=>idea.updatedAt||'')].sort().at(-1)||row.created_at;
  return {...b,favorite:!!row.favorite,archived:!!row.archived_at,folder:row.folder||'',cover:row.cover||'',ideas:mine.length,edited,created:row.created_at,preview};
 });
}
/** The idea as stored now, and proof that it sits on one of the person's own boards. */
export async function ownIdea(id:unknown,owner:Owner){
 if(typeof id!=='string'||!/^[-\w]{1,100}$/.test(id))throw new IdeaError('Select a saved idea.');
 const mine=await boards(owner),data=await ideasOn(mine.map(b=>b.id)),rows=data.rows.filter(row=>row.id===id);
 if(rows.length!==1)throw new IdeaError('This idea is unavailable.',404);
 return {data,idea:rows[0],board:mine.find(b=>b.id===get(data,rows[0],'Board ID'))!,boards:mine};
}
export async function links(boardId:string){return (await env.DB!.prepare('SELECT idea_id AS ideaId,kind,record_id AS recordId,title,created_at AS at FROM idea_links WHERE board_id=?').bind(boardId).all<IdeaLink>()).results||[];}
export const field=get;
export function failure(error:unknown,fallback:string){return {message:error instanceof IdeaError?error.message:fallback,status:error instanceof IdeaError?error.status:502};}
/** Votes, strategy and share origin for ideas on team boards. Voter emails never leave the server: only counts and the person's own votes. */
export type TeamExtras={votes:Record<string,number>;mine:string[];plans:Record<string,{directionId:string;pillars:string[];audiences:string[]}>;shared:Record<string,string>};
export async function teamExtras(boardIds:string[],email:string):Promise<TeamExtras>{
 const out:TeamExtras={votes:{},mine:[],plans:{},shared:{}};if(!boardIds.length)return out;
 const marks=boardIds.map(()=>'?').join(','),db=env.DB!;
 const [votes,plans,shares]=await Promise.all([
  db.prepare('SELECT idea_id AS ideaId,voter FROM idea_votes WHERE board_id IN ('+marks+')').bind(...boardIds).all<{ideaId:string;voter:string}>(),
  db.prepare('SELECT idea_id AS ideaId,direction_id AS directionId,pillars,audiences FROM idea_plans WHERE board_id IN ('+marks+')').bind(...boardIds).all<{ideaId:string;directionId:string;pillars:string;audiences:string}>(),
  db.prepare('SELECT shared_idea AS ideaId,shared_at AS at FROM idea_shares WHERE board_id IN ('+marks+')').bind(...boardIds).all<{ideaId:string;at:string}>(),
 ]);
 for(const v of votes.results||[]){out.votes[v.ideaId]=(out.votes[v.ideaId]||0)+1;if(v.voter===email)out.mine.push(v.ideaId);}
 for(const p of plans.results||[])out.plans[p.ideaId]={directionId:p.directionId,pillars:JSON.parse(p.pillars) as string[],audiences:JSON.parse(p.audiences) as string[]};
 for(const s of shares.results||[])out.shared[s.ideaId]=s.at;
 return out;
}
