import {isAdmin} from '@/lib/access';
import {shown} from '@/lib/shown-error';
import {NextResponse} from 'next/server';import {env} from 'cloudflare:workers';
import {access,board,boards,failure,field,headers,ideaCall,IdeaError,ideasOn,links,owners,ownIdea,strayIdeas,summaries,TEAM,teamExtras,touch,type TeamAccess} from '@/lib/ideas/server';
import {readRecord} from '@/lib/marketing-direction/store';
import {CONVERT_KINDS,get,starterTemplates,validateScene,validateGroups,type BoardItem,type BoardTemplate,type Group,type Idea,type Position} from '@/lib/ideas/model';

const POSITION_MAX=11800;
const inWorld=(x:unknown,y:unknown)=>Number.isFinite(x)&&Number.isFinite(y)&&(x as number)>=0&&(y as number)>=0&&(x as number)<=POSITION_MAX&&(y as number)<=POSITION_MAX;
const boardName=(value:unknown)=>{const name=String(value||'').trim();if(!name||name.length>100)throw new IdeaError('Enter a board name under 100 characters.');return name;};
const describe=(value:unknown)=>{const text=String(value||'').trim();if(text.length>1000)throw new IdeaError('Keep the description under 1,000 characters.');return text;};
const newBoardId=()=>'BRD'+crypto.randomUUID().replaceAll('-','').slice(0,14).toUpperCase();
async function ownTemplates(owner:string):Promise<BoardTemplate[]>{const rows=await env.DB!.prepare('SELECT id,name,groups_json AS groups,scene_json AS scene FROM idea_templates WHERE owner=? ORDER BY created_at DESC').bind(owner).all<{id:string;name:string;groups:string;scene:string}>();return (rows.results||[]).map(row=>({id:row.id,name:row.name,about:'Your template',groups:JSON.parse(row.groups) as Group[],items:JSON.parse(row.scene) as BoardItem[],own:true}));}
async function sceneOf(boardId:string){const scene=await env.DB!.prepare('SELECT scene_json,version FROM idea_scenes WHERE board_id=?').bind(boardId).first<{scene_json:string;version:number}>();return scene?{items:JSON.parse(scene.scene_json) as BoardItem[],version:scene.version}:{items:[] as BoardItem[],version:0};}
async function meta(boardId:string,set:string,...values:unknown[]){await env.DB!.prepare(`INSERT INTO idea_board_meta (board_id,updated_at) VALUES (?,?) ON CONFLICT(board_id) DO NOTHING`).bind(boardId,new Date().toISOString()).run();await env.DB!.prepare(`UPDATE idea_board_meta SET ${set} WHERE board_id=?`).bind(...values,boardId).run();}

/** The Marketing pipeline: team boards only. Nobody's personal board is ever read here. */
async function marketingView(who:{email:string;team:TeamAccess}){
 if(!who.team.view)throw new IdeaError('Marketing team boards need Ideation access.',403);
 const list=await summaries(TEAM),ids=list.filter(b=>!b.archived).map(b=>b.id);
 const [data,extras]=await Promise.all([ideasOn(ids,'active'),teamExtras(ids,who.email)]);
 return {boards:list.map(({preview:_preview,...b})=>b),data,team:extras,canEdit:who.team.edit};
}
const newTeamBoard=(id:string,email:string)=>env.DB!.prepare('INSERT OR IGNORE INTO idea_team_boards (board_id,context,created_by,created_at) VALUES (?,?,?,?)').bind(id,TEAM,email,new Date().toISOString());
/** Direction, audiences and pillars an idea is planned for. Each must be a saved Marketing Direction record of that kind. */
async function strategyIds(input:unknown,kind:string,max:number){
 const values=input===undefined?[]:Array.isArray(input)?input:[input];
 if(values.length>max||values.some(v=>typeof v!=='string'||!/^[\w-]{1,60}$/.test(v)))throw new IdeaError('Choose saved Marketing Direction records.');
 const unique=[...new Set(values as string[])];
 for(const id of unique){const record=await readRecord(id);if(!record||record.kind!==kind||record.status==='archived')throw new IdeaError('A chosen '+kind+' is no longer available.');}
 return unique;
}

