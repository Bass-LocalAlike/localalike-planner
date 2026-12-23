// Synthetic Studio calendar data: GET /api/studio (all query modes), /api/studio/destinations, the read-only
// publishing, asset and task-deadline answers the content editor asks for, and /api/planner.
// Nothing here is real. The date window, project scope, task-link and overview maths reuse the app's own pure
// helpers (bundled once to the temp folder) so the payload matches what app/api/studio/route.ts would answer.
const path=require('path'),os=require('os');
const {ME,PEOPLE,day,pick}=require('./people.cjs');

let lib=null;
try{
 const out=path.join(os.tmpdir(),'localalike-preview-studio-lib.cjs');
 require('esbuild').buildSync({stdin:{contents:"export {dateWindow} from './lib/studio/date-window';export {scopeProject,projectKind} from './lib/studio/project-scope';export {workspaceOverview} from './lib/studio/workspace-overview';export {taskLinkContext} from './lib/studio/task-links';export {entries,projectCategory,value} from './lib/studio/model';export {contentPlan} from './lib/studio/content-plan';export {attachAgents} from './lib/workforce/task-agent';",resolveDir:process.cwd(),loader:'ts'},bundle:true,platform:'node',format:'cjs',outfile:out,alias:{'@':process.cwd()},logLevel:'silent'});
 delete require.cache[out];lib=require(out);
}catch(error){console.error('[preview] studio helpers unavailable, serving unfiltered data:',error.message);}

const names=PEOPLE.map(p=>p.name);
const table=(sheet,columns,records)=>{
 const headers=columns.map(c=>c[0]);
 const fields=columns.map(([name,extra],i)=>({name,column:i+1,editable:!(extra&&extra.id),...extra}));
 return {sheet,schema:{headers,fields},rows:records.map((record,i)=>({row:i+2,id:record[headers[0]],values:headers.map(h=>record[h]===undefined?'':String(record[h]))}))};
};
const date={type:'date'},opts=(...options)=>({options});

