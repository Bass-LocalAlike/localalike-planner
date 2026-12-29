// Ideas boards are private to their owner. This test runs the real server code and API routes against an
// in-memory stand-in for the database and the Ideas table. Nothing here reaches a live system.
import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';import assert from 'node:assert/strict';import {webcrypto} from 'node:crypto';
const load=(file,require=()=>({}))=>{const scope={exports:{},require,Error,TypeError,Promise,Date,JSON,URL,Request,Response,Headers,TextDecoder,AbortController,setTimeout,clearTimeout,console,crypto:webcrypto,Uint8Array,ArrayBuffer};vm.runInNewContext(ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),scope);return scope.exports;};
const model=load('lib/ideas/model.ts');

// ---- model ----
const groups=model.makeGroups(['Hooks','Topics']);
assert.equal(model.validateGroups(groups).length,2);assert.throws(()=>model.validateGroups([groups[0],groups[0]]));assert.throws(()=>model.validateGroups([{...groups[0],color:'red'}]));
assert.equal(model.validateGroups([{...groups[0],hidden:true}])[0].hidden,true);assert.equal(model.validateGroups([{...groups[0],hidden:'yes',extra:1}])[0].hidden,undefined);
const shape={id:'s1',kind:'arrow',x:10,y:20,width:100,height:100,text:'',color:'#526b96',from:'I1',to:'I2'};
assert.equal(model.validateScene([shape])[0].from,'I1');
for(const bad of [{...shape,x:Infinity},{...shape,kind:'script'},{...shape,text:'x'.repeat(4001)},{...shape,color:'url(evil)'},{...shape,kind:'pen',points:[0,0,2,2]},{...shape,kind:'pen',points:[0,0,1]},{...shape,kind:'image',file:'../../etc'},{...shape,kind:'link',url:'javascript:alert(1)'},{...shape,kind:'link',url:'data:text/html,x'}])assert.throws(()=>model.validateScene([bad]),JSON.stringify(bad).slice(0,60));
assert.throws(()=>model.validateScene([shape,shape]));assert.throws(()=>model.validateScene(Array.from({length:801},(_,i)=>({...shape,id:'s'+i}))));
const pen=model.validateScene([{id:'p',kind:'pen',x:0,y:0,width:50,height:50,text:'',color:'#000000',points:[0,0,.33333,1],evil:'<script>'}])[0];assert.deepEqual(pen.points,[0,0,.333,1]);assert.equal(pen.evil,undefined);
assert.equal(model.validateScene([{...shape,kind:'note',locked:'yes'}])[0].locked,undefined);
const templates=model.starterTemplates();assert.equal(templates.length,12);for(const t of templates){assert.ok(model.validateGroups(t.groups).length);model.validateScene(t.items);}
console.log('PASS model: categories, scene validation for every element kind, unsafe links and drawings refused, 12 valid templates.');