export async function GET(request:Request){try{
 const who=await access(request),{email,name,reviewer,team}=who,params=new URL(request.url).searchParams,id=params.get('board')||'',user={email,name};
 if(params.get('view')==='marketing')return NextResponse.json(await marketingView(who),{headers});
 if(!id)return NextResponse.json({boards:await summaries(owners(who)),templates:await ownTemplates(email),reviewer,user,team},{headers});
 if(id==='_unassigned'){if(!reviewer)throw new IdeaError('This board is unavailable.',404);return NextResponse.json({data:await strayIdeas(),boards:await boards(email),positions:[],scene:{items:[],version:0},links:[],canEdit:true,reviewer,user},{headers});}
 const current=await board(id,owners(who));
 // Moves stay inside one context: a personal board lists the person's own boards, a team board lists team boards.
 const [data,list,positions,scene,linked,extras,shareTo]=await Promise.all([ideasOn([id]),boards(current.team?TEAM:email),env.DB!.prepare('SELECT idea_id AS ideaId,x,y,version FROM idea_positions WHERE board_id = ?').bind(id).all<Position>(),sceneOf(id),links(id),current.team?teamExtras([id],email):null,!current.team&&team.edit?boards(TEAM):Promise.resolve([])]);
 return NextResponse.json({data,board:current,boards:list,positions:positions.results||[],scene,links:linked,canEdit:current.team?team.edit:true,reviewer,user,team:extras,shareTo:shareTo.map(b=>({id:b.id,name:b.name}))},{headers});
}catch(e){const f=failure(e,e instanceof Error?shown(e):'Could not load Ideas.');return NextResponse.json({error:f.message},{status:f.status,headers});}}

async function savePosition(boardId:string,ideaId:string,x:number,y:number,version:number){
 const key=boardId+':'+ideaId,rx=Math.round(x),ry=Math.round(y);
 const saved=version?await env.DB!.prepare('UPDATE idea_positions SET x=?,y=?,version=version+1 WHERE id=? AND version=?').bind(rx,ry,key,version).run():await env.DB!.prepare('INSERT OR IGNORE INTO idea_positions (id,board_id,idea_id,x,y,version) VALUES (?,?,?,?,?,1)').bind(key,boardId,ideaId,rx,ry).run();
 if(saved.meta.changes)return {ideaId,x:rx,y:ry,version:version+1} as Position;
 const previous=await env.DB!.prepare('SELECT idea_id AS ideaId,x,y,version FROM idea_positions WHERE id=?').bind(key).first<Position>();
 if(previous&&previous.x===rx&&previous.y===ry)return previous;
 throw new IdeaError('Position changed in another window. Refresh before retrying.',409);
}