function build(){
 const P=PEOPLE,who=i=>pick(P,i).name;
 const Planner=table('Planner',[
  ['ID',{id:true}],['Publish Date',date],['Mark'],['Prior/Status',opts('Planning','In Progress','Ready to Post','Urgent','Posted','Cancelled')],['Project'],['Preference ID'],
  ['Platform',{multiple:true,options:['Local Alike: Facebook','Local Alike: Instagram','Local Alike: TikTok','Local Alike: LINE OA','Website Blog']}],
  ['Content Type',opts('Photo Album','Reel','Carousel','Article','Story','Video')],['Topic / Campaign'],['Words on Images/Videos'],['Brief or Raw Assets Link'],['Caption'],
  ['Call to Action',opts('Book now','Learn more','Send message','None')],['Final URL'],['No Ads',opts('No Ads','Boost')],['FB Post'],['IG Post'],['Assigned by',opts(...names)],['Creator IDs'],['UGC Deliverable ID'],['Note'],
 ],[
  {ID:'PV-C001','Publish Date':day(0),'Prior/Status':'Ready to Post',Project:'Preview · Chiang Rai Homestay Launch','Preference ID':'PV-P001',Platform:'Local Alike: Facebook, Local Alike: Instagram','Content Type':'Carousel','Topic / Campaign':'Preview · 5 เหตุผลที่ต้องไปนอนโฮมสเตย์เชียงราย','Words on Images/Videos':'นอนบ้านชุมชน ตื่นมาเจอทะเลหมอก',Caption:'(ตัวอย่าง) เที่ยวช้า ๆ กับชุมชนบนดอย — synthetic preview caption.','Call to Action':'Book now','Final URL':'https://example.test/preview/chiang-rai','No Ads':'Boost','Assigned by':who(1),'Creator IDs':'PV-CR01',Note:'Synthetic preview record'},
  {ID:'PV-C002','Publish Date':day(0),'Prior/Status':'Posted',Project:'Preview · Chiang Rai Homestay Launch','Preference ID':'PV-P001',Platform:'Local Alike: Facebook','Content Type':'Photo Album','Topic / Campaign':'Preview · Community coffee morning album',Caption:'Preview caption — a morning with the coffee growers.','Call to Action':'Learn more','No Ads':'No Ads','FB Post':'https://www.facebook.com/example.test/posts/1000000000000001'},
  {ID:'PV-C003','Publish Date':day(-1),'Prior/Status':'Posted',Project:'Preview · Green Season Campaign','Preference ID':'PV-P002',Platform:'Local Alike: Instagram','Content Type':'Reel','Topic / Campaign':'Preview · หน้าฝนเที่ยวไหนดี (Reel)',Caption:'(ตัวอย่าง) หน้าฝนก็เที่ยวได้ เขียวทั้งดอย','No Ads':'No Ads','IG Post':'https://www.instagram.com/reel/PREVIEW0001/'},
  {ID:'PV-C004','Publish Date':day(-2),'Prior/Status':'In Progress',Project:'Preview · Green Season Campaign','Preference ID':'PV-P002',Platform:'Local Alike: Facebook, Local Alike: TikTok','Content Type':'Video','Topic / Campaign':'Preview · Weaving village behind the scenes','Words on Images/Videos':'ผ้าทอมือ 1 ผืน ใช้เวลา 14 วัน',Caption:'','Call to Action':'Send message','No Ads':'Boost','Assigned by':who(6),Note:'Waiting for final cut'},
  {ID:'PV-C005','Publish Date':day(-4),'Prior/Status':'Planning',Project:'',Platform:'Website Blog','Content Type':'Article','Topic / Campaign':'Preview · คู่มือเที่ยวชุมชนอย่างรับผิดชอบ (บทความ)',Caption:'','No Ads':'No Ads'},
  {ID:'PV-C006','Publish Date':day(1),'Prior/Status':'In Progress',Project:'Preview · Chiang Rai Homestay Launch','Preference ID':'PV-P001',Platform:'Local Alike: Instagram, Local Alike: Facebook','Content Type':'Reel','Topic / Campaign':'Preview · One day with a hill-tribe host',Caption:'Preview caption — follow Auntie Sample for a day.','Call to Action':'Book now','No Ads':'Boost','Assigned by':who(1)},
  {ID:'PV-C007','Publish Date':day(3),'Prior/Status':'Urgent',Project:'Preview · Community Fair Bangkok','Preference ID':'PV-P005',Platform:'Local Alike: Facebook, Local Alike: LINE OA','Content Type':'Photo Album','Topic / Campaign':'Preview · ประกาศบูธงานแฟร์ชุมชน — a deliberately long headline to check that titles truncate cleanly on narrow screens',Caption:'(ตัวอย่าง) เจอกันที่บูธ Preview A12','Call to Action':'Learn more','No Ads':'No Ads','Assigned by':who(4)},
  {ID:'PV-C008','Publish Date':day(6),'Prior/Status':'Planning',Project:'Preview · Green Season Campaign','Preference ID':'PV-P002',Platform:'Local Alike: TikTok','Content Type':'Video','Topic / Campaign':'Preview · Street food walk, Nan old town',Caption:'','No Ads':'No Ads'},
  {ID:'PV-C009','Publish Date':day(-5),'Prior/Status':'Posted',Project:'Preview · Andaman Join Tour (Jan)','Preference ID':'PV-P006',Platform:'Local Alike: Facebook','Content Type':'Carousel','Topic / Campaign':'Preview · Join tour seats now open',Caption:'Preview caption — limited seats, synthetic numbers.','Call to Action':'Book now','No Ads':'Boost','FB Post':'https://www.facebook.com/example.test/posts/1000000000000009'},
  {ID:'PV-C010','Publish Date':day(10),'Prior/Status':'Planning',Project:'Preview · Chiang Rai Homestay Launch','Preference ID':'PV-P001',Platform:'Local Alike: Instagram','Content Type':'Story','Topic / Campaign':'Preview · Guest review highlights',Caption:'','No Ads':'No Ads','UGC Deliverable ID':''},
  {ID:'PV-C011','Publish Date':'','Prior/Status':'Planning',Project:'',Platform:'Local Alike: Facebook','Content Type':'Photo Album','Topic / Campaign':'Preview · ไอเดียคอนเทนต์ยังไม่ลงวัน (unscheduled)',Caption:'','No Ads':'No Ads'},
 ]);
 const task=(id,ref,type,seq,stage,text,owner,start,deadline,status,remarks='')=>({'Task ID':id,'Content Reference / Planner Row':ref,'Related Record Type':type,Sequence:seq,'Workflow Stage':stage,'Task Description':text,'Assigned To':pick(P,owner).name,'Assigned Email':pick(P,owner).email,'Assigned by':pick(P,owner===0?1:0).name,'Start Date':start,Deadline:deadline,Status:status,Remarks:remarks});
 const Tracker=table('Tracker',[
  ['Task ID',{id:true}],['Content Reference / Planner Row'],['Related Record Type',opts('Content','Project','Exhibition')],['Sequence'],['Workflow Stage',opts('Brief','Copywriting','Design','Video Editing','Review','Approval','Publishing')],['Task Description'],
  ['Assigned To',opts(...names)],['Assigned Email'],['Assigned by',opts(...names)],['Start Date',date],['Deadline',date],['Status',opts('Not Started','In Progress','Submitted for Review','Completed','Cancelled')],['Remarks'],
 ],[
  task('PV-T001','PV-C001','Content',1,'Copywriting','Preview · เขียนแคปชัน 5 เหตุผล',0,day(-5),day(-3),'Completed'),
  task('PV-T002','PV-C001','Content',2,'Design','Preview · Carousel artwork (5 frames)',3,day(-3),day(-1),'Completed'),
  task('PV-T003','PV-C004','Content',1,'Brief','Preview · Shot list for weaving village',0,day(-9),day(-7),'Completed'),
  task('PV-T004','PV-C004','Content',2,'Video Editing','Preview · ตัดต่อวิดีโอเบื้องหลังผ้าทอ',0,day(-6),day(-3),'In Progress','Raw footage arrived late'),
  task('PV-T005','PV-C004','Content',3,'Review','Preview · Review final cut and subtitles',2,day(-2),day(0),'Not Started'),
  task('PV-T006','PV-C006','Content',1,'Brief','Preview · Host interview questions',2,day(-4),day(-2),'Completed'),
  task('PV-T007','PV-C006','Content',2,'Video Editing','Preview · Edit reel “One day with a host”',0,day(-1),day(0),'In Progress'),
  task('PV-T008','PV-C007','Content',1,'Design','Preview · ออกแบบโปสเตอร์บูธงานแฟร์',0,day(0),day(2),'Not Started'),
  task('PV-T009','PV-C008','Content',1,'Brief','Preview · Scout street food route',8,day(1),day(4),'Submitted for Review'),
  task('PV-T010','PV-P001','Project',1,'Approval','Preview · Approve launch budget',1,day(-3),day(1),'In Progress'),
  task('PV-T011','PV-P005','Project',1,'Design','Preview · Booth backdrop print file',3,day(-8),day(-2),'In Progress'),
  task('PV-T013','PV-C001','Content',3,'Approval','Preview · Approve final creative',0,day(0),day(0),'Not Started'),
  task('PV-T014','PV-C001','Content',4,'Publishing','Preview · Final preparation',8,day(0),day(1),'Not Started'),
  task('PV-T016','PV-C004','Content',4,'Approval','Preview · Approve final cut',2,day(0),day(1),'Not Started'),
  task('PV-T017','PV-C004','Content',5,'Approval','Preview · Publishing approval',0,day(1),day(1),'Not Started'),
  // An AI task in the same timeline: Milo (Social Media) drafts captions; a person stays accountable.
  task('PV-T018','PV-C006','Content',3,'Copywriting','Preview · Draft three caption options',0,day(0),day(1),'In Progress','[AI-WORKFORCE:v1]\n'+JSON.stringify({version:1,profile:'social',state:'working',events:[{at:new Date().toISOString(),actor:'preview',action:'assigned',text:'Synthetic preview assignment'}]})),
  task('PV-T012','','',0,'Review','Preview · งานเดี่ยว ตรวจปฏิทินคอนเทนต์เดือนหน้า',0,day(2),day(5),'Not Started'),
 ]);
 const Project=table('Project',[
  ['Project ID',{id:true}],['Project Name'],['Project Type',opts('Project','Campaign','Exhibition','Trade Fair','Community Fair','Pop-Up Booth','Join Tour','Long-Term Partnership')],['Owner',opts(...names)],['Start Date',date],['End Date',date],['Booking Deadline',date],['Departure Date',date],
  ['Minimum Pax'],['Maximum Pax'],['Confirmed Pax'],['Status',opts('Planning','Active','At Risk','On Hold','Completed','Cancelled')],['Supporting Team',opts('Marketing','Sales','Operations')],['Assigned by',opts(...names)],['Remarks'],
 ],[
  {'Project ID':'PV-P001','Project Name':'Preview · Chiang Rai Homestay Launch','Project Type':'Project',Owner:ME.name,'Start Date':day(-20),'End Date':day(25),Status:'Active','Supporting Team':'Marketing',Remarks:'Synthetic preview project'},
  {'Project ID':'PV-P002','Project Name':'Preview · Green Season Campaign','Project Type':'Campaign',Owner:who(2),'Start Date':day(-6),'End Date':day(12),Status:'At Risk','Supporting Team':'Marketing'},
  {'Project ID':'PV-P003','Project Name':'Preview · รีแบรนด์เว็บไซต์ชุมชน','Project Type':'Project',Owner:who(6),'Start Date':day(-60),'End Date':day(-10),Status:'Completed','Supporting Team':'Operations'},
  {'Project ID':'PV-P004','Project Name':'Preview · CSR Partner Onboarding','Project Type':'Project',Owner:who(1),'Start Date':day(8),'End Date':day(40),Status:'Planning','Supporting Team':'Sales'},
  {'Project ID':'PV-P005','Project Name':'Preview · Community Fair Bangkok','Project Type':'Community Fair',Owner:who(4),'Start Date':day(3),'End Date':day(5),Status:'Active','Supporting Team':'Operations','Assigned by':who(1)},
  {'Project ID':'PV-P007','Project Name':'Preview · Responsible Travel Trade Fair','Project Type':'Trade Fair',Owner:who(5),'Start Date':day(18),'End Date':day(21),Status:'Planning','Supporting Team':'Sales'},
  {'Project ID':'PV-P008','Project Name':'Preview · ป๊อปอัปบูธตลาดนัดสีเขียว','Project Type':'Pop-Up Booth',Owner:who(9),'Start Date':day(-12),'End Date':day(-11),Status:'Completed','Supporting Team':'Marketing'},
  {'Project ID':'PV-P006','Project Name':'Preview · Andaman Join Tour (Jan)','Project Type':'Join Tour',Owner:who(4),'Start Date':'','End Date':'','Booking Deadline':day(9),'Departure Date':day(23),'Minimum Pax':8,'Maximum Pax':16,'Confirmed Pax':11,Status:'Active','Supporting Team':'Operations'},
 ]);
 return {tables:{Planner,Tracker,Project},completedStatuses:['completed','done','posted'],syncedAt:new Date().toISOString()};
}

