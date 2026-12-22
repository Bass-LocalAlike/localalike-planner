// Synthetic Marketing Direction data for the local preview, built through the real engine (lib/marketing-direction)
// on an in-memory SQLite stand-in. Every direction, target and figure here is invented for layout checks only.
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
let DatabaseSync;try{({DatabaseSync}=require('node:sqlite'));}catch{DatabaseSync=null;}
const root=process.cwd(),state={ready:false,error:'',body:null};
async function build(){
 const sqlite=new DatabaseSync(':memory:');let serial=Promise.resolve();
 const stmt=(query,values=[])=>({bind(...v){return stmt(query,v);},async first(){return sqlite.prepare(query).get(...values)||null;},async all(){return {results:sqlite.prepare(query).all(...values)};},async run(){const r=sqlite.prepare(query);if(/^\s*select/i.test(query)){r.all(...values);return {meta:{changes:0}};}return {meta:{changes:Number(r.run(...values).changes)}};}});
 const db={prepare:q=>stmt(q),batch(list){const job=serial.then(async()=>{sqlite.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}});serial=job.catch(()=>{});return job;}};
 const mocks={'cloudflare:workers':{env:{DB:db}},'server-only':{}},cache=new Map();
 function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);new Function('require','module','exports',ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}))(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n+'.ts')):require(n),m,m.exports);return m.exports;}
 const model=load('lib/marketing-direction/model.ts'),store=load('lib/marketing-direction/store.ts');
 const can={edit:true,approve:true,kpi:true,budget:true},who='preview.marketing@example.test',y=new Date().getFullYear(),d=(m,day)=>`${y}-${String(m).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
 const save=(kind,data,extra={})=>store.saveRecord(who,can,{kind,data,...extra});
 const step=async(r,status)=>store.saveRecord(who,can,{kind:r.kind,id:r.id,expectedRevision:r.revision,status});
 const aud=[];for(const [name,category,needs] of [['International independent travellers','Travellers','Authentic, small-group local experiences'],['Thai domestic travellers','Travellers','Weekend trips close to Bangkok'],['Corporate HR','Corporate','Team building with real impact'],['Local food customers','Retail','Trusted community-made food']])aud.push(await save('audience',{name,category,needs,evidence:category==='Travellers'?'research':'assumption'}));
 const pil=[];for(const [i,[name,target]] of [['Experience and destinations',35],['Community stories',25],['Educational content',20],['Sales and promotions',20]].entries())pil.push(await save('pillar',{name,target,color:model.PILLAR_COLORS[i],order:i,audiences:[aud[0].id,aud[1].id,...(i<2?[aud[2].id]:[])]}));
 let dir=await save('direction',{name:'Grow direct bookings through community storytelling',objective:'Grow direct bookings through meaningful local experiences and authentic community storytelling.',brand:'Local Alike',priority:'Join Tour',owner:'Preview Marketing Lead',start:d(1,1),end:d(12,31),audiences:[aud[0].id,aud[1].id],pillars:pil.map(p=>p.id),kpis:[{name:'Paid travellers',unit:'people',baseline:280,target:400,actual:265,source:'manual',evidence:'Preview sales export',better:'up'},{name:'Qualified leads',unit:'leads',target:120,actual:null,source:'not-connected',better:'up'},{name:'Website conversion',unit:'%',baseline:1.1,target:1.6,actual:1.3,source:'manual',evidence:'Preview analytics report',better:'up'}],budget:180000});
 for(const s of ['review','approved','active'])dir=await step(dir,s);
 let corp=await save('direction',{name:'Corporate & CSR pipeline',objective:'Acquire corporate customers',priority:'Corporate & CSR',start:d(3,1),end:d(9,30),kpis:[{name:'Confirmed corporate revenue',unit:'THB',target:null,actual:null,source:'not-connected',better:'up'}]});
 corp=await step(corp,'review');
 await save('direction',{name:'Local Aroi gift season',priority:'Local Aroi',brand:'Local Aroi',start:d(10,1),end:d(12,31)});
 for(const [title,type,s,e] of [['Songkran campaign','Campaign period',d(3,20),d(4,20)],['Rainy season stories','Content preparation',d(6,1),d(8,31)],['Thai Travel Fair','Event or exhibition',d(8,14),d(8,17)],['Quarterly strategy review','Strategic review',d(4,5),d(4,5)]])await save('milestone',{title,type,start:s,end:e,direction:dir.id});
 const rev=await save('review',{title:'Marketing review — January',period:`${y}-01`,answers:{achieved:'Two community reels outperformed the plan.',learned:'Story-led posts drive more enquiries than promotions.',next:'Brief three community stories for February.'},actions:[{text:'Brief three community stories',owner:'Preview Content Lead',due:d(2,10)}]});
 await store.saveRecord(who,can,{kind:'review',id:rev.id,expectedRevision:rev.revision,data:{...rev.data,completed:true,snapshot:'[{"direction":"Grow direct bookings","kpis":[{"name":"Paid travellers","actual":265,"target":400}]}]'}});
 await save('review',{title:'Marketing review — February',period:`${y}-02`});
 await save('decision',{decision:'Shift a share of promotion posts to community stories',reason:'Community stories are below their planned share.',direction:dir.id,owner:'Preview Marketing Lead',date:d(1,28),effective:'Q1'});
 // Link the studio fixture's content records to pillars and audiences, leaving some unclassified on purpose.
 let content=[];try{const studio=require('./studio.cjs').handle('/api/studio',new URLSearchParams());content=(studio&&studio.tables&&studio.tables.Planner?studio.tables.Planner.rows:[]).map(r=>r.id);}catch{}
 const projects=(()=>{try{const s=require('./studio.cjs').handle('/api/studio',new URLSearchParams());return s.tables.Project.rows.map(r=>r.id);}catch{return [];}})();
 for(const [i,id] of content.entries()){if(i%5===4)continue;await store.setLink(who,{edit:true},{recordId:pil[i%3===0?0:i%3===1?1:3].id,type:'content',targetId:id,title:''});if(i%2===0)await store.setLink(who,{edit:true},{recordId:aud[i%4===0?0:1].id,type:'content',targetId:id,title:''});}
 if(projects[0])await store.setLink(who,{edit:true},{recordId:dir.id,type:'project',targetId:projects[0],title:''});
 state.ids={dir:dir.id,pil:pil.map(p=>p.id),aud:aud.map(a=>a.id)};
 const [records,links,settings]=await Promise.all([store.listRecords(),store.listLinks(),store.readSettings()]);
 return {can:{view:true,edit:true,approve:true,kpi:true,budget:true,owner:true},settings,links,records:records.filter(r=>r.kind!=='settings'),meta:{counting:model.COUNTING_METHOD,priorities:model.STARTER_PRIORITIES,audiences:model.STARTER_AUDIENCES,pillars:model.STARTER_PILLARS,questions:model.REVIEW_QUESTIONS,milestoneTypes:model.MILESTONE_TYPES,audienceCategories:model.AUDIENCE_CATEGORIES,brands:model.BRANDS,colors:model.PILLAR_COLORS}};
}
if(DatabaseSync)build().then(b=>{state.body=b;state.ready=true;}).catch(e=>{state.error=String(e&&e.stack||e);console.error('[preview] marketing direction fixture failed:',state.error);});else state.error='node:sqlite is unavailable';
/** Record ids for other fixtures (team idea plans), once the data is built. */
exports.ids=()=>state.ids||null;
exports.handle=(pathname)=>{
 if(pathname!=='/api/marketing-direction')return undefined;
 if(!state.ready)return {__status:503,body:{error:state.error?'Preview data failed: '+state.error.split('\n')[0]:'Preview data is loading. Try again.'}};
 return state.body;
};
