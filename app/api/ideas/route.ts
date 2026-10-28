import {NextResponse} from 'next/server';import {env} from 'cloudflare:workers';
import {access,allIdeas,boards,board,headers,ideaCall,currentIdea,validateMembership,field} from '@/lib/ideas/server';
import {validateScene,validateGroups,type Position} from '@/lib/ideas/model';
export async function GET(request:Request){try{const {user,permission}=await access(request),[data,list]=await Promise.all([allIdeas(),boards()]),id=new URL(request.url).searchParams.get('board');const positions=id?(await env.DB!.prepare('SELECT idea_id AS ideaId,x,y,version FROM idea_positions WHERE board_id = ?').bind(id).all<Position>()).results:[];const scene=id?await env.DB!.prepare('SELECT scene_json,version FROM idea_scenes WHERE board_id=?').bind(id).first<{scene_json:string;version:number}>():null;return NextResponse.json({data,boards:list,positions,scene:scene?{items:JSON.parse(scene.scene_json),version:scene.version}:{items:[],version:0},canEdit:permission.edit,user:{email:user.email,name:user.fullName||user.email}},{headers});}catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Could not load Ideas.'},{status:502,headers});}}
export async function POST(request:Request){try{
 const {user}=await access(request,true),body=await request.json() as Record<string,any>;
 if(body.action==='scene.save'){
  await board(body.boardId);const items=validateScene(body.items),version=Number(body.version);if(!Number.isInteger(version)||version<0)throw Error('Invalid board version.');
  const result=version?await env.DB!.prepare('UPDATE idea_scenes SET scene_json=?,version=version+1 WHERE board_id=? AND version=?').bind(JSON.stringify(items),body.boardId,version).run():await env.DB!.prepare('INSERT OR IGNORE INTO idea_scenes(board_id,scene_json,version) VALUES (?,?,1)').bind(body.boardId,JSON.stringify(items)).run();
  if(!result.meta.changes)throw Error('This board changed in another window. Refresh before editing again.');return NextResponse.json({scene:{items,version:version+1}},{headers});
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
  return NextResponse.json({result},{headers});
 }
 throw Error('Unknown Ideation action.');
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Idea was not saved.'},{status:400,headers});}}