// ---- in-memory database ----
const A='a.person@localalike.com',B='b.person@localalike.com',OWNER='bass@localalike.com';
const now='2026-12-22T00:00:00.000Z';
const state={boards:[{id:'BA1',name:'A board',description:'',owner:A,groups_json:JSON.stringify(groups),version:1,created_at:now},{id:'BB1',name:'B board',description:'secret plan',owner:'  B.Person@LocalAlike.com ',groups_json:JSON.stringify(groups),version:1,created_at:now}],meta:{},positions:{},scenes:{},files:[],templates:[],links:[],shares:[],votes:[],plans:{},teamBoards:{},conversions:{}};
const rowsOf=(sql,args)=>{
 if(/^SELECT b\.id,b\.name/.test(sql)){const n=(/IN \(([?,]+)\)/.exec(sql)[1].match(/\?/g)||[]).length,owners=args.slice(0,n),id=args[n];return state.boards.filter(b=>owners.includes(b.owner.trim().toLowerCase())&&!state.meta[b.id]?.deleted_at&&(id===undefined||b.id===id)).map(b=>({...b,favorite:state.meta[b.id]?.favorite||0,archived_at:state.meta[b.id]?.archived_at||null,folder:state.meta[b.id]?.folder||'',cover:state.meta[b.id]?.cover||'',updated_at:state.meta[b.id]?.updated_at||null}));}
 if(/^SELECT board_id AS boardId,idea_id AS ideaId,x,y FROM idea_positions WHERE board_id IN/.test(sql))return Object.values(state.positions).filter(p=>args.includes(p.board_id)).map(p=>({boardId:p.board_id,ideaId:p.idea_id,x:p.x,y:p.y}));
 if(/^SELECT board_id AS boardId,scene_json AS json FROM idea_scenes WHERE board_id IN/.test(sql))return Object.entries(state.scenes).filter(([id])=>args.includes(id)).map(([boardId,s])=>({boardId,json:s.scene_json}));
 if(/^SELECT idea_id AS ideaId,kind,record_id/.test(sql))return state.links.filter(l=>l.board_id===args[0]).map(l=>({ideaId:l.idea_id,kind:l.kind,recordId:l.record_id,title:l.title,at:l.created_at}));
 if(/^SELECT id FROM idea_boards$/.test(sql))return state.boards.map(b=>({id:b.id}));
 if(/^SELECT id,name,groups_json AS groups,scene_json AS scene FROM idea_templates WHERE owner=\?/.test(sql))return state.templates.filter(t=>t.owner===args[0]).map(t=>({id:t.id,name:t.name,groups:t.groups_json,scene:t.scene_json}));
 if(/^SELECT idea_id AS ideaId,x,y,version FROM idea_positions WHERE board_id = \?/.test(sql))return Object.values(state.positions).filter(p=>p.board_id===args[0]).map(p=>({ideaId:p.idea_id,x:p.x,y:p.y,version:p.version}));
 if(/^SELECT idea_id AS ideaId,x,y FROM idea_positions WHERE board_id=\?/.test(sql))return Object.values(state.positions).filter(p=>p.board_id===args[0]).map(p=>({ideaId:p.idea_id,x:p.x,y:p.y}));
 if(/^SELECT idea_id AS ideaId,voter FROM idea_votes WHERE board_id IN/.test(sql))return state.votes.filter(v=>args.includes(v.board_id)).map(v=>({ideaId:v.idea_id,voter:v.voter}));
 if(/^SELECT idea_id AS ideaId,direction_id AS directionId,pillars,audiences FROM idea_plans WHERE board_id IN/.test(sql))return Object.entries(state.plans).filter(([,p])=>args.includes(p.board_id)).map(([ideaId,p])=>({ideaId,directionId:p.direction_id,pillars:p.pillars,audiences:p.audiences}));
 if(/^SELECT shared_idea AS ideaId,shared_at AS at FROM idea_shares WHERE board_id IN/.test(sql))return state.shares.filter(x=>args.includes(x.board_id)).map(x=>({ideaId:x.shared_idea,at:x.shared_at}));
 throw Error('Unhandled SQL in test: '+sql);
};
const firstOf=(sql,args)=>{
 if(/^SELECT b\.id,b\.name/.test(sql))return rowsOf(sql,args)[0]||null;
 if(/^SELECT scene_json,version FROM idea_scenes WHERE board_id=\?/.test(sql))return state.scenes[args[0]]||null;
 if(/^SELECT count\(\*\) AS n FROM idea_files WHERE \(owner=\? OR board_id=\?\) AND id IN/.test(sql)){const [owner,board,...ids]=args;return {n:state.files.filter(f=>(f.owner===owner||f.board_id===board)&&ids.includes(f.id)).length};}
 if(/^SELECT count\(\*\) AS n FROM idea_files WHERE board_id=\?/.test(sql))return {n:state.files.filter(f=>f.board_id===args[0]).length};
 if(/^SELECT f\.content_type AS type,f\.data FROM idea_files f LEFT JOIN idea_boards b/.test(sql)){const [id,email,team,ctx]=args;const f=state.files.find(f=>f.id===id&&(f.owner===email||(team===1&&state.boards.find(b=>b.id===f.board_id)?.owner.trim().toLowerCase()===ctx)));return f?{type:f.content_type,data:f.data}:null;}
 if(/^SELECT shared_idea AS id FROM idea_shares WHERE source_idea=\? AND board_id=\?/.test(sql)){const x=state.shares.find(s=>s.source_idea===args[0]&&s.board_id===args[1]);return x?{id:x.shared_idea}:null;}
 if(/^SELECT created_by AS by FROM idea_team_boards/.test(sql)){const x=state.teamBoards[args[0]];return x?{by:x.created_by}:null;}
 if(/^SELECT direction_id AS directionId,pillars FROM idea_plans WHERE idea_id=\?/.test(sql)){const p=state.plans[args[0]];return p?{directionId:p.direction_id,pillars:p.pillars}:null;}
 if(/^SELECT content_id AS contentId,status FROM idea_conversions/.test(sql)){const c=state.conversions[args[0]];return c?{contentId:c.content_id||null,status:c.status}:null;}
 if(/^SELECT count\(\*\) AS n FROM idea_templates WHERE owner=\?/.test(sql))return {n:state.templates.filter(t=>t.owner===args[0]).length};
 if(/^SELECT idea_id AS ideaId,x,y,version FROM idea_positions WHERE id=\?/.test(sql)){const p=state.positions[args[0]];return p?{ideaId:p.idea_id,x:p.x,y:p.y,version:p.version}:null;}
 if(/^SELECT 1 AS own FROM idea_boards/.test(sql))return state.boards.find(b=>b.id===args[0]&&b.owner.trim().toLowerCase()===args[1])?{own:1}:null;
 throw Error('Unhandled SQL in test: '+sql);
};
const runOf=(sql,args)=>{const done=(n=1)=>({meta:{changes:n}});
 if(/^CREATE (TABLE|INDEX) IF NOT EXISTS/.test(sql))return done(0);
 if(/^INSERT INTO idea_board_meta \(board_id,updated_at\) VALUES \(\?,\?\) ON CONFLICT\(board_id\) DO UPDATE/.test(sql)){state.meta[args[0]]={...state.meta[args[0]],updated_at:args[1]};return done();}
 if(/^INSERT INTO idea_board_meta \(board_id,updated_at\) VALUES \(\?,\?\) ON CONFLICT\(board_id\) DO NOTHING/.test(sql)){state.meta[args[0]]??={updated_at:args[1]};return done();}
 if(/^INSERT INTO idea_board_meta \(board_id,updated_at\) VALUES \(\?,\?\)$/.test(sql)){state.meta[args[0]]={updated_at:args[1]};return done();}
 if(/^INSERT INTO idea_board_meta \(board_id,folder,updated_at\)/.test(sql)){state.meta[args[0]]={folder:args[1],updated_at:args[2]};return done();}
 const m=/^UPDATE idea_board_meta SET (\w+)=\? WHERE board_id=\?/.exec(sql);if(m){state.meta[args[1]]={...state.meta[args[1]],[m[1]]:args[0]};return done();}
 if(/^INSERT OR IGNORE INTO idea_scenes/.test(sql)){if(state.scenes[args[0]])return done(0);state.scenes[args[0]]={scene_json:args[1],version:1};return done();}
 if(/^INSERT INTO idea_scenes/.test(sql)){state.scenes[args[0]]={scene_json:args[1],version:1};return done();}
 if(/^UPDATE idea_scenes SET scene_json=\?,version=version\+1 WHERE board_id=\? AND version=\?/.test(sql)){const s=state.scenes[args[1]];if(!s||s.version!==args[2])return done(0);s.scene_json=args[0];s.version++;return done();}
 if(/^INSERT INTO idea_boards/.test(sql)){const [id,name,description,owner,groups_json,created_at]=args;state.boards.push({id,name,description,owner,groups_json,version:1,created_at});return done();}
 if(/^UPDATE idea_boards SET name=\?,description=\?,groups_json=\?,version=version\+1 WHERE id=\? AND version=\?/.test(sql)){const b=state.boards.find(b=>b.id===args[3]);if(!b||b.version!==args[4])return done(0);Object.assign(b,{name:args[0],description:args[1],groups_json:args[2]});b.version++;return done();}
 if(/^UPDATE idea_boards SET name=\?,description=\?,version=version\+1 WHERE id=\? AND version=\?/.test(sql)){const b=state.boards.find(b=>b.id===args[2]);if(!b||b.version!==args[3])return done(0);Object.assign(b,{name:args[0],description:args[1]});b.version++;return done();}
 if(/^INSERT OR IGNORE INTO idea_positions/.test(sql)){const [id,board_id,idea_id,x,y]=args;if(state.positions[id])return done(0);state.positions[id]={board_id,idea_id,x,y,version:1};return done();}
 if(/^UPDATE idea_positions SET x=\?,y=\?,version=version\+1 WHERE id=\? AND version=\?/.test(sql)){const p=state.positions[args[2]];if(!p||p.version!==args[3])return done(0);Object.assign(p,{x:args[0],y:args[1]});p.version++;return done();}
 if(/^INSERT INTO idea_positions/.test(sql)){const [id,board_id,idea_id,x,y]=args;const p=state.positions[id];state.positions[id]={board_id,idea_id,x,y,version:(p?.version||0)+1};return done();}
 if(/^DELETE FROM idea_positions/.test(sql)){delete state.positions[args[0]+':'+args[1]];return done();}
 if(/^INSERT INTO idea_templates/.test(sql)){const [id,owner,name,groups_json,scene_json]=args;state.templates.push({id,owner,name,groups_json,scene_json});return done();}
 if(/^DELETE FROM idea_templates WHERE owner=\? AND id=\?/.test(sql)){const before=state.templates.length;state.templates=state.templates.filter(t=>!(t.owner===args[0]&&t.id===args[1]));return done(before-state.templates.length);}
 if(/^INSERT INTO idea_links/.test(sql)){const [idea_id,kind,board_id,record_id,title,created_at]=args;if(!state.links.some(l=>l.idea_id===idea_id&&l.kind===kind))state.links.push({idea_id,kind,board_id,record_id,title,created_at});return done();}
 if(/^INSERT OR IGNORE INTO idea_team_boards/.test(sql)){state.teamBoards[args[0]]??={context:args[1],created_by:args[2]};return done();}
 if(/^INSERT OR IGNORE INTO idea_shares/.test(sql)){if(state.shares.some(x=>x.source_idea===args[0]&&x.board_id===args[1]))return done(0);state.shares.push({source_idea:args[0],board_id:args[1],shared_idea:args[2],shared_by:args[3],shared_at:args[4]});return done();}
 if(/^INSERT OR IGNORE INTO idea_votes/.test(sql)){if(state.votes.some(v=>v.idea_id===args[0]&&v.voter===args[2]))return done(0);state.votes.push({idea_id:args[0],board_id:args[1],voter:args[2]});return done();}
 if(/^DELETE FROM idea_votes WHERE idea_id=\? AND voter=\?/.test(sql)){state.votes=state.votes.filter(v=>!(v.idea_id===args[0]&&v.voter===args[1]));return done();}
 if(/^INSERT INTO idea_plans/.test(sql)){const [idea_id,board_id,direction_id,pillars,audiences]=args;state.plans[idea_id]={board_id,direction_id,pillars,audiences};return done();}
 if(/^UPDATE idea_(votes|plans) SET board_id=\? WHERE idea_id=\?/.test(sql)){for(const v of state.votes)if(v.idea_id===args[1])v.board_id=args[0];if(state.plans[args[1]])state.plans[args[1]].board_id=args[0];return done();}
 if(/^INSERT OR IGNORE INTO idea_conversions/.test(sql)){if(state.conversions[args[0]])return done(0);state.conversions[args[0]]={status:'pending'};return done();}
 if(/^INSERT INTO idea_conversions/.test(sql)){state.conversions[args[0]]={status:'content_created',content_id:args[2]};return done();}
 if(/^UPDATE idea_conversions/.test(sql)){state.conversions[args[0]].status='done';return done();}
 if(/^INSERT INTO idea_files/.test(sql)){const [id,board_id,owner,content_type,size,data]=args;state.files.push({id,board_id,owner,content_type,size,data});return done();}
 throw Error('Unhandled SQL in test: '+sql);
};
const DB={prepare(sql){sql=sql.trim();const make=args=>({async all(){return {results:rowsOf(sql,args)};},async first(){return firstOf(sql,args);},async run(){return runOf(sql,args);}});return {...make([]),bind:(...args)=>make(args)};},async batch(list){return Promise.all(list.map(s=>s.run?s.run():null));}};

