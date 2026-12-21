import {shown} from '@/lib/shown-error';
import {NextResponse} from 'next/server';import {env} from 'cloudflare:workers';
import {access,board,boards,failure,field,headers,ideaCall,IdeaError,ideasOn,links,ownIdea,strayIdeas,summaries,touch} from '@/lib/ideas/server';
import {CONVERT_KINDS,get,starterTemplates,validateScene,validateGroups,type BoardItem,type BoardTemplate,type Group,type Idea,type Position} from '@/lib/ideas/model';

const POSITION_MAX=11800;
const inWorld=(x:unknown,y:unknown)=>Number.isFinite(x)&&Number.isFinite(y)&&(x as number)>=0&&(y as number)>=0&&(x as number)<=POSITION_MAX&&(y as number)<=POSITION_MAX;
const boardName=(value:unknown)=>{const name=String(value||'').trim();if(!name||name.length>100)throw new IdeaError('Enter a board name under 100 characters.');return name;};
const describe=(value:unknown)=>{const text=String(value||'').trim();if(text.length>1000)throw new IdeaError('Keep the description under 1,000 characters.');return text;};
const newBoardId=()=>'BRD'+crypto.randomUUID().replaceAll('-','').slice(0,14).toUpperCase();
async function ownTemplates(owner:string):Promise<BoardTemplate[]>{const rows=await env.DB!.prepare('SELECT id,name,groups_json AS groups,scene_json AS scene FROM idea_templates WHERE owner=? ORDER BY created_at DESC').bind(owner).all<{id:string;name:string;groups:string;scene:string}>();return (rows.results||[]).map(row=>({id:row.id,name:row.name,about:'Your template',groups:JSON.parse(row.groups) as Group[],items:JSON.parse(row.scene) as BoardItem[],own:true}));}
async function sceneOf(boardId:string){const scene=await env.DB!.prepare('SELECT scene_json,version FROM idea_scenes WHERE board_id=?').bind(boardId).first<{scene_json:string;version:number}>();return scene?{items:JSON.parse(scene.scene_json) as BoardItem[],version:scene.version}:{items:[] as BoardItem[],version:0};}
async function meta(boardId:string,set:string,...values:unknown[]){await env.DB!.prepare(`INSERT INTO idea_board_meta (board_id,updated_at) VALUES (?,?) ON CONFLICT(board_id) DO NOTHING`).bind(boardId,new Date().toISOString()).run();await env.DB!.prepare(`UPDATE idea_board_meta SET ${set} WHERE board_id=?`).bind(...values,boardId).run();}

