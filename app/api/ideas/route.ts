import {shown} from '@/lib/shown-error';
import {NextResponse} from 'next/server';import {env} from 'cloudflare:workers';
import {access,allIdeas,boards,board,headers,ideaCall,currentIdea,validateMembership,field} from '@/lib/ideas/server';
import {validateScene,validateGroups,type Position} from '@/lib/ideas/model';
export async function GET(request:Request){try{const {user,permission}=await access(request),[data,list]=await Promise.all([allIdeas(),boards()]),id=new URL(request.url).searchParams.get('board');const positions=id?(await env.DB!.prepare('SELECT idea_id AS ideaId,x,y,version FROM idea_positions WHERE board_id = ?').bind(id).all<Position>()).results:[];const scene=id?await env.DB!.prepare('SELECT scene_json,version FROM idea_scenes WHERE board_id=?').bind(id).first<{scene_json:string;version:number}>():null;return NextResponse.json({data,boards:list,positions,scene:scene?{items:JSON.parse(scene.scene_json),version:scene.version}:{items:[],version:0},canEdit:permission.edit,user:{email:user.email,name:user.fullName||user.email}},{headers});}catch(e){return NextResponse.json({error:e instanceof Error?shown(e):'Could not load Ideas.'},{status:502,headers});}}
export async function POST(request:Request){try{
 const {user}=await access(request,true),body=await request.json() as Record<string,any>;
 if(body.action==='idea.position'){
  await board(body.boardId);if(typeof body.id!=='string'||!/^[-\w]{1,100}$/.test(body.id))throw Error('Select a saved idea.');
  if(!Number.isFinite(body.x)||!Number.isFinite(body.y)||body.x<0||body.y<0||body.x>11800||body.y>11800)throw Error('Invalid note position.');
  const key=body.boardId+':'+body.id,v=Number(body.positionVersion)||0;
  const saved=v?await env.DB!.prepare('UPDATE idea_positions SET x=?,y=?,version=version+1 WHERE id=? AND version=?').bind(Math.round(body.x),Math.round(body.y),key,v).run():await env.DB!.prepare('INSERT OR IGNORE INTO idea_positions (id,board_id,idea_id,x,y,version) VALUES (?,?,?,?,?,1)').bind(key,body.boardId,body.id,Math.round(body.x),Math.round(body.y)).run();
  if(!saved.meta.changes){const previous=await env.DB!.prepare('SELECT idea_id AS ideaId,x,y,version FROM idea_positions WHERE id=?').bind(key).first<Position>();if(previous&&previous.x===Math.round(body.x)&&previous.y===Math.round(body.y))return NextResponse.json({position:previous},{headers});throw Error('Position changed in another window. Refresh before retrying.');}
  return NextResponse.json({position:{ideaId:body.id,x:Math.round(body.x),y:Math.round(body.y),version:v+1}},{headers});
 }
 if(body.action==='scene.save'){
  await board(body.boardId);const items=validateScene(body.items),version=Number(body.version);if(!Number.isInteger(version)||version<0)throw Error('Invalid board version.');
  const result=version?await env.DB!.prepare('UPDATE idea_scenes SET scene_json=?,version=version+1 WHERE board_id=? AND version=?').bind(JSON.stringify(items),body.boardId,version).run():await env.DB!.prepare('INSERT OR IGNORE INTO idea_scenes(board_id,scene_json,version) VALUES (?,?,1)').bind(body.boardId,JSON.stringify(items)).run();
  if(!result.meta.changes){if(body.requestId){const current=await env.DB!.prepare('SELECT scene_json,version FROM idea_scenes WHERE board_id=?').bind(body.boardId).first<{scene_json:string;version:number}>();if(current&&current.version===version+1&&current.scene_json===JSON.stringify(items))return NextResponse.json({scene:{items,version:current.version},replayed:true},{headers});}throw Error('This board changed in another window. Your local layout is kept; refresh and reconcile before retrying.');}return NextResponse.json({scene:{items,version:version+1}},{headers});
 }
 if(body.action==='board.create'){
  const name=String(body.name||'').trim(),description=String(body.description||'').trim();if(!name||name.length>100||description.length>1000)throw Error('Enter a board name under 100 characters and a short description.');
  const groups=validateGroups(body.groups),id='BRD'+crypto.randomUUID().replaceAll('-','').slice(0,14).toUpperCase();await env.DB!.prepare('INSERT INTO idea_boards (id,name,description,owner,groups_json,version,created_at) VALUES (?,?,?,?,?,1,?)').bind(id,name,description,user.email,JSON.stringify(groups),new Date().toISOString()).run();return NextResponse.json({board:await board(id)},{headers});
 }
 if(body.action==='board.update'){
  const current=await board(body.id),groups=validateGroups(body.groups),name=String(body.name||'').trim(),description=String(body.description||'').trim();if(!name||name.length>100||description.length>1000)throw Error('Enter a valid board name and description.');
  const data=await allIdeas();for(const old of current.groups){const next=groups.find(g=>g.id===old.id);if((!next||next.name!==old.name)&&data.rows.some(i=>field(data,i,'Board ID')===current.id&&field(data,i,'Idea Group')===old.name))throw Error('Move ideas out of “'+old.name+'” before renaming or removing that group. Archived ideas also retain their group.');}
  const result=await env.DB!.prepare('UPDATE idea_boards SET name=?,description=?,groups_json=?,version=version+1 WHERE id=? AND version=?').bind(name,description,JSON.stringify(groups),body.id,body.version).run();if(!result.meta.changes)throw Error('This board changed. Refresh before saving.');return NextResponse.json({board:await board(body.id)},{headers});
 }
 if(['idea.save','idea.archive','idea.restore','idea.move'].includes(body.action)){
  const changes={...(body.changes||{})};let existing;if(body.id){existing=await currentIdea(body.id);if(field(existing.data,existing.idea,'Archived At')&&body.action!=='idea.restore')throw Error('Restore this archived idea before editing.');}
  const boardId=changes['Board ID']!==undefined?changes['Board ID']:existing?field(existing.data,existing.idea,'Board ID'):'';
  const group=changes['Idea Group']!==undefined?changes['Idea Group']:existing?field(existing.data,existing.idea,'Idea Group'):'';
  if(['idea.save','idea.move'].includes(body.action)&&boardId)validateMembership(await board(boardId),group);else if(['idea.save','idea.move'].includes(body.action)&&group)throw Error('Select a board before choosing a group.');
  if(body.action==='idea.move'){
   if(!existing||!boardId)throw Error('Choose a board for this idea first.');
   if(Object.keys(changes).some(k=>!['Board ID','Idea Group'].includes(k)))throw Error('Moving cannot edit idea content.');
   if(!Number.isFinite(body.x)||!Number.isFinite(body.y)||body.x<0||body.y<0||body.x>11800||body.y>11800)throw Error('Move the card inside the board.');
  }
  if(body.action==='idea.save'&&(body.x!==undefined||body.y!==undefined)&&(!Number.isFinite(body.x)||!Number.isFinite(body.y)||body.x<0||body.y<0||body.x>11800||body.y>11800))throw Error('Invalid note position.');
  const command=body.action==='idea.archive'?'ideas.archive':body.action==='idea.restore'?'ideas.restore':'ideas.write';
  let result;
  if(body.action!=='idea.move'||Object.entries(changes).some(([k,v])=>field(existing!.data,existing!.idea,k)!==v))result=await ideaCall({action:command,sheet:'Ideas',id:body.id,changes:command==='ideas.write'?changes:undefined,expectedUpdatedAt:body.expectedUpdatedAt,requestId:body.requestId});
  if(body.action==='idea.move'){
   // Sheet membership is confirmed first. A storage error leaves the real idea group intact and requires a refresh.
   const key=boardId+':'+body.id,version=Number(body.positionVersion)||0;
   const saved=version?await env.DB!.prepare('UPDATE idea_positions SET x=?,y=?,version=version+1 WHERE id=? AND version=?').bind(Math.round(body.x),Math.round(body.y),key,version).run():await env.DB!.prepare('INSERT OR IGNORE INTO idea_positions (id,board_id,idea_id,x,y,version) VALUES (?,?,?,?,?,1)').bind(key,boardId,body.id,Math.round(body.x),Math.round(body.y)).run();
   if(!saved.meta.changes)throw Error('Card position changed in another window. Refresh to load its saved position.');
   return NextResponse.json({result,position:{ideaId:body.id,x:Math.round(body.x),y:Math.round(body.y),version:version+1}},{headers});
  }
  if(body.action==='idea.save'&&existing&&Object.keys(changes).some(key=>['Board ID','Idea Group'].includes(key)&&field(existing!.data,existing!.idea,key)!==changes[key]))await env.DB!.prepare('DELETE FROM idea_positions WHERE board_id = ? AND idea_id = ?').bind(boardId,body.id).run();
  let position;if(body.action==='idea.save'&&boardId&&Number.isFinite(body.x)&&Number.isFinite(body.y)){
   const record=result as {id?:string;values?:string[]};if(!record?.id||!Array.isArray(record.values))throw Error('The source did not return a complete saved idea. Inspect the spreadsheet before retrying.');
   if(body.x<0||body.y<0||body.x>11800||body.y>11800)throw Error('Invalid note position.');
   await env.DB!.prepare('INSERT INTO idea_positions (id,board_id,idea_id,x,y,version) VALUES (?,?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET x=excluded.x,y=excluded.y,version=idea_positions.version+1').bind(boardId+':'+record.id,boardId,record.id,Math.round(body.x),Math.round(body.y)).run();
   position=await env.DB!.prepare('SELECT idea_id AS ideaId,x,y,version FROM idea_positions WHERE id=?').bind(boardId+':'+record.id).first<Position>();
  }
  return NextResponse.json({result,position},{headers});
 }
 throw Error('Unknown Ideation action.');
 }catch(e){console.warn('Ideation write rejected:',e instanceof Error?shown(e):'Unknown source error');return NextResponse.json({error:e instanceof Error?shown(e):'Idea was not saved.'},{status:400,headers});}}