// ---- Ideas table stand-in ----
const headers=['Idea ID','Idea Title','Description','Board ID','Idea Group','Evaluation Status','Content ID','Updated At','Archived At'];
const fields=headers.map((name,i)=>({name,column:i+1,editable:!['Idea ID','Updated At','Archived At'].includes(name)}));
let stamp=0;const idea=(id,title,board,group='Hooks',status='Approved')=>({id,row:2,updatedAt:'v'+(++stamp),values:[id,title,'details of '+title,board,group,status,'','v'+stamp,'']});
const table=[idea('IA1','A idea','BA1'),idea('IB1','B secret idea','BB1'),idea('IX1','Old idea on no board','')];
const writes=[];
async function callStudio(body){
 if(body.action==='ideas.read'){const wanted=body.filters?.['Board ID'];const list=table.filter(r=>!wanted||[].concat(wanted).includes(r.values[3]));return {headers,schema:{headers,fields},rows:list.map(r=>({...r,values:[...r.values]})),total:list.length,nextOffset:null};}
 if(body.action==='ideas.write'){writes.push(body);let r=body.id?table.find(x=>x.id===body.id):null;if(!r){r=idea('IN'+table.length,'',body.changes['Board ID']||'');table.push(r);}for(const [k,v] of Object.entries(body.changes||{}))r.values[headers.indexOf(k)]=v;r.updatedAt=r.values[7]='v'+(++stamp);return {...r,values:[...r.values]};}
 if(body.action==='v3.schema')return {headers:['Topic / Campaign','Idea ID']};if(body.action==='v3.readRecords')return {rows:[],total:0};if(body.action==='v4.validateRecord')return {};if(body.action==='v4.writeRecord'){writes.push(body);return {id:'CNT-1',row:9,values:[]};}
 throw Error('Unexpected studio call '+body.action);
}
let user={email:A,fullName:'A Person'},permissions={'overview':'read'};
const ideation={},scoped=new Set(),studioEdit=new Set(),records={'DIR-1':{id:'DIR-1',kind:'direction',status:'active'},'PIL-1':{id:'PIL-1',kind:'pillar',status:'active'},'AUD-1':{id:'AUD-1',kind:'audience',status:'active'}},strategyLinks=[];
const pageAccess=async(email,key)=>key==='marketing.ideation'?{view:!!ideation[email],edit:ideation[email]==='edit'}:key==='marketing.content_studio'?{view:studioEdit.has(email),edit:studioEdit.has(email)}:{view:false,edit:false};
const deps=name=>name==='cloudflare:workers'?{env:{DB}}:name.endsWith('/chatgpt-auth')?{getChatGPTUser:async()=>user}:name.endsWith('/lib/access')?{getPermissions:async()=>permissions,OWNER_EMAIL:OWNER,isAdmin:async email=>email===OWNER,pageAccess,getProjectScope:async email=>scoped.has(email)?['P1']:null}:name.endsWith('/marketing-direction/store')?{readRecord:async id=>records[id]||null,setLink:async(actor,_can,input)=>{strategyLinks.push({actor,...input});}}:name.endsWith('/links/model')?load('lib/links/model.ts'):name.endsWith('/once-per-database')?{oncePerDatabase:(_db,_n,run)=>run()}:name.endsWith('/studio/server')?{callStudio}:name.endsWith('/model')?model:name.endsWith('/shown-error')?{shown:e=>e?.message||''}:name==='next/server'?{NextResponse:{json:(body,init={})=>({body,status:init.status||200})}}:{};
const server=load('lib/ideas/server.ts',deps);
const preview=load('lib/ideas/link-preview.ts');
const routeDeps=name=>name.endsWith('/ideas/server')?server:name.endsWith('/link-preview')?preview:deps(name);
const api=load('app/api/ideas/route.ts',routeDeps),files=load('app/api/ideas/file/route.ts',routeDeps),convert=load('app/api/ideas/convert/route.ts',routeDeps);
const base='https://office.example',get=q=>api.GET(new Request(base+'/api/ideas'+q)),post=(body,origin=base)=>api.POST(new Request(base+'/api/ideas',{method:'POST',headers:{origin},body:JSON.stringify(body)}));
const as=email=>{user={email,fullName:email};};