export async function GET(request:Request){try{
 const {email,name,reviewer}=await access(request),id=new URL(request.url).searchParams.get('board')||'',user={email,name};
 if(!id)return NextResponse.json({boards:await summaries(email),templates:await ownTemplates(email),reviewer,user},{headers});
 if(id==='_unassigned'){if(!reviewer)throw new IdeaError('This board is unavailable.',404);return NextResponse.json({data:await strayIdeas(),boards:await boards(email),positions:[],scene:{items:[],version:0},links:[],canEdit:true,reviewer,user},{headers});}
 const current=await board(id,email);
 const [data,list,positions,scene,linked]=await Promise.all([ideasOn([id]),boards(email),env.DB!.prepare('SELECT idea_id AS ideaId,x,y,version FROM idea_positions WHERE board_id = ?').bind(id).all<Position>(),sceneOf(id),links(id)]);
 return NextResponse.json({data,board:current,boards:list,positions:positions.results||[],scene,links:linked,canEdit:true,reviewer,user},{headers});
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
 const {email,reviewer}=await access(request,true),body=await request.json() as Record<string,any>;
 if(body.action==='idea.position'){
  const current=await board(body.boardId,email);if(typeof body.id!=='string'||!/^[-\w]{1,100}$/.test(body.id))throw new IdeaError('Select a saved idea.');
  if(!inWorld(body.x,body.y))throw new IdeaError('Invalid note position.');
  const position=await savePosition(current.id,body.id,body.x,body.y,Number(body.positionVersion)||0);await touch(current.id);
  return NextResponse.json({position},{headers});
 }
 if(body.action==='scene.save'){
  const current=await board(body.boardId,email),items=validateScene(body.items),version=Number(body.version);if(!Number.isInteger(version)||version<0)throw new IdeaError('Invalid board version.');
  // An image may only be placed by the person who uploaded it.
  const files=[...new Set(items.filter(item=>item.kind==='image').map(item=>item.file!))];
  if(files.length){const found=await env.DB!.prepare(`SELECT count(*) AS n FROM idea_files WHERE owner=? AND id IN (${files.map(()=>'?').join(',')})`).bind(email,...files).first<{n:number}>();if((found?.n||0)!==files.length)throw new IdeaError('Invalid image.');}
  const json=JSON.stringify(items);
  const result=version?await env.DB!.prepare('UPDATE idea_scenes SET scene_json=?,version=version+1 WHERE board_id=? AND version=?').bind(json,current.id,version).run():await env.DB!.prepare('INSERT OR IGNORE INTO idea_scenes(board_id,scene_json,version) VALUES (?,?,1)').bind(current.id,json).run();
  if(!result.meta.changes){if(body.requestId){const now=await env.DB!.prepare('SELECT scene_json,version FROM idea_scenes WHERE board_id=?').bind(current.id).first<{scene_json:string;version:number}>();if(now&&now.version===version+1&&now.scene_json===json)return NextResponse.json({scene:{items,version:now.version},replayed:true},{headers});}throw new IdeaError('This board changed in another window. Your local layout is kept; refresh and reconcile before retrying.',409);}
  await touch(current.id);return NextResponse.json({scene:{items,version:version+1}},{headers});
 }
 if(body.action==='board.create'){
  const name=boardName(body.name),description=describe(body.description);
  let groups:Group[],items:BoardItem[]=[];
  if(body.templateId){const template=[...starterTemplates(),...await ownTemplates(email)].find(t=>t.id===body.templateId);if(!template)throw new IdeaError('That template is unavailable.');groups=validateGroups(template.groups.map(group=>({...group,id:'GRP'+crypto.randomUUID().slice(0,8)})));items=validateScene(template.items.filter(item=>item.kind!=='note'&&item.kind!=='image').map(item=>({...item,id:crypto.randomUUID()})));}
  else groups=validateGroups(body.groups);
  const id=newBoardId(),now=new Date().toISOString(),db=env.DB!;
  // One batch: a board is never left without the layout its template promised.
  await db.batch([db.prepare('INSERT INTO idea_boards (id,name,description,owner,groups_json,version,created_at) VALUES (?,?,?,?,?,1,?)').bind(id,name,description,email,JSON.stringify(groups),now),...(items.length?[db.prepare('INSERT INTO idea_scenes(board_id,scene_json,version) VALUES (?,?,1)').bind(id,JSON.stringify(items))]:[]),db.prepare('INSERT INTO idea_board_meta (board_id,folder,updated_at) VALUES (?,?,?)').bind(id,String(body.folder||'').trim().slice(0,60),now)]);
  return NextResponse.json({board:await board(id,email)},{headers});
 }
 if(body.action==='board.update'){
  const current=await board(body.id,email),groups=validateGroups(body.groups),name=boardName(body.name),description=describe(body.description);
  const result=await env.DB!.prepare('UPDATE idea_boards SET name=?,description=?,groups_json=?,version=version+1 WHERE id=? AND version=?').bind(name,description,JSON.stringify(groups),current.id,body.version).run();if(!result.meta.changes)throw new IdeaError('This board changed. Refresh before saving.',409);
  // A renamed category takes its notes along; a removed one leaves them uncategorised. Notes are never deleted.
  const moved=new Map<string,string>();for(const old of current.groups){const next=groups.find(g=>g.id===old.id);if(!next)moved.set(old.name,'');else if(next.name!==old.name)moved.set(old.name,next.name);}
  let pending=0;
  if(moved.size){const data=await ideasOn([current.id]);for(const idea of data.rows){const group=get(data,idea,'Idea Group');if(!moved.has(group))continue;if(get(data,idea,'Archived At')){pending++;continue;}try{await ideaCall({action:'ideas.write',sheet:'Ideas',id:idea.id,changes:{'Idea Group':moved.get(group)},expectedUpdatedAt:idea.updatedAt,requestId:crypto.randomUUID()});}catch{pending++;}}}
  await touch(current.id);return NextResponse.json({board:await board(current.id,email),pending},{headers});
 }
 if(body.action==='board.meta'){
  const current=await board(body.id,email);
  if(typeof body.favorite==='boolean')await meta(current.id,'favorite=?',body.favorite?1:0);
  if(typeof body.archived==='boolean')await meta(current.id,'archived_at=?',body.archived?new Date().toISOString():null);
  if(typeof body.folder==='string')await meta(current.id,'folder=?',body.folder.trim().slice(0,60));
  if(typeof body.cover==='string'){if(body.cover&&!/^#[0-9a-f]{6}$/i.test(body.cover))throw new IdeaError('Choose a cover colour.');await meta(current.id,'cover=?',body.cover);}
  if(body.name!==undefined||body.description!==undefined){const result=await env.DB!.prepare('UPDATE idea_boards SET name=?,description=?,version=version+1 WHERE id=? AND version=?').bind(body.name!==undefined?boardName(body.name):current.name,body.description!==undefined?describe(body.description):current.description,current.id,current.version).run();if(!result.meta.changes)throw new IdeaError('This board changed. Refresh before saving.',409);}
  return NextResponse.json({boards:await summaries(email)},{headers});
 }
 if(body.action==='board.delete'){
  // Hidden for good from every list, but nothing is erased: ideas, layout and files stay in storage.
  const current=await board(body.id,email);if(body.confirm!==true)throw new IdeaError('Confirm before deleting a board.');
  await meta(current.id,'deleted_at=?',new Date().toISOString());return NextResponse.json({boards:await summaries(email)},{headers});
 }
 if(body.action==='board.duplicate'){
  const current=await board(body.id,email),[scene,data,positions]=await Promise.all([sceneOf(current.id),ideasOn([current.id],'active'),env.DB!.prepare('SELECT idea_id AS ideaId,x,y FROM idea_positions WHERE board_id=?').bind(current.id).all<{ideaId:string;x:number;y:number}>()]);
  if(data.rows.length>80)throw new IdeaError('Boards with more than 80 ideas cannot be duplicated in one step yet.');
  const id=newBoardId(),now=new Date().toISOString(),db=env.DB!,ids=new Map<string,string>();
  await db.batch([db.prepare('INSERT INTO idea_boards (id,name,description,owner,groups_json,version,created_at) VALUES (?,?,?,?,?,1,?)').bind(id,('Copy of '+current.name).slice(0,100),current.description,email,JSON.stringify(current.groups),now),db.prepare('INSERT INTO idea_board_meta (board_id,updated_at) VALUES (?,?)').bind(id,now)]);
  const keep=['Idea Title','Description','Suggested By','Campaign ID','Content Type','Platform','Priority','Evaluation Status','Assigned To','Planned Publish Date','Reference Link','Remarks','Idea Group'];let copied=0;
  for(const idea of data.rows){const changes:Record<string,string>={'Board ID':id};for(const key of keep){const value=idea.rawDates?.[key]?.slice(0,10)||get(data,idea,key);if(value)changes[key]=value;}if(!changes['Idea Title'])continue;
   try{const made=await ideaCall<Idea>({action:'ideas.write',sheet:'Ideas',changes,requestId:crypto.randomUUID()});if(made?.id){ids.set(idea.id,made.id);copied++;const at=positions.results?.find(p=>p.ideaId===idea.id);if(at)await db.prepare('INSERT OR IGNORE INTO idea_positions (id,board_id,idea_id,x,y,version) VALUES (?,?,?,?,?,1)').bind(id+':'+made.id,id,made.id,at.x,at.y).run();}}catch{/* reported below as not copied */}}
  const items=scene.items.flatMap(item=>{if(item.kind==='note'){const to=ids.get(item.text);return to?[{...item,id:'note-'+to,text:to}]:[];}if(item.from||item.to){const from=ids.get(item.from||'')||item.from,to=ids.get(item.to||'')||item.to;return [{...item,id:crypto.randomUUID(),from,to}];}return [{...item,id:crypto.randomUUID()}];});
  // Connectors between shapes keep pointing at the copies.
  const remap=new Map(scene.items.filter(item=>item.kind!=='note').map((item,index)=>[item.id,index]));const fresh=items.filter(item=>item.kind!=='note');
  const fixed=items.map(item=>item.kind==='note'?item:{...item,...(item.from&&remap.has(item.from)?{from:fresh[remap.get(item.from)!]?.id}:{}),...(item.to&&remap.has(item.to)?{to:fresh[remap.get(item.to)!]?.id}:{})});
  if(fixed.length)await db.prepare('INSERT OR IGNORE INTO idea_scenes(board_id,scene_json,version) VALUES (?,?,1)').bind(id,JSON.stringify(validateScene(fixed))).run();
  return NextResponse.json({board:await board(id,email),copied,skipped:data.rows.length-copied,boards:await summaries(email)},{headers});
 }
 if(body.action==='template.save'){
  const current=await board(body.boardId,email),name=boardName(body.name),scene=await sceneOf(current.id);
  const count=await env.DB!.prepare('SELECT count(*) AS n FROM idea_templates WHERE owner=?').bind(email).first<{n:number}>();if((count?.n||0)>=30)throw new IdeaError('You can keep up to 30 templates. Remove one first.');
  // A template keeps the layout and categories only. No idea text and no images go into it.
  const items=scene.items.filter(item=>['frame','text','rectangle','circle','line','icon'].includes(item.kind)&&!item.from&&!item.to).map(item=>({...item,text:item.kind==='frame'?item.text:item.kind==='icon'?item.text:''}));
  await env.DB!.prepare('INSERT INTO idea_templates (id,owner,name,groups_json,scene_json,created_at) VALUES (?,?,?,?,?,?)').bind(crypto.randomUUID(),email,name,JSON.stringify(current.groups),JSON.stringify(items),new Date().toISOString()).run();
  return NextResponse.json({templates:await ownTemplates(email)},{headers});
 }
 if(body.action==='template.delete'){await env.DB!.prepare('DELETE FROM idea_templates WHERE owner=? AND id=?').bind(email,String(body.id||'')).run();return NextResponse.json({templates:await ownTemplates(email)},{headers});}
 if(body.action==='idea.link'){
  const own=await ownIdea(body.id,email),kind=CONVERT_KINDS.find(([key])=>key===body.kind)?.[0],recordId=String(body.recordId||'').trim();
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
  const existing=body.id?await ownIdea(body.id,email):null;
  if(existing&&field(existing.data,existing.idea,'Archived At')&&body.action!=='idea.restore')throw new IdeaError('Restore this archived idea before editing.');
  const boardId=changes['Board ID']!==undefined?changes['Board ID']:existing?existing.board.id:String(body.boardId||'');
  // Every idea lives on one of the person's own boards. This also covers a move between boards.
  const target=await board(boardId,email);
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