const full={view:true,edit:true};
const categoryPermissions={Projects:full,Exhibitions:full,'Join-Tour':full};
const permissions={Planner:full,Tracker:full,Project:full,Exhibition:full};
const extras={categoryPermissions,currentUser:{email:ME.email,name:ME.name},assigneeNames:[ME.name],permissions};
const fail=(status,error)=>({__status:status,body:{error}});

function studio(params){
 const base=build(),mode=params.get('mode')||'';
 if(mode==='team')return {team:PEOPLE.map(p=>({name:p.name,email:p.email,status:'Active'}))};
 if((mode==='create'||mode==='assign')&&params.get('source')!=='Tracker'){
  const source=params.get('source');if(!base.tables[source])return fail(400,'Unknown source');
  return {tables:{[source]:{...base.tables[source],rows:[]}},currentUser:{email:ME.email},assigneeNames:[],completedStatuses:['completed','done','posted'],syncedAt:base.syncedAt,categoryPermissions,permissions:{[source]:full}};
 }
 if(mode==='projects'||mode==='exhibitions'){
  const Project=base.tables.Project,typeAt=Project.schema.headers.indexOf('Project Type');
  const exhibition=type=>['exhibition','trade fair','conference booth','community fair','roadshow','pop-up booth'].includes(String(type).toLowerCase());
  return {tables:{Project:{...Project,rows:Project.rows.filter(row=>mode==='projects'||exhibition(row.values[typeAt]))}},completedStatuses:base.completedStatuses,syncedAt:base.syncedAt,categoryPermissions,permissions:{Project:full}};
 }
 if(!lib)return {...base,taskLinkStates:{},...extras};
 const links=lib.taskLinkContext(base);
 const projectId=params.get('exhibition')||params.get('project'),kind=params.has('exhibition')?'Exhibitions':lib.projectKind(params.get('kind'));
 const dataset=projectId?lib.scopeProject(base,projectId,kind||undefined):base;
 if(projectId&&(!dataset.tables.Project.rows.length||(params.has('kind')&&(!kind||!lib.entries(dataset).some(e=>e.source==='Project'&&e.category===kind)))))return fail(404,'Project or tour is unavailable for your account.');
 let scoped=dataset;
 if(params.has('start')||params.has('unscheduled')){try{scoped=lib.dateWindow(dataset,params.get('start')||'',params.get('end')||'',params.get('unscheduled')==='1');}catch(error){return fail(502,error.message);}}
 const workspace=params.get('workspace');
 const overview=workspace&&['Studio','Tasks','Projects','Exhibitions','Join-Tour'].includes(workspace)?lib.workspaceOverview(dataset,workspace,undefined,!!projectId):undefined;
 return {...scoped,taskLinkStates:Object.fromEntries((scoped.tables.Tracker?scoped.tables.Tracker.rows:[]).map(row=>[row.id,links[row.id]])),overview,...extras};
}