// ---- access ----
user=null;assert.equal((await get('')).status,401);
as(A);permissions={};assert.equal((await get('')).status,403,'an account with no staff access is refused');permissions={'overview':'read'};
assert.equal((await post({action:'board.meta',id:'BA1',favorite:true},'https://attacker.example')).status,403,'cross-site writes are refused');

// ---- A sees only A's boards and ideas ----
let home=await get('');assert.equal(home.status,200,JSON.stringify(home.body));assert.deepEqual(home.body.boards.map(b=>b.id),['BA1']);
assert.ok(!JSON.stringify(home.body).includes('secret'),'nothing of B appears on A\'s home');assert.ok(!JSON.stringify(home.body.boards[0].preview).includes('A idea'),'thumbnails carry no idea text');
as(B);home=await get('');assert.deepEqual(home.body.boards.map(b=>b.id),['BB1'],'ownership ignores case and spaces');
as(A);
let open=await get('?board=BA1');assert.equal(open.status,200);assert.deepEqual(open.body.data.rows.map(r=>r.id),['IA1']);
for(const id of ['BB1','BZZ','../BB1','_unassigned']){const r=await get('?board='+encodeURIComponent(id));assert.equal(r.status,404,id);assert.ok(!JSON.stringify(r.body).includes('secret'));}
assert.equal((await get('?board=BB1')).body.error,(await get('?board=BZZ')).body.error,'another person\'s board looks exactly like a missing one');

