// Conditional auto-publishing: rules and the server flow against an in-memory D1, with Meta, storage and the
// approval store mocked. Nothing here reaches a network or publishes anything.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const {DatabaseSync}=require('node:sqlite'),sql=new DatabaseSync(':memory:');
sql.exec('CREATE TABLE studio_destinations(content_id TEXT PRIMARY KEY,revision INTEGER NOT NULL,versions TEXT NOT NULL)');
sql.exec('CREATE TABLE meta_settings(key TEXT PRIMARY KEY,encrypted_value TEXT,updated_by TEXT,updated_at TEXT)');
function statement(query){let values=[];return {bind(...v){values=v;return this},async first(){return sql.prepare(query).get(...values)||null},async all(){return {success:true,results:sql.prepare(query).all(...values),meta:{changes:0}}},async run(){const r=sql.prepare(query).run(...values);return {success:true,results:[],meta:{changes:Number(r.changes)}}},runSync(){const r=sql.prepare(query).run(...values);return {success:true,results:[],meta:{changes:Number(r.changes)}}}};}
const db={prepare:statement,async batch(list){sql.exec('BEGIN');try{const r=list.map(s=>s.runSync());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e}}};

// ---- Fixtures --------------------------------------------------------------------------------
const HOUR=3600000,now=Date.now(),day=Date.parse(new Date(now+25200000+3*86400000).toISOString().slice(0,10)+'T18:00:00+07:00');
const version=(id,w=1080,h=1080,extra={})=>({id,original:'studio-assets/P1/'+id+'.png',preview:'p-'+id,thumbnail:'t-'+id,name:id+'.png',width:w,height:h,size:1000,by:'maker@example.test',at:new Date().toISOString(),digest:'d-'+id,...extra});
const creative={revision:3,state:{assets:[{id:'a1',versions:[version('v1')]},{id:'a2',versions:[version('v2')]}],comments:[],approvals:[]}};
const tasks=[
 {id:'T1',title:'Write caption',owner:'Writer',ownerEmail:'writer@example.test',done:false,cancelled:false},
 {id:'T2',title:'Design artwork',owner:'Designer',ownerEmail:'designer@example.test',done:false,cancelled:false},
 {id:'T3',title:'Translate',owner:'Translator',ownerEmail:'translator@example.test',done:false,cancelled:false},
 {id:'AP',title:'Final creative & auto-publish',owner:'Bass',ownerEmail:'approver@example.test',done:false,cancelled:false,approval:true},
];
const steps=[{task:'AP',purpose:'final_publish',state:'active',approver:'approver@example.test',approverName:'Approver',requester:'maker@example.test',destinations:[],round:1,revision:1,recordType:'Content',recordId:'P1'}];
const headers=['Content Title','Prior/Status','Call to Action'];
const planner={sheet:'Planner',schema:{headers,fields:headers.map((name,i)=>({name,column:i+1}))},rows:[{id:'P1',row:2,values:['Songkran food walk','In progress','Book now']}]};
const dataset={completedStatuses:['Done'],tables:{Planner:planner,Tracker:{sheet:'Tracker',schema:{headers:[],fields:[]},rows:[]},Project:{sheet:'Project',schema:{headers:[],fields:[]},rows:[]}}};
const page={id:'572501476612707',name:'Local Alike',access_token:'fixture',instagram_business_account:{id:'9000000000001',username:'localalike'}};
let accessError='';const accessCalls=[],events=[];