// app/api/planner/route.ts shape: {items:ContentItem[],dropdowns,dropdownsReady} (app/planner/types.ts).
function planner(){
 const {tables:{Planner}}=build(),h=Planner.schema.headers,get=(row,name)=>row.values[h.indexOf(name)]||'';
 const short=value=>value?new Date(value+'T12:00:00+07:00').toLocaleDateString('en-US',{month:'short',day:'2-digit',timeZone:'Asia/Bangkok'}):'Unscheduled';
 const metrics=[[18400,1260,310],[9200,640,95],[42100,3870,520]];
 const items=Planner.rows.map((row,i)=>{
  const platforms=get(row,'Platform').split(',').map(s=>s.trim()).filter(Boolean),posted=get(row,'Prior/Status')==='Posted',m=posted?pick(metrics,i):[null,null,null];
  return {row:row.row,id:row.id,preferenceId:get(row,'Preference ID'),date:short(get(row,'Publish Date')),publishDate:get(row,'Publish Date'),mark:get(row,'Mark'),status:get(row,'Prior/Status')||'Planning',project:get(row,'Project'),platform:platforms.join(', '),platforms,type:get(row,'Content Type'),topic:get(row,'Topic / Campaign'),words:get(row,'Words on Images/Videos'),briefLink:get(row,'Brief or Raw Assets Link'),caption:get(row,'Caption'),norteStatus:'',bilingualReview:'',callToAction:get(row,'Call to Action'),finalUrl:get(row,'Final URL'),noAds:get(row,'No Ads'),facebookPostLink:get(row,'FB Post'),instagramPostLink:get(row,'IG Post'),assignedBy:get(row,'Assigned by'),note:get(row,'Note'),views:m[0],viewers:null,interactions:m[1],clicks:m[2],spent:null};
 });
 const dropdown=(field,header)=>[field,{header,options:Planner.schema.fields.find(f=>f.name===header).options||[],colors:{}}];
 const dropdowns=Object.fromEntries([dropdown('status','Prior/Status'),dropdown('platform','Platform'),dropdown('type','Content Type'),dropdown('callToAction','Call to Action'),dropdown('noAds','No Ads'),dropdown('assignedBy','Assigned by')]);
 dropdowns.status.colors={Planning:'#e2e8f0','In Progress':'#bfdbfe','Ready to Post':'#bbf7d0',Urgent:'#fecaca',Posted:'#ddd6fe'};
 return {items,dropdowns,dropdownsReady:true};
}