// ---- every write path checks the board owner ----
const refused=[
 {action:'scene.save',boardId:'BB1',version:0,items:[]},
 {action:'idea.position',boardId:'BB1',id:'IB1',x:10,y:10,positionVersion:0},
 {action:'board.update',id:'BB1',version:1,name:'x',description:'',groups},
 {action:'board.meta',id:'BB1',favorite:true},{action:'board.meta',id:'BB1',name:'Taken over'},
 {action:'board.delete',id:'BB1',confirm:true},{action:'board.duplicate',id:'BB1'},
 {action:'template.save',boardId:'BB1',name:'steal'},
 {action:'idea.save',id:'IB1',changes:{'Idea Title':'changed'},expectedUpdatedAt:'x',requestId:'r1'},
 {action:'idea.archive',id:'IB1',expectedUpdatedAt:'x',requestId:'r2'},
 {action:'idea.save',boardId:'BB1',changes:{'Idea Title':'planted'},requestId:'r3',x:10,y:10},
 {action:'idea.save',changes:{'Idea Title':'planted','Board ID':'BB1'},requestId:'r4'},
 {action:'idea.save',id:'IA1',changes:{'Board ID':'BB1'},expectedUpdatedAt:'x',requestId:'r5'},
 {action:'idea.move',id:'IA1',changes:{'Board ID':'BB1'},x:10,y:10,positionVersion:0,requestId:'r6'},
 {action:'idea.link',id:'IB1',kind:'task',recordId:'T1'},
 {action:'idea.adopt',id:'IX1',boardId:'BA1'},
];
const before=JSON.stringify(state),writesBefore=writes.length;
for(const body of refused){const r=await post(body);assert.equal(r.status,404,body.action+' '+JSON.stringify(body).slice(0,80));}
assert.equal(writes.length,writesBefore,'no refused request wrote to the Ideas table');
assert.equal(JSON.stringify(state),before,'no refused request changed the database');
assert.equal(table.find(r=>r.id==='IB1').values[1],'B secret idea');
const spoof=await post({action:'board.create',name:'Mine',groups,owner:B});assert.equal(spoof.status,200);assert.equal(state.boards.at(-1).owner,A,'the owner always comes from the signed-in account');
console.log('PASS privacy A/B: home, direct board links, scene, positions, board settings, delete, duplicate, templates, idea edits, moves, links and adoption all refuse another person\'s board; spoofed owners are ignored.');