class CreativeError extends Error{constructor(message,status=400){super(message);this.status=status;}}
const env={DB:db};
const root=p=>path.resolve(p);
const mocks={
 'server-only':{},'cloudflare:workers':{env},
 [root('lib/studio/server.ts')]:{callStudio:async()=>dataset},
 [root('lib/studio/creative-access.ts')]:{CreativeError},
 [root('lib/studio/creative-store.ts')]:{loadCreative:async()=>JSON.parse(JSON.stringify(creative))},
 [root('lib/studio/workflow.ts')]:{preparationTasks:()=>tasks.map(t=>({...t}))},
 [root('lib/studio/publishing/meta.ts')]:{publishingPage:async()=>page},
 [root('lib/studio/publishing/media.ts')]:{publishingMediaUrl:async()=>'https://example.test/m',verifyPublishingVideo:async()=>{}},
 [root('lib/studio/publishing/service.ts')]:{schedulingAvailable:()=>true,publishingAccess:async(c,w,who)=>{accessCalls.push(who);if(accessError)throw new CreativeError(accessError,403);}},
 [root('lib/approvals/store.ts')]:{recordApprovals:async()=>steps,getApproval:async task=>steps.find(s=>s.task===task)||null,
  updateApproval:async(task,expect,patch)=>{const s=steps.find(x=>x.task===task);if(!s||s.revision!==expect.revision||(expect.state&&s.state!==expect.state))return false;Object.assign(s,patch,{revision:s.revision+1});return true;},
  addEvent:async e=>{events.push(e);}},
 [root('lib/approvals/engine.ts')]:{setTaskStatus:async(data,task,status)=>{const t=tasks.find(x=>x.id===task);if(t)t.done=status==='done';}},
};
const cache=new Map();
function load(file){
 file=path.resolve(file);if(file in mocks)return mocks[file];if(cache.has(file))return cache.get(file).exports;
 const mod={exports:{}};cache.set(file,mod);
 const js=ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true});
 new Function('require','module','exports',js)(name=>{
  if(name in mocks)return mocks[name];
  const target=name.startsWith('@/')?path.resolve(name.slice(2)):name.startsWith('.')?path.resolve(path.dirname(file),name):null;
  if(!target)return require(name);
  if(target.endsWith('.mjs'))return require(target);
  return load(target+'.ts');
 },mod,mod.exports);
 return mod.exports;
}

const fb=(extra={})=>({id:'fb',channel:'Facebook',account:'Local Alike',pageId:page.id,language:'Thai',format:'Carousel',caption:'เดินชิมอาหารสงกรานต์กับชุมชน จองเลย',copy:'',assets:['a1','a2'],mediaUrl:'',liveUrl:'',plannedAt:day,autoPublish:true,rightsConfirmed:true,...extra});
const ig=(extra={})=>({...fb(),id:'ig',channel:'Instagram',account:'@localalike',language:'English',caption:'Songkran food walk with the community. Book now.',...extra});
const setDest=list=>{const row=sql.prepare('SELECT revision FROM studio_destinations WHERE content_id=?').get('P1');if(row)sql.prepare('UPDATE studio_destinations SET revision=revision+1,versions=? WHERE content_id=?').run(JSON.stringify(list),'P1');else sql.prepare('INSERT INTO studio_destinations VALUES(?,?,?)').run('P1',1,JSON.stringify(list));};
const getDest=()=>JSON.parse(sql.prepare('SELECT versions FROM studio_destinations WHERE content_id=?').get('P1').versions);
const patchDest=(id,patch)=>setDest(getDest().map(d=>d.id===id?{...d,...patch}:d));
const jobs=(status)=>sql.prepare("SELECT id,platform,status,payload_json FROM studio_publishing WHERE content_id='P1'"+(status?" AND status='"+status+"'":'')).all();