export async function POST(request:Request){try{
 const who=await access(request,true),{email,reviewer}=who,w=owners(who,true),body=await request.json() as Record<string,any>;
 // A board the person may change. Someone who can only view Marketing boards is told so, rather than "unavailable".
 const editable=async(id:unknown)=>{try{return await board(id,w);}catch(e){if(who.team.view&&!who.team.edit){let seen=false;try{await board(id,TEAM);seen=true;}catch{/* not a team board either */}if(seen)throw new IdeaError('You can view Marketing boards but not change them.',403);}throw e;}};
 if(body.action==='idea.share'){
  // Share to Marketing: copy one of the person's own ideas onto a team board. The private idea is not moved or changed,
  // later private edits do not follow, and the same idea cannot be shared to the same board twice.
  const own=await ownIdea(body.id,email),target=await editable(body.boardId);
  if(!target.team)throw new IdeaError('Choose a Marketing team board.');
  if(field(own.data,own.idea,'Archived At'))throw new IdeaError('Restore this idea before sharing it.');
  const already=await env.DB!.prepare('SELECT shared_idea AS id FROM idea_shares WHERE source_idea=? AND board_id=?').bind(own.idea.id,target.id).first<{id:string}>();
  if(already)throw new IdeaError('This idea is already on that Marketing board.',409);
  const keep=['Idea Title','Description','Content Type','Platform','Reference Link'],changes:Record<string,string>={'Board ID':target.id,'Idea Group':'','Suggested By':who.name};
  for(const key of keep){const value=field(own.data,own.idea,key);if(value&&own.data.headers.includes(key))changes[key]=value;}
  if(!own.data.headers.includes('Suggested By'))delete changes['Suggested By'];
  if(!changes['Idea Title'])throw new IdeaError('Give the idea a title before sharing it.');
  const requestId=typeof body.requestId==='string'&&/^[\w-]{8,80}$/.test(body.requestId)?body.requestId:crypto.randomUUID();
  const made=await ideaCall<Idea>({action:'ideas.write',sheet:'Ideas',changes,requestId});
  if(!made?.id)throw new IdeaError('The Ideas table did not confirm the shared copy. Check the Marketing board before trying again.',502);
  const now=new Date().toISOString();
  await env.DB!.batch([
   env.DB!.prepare('INSERT OR IGNORE INTO idea_shares (source_idea,board_id,shared_idea,shared_by,shared_at) VALUES (?,?,?,?,?)').bind(own.idea.id,target.id,made.id,email,now),
   env.DB!.prepare('INSERT OR IGNORE INTO idea_positions (id,board_id,idea_id,x,y,version) VALUES (?,?,?,?,?,1)').bind(target.id+':'+made.id,target.id,made.id,160+Math.floor(Math.random()*600),160+Math.floor(Math.random()*400)),
  ]);
  await touch(target.id);return NextResponse.json({shared:{id:made.id,boardId:target.id,boardName:target.name}},{headers});
 }
 if(body.action==='idea.vote'||body.action==='idea.plan'){
  const own=await ownIdea(body.id,owners(who));if(!own.board.team)throw new IdeaError('Votes and strategy are for ideas on Marketing team boards.');
  if(!who.team.edit)throw new IdeaError('You can view Marketing boards but not change them.',403);
  const now=new Date().toISOString();
  if(body.action==='idea.vote'){
   if(body.on===false)await env.DB!.prepare('DELETE FROM idea_votes WHERE idea_id=? AND voter=?').bind(own.idea.id,email).run();
   else await env.DB!.prepare('INSERT OR IGNORE INTO idea_votes (idea_id,board_id,voter,at) VALUES (?,?,?,?)').bind(own.idea.id,own.board.id,email,now).run();
  }else{
   const direction=await strategyIds(body.directionId||undefined,'direction',1),pillars=await strategyIds(body.pillars,'pillar',5),audiences=await strategyIds(body.audiences,'audience',5);
   await env.DB!.prepare('INSERT INTO idea_plans (idea_id,board_id,direction_id,pillars,audiences,updated_by,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(idea_id) DO UPDATE SET board_id=excluded.board_id,direction_id=excluded.direction_id,pillars=excluded.pillars,audiences=excluded.audiences,updated_by=excluded.updated_by,updated_at=excluded.updated_at').bind(own.idea.id,own.board.id,direction[0]||'',JSON.stringify(pillars),JSON.stringify(audiences),email,now).run();
  }
  return NextResponse.json({team:await teamExtras([own.board.id],email)},{headers});
 }
 if(body.action==='idea.position'){
  const current=await editable(body.boardId);if(typeof body.id!=='string'||!/^[-\w]{1,100}$/.test(body.id))throw new IdeaError('Select a saved idea.');
  if(!inWorld(body.x,body.y))throw new IdeaError('Invalid note position.');
  const position=await savePosition(current.id,body.id,body.x,body.y,Number(body.positionVersion)||0);await touch(current.id);
  return NextResponse.json({position},{headers});
 }
 if(body.action==='scene.save'){
  const current=await editable(body.boardId),items=validateScene(body.items),version=Number(body.version);if(!Number.isInteger(version)||version<0)throw new IdeaError('Invalid board version.');
  // An image may only be placed by the person who uploaded it, or be one already on this board (a team board's shared images).
  const files=[...new Set(items.filter(item=>item.kind==='image').map(item=>item.file!))];
  if(files.length){const found=await env.DB!.prepare(`SELECT count(*) AS n FROM idea_files WHERE (owner=? OR board_id=?) AND id IN (${files.map(()=>'?').join(',')})`).bind(email,current.id,...files).first<{n:number}>();if((found?.n||0)!==files.length)throw new IdeaError('Invalid image.');}
  const json=JSON.stringify(items);
  const result=version?await env.DB!.prepare('UPDATE idea_scenes SET scene_json=?,version=version+1 WHERE board_id=? AND version=?').bind(json,current.id,version).run():await env.DB!.prepare('INSERT OR IGNORE INTO idea_scenes(board_id,scene_json,version) VALUES (?,?,1)').bind(current.id,json).run();
  if(!result.meta.changes){if(body.requestId){const now=await env.DB!.prepare('SELECT scene_json,version FROM idea_scenes WHERE board_id=?').bind(current.id).first<{scene_json:string;version:number}>();if(now&&now.version===version+1&&now.scene_json===json)return NextResponse.json({scene:{items,version:now.version},replayed:true},{headers});}throw new IdeaError('This board changed in another window. Your local layout is kept; refresh and reconcile before retrying.',409);}
  await touch(current.id);return NextResponse.json({scene:{items,version:version+1}},{headers});
 }
 if(body.action==='board.create'){
  const name=boardName(body.name),description=describe(body.description),team=body.context==='marketing';
  if(team&&!who.team.edit)throw new IdeaError('Making Marketing team boards needs edit access to Ideation.',403);
  let groups:Group[],items:BoardItem[]=[];
  if(body.templateId){const template=[...starterTemplates(),...await ownTemplates(email)].find(t=>t.id===body.templateId);if(!template)throw new IdeaError('That template is unavailable.');groups=validateGroups(template.groups.map(group=>({...group,id:'GRP'+crypto.randomUUID().slice(0,8)})));items=validateScene(template.items.filter(item=>item.kind!=='note'&&item.kind!=='image').map(item=>({...item,id:crypto.randomUUID()})));}
  else groups=validateGroups(body.groups);
  const id=newBoardId(),now=new Date().toISOString(),db=env.DB!;
  // One batch: a board is never left without the layout its template promised.
  await db.batch([db.prepare('INSERT INTO idea_boards (id,name,description,owner,groups_json,version,created_at) VALUES (?,?,?,?,?,1,?)').bind(id,name,description,team?TEAM:email,JSON.stringify(groups),now),...(team?[newTeamBoard(id,email)]:[]),...(items.length?[db.prepare('INSERT INTO idea_scenes(board_id,scene_json,version) VALUES (?,?,1)').bind(id,JSON.stringify(items))]:[]),db.prepare('INSERT INTO idea_board_meta (board_id,folder,updated_at) VALUES (?,?,?)').bind(id,String(body.folder||'').trim().slice(0,60),now)]);
  return NextResponse.json({board:await board(id,w)},{headers});
 }
 if(body.action==='board.update'){
  const current=await editable(body.id),groups=validateGroups(body.groups),name=boardName(body.name),description=describe(body.description);
  const result=await env.DB!.prepare('UPDATE idea_boards SET name=?,description=?,groups_json=?,version=version+1 WHERE id=? AND version=?').bind(name,description,JSON.stringify(groups),current.id,body.version).run();if(!result.meta.changes)throw new IdeaError('This board changed. Refresh before saving.',409);
  // A renamed category takes its notes along; a removed one leaves them uncategorised. Notes are never deleted.
  const moved=new Map<string,string>();for(const old of current.groups){const next=groups.find(g=>g.id===old.id);if(!next)moved.set(old.name,'');else if(next.name!==old.name)moved.set(old.name,next.name);}
  let pending=0;
  if(moved.size){const data=await ideasOn([current.id]);for(const idea of data.rows){const group=get(data,idea,'Idea Group');if(!moved.has(group))continue;if(get(data,idea,'Archived At')){pending++;continue;}try{await ideaCall({action:'ideas.write',sheet:'Ideas',id:idea.id,changes:{'Idea Group':moved.get(group)},expectedUpdatedAt:idea.updatedAt,requestId:crypto.randomUUID()});}catch{pending++;}}}
  await touch(current.id);return NextResponse.json({board:await board(current.id,w),pending},{headers});
 }
 if(body.action==='board.meta'){
  const current=await editable(body.id);
  if(typeof body.favorite==='boolean')await meta(current.id,'favorite=?',body.favorite?1:0);
  if(typeof body.archived==='boolean')await meta(current.id,'archived_at=?',body.archived?new Date().toISOString():null);
  if(typeof body.folder==='string')await meta(current.id,'folder=?',body.folder.trim().slice(0,60));
  if(typeof body.cover==='string'){if(body.cover&&!/^#[0-9a-f]{6}$/i.test(body.cover))throw new IdeaError('Choose a cover colour.');await meta(current.id,'cover=?',body.cover);}
  if(body.name!==undefined||body.description!==undefined){const result=await env.DB!.prepare('UPDATE idea_boards SET name=?,description=?,version=version+1 WHERE id=? AND version=?').bind(body.name!==undefined?boardName(body.name):current.name,body.description!==undefined?describe(body.description):current.description,current.id,current.version).run();if(!result.meta.changes)throw new IdeaError('This board changed. Refresh before saving.',409);}
  return NextResponse.json({boards:await summaries(owners(who))},{headers});
 }
 if(body.action==='board.delete'){
  // Hidden for good from every list, but nothing is erased: ideas, layout and files stay in storage.
  const current=await editable(body.id);if(body.confirm!==true)throw new IdeaError('Confirm before deleting a board.');
  // A shared board is deleted only by the person who made it or an Admin. Others can archive it.
  if(current.team&&!await isAdmin(email)){const made=await env.DB!.prepare('SELECT created_by AS by FROM idea_team_boards WHERE board_id=?').bind(current.id).first<{by:string}>();if(made?.by!==email)throw new IdeaError('Only the person who made this Marketing board, or an Admin, can delete it. Archive it instead.',403);}
  await meta(current.id,'deleted_at=?',new Date().toISOString());return NextResponse.json({boards:await summaries(owners(who))},{headers});
 }
 if(body.action==='board.duplicate'){
  const current=await editable(body.id),[scene,data,positions]=await Promise.all([sceneOf(current.id),ideasOn([current.id],'active'),env.DB!.prepare('SELECT idea_id AS ideaId,x,y FROM idea_positions WHERE board_id=?').bind(current.id).all<{ideaId:string;x:number;y:number}>()]);
  if(data.rows.length>80)throw new IdeaError('Boards with more than 80 ideas cannot be duplicated in one step yet.');
  const id=newBoardId(),now=new Date().toISOString(),db=env.DB!,ids=new Map<string,string>();
  await db.batch([db.prepare('INSERT INTO idea_boards (id,name,description,owner,groups_json,version,created_at) VALUES (?,?,?,?,?,1,?)').bind(id,('Copy of '+current.name).slice(0,100),current.description,current.team?TEAM:email,JSON.stringify(current.groups),now),db.prepare('INSERT INTO idea_board_meta (board_id,updated_at) VALUES (?,?)').bind(id,now),...(current.team?[newTeamBoard(id,email)]:[])]);
  const keep=['Idea Title','Description','Suggested By','Campaign ID','Content Type','Platform','Priority','Evaluation Status','Assigned To','Planned Publish Date','Reference Link','Remarks','Idea Group'];let copied=0;
  for(const idea of data.rows){const changes:Record<string,string>={'Board ID':id};for(const key of keep){const value=idea.rawDates?.[key]?.slice(0,10)||get(data,idea,key);if(value)changes[key]=value;}if(!changes['Idea Title'])continue;
   try{const made=await ideaCall<Idea>({action:'ideas.write',sheet:'Ideas',changes,requestId:crypto.randomUUID()});if(made?.id){ids.set(idea.id,made.id);copied++;const at=positions.results?.find(p=>p.ideaId===idea.id);if(at)await db.prepare('INSERT OR IGNORE INTO idea_positions (id,board_id,idea_id,x,y,version) VALUES (?,?,?,?,?,1)').bind(id+':'+made.id,id,made.id,at.x,at.y).run();}}catch{/* reported below as not copied */}}
  const items=scene.items.flatMap(item=>{if(item.kind==='note'){const to=ids.get(item.text);return to?[{...item,id:'note-'+to,text:to}]:[];}if(item.from||item.to){const from=ids.get(item.from||'')||item.from,to=ids.get(item.to||'')||item.to;return [{...item,id:crypto.randomUUID(),from,to}];}return [{...item,id:crypto.randomUUID()}];});
  // Connectors between shapes keep pointing at the copies.
  const remap=new Map(scene.items.filter(item=>item.kind!=='note').map((item,index)=>[item.id,index]));const fresh=items.filter(item=>item.kind!=='note');
  const fixed=items.map(item=>item.kind==='note'?item:{...item,...(item.from&&remap.has(item.from)?{from:fresh[remap.get(item.from)!]?.id}:{}),...(item.to&&remap.has(item.to)?{to:fresh[remap.get(item.to)!]?.id}:{})});
  if(fixed.length)await db.prepare('INSERT OR IGNORE INTO idea_scenes(board_id,scene_json,version) VALUES (?,?,1)').bind(id,JSON.stringify(validateScene(fixed))).run();
  return NextResponse.json({board:await board(id,w),copied,skipped:data.rows.length-copied,boards:await summaries(owners(who))},{headers});
 }
 if(body.action==='template.save'){
  const current=await editable(body.boardId),name=boardName(body.name),scene=await sceneOf(current.id);
  const count=await env.DB!.prepare('SELECT count(*) AS n FROM idea_templates WHERE owner=?').bind(email).first<{n:number}>();if((count?.n||0)>=30)throw new IdeaError('You can keep up to 30 templates. Remove one first.');
  // A template keeps the layout and categories only. No idea text and no images go into it.
  const items=scene.items.filter(item=>['frame','text','rectangle','circle','line','icon'].includes(item.kind)&&!item.from&&!item.to).map(item=>({...item,text:item.kind==='frame'?item.text:item.kind==='icon'?item.text:''}));
  await env.DB!.prepare('INSERT INTO idea_templates (id,owner,name,groups_json,scene_json,created_at) VALUES (?,?,?,?,?,?)').bind(crypto.randomUUID(),email,name,JSON.stringify(current.groups),JSON.stringify(items),new Date().toISOString()).run();
  return NextResponse.json({templates:await ownTemplates(email)},{headers});
 }
 if(body.action==='template.delete'){await env.DB!.prepare('DELETE FROM idea_templates WHERE owner=? AND id=?').bind(email,String(body.id||'')).run();return NextResponse.json({templates:await ownTemplates(email)},{headers});}
 if(body.action==='idea.link'){
  const own=await ownIdea(body.id,w),kind=CONVERT_KINDS.find(([key])=>key===body.kind)?.[0],recordId=String(body.recordId||'').trim();
  if(!kind||kind==='content'||!/^[\w .:#-]{1,120}$/.test(recordId))throw new IdeaError('That record cannot be linked.');
  await env.DB!.prepare('INSERT INTO idea_links (idea_id,kind,board_id,record_id,title,created_at) VALUES (?,?,?,?,?,?) ON CONFLICT(idea_id,kind) DO NOTHING').bind(own.idea.id,kind,own.board.id,recordId,String(body.title||'').slice(0,200),new Date().toISOString()).run();
  return NextResponse.json({links:await links(own.board.id)},{headers});
 }
 if(body.action==='idea.adopt'){
  // Reconciliation by the Owner account only: put an idea that sits on no board onto one of its own boards.
  if(!reviewer)throw new IdeaError('This idea is unavailable.',404);const target=await board(body.boardId,email),stray=await strayIdeas(),idea=stray.rows.find(row=>row.id===body.id);if(!idea)throw new IdeaError('This idea is unavailable.',404);
  const result=await ideaCall({action:'ideas.write',sheet:'Ideas',id:idea.id,changes:{'Board ID':target.id,'Idea Group':''},expectedUpdatedAt:idea.updatedAt,requestId:String(body.requestId||crypto.randomUUID())});
  return NextResponse.json({result},{headers});
 }
 if(['idea.save','idea.archive','idea.restore','idea.move'].includes(body.action)){
  const changes={...(body.changes||{})} as Record<string,string>;
  const existing=body.id?await ownIdea(body.id,w):null;
  if(existing&&field(existing.data,existing.idea,'Archived At')&&body.action!=='idea.restore')throw new IdeaError('Restore this archived idea before editing.');
  const boardId=changes['Board ID']!==undefined?changes['Board ID']:existing?existing.board.id:String(body.boardId||'');
  // Every idea lives on one of the person's own boards. This also covers a move between boards.
  const target=await editable(boardId);
  // Personal and team boards never exchange ideas by moving: Share to Marketing makes a copy instead.
  if(existing&&!!existing.board.team!==!!target.team)throw new IdeaError(target.team?'Use Share to Marketing to put a copy on a Marketing board.':'Ideas on a Marketing board stay with the team.');
  if(!existing)changes['Board ID']=target.id;
  if(changes['Idea Group']&&!target.groups.some(g=>g.name===changes['Idea Group']))throw new IdeaError('Select an existing category from this board.');
  if(existing&&changes['Board ID']&&changes['Board ID']!==existing.board.id&&changes['Idea Group']===undefined)changes['Idea Group']='';
  const positioned=body.x!==undefined||body.y!==undefined;
  if(body.action==='idea.move'){if(!existing)throw new IdeaError('Choose an idea first.');if(Object.keys(changes).some(k=>!['Board ID','Idea Group'].includes(k)))throw new IdeaError('Moving cannot edit idea content.');if(!inWorld(body.x,body.y))throw new IdeaError('Move the card inside the board.');}
  if(positioned&&!inWorld(body.x,body.y))throw new IdeaError('Invalid note position.');
  const command=body.action==='idea.archive'?'ideas.archive':body.action==='idea.restore'?'ideas.restore':'ideas.write';
  let result:unknown;
  if(body.action!=='idea.move'||Object.entries(changes).some(([k,v])=>field(existing!.data,existing!.idea,k)!==v))result=await ideaCall({action:command,sheet:'Ideas',id:body.id,changes:command==='ideas.write'?changes:undefined,expectedUpdatedAt:body.expectedUpdatedAt,requestId:body.requestId});
  if(body.action==='idea.move'){const position=await savePosition(target.id,body.id,body.x,body.y,Number(body.positionVersion)||0);await touch(target.id);return NextResponse.json({result,position},{headers});}
  if(body.action==='idea.save'&&existing&&changes['Board ID']&&changes['Board ID']!==existing.board.id)await env.DB!.prepare('DELETE FROM idea_positions WHERE board_id = ? AND idea_id = ?').bind(existing.board.id,body.id).run();
  // Votes and strategy go along when an idea moves between team boards.
  if(existing?.board.team&&target.id!==existing.board.id)await env.DB!.batch([env.DB!.prepare('UPDATE idea_votes SET board_id=? WHERE idea_id=?').bind(target.id,existing.idea.id),env.DB!.prepare('UPDATE idea_plans SET board_id=? WHERE idea_id=?').bind(target.id,existing.idea.id)]);
  let position;
  if(body.action==='idea.save'&&positioned){
   const record=result as {id?:string;values?:string[]};if(!record?.id||!Array.isArray(record.values))throw new IdeaError('The source did not return a complete saved idea. Inspect the idea before retrying.',502);
   await env.DB!.prepare('INSERT INTO idea_positions (id,board_id,idea_id,x,y,version) VALUES (?,?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET x=excluded.x,y=excluded.y,version=idea_positions.version+1').bind(target.id+':'+record.id,target.id,record.id,Math.round(body.x),Math.round(body.y)).run();
   position=await env.DB!.prepare('SELECT idea_id AS ideaId,x,y,version FROM idea_positions WHERE id=?').bind(target.id+':'+record.id).first<Position>();
  }
  await touch(target.id);return NextResponse.json({result,position},{headers});
 }
 throw new IdeaError('Unknown Ideas action.');
 }catch(e){const f=failure(e,e instanceof Error?shown(e):'Idea was not saved.');console.warn('Ideas write rejected:',f.message);return NextResponse.json({error:f.message},{status:e instanceof IdeaError?f.status:400,headers});}}