// ---- the owner can work normally ----
assert.equal((await post({action:'scene.save',boardId:'BA1',version:0,items:[shape]})).status,200);
assert.equal((await post({action:'scene.save',boardId:'BA1',version:0,items:[shape]})).status,409,'a stale layout never overwrites a newer one');
const created=await post({action:'idea.save',boardId:'BA1',changes:{'Idea Title':'New note','Idea Group':'Topics'},requestId:'n1',x:100,y:120});assert.equal(created.status,200);assert.equal(writes.at(-1).changes['Board ID'],'BA1');assert.equal(created.body.position.x,100);
assert.equal((await post({action:'idea.save',boardId:'BA1',changes:{'Idea Title':'x','Idea Group':'Nope'},requestId:'n2'})).status,400,'unknown categories are refused');
await post({action:'board.create',name:'Second',groups});const second=state.boards.at(-1).id;
const moved=await post({action:'idea.save',id:'IA1',changes:{'Board ID':second},expectedUpdatedAt:table[0].updatedAt,requestId:'m1'});assert.equal(moved.status,200);assert.equal(table[0].values[3],second);assert.equal(table[0].values[4],'','a moved idea leaves its old category behind');
// Renaming and removing categories keeps every note.
const renamedGroups=[{...groups[0],name:'Openers'}];const before2=table.filter(r=>r.values[3]==='BA1').length;
const upd=await post({action:'board.update',id:'BA1',version:state.boards[0].version,name:'A board',description:'',groups:renamedGroups});assert.equal(upd.status,200);
assert.equal(table.filter(r=>r.values[3]==='BA1').length,before2,'no note is lost');assert.ok(table.filter(r=>r.values[3]==='BA1').every(r=>['Openers',''].includes(r.values[4])));
// Favourite, folder, archive, soft delete.
await post({action:'board.meta',id:'BA1',favorite:true,folder:'Campaigns',cover:'#d9e8ff'});home=await get('');const mineA=home.body.boards.find(b=>b.id==='BA1');assert.equal(mineA.favorite,true);assert.equal(mineA.folder,'Campaigns');
assert.equal((await post({action:'board.meta',id:'BA1',cover:'red;background:url(x)'})).status,400);
assert.equal((await post({action:'board.delete',id:second})).status,400,'delete needs confirmation');
assert.equal((await post({action:'board.delete',id:second,confirm:true})).status,200);assert.ok(!(await get('')).body.boards.some(b=>b.id===second));assert.equal((await get('?board='+second)).status,404);
assert.ok(state.boards.some(b=>b.id===second)&&table.some(r=>r.values[3]===second),'a deleted board and its ideas stay in storage');
// Templates keep layout and categories only.
state.scenes.BA1={scene_json:JSON.stringify([{id:'f1',kind:'frame',x:0,y:0,width:400,height:300,text:'Section',color:'#8a94a6'},{id:'t1',kind:'text',x:0,y:0,width:200,height:60,text:'private words',color:'#526b96'},{id:'l1',kind:'link',x:0,y:0,width:200,height:80,text:'',color:'#8a94a6',url:'https://example.com/private'}]),version:5};
const tpl=await post({action:'template.save',boardId:'BA1',name:'My layout'});assert.equal(tpl.status,200);const saved=JSON.stringify(state.templates.at(-1));assert.ok(!/private/.test(saved),'template holds no private text or links');
const fromTpl=await post({action:'board.create',name:'From template',templateId:tpl.body.templates[0].id});assert.equal(fromTpl.status,200);assert.ok(state.scenes[fromTpl.body.board.id],'a template always makes a new board');assert.equal(state.scenes.BA1.version,5,'the source board is untouched');
as(B);assert.equal((await post({action:'board.create',name:'x',templateId:tpl.body.templates[0].id})).status,400,'another person\'s template cannot be used');assert.equal((await post({action:'template.delete',id:tpl.body.templates[0].id})).status,200);assert.equal(state.templates.length,1,'deleting another person\'s template does nothing');as(A);
console.log('PASS owner flows: notes, stale-save refusal, categories, moves between own boards, category rename and removal keep notes, favourites, folders, cover, confirmed soft delete, templates without private content.');

// ---- images ----
const png=new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,1,2,3,4]);
const upload=(board,bytes,type='image/png',origin=base)=>files.POST(new Request(base+'/api/ideas/file?board='+board,{method:'POST',headers:{origin,'content-type':type},body:bytes}));
assert.equal((await upload('BB1',png)).status,404,'cannot upload to another person\'s board');
assert.equal((await upload('BA1',new TextEncoder().encode('<svg onload=alert(1)>'),'image/png')).status,400,'content must match its type');
assert.equal((await upload('BA1',png,'image/svg+xml')).status,400,'SVG is refused');
const up=await upload('BA1',png);assert.equal(up.status,201);const fileId=up.body.id;
const fetchFile=id=>files.GET(new Request(base+'/api/ideas/file?id='+id));
let img=await fetchFile(fileId);assert.equal(img.status,200);assert.equal(img.headers.get('content-type'),'image/png');assert.match(img.headers.get('cache-control'),/private/);assert.equal(img.headers.get('x-content-type-options'),'nosniff');
as(B);img=await fetchFile(fileId);assert.equal(img.status,404,'another person cannot open the image even with its address');
assert.equal((await post({action:'scene.save',boardId:'BB1',version:0,items:[{id:'i1',kind:'image',x:0,y:0,width:100,height:100,text:'',color:'#8a94a6',file:fileId}]})).status,400,'another person\'s image cannot be placed on a board');as(A);
console.log('PASS images: owner-only upload and download, type sniffing, no SVG, private caching, no cross-owner placement.');

// ---- conversion and links ----
const conv=await convert.POST(new Request(base+'/api/ideas/convert',{method:'POST',headers:{origin:base},body:JSON.stringify({ideaId:'IB1',changes:{},requestId:'c1'})}));assert.ok([403,404].includes(conv.status)||conv.status>=400,'another person\'s idea cannot be converted');assert.ok(!JSON.stringify(conv.body).includes('secret'));
const ownIdea=table.find(r=>r.values[3]==='BA1');
assert.equal((await post({action:'idea.link',id:ownIdea.id,kind:'task',recordId:'T-1'})).status,200);assert.equal((await post({action:'idea.link',id:ownIdea.id,kind:'task',recordId:'T-2'})).status,200);assert.equal(state.links.filter(l=>l.idea_id===ownIdea.id).length,1,'one task link per idea');
assert.equal((await post({action:'idea.link',id:ownIdea.id,kind:'task',recordId:'<script>'})).status,400);
console.log('PASS conversion: another person\'s idea cannot be converted, links are owner-only and never duplicated.');