(async()=>{
 const plan=load('lib/studio/publishing/plan.ts');
 const ctx=(extra={})=>({contentId:'P1',now,connected:true,hasLiveLink:false,otherActiveJob:false,otherPosts:[],...extra});
 const base={creative:creative.state,cta:'Book now',tasks:tasks.map(t=>({...t,done:true}))};

 // 1. A schedule can be saved early: it shows as In production and never queues while tasks are open.
 let e=plan.evaluatePlan({...base,tasks,destination:fb(),ctx:ctx()});
 assert.equal(e.status,'in_production');assert.equal(e.action.kind,'none');assert.equal(e.progress.total,4);
 assert.deepEqual(e.blockers.filter(b=>b.kind==='task').map(b=>b.owner),['Writer','Designer','Translator']);
 // 2. Everything done except approval: Awaiting approval, the approver is named.
 e=plan.evaluatePlan({...base,destination:fb(),approver:{name:'Approver',task:'AP'},ctx:ctx()});
 assert.equal(e.status,'awaiting_approval');assert.ok(e.blockers.some(b=>b.kind==='approval'&&b.owner==='Approver'&&b.taskId==='AP'));
 // 3. A valid approval of the exact package plus finished tasks queues it.
 const snap=plan.packageSnapshot(fb(),creative.state,'Book now');
 const approval={id:'pa1',contentId:'P1',destinationId:'fb',approvalTask:'AP',fingerprint:plan.fingerprint(snap),snapshot:JSON.stringify(snap),approvedBy:'approver@example.test',approvedAt:new Date().toISOString(),state:'valid'};
 e=plan.evaluatePlan({...base,destination:fb(),approval,ctx:ctx()});
 if(!e.eligible)console.log(JSON.stringify(e.blockers),JSON.stringify(e.checks.filter(c=>!c.ok)));assert.equal(e.eligible,true);assert.equal(e.action.kind,'queue');
 // 4. Material changes invalidate, with what changed; notes and plan administration do not.
 for(const [change,label] of [[{caption:'แก้ไขข้อความ'},'Caption'],[{assets:['a2','a1']},'Artwork, video or media order'],[{plannedAt:day+HOUR},'Publishing date or time'],[{ctaUrl:'https://example.test/book'},'CTA or booking link'],[{promoEndsAt:'2030-01-01'},'Promotional information'],[{pageId:'1'},'Destination account']]){
  e=plan.evaluatePlan({...base,destination:fb(change),approval,ctx:ctx()});
  assert.ok(e.invalidate?.changes.includes(label),label);assert.notEqual(e.action.kind,'queue');
 }
 e=plan.evaluatePlan({...base,destination:fb({optionalTasks:['T3'],resolvedTasks:['T9'],copy:'note',brief:'brief'}),approval,ctx:ctx()});
 assert.equal(e.invalidate,undefined);assert.equal(e.action.kind,'queue');
 const newArtwork={...creative.state,assets:[{id:'a1',versions:[version('v1'),version('v1b')]},creative.state.assets[1]]};
 assert.ok(plan.evaluatePlan({...base,creative:newArtwork,destination:fb(),approval,ctx:ctx()}).invalidate.changes.includes('Artwork, video or media order'));
 // 5. Cancelled tasks: optional never blocks; required blocks until explicitly resolved.
 const cancelled=base.tasks.map(t=>t.id==='T3'?{...t,done:false,cancelled:true}:t);
 assert.ok(plan.evaluatePlan({...base,tasks:cancelled,destination:fb(),approval,ctx:ctx()}).blockers.some(b=>b.kind==='cancelled_task'&&b.taskId==='T3'));
 assert.equal(plan.evaluatePlan({...base,tasks:cancelled,destination:fb({optionalTasks:['T3']}),approval,ctx:ctx()}).action.kind,'queue');
 assert.equal(plan.evaluatePlan({...base,tasks:cancelled,destination:fb({resolvedTasks:['T3']}),approval,ctx:ctx()}).action.kind,'queue');
 // 6. Facebook in Thai, Instagram in English; each platform is judged on its own.
 assert.equal(plan.languageOk('facebook','เดินชิมอาหาร Bangkok'),true);assert.equal(plan.languageOk('facebook','Food walk in Bangkok'),false);
 assert.equal(plan.languageOk('instagram','Food walk at ตลาดน้อย'),true);assert.equal(plan.languageOk('instagram','เดินชิมอาหารสงกรานต์'),false);
 assert.ok(plan.evaluatePlan({...base,destination:ig({caption:'เดินชิมอาหารสงกรานต์'}),ctx:ctx()}).blockers.some(b=>b.check==='language'));
 // 7. Two content items a day; cross-platform posts of one item count once; Bass can allow a third; no overlaps.
 const others=[{contentId:'P2',destinationId:'fb',at:day-3*HOUR},{contentId:'P2',destinationId:'ig',at:day-3*HOUR},{contentId:'P3',destinationId:'fb',at:day-2*HOUR}];
 assert.ok(plan.evaluatePlan({...base,destination:fb(),approval,ctx:ctx({otherPosts:others.slice(0,2)})}).eligible,'one other item (two platforms) is fine');
 e=plan.evaluatePlan({...base,destination:fb(),approval,ctx:ctx({otherPosts:others})});
 assert.ok(e.blockers.some(b=>b.check==='daily'));assert.equal(e.action.kind,'none');
 assert.ok(plan.evaluatePlan({...base,destination:fb({dayLimitOverride:{by:'approver@example.test',at:'x'}}),approval,ctx:ctx({otherPosts:others})}).checks.find(c=>c.id==='daily').ok);
 assert.ok(plan.evaluatePlan({...base,destination:fb(),approval,ctx:ctx({otherPosts:[{contentId:'P4',destinationId:'fb',at:day+10*60000}]})}).blockers.some(b=>b.check==='overlap'));
 // 8. Media, rights, promo and duplicates.
 assert.ok(plan.evaluatePlan({...base,destination:ig({assets:['a1'],format:'Carousel'}),ctx:ctx()}).blockers.some(b=>b.check==='media'));
 const tall={...creative.state,assets:[{id:'a1',versions:[version('v1',1080,1920)]},{id:'a2',versions:[version('v2',1080,1920)]}]};
 assert.ok(plan.evaluatePlan({...base,creative:tall,destination:ig(),ctx:ctx()}).blockers.some(b=>b.check==='media'),'IG ratio');
 assert.ok(plan.evaluatePlan({...base,destination:fb({rightsConfirmed:false}),ctx:ctx()}).blockers.some(b=>b.check==='rights'));
 assert.ok(plan.evaluatePlan({...base,destination:fb({promoEndsAt:'2020-01-01'}),ctx:ctx()}).blockers.some(b=>b.check==='promo'),'expired promotion never publishes');
 assert.ok(plan.evaluatePlan({...base,destination:fb(),approval,ctx:ctx({otherActiveJob:true})}).blockers.some(b=>b.check==='duplicate'));
 // 9. Time passed while not ready: Missed (from the scheduler); manual mode never queues.
 e=plan.evaluatePlan({...base,tasks,destination:fb({plannedAt:now-HOUR}),ctx:ctx()});
 assert.equal(e.status,'missed');assert.equal(e.action.kind,'mark_missed');
 assert.equal(plan.evaluatePlan({...base,destination:fb({autoPublish:false}),approval,ctx:ctx()}).action.kind,'none');
 // 10. At risk inside 24 hours; notices at 24h and 4h.
 assert.equal(plan.evaluatePlan({...base,tasks,destination:fb({plannedAt:now+5*HOUR}),ctx:ctx()}).status,'at_risk');
 assert.equal(plan.deadlineStage(now+20*HOUR,now),'24h');assert.equal(plan.deadlineStage(now+3*HOUR,now),'4h');assert.equal(plan.deadlineStage(now+30*HOUR,now),null);
 // 11. A queued job is withdrawn when the approval, time or mode no longer matches.
 const queued={id:'j1',status:'ready',scheduledAt:day,destinationId:'fb',planApproval:'pa1'};
 assert.equal(plan.evaluatePlan({...base,destination:fb(),approval,job:queued,ctx:ctx()}).status,'scheduled');
 assert.equal(plan.evaluatePlan({...base,destination:fb({caption:'แก้ไข'}),approval,job:queued,ctx:ctx()}).action.kind,'cancel_job');
 assert.equal(plan.evaluatePlan({...base,destination:fb({autoPublish:false}),approval,job:queued,ctx:ctx()}).action.kind,'cancel_job');
 assert.equal(plan.evaluatePlan({...base,destination:fb({planCancelled:true}),approval,job:queued,ctx:ctx()}).action.kind,'cancel_job');

 // ---- Server flow on the in-memory database ------------------------------------------------
 const service=load('lib/studio/publishing/plan-service.ts');
 setDest([fb(),ig()]);
 // 12. Saved early with open tasks: state rows written, nothing queued, owners recorded for notices.
 let run=await service.evaluateContentPlans('P1','maker@example.test');
 assert.deepEqual(run.results.map(r=>r.evaluation.status),['in_production','in_production']);
 assert.equal(jobs().length,0);
 const notices=await service.planNotices('writer@example.test',day-20*HOUR);
 assert.equal(notices.length,2);assert.match(notices[0].detail,/Write caption \(Writer\)/);
 assert.equal((await service.planNotices('someone@example.test',day-20*HOUR)).length,0);
 // 13. Approve & schedule while tasks are open: approval is kept, nothing is queued yet.
 patchDest('fb',{rightsConfirmed:false});
 await assert.rejects(()=>service.prepareFinalPublish(steps[0],{email:'approver@example.test',name:'Approver'},{}),/Confirm the media rights/);
 const commit=await service.prepareFinalPublish(steps[0],{email:'approver@example.test',name:'Approver'},{rightsConfirmed:true});
 const recorded=await commit();steps[0].state='approved';// as the approvals route does after the commit
 assert.equal(recorded.length,2);assert.equal(getDest().find(d=>d.id==='fb').rightsConfirmed,true);
 run=await service.evaluateContentPlans('P1','system');
 assert.equal(jobs().length,0,'approval does not bypass open tasks');
 assert.ok(run.results.every(r=>r.evaluation.approvalValid&&r.evaluation.status==='in_production'));
 // 14. The last task completes: both platforms queue at the planned time, as the approver, exactly once.
 for(const t of tasks)if(!t.approval)t.done=true;
 await service.evaluateContentPlans('P1','writer@example.test');
 await service.evaluateContentPlans('P1','writer@example.test');
 let queuedJobs=jobs('ready');
 assert.equal(queuedJobs.length,2,'one job per platform, no duplicates on re-evaluation');
 const payload=JSON.parse(queuedJobs.find(j=>j.platform==='facebook').payload_json);
 assert.equal(payload.scheduledAt,day);assert.equal(payload.destinationId,'fb');assert.ok(payload.planApproval);assert.equal(payload.approvedBy,'approver@example.test');
 assert.ok(accessCalls.every(who=>who==='approver@example.test'),'publishing authority is the approver\'s');
 const job=require('node:util').types?{...queuedJobs[0]}:null;
 // 15. Publish-time re-check: a reopened task or a changed caption holds the job; FB and IG stay independent.
 const database=load('lib/studio/publishing/database.ts');
 const fbJob=(await database.listPublishingJobs('P1')).find(j=>j.payload.platform==='facebook');
 await service.assertPlanJob(fbJob);
 tasks[0].done=false;
 await assert.rejects(()=>service.assertPlanJob(fbJob),/Held: waiting for Write caption/);
 tasks[0].done=true;
 patchDest('ig',{caption:'Changed English caption for the walk.'});
 run=await service.evaluateContentPlans('P1','maker@example.test');
 assert.equal(sql.prepare("SELECT status FROM studio_publishing WHERE platform='instagram' AND content_id='P1' ORDER BY rowid DESC").get().status,'cancelled','changed caption unqueues Instagram');
 assert.equal(jobs('ready').length,1,'Facebook stays scheduled');
 assert.equal(sql.prepare("SELECT state FROM studio_publish_approvals WHERE destination_id='ig' ORDER BY approved_at DESC").get().state,'invalidated');
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM studio_publish_approvals").get().n,2,'previous approvals are kept for history');
 assert.equal(steps[0].state,'planned');assert.equal(steps[0].round,2);assert.ok(events.some(e=>e.kind==='invalidated'&&/Caption/.test(e.summary)));
 assert.equal(run.results.find(r=>r.destination.id==='ig').evaluation.status,'awaiting_approval');
 // 16. The scheduler marks a passed, unready time as Missed exactly once; manual edits never set it.
 patchDest('ig',{plannedAt:now-30*60000});
 await service.evaluateContentPlans('P1','system');
 assert.equal(getDest().find(d=>d.id==='ig').missedAt,undefined,'only the scheduler marks missed');
 await service.evaluateContentPlans('P1','system',{sweep:true});
 assert.ok(getDest().find(d=>d.id==='ig').missedAt);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM studio_plan_events WHERE kind='missed'").get().n,1);
 await service.evaluateContentPlans('P1','system',{sweep:true});
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM studio_plan_events WHERE kind='missed'").get().n,1);
 // 17. Deadline notices are recorded once per stage and time.
 patchDest('ig',{plannedAt:now+3*HOUR,missedAt:undefined});
 await service.evaluateContentPlans('P1','system',{sweep:true});await service.evaluateContentPlans('P1','system',{sweep:true});
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM studio_plan_events WHERE kind='deadline_4h'").get().n,1);
 // 18. A lost publishing permission blocks scheduling visibly instead of queueing.
 steps[0].state='active';
 patchDest('ig',{plannedAt:day+2*HOUR});
 const again=await service.prepareFinalPublish(steps[0],{email:'approver@example.test',name:'Approver'},{});await again();
 accessError='Publishing requires approval permission.';
 run=await service.evaluateContentPlans('P1','system');
 assert.ok(run.results.find(r=>r.destination.id==='ig').evaluation.blockers.some(b=>/Publishing requires/.test(b.label)));
 assert.equal(jobs('ready').length,1);
 accessError='';
 await service.evaluateContentPlans('P1','system');
 assert.equal(jobs('ready').length,2);
 // 18b. An existing manual post with a past time gets no schedule state and no notices.
 setDest([...getDest(),{...fb(),id:'manual',pageId:'',autoPublish:undefined,plannedAt:now-2*HOUR}]);
 await service.evaluateContentPlans('P1','system',{sweep:true});
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM studio_plan_state WHERE destination_id='manual'").get().n,0);
 assert.equal(getDest().find(d=>d.id==='manual').missedAt,undefined);
 setDest(getDest().filter(d=>d.id!=='manual'));
 // 19. Cancelling the publication withdraws the queued job; the plan and history stay.
 patchDest('fb',{planCancelled:true});
 await service.evaluateContentPlans('P1','maker@example.test');
 assert.equal(jobs('ready').length,1);
 assert.ok(sql.prepare("SELECT COUNT(*) n FROM studio_plan_events WHERE kind='unscheduled'").get().n>=2);

 // 20. Server guards present where they cannot be unit-loaded: AI agents never decide; a route never publishes.
 const route=fs.readFileSync('app/api/approvals/route.ts','utf8');
 const decide=route.indexOf("if (body.action === 'decide') {");
 assert.ok(decide>0&&route.indexOf('isAgentRequest(request)',decide)>decide&&route.indexOf('isAgentRequest(request)',decide)<route.indexOf('if (!isApprover)',decide),'AI agents are refused before any decision');
 assert.match(route,/action === 'upgrade_publish'[\s\S]{0,900}a.purpose !== 'final_creative'/);
 assert.doesNotMatch(fs.readFileSync('app/api/studio/publish-plans/route.ts','utf8'),/advancePublishingJob|graph\(/);
 console.log('Publishing schedule rules and flow passed.');
})().catch(error=>{console.error(error);process.exit(1);});