// Destination schedules for three records: two dates, one shared day with two Facebook pages, and one already published.
const when=(offset,time)=>Date.parse(day(offset)+'T'+time+'+07:00');
const destination=(id,channel,account,plannedAt,extra={})=>({id,channel,account,pageId:'',language:'Thai',format:'Photo',caption:'Preview caption for '+account,copy:'',assets:[],mediaUrl:'https://example.test/preview/media',liveUrl:'',plannedAt,...extra});
const DESTINATIONS={
 'PV-C001':[destination('pv-d-ig','Instagram','@localalike',when(0,'18:00')),destination('pv-d-fb','Facebook','Local Alike',when(1,'09:00'),{mediaUrl:''})],
 'PV-C006':[destination('pv-d-fb-th','Facebook','Local Alike TH',when(1,'18:00')),destination('pv-d-fb-en','Facebook','Local Alike EN',when(1,'09:00'),{caption:''}),destination('pv-d-ig2','Instagram','@localalike',when(1,'18:00'))],
 'PV-C004':[destination('pv-d-fb4','Facebook','Local Alike',when(-2,'12:00'),{liveUrl:'https://example.test/preview/post',manualPosted:true}),destination('pv-d-tt','TikTok','@localalike',when(2,'20:00'))],
};
const RULES={'PV-C001':[{task:'PV-T002',days:1,destination:'pv-d-fb'}],'PV-C004':[{task:'PV-T004',days:2,destination:'pv-d-tt'}]};
const withPlans=data=>{
 const rows=data&&data.tables&&data.tables.Planner?data.tables.Planner.rows:[];
 if(lib)for(const row of rows){const versions=DESTINATIONS[row.id];if(!versions)continue;const plan=lib.contentPlan(versions,[],1);if(plan.dates.length)row.plan=plan;else row.unscheduledPosts=plan.posts;}
 return data;
};
const creative={state:{assets:[],comments:[],approvals:[]},revision:1};

exports.handle=(pathname,params)=>{
 if(pathname==='/api/studio'){const data=withPlans(studio(params));
  // Label rows as app/api/studio/route.ts does: AI tasks carry their agent, approval steps their state.
  if(data?.tables?.Tracker){lib?.attachAgents?.(data);const live=require('./approvals.cjs').live();for(const row of data.tables.Tracker.rows){const a=live[row.id];if(a)row.approval=a;}}
  return data;}
 const content=params.get('content')||'';
 if(pathname==='/api/studio/destinations'&&params.get('schedule')!=='1')return {versions:DESTINATIONS[content]||[],revision:1,writable:true,canApprove:false,creative};
 if(pathname==='/api/studio/destinations')return {versions:DESTINATIONS[content]||[],jobs:[]};
 if(pathname==='/api/studio/publishing')return {schedulingAvailable:false,jobs:[],accounts:[],canPublish:false,canConnect:false};
 if(pathname==='/api/studio/assets')return {...creative,writable:false,canApprove:false,uploadsEnabled:false};
 if(pathname==='/api/studio/task-deadlines')return {rules:RULES[content]||[],writable:true};
 if(pathname==='/api/planner')return planner();
 return undefined;
};