// ---- reconciliation of ideas on no board ----
as(OWNER);const stray=await get('?board=_unassigned');assert.equal(stray.status,200);assert.deepEqual(stray.body.data.rows.map(r=>r.id),['IX1']);
as(A);assert.equal((await get('?board=_unassigned')).status,404,'only the Owner account reviews ideas on no board');
console.log('PASS reconciliation: ideas on no board are listed for the Owner account only.');

// ---- sharing and the old Marketing table view ----
const adapters=fs.readFileSync('lib/sharing/adapters.ts','utf8');assert.match(adapters,/'ideas\.board'[\s\S]{0,300}lower\(trim\(owner\)\)=\?/,'sharing a board requires owning it');
assert.ok(!/ideas:\{key:"marketing\.ideation"/.test(fs.readFileSync('app/api/marketing-operations/route.ts','utf8')),'ideas are no longer listed in the generic Marketing database view');
for(const f of ['app/ideas/idea-panel.tsx','app/ideas/ideas-page.tsx','app/ideas/canvas.tsx','app/ideas/board-dialogs.tsx'])assert.ok(!/ShareButton/.test(fs.readFileSync(f,'utf8')),f+' has no share button');
assert.ok(!/groupAt/.test(fs.readFileSync('app/ideas/canvas.tsx','utf8')),'moving a note never changes its category');
console.log('PASS exposure paths: share adapter owner-only, Marketing table view closed, no share buttons, moves never re-categorise.');

// ---- link previews ----
for(const bad of ['http://example.com','https://localhost/x','https://127.0.0.1/','https://[::1]/','https://10.0.0.1/','https://0x7f000001/','https://2130706433/','https://intranet/','https://printer.local/','https://user:pass@example.com/','https://example.com:8443/','https://metadata.google.internal/','https://foo.test/','javascript:alert(1)'])assert.equal(preview.publicHttps(bad),null,bad);
assert.ok(preview.publicHttps('https://www.localalike.com/page'));
const fake=pages=>async url=>{const p=pages[url];if(!p)throw Error('unexpected fetch '+url);return new Response(p.body??'',{status:p.status||200,headers:p.headers||{'content-type':'text/html'}});};
assert.equal(JSON.stringify(await preview.linkPreview('https://a.example.org/',fake({'https://a.example.org/':{body:'<html><head><meta property="og:title" content="Tour &amp; Trip"><meta name="description" content="Nice"></head></html>'}}))),JSON.stringify({title:'Tour & Trip',description:'Nice',site:'',host:'a.example.org'}));
assert.equal(await preview.linkPreview('https://a.example.org/',fake({'https://a.example.org/':{status:302,headers:{location:'http://169.254.169.254/latest'}}})),null,'a redirect to an internal address is refused');
assert.equal(await preview.linkPreview('https://a.example.org/',fake({'https://a.example.org/':{body:'%PDF',headers:{'content-type':'application/pdf'}}})),null,'only web pages are read');
console.log('PASS link previews: https public hosts only, redirects re-checked, only HTML read, titles decoded.');

// ---- Marketing team boards ----
const C='c.partner@example.com';
as(A);assert.equal((await post({action:'board.create',name:'Team',groups,context:'marketing'})).status,403,'no Ideation edit, no team board');
home=await get('');assert.equal(home.body.team.view,false);assert.ok(home.body.boards.every(b=>!b.team));
ideation[A]='edit';ideation[B]='read';ideation[C]='edit';scoped.add(C);
const tb=await post({action:'board.create',name:'Marketing ideas',groups,context:'marketing'});assert.equal(tb.status,200);const TB=tb.body.board.id;
assert.equal(state.boards.find(b=>b.id===TB).owner,'team:marketing','a team board is owned by the team, not a person');assert.equal(state.teamBoards[TB].created_by,A);
as(B);home=await get('');assert.ok(home.body.boards.some(b=>b.id===TB&&b.team),'Ideation read sees team boards');assert.ok(!home.body.boards.some(b=>b.owner===A),'team access never reveals personal boards');
assert.equal((await get('?board=BA1')).status,404,'another person\'s board stays private with team access');
const roOpen=await get('?board='+TB);assert.equal(roOpen.status,200);assert.equal(roOpen.body.canEdit,false);
const ro=await post({action:'scene.save',boardId:TB,version:0,items:[]});assert.equal(ro.status,403);assert.match(ro.body.error,/view Marketing boards/);
assert.equal((await post({action:'board.create',name:'x',groups,context:'marketing'})).status,403);
as(C);assert.ok(!(await get('')).body.boards.some(b=>b.id===TB),'selected-project accounts never see team boards');assert.equal((await get('?board='+TB)).status,404);assert.equal((await get('?view=marketing')).status,403);
console.log('PASS team access: Ideation edit makes team boards, read sees them without editing, personal boards stay private, selected-project accounts are refused.');

as(A);
const mineNote=await post({action:'idea.save',boardId:'BA1',changes:{'Idea Title':'Rainy season food walk','Idea Group':''},requestId:'s1',x:50,y:50});const src=mineNote.body.result.id;
const secretNote=await post({action:'idea.save',boardId:'BA1',changes:{'Idea Title':'Private only plan'},requestId:'s2'});
assert.equal((await post({action:'idea.share',id:src,boardId:'BA1'})).status,400,'sharing goes to a team board only');
const sh=await post({action:'idea.share',id:src,boardId:TB,requestId:'share-0001'});assert.equal(sh.status,200,JSON.stringify(sh.body));const copy=sh.body.shared.id;
assert.notEqual(copy,src);assert.equal(table.find(r=>r.id===src).values[3],'BA1','the private idea stays on its board');assert.equal(table.find(r=>r.id===copy).values[3],TB);assert.equal(table.find(r=>r.id===copy).values[1],'Rainy season food walk');
assert.equal((await post({action:'idea.share',id:src,boardId:TB})).status,409,'the same idea is not shared to the same board twice');
as(B);assert.equal((await post({action:'idea.share',id:'IB1',boardId:TB})).status,403,'read access cannot share');as(A);
assert.equal((await post({action:'idea.save',id:copy,changes:{'Board ID':'BA1'},expectedUpdatedAt:table.find(r=>r.id===copy).updatedAt,requestId:'mv1'})).status,400,'team ideas never move to a personal board');
assert.equal((await post({action:'idea.save',id:src,changes:{'Board ID':TB},expectedUpdatedAt:table.find(r=>r.id===src).updatedAt,requestId:'mv2'})).status,400,'personal ideas never move onto a team board');
assert.equal((await post({action:'idea.vote',id:src})).status,400,'personal ideas have no votes');
console.log('PASS share to Marketing: a copy only, the private idea untouched, no duplicate share, no moves across personal and team boards.');

assert.equal((await post({action:'idea.vote',id:copy,on:true})).status,200);await post({action:'idea.vote',id:copy,on:true});
as(B);let tv=await get('?board='+TB);assert.equal(tv.body.team.votes[copy],1,'one vote per person');assert.equal(tv.body.team.mine.length,0);assert.ok(!JSON.stringify(tv.body.team).includes(A),'voter emails never leave the server');
assert.equal((await post({action:'idea.vote',id:copy,on:true})).status,403,'read access cannot vote');as(A);
assert.equal((await post({action:'idea.plan',id:copy,directionId:'DIR-1',pillars:['PIL-X']})).status,400,'unknown strategy records are refused');
assert.equal((await post({action:'idea.plan',id:copy,directionId:'PIL-1'})).status,400,'a pillar is not a direction');
const pl=await post({action:'idea.plan',id:copy,directionId:'DIR-1',pillars:['PIL-1'],audiences:['AUD-1']});assert.equal(pl.status,200);assert.equal(JSON.stringify(pl.body.team.plans[copy]),JSON.stringify({directionId:'DIR-1',pillars:['PIL-1'],audiences:['AUD-1']}));
as(B);const mv=await get('?view=marketing');assert.equal(mv.status,200);assert.equal(JSON.stringify(mv.body.data.rows.map(r=>r.id)),JSON.stringify([copy]),'the pipeline lists team ideas only');
for(const hidden of ['Private only plan','B secret idea','A idea'])assert.ok(!JSON.stringify(mv.body).includes(hidden),hidden+' stays private');as(A);
console.log('PASS votes and strategy: one vote per person, counts without voter names, saved Marketing Direction records only, pipeline shows team ideas only.');

const tup=await upload(TB,png);assert.equal(tup.status,201);
as(B);assert.equal((await fetchFile(tup.body.id)).status,200,'team members see images on team boards');assert.equal((await upload(TB,png)).status,404,'read access cannot upload');
as(C);assert.equal((await fetchFile(tup.body.id)).status,404,'selected-project accounts cannot open team images');as(A);
const teamScene=[{id:'img1',kind:'image',x:0,y:0,width:100,height:100,text:'',color:'#8a94a6',file:tup.body.id}];
ideation[B]='edit';as(B);assert.equal((await post({action:'scene.save',boardId:TB,version:0,items:teamScene})).status,200,'a teammate can keep an image already on the team board');
assert.equal((await post({action:'board.delete',id:TB,confirm:true})).status,403,'only the maker or the Owner account deletes a team board');
assert.equal((await post({action:'board.meta',id:TB,archived:true})).status,200,'any team editor can archive');await post({action:'board.meta',id:TB,archived:false});as(A);
console.log('PASS team images and deletion: shared images for team members only, maker-only delete, archive for editors.');

studioEdit.add(A);const cv=await convert.POST(new Request(base+'/api/ideas/convert',{method:'POST',headers:{origin:base},body:JSON.stringify({ideaId:copy,changes:{'Topic / Campaign':'Rainy season food walk'},requestId:'convert-request-0001'})}));
assert.equal(cv.status,200,JSON.stringify(cv.body));assert.deepEqual(strategyLinks.map(l=>l.recordId+'>'+l.targetId),['DIR-1>CNT-1','PIL-1>CNT-1'],'direction and pillars carry over to the new content');
assert.ok(!writes.some(w=>/schedule|approve|publish/i.test(JSON.stringify(w.changes||{}))),'conversion never schedules, approves or publishes');
assert.equal((await post({action:'board.delete',id:TB,confirm:true})).status,200,'the maker can delete');assert.equal(table.find(r=>r.id===copy).values[3],TB,'ideas stay stored');
console.log('PASS conversion from a team idea: content created once through the shared path, strategy carried over, nothing scheduled or published.');
