// /api/work/studio — the WorkFeed behind My Tasks (scope=personal) and My Team Tasks (scope=team).
// Shape: lib/work/model.ts WorkFeed, wrapped by lib/work/studio-response.ts (browser projection or full StudioData).
const {ME,PEOPLE,day,pick}=require('./people.cjs');
const origin=(from,to)=>({originalRequester:from.email,senderDepartment:from.department,submittedBy:from.email,representation:{kind:'personal'},receivingDepartment:to});
const STATUSES=['Pending','In progress','In progress','Blocked','Submitted for review','Revision required','Done','Pending','In progress','Cancelled'];
const PRIORITIES=['Normal','High','Urgent','Low','Normal','High'];
const TITLES=[
 'Write captions for the Koh Klang community carousel',
 'ตรวจสอบราคาที่พักโฮมสเตย์บ้านแม่กำปอง ก่อนส่งใบเสนอราคา',
 'Confirm van and local guide for the 45-person corporate study trip',
 'Prepare the complete bilingual sales kit for the Chiang Rai hill-tribe homestay programme, including the rate sheet, community code of conduct and partner FAQ',
 'อัปเดตปฏิทินคอนเทนต์เดือนมกราคม',
 'Edit the 30-second reel: “What ฿1,000 gets you in a Thai village”',
 'Send the revised quotation to Preview Travel Co.',
 'สรุปผลแคมเปญ Season of Seasoning ส่งทีมบริหาร',
 'Collect community consent forms for the photo shoot',
 'Book booth furniture for the January trade roadshow',
 'Reply to partner questions about the Nan slow-travel series',
 'จัดทำรายงานค่าใช้จ่ายทริปสำรวจเส้นทางภาคใต้',
 'Design the QR standee for Local Aroi pop-up',
 'Review supplier contract — Preview Boat Cooperative',
 'Draft the newsletter for returning travellers',
 'ประสานงานวิทยากรท้องถิ่นสำหรับเวิร์กช็อปย้อมผ้า',
 'Upload final itinerary PDF to the shared folder',
 'Check accessibility notes for the Bang Kachao cycling route',
 'Translate the community code of conduct into English',
 'นัดประชุมสรุปงานกับชุมชนบ้านสามช่องเหนือ',
 'Update the pricing table on the website tour page',
 'Shortlist creators for the UGC winter campaign',
 'Reconcile deposits received for February departures',
 'Plan the staff familiarisation trip to Koh Yao Noi',
 'Fix broken tracked links in the December campaign',
 'เตรียมสไลด์นำเสนอผลงานไตรมาส 4',
];
const OFFSETS=[0,0,0,0,-3,-1,1,1,2,2,3,4,5,6,-2,0,7,8,1,3,-5,9,2,4,0,6];
function task(i,owner,department){
 const status=pick(STATUSES,i),due=day(pick(OFFSETS,i)),from=pick(PEOPLE,i+3),id='TASK-preview-'+String(i+1).padStart(4,'0');
 return {responsibility:'execution',progressUpdatedAt:new Date(Date.now()-(i%5)*36e5*9).toISOString(),progressHours:48,progress:status==='Done'?100:status==='Pending'?0:(i*17)%90+5,priority:pick(PRIORITIES,i),...(status==='Blocked'?{blocker:'Waiting for the community to confirm availability.'}:{}),approvalState:status==='Submitted for review'?'submitted':status==='Revision required'?'revision':'not_submitted',
  key:'work.task:'+id,kind:'work.task',label:'Task',department,title:pick(TITLES,i),status,owner:owner.email,ownerEmail:owner.email,start:due,end:due,source:{system:'Local Alike',table:'Tasks',id,href:'/my-tasks?task='+encodeURIComponent(id)},parent:{table:'Request',id:'REQ-preview-'+String(i+1).padStart(4,'0')},origin:origin(from,department),requestId:'REQ-preview-'+String(i+1).padStart(4,'0')};
}
function marketingTask(i,owner){
 const id='TRK-PV-'+String(100+i),due=day(pick(OFFSETS,i+7)),status=pick(['To do','Doing','Wait for approve','Done'],i);
 return {responsibility:'execution',taskProgress:{completed:i%4,total:4},key:'marketing:Tracker:'+id,kind:'marketing.Tasks',label:'Marketing task',department:'marketing',title:pick(TITLES,i+11),status,owner:owner.name,ownerEmail:owner.email,start:due,end:due,source:{system:'Marketing',table:'Tracker',id,href:'/studio?item='+encodeURIComponent('Tracker:'+id)}};
}
function personalFeed(attention){
 const assigned=[...Array.from({length:15},(_,i)=>task(i,ME,pick(['marketing','marketing','sales','operations'],i))),...Array.from({length:4},(_,i)=>marketingTask(i,ME))];
 const intake=[0,1,2].map(i=>{const from=pick(PEOPLE,i+1),id='REQ-preview-in-'+(i+1);return {key:'request:'+id,kind:'work.request',responsibility:'intake',label:'Awaiting acceptance',department:'marketing',title:pick(['Photo set for the new Trang homestay listing','ขอโพสต์ประชาสัมพันธ์ทริปร่วมเดินทางเดือนกุมภาพันธ์','One-page partner flyer for the trade roadshow (EN/TH)'],i),status:pick(['submitted','clarifying','awaiting_acceptance'],i),owner:ME.email,ownerEmail:ME.email,start:day(i*2),end:day(i*2),origin:origin(from,'marketing'),requestId:id,source:{system:'Local Alike',table:'Requests',id,href:'/my-requests?request='+encodeURIComponent(id)}};});
 const followups=[0,1,2].map(i=>{const base=task(30+i,pick(PEOPLE,i+2),pick(['sales','operations','projects'],i)),when=day(pick([0,1,-1],i));return {...base,key:'followup:FU-preview-'+(i+1),originalRef:base.key,followupId:'FU-preview-'+(i+1),kind:'work.followup',responsibility:'followup',label:'Follow-up',start:when,end:when};});
 const reviews=[0,1,2].map(i=>{const base=task(40+i,pick(PEOPLE,i+4),'marketing');return {...base,status:'Submitted for review',approvalState:'submitted',key:'review:'+base.source.id,originalRef:base.key,kind:'work.review',responsibility:'review',label:'Review required',start:day(i),end:day(i)};});
 const execution=[...assigned,...intake],all=[...execution,...followups,...reviews];
 const items=attention==='tasks'?execution:attention==='followups'?followups:attention==='review'?reviews:all;
 return {items,sources:[{id:'native-tasks',label:'Accepted request tasks',state:'ready',count:items.filter(i=>i.kind==='work.task').length},{id:'marketing',label:'Marketing',state:'ready',count:items.filter(i=>i.source.system==='Marketing').length}],scope:'personal',counts:{all:all.length,assigned:execution.length,followups:followups.length,review:reviews.length},observedAt:new Date().toISOString()};
}
function teamFeed(){
 const team=PEOPLE.filter(p=>['marketing','operations','projects'].includes(p.department));
 const items=[...Array.from({length:20},(_,i)=>{const owner=pick(team,i);return task(i+3,owner,owner.department);}),...Array.from({length:6},(_,i)=>marketingTask(i+4,pick(team.filter(p=>p.department==='marketing'),i)))];
 return {items,sources:[{id:'native-tasks',label:'Accepted request tasks',state:'ready',count:20},{id:'marketing',label:'Marketing',state:'ready',count:6}],scope:'team',teamDepartments:['marketing','operations','projects'],observedAt:new Date().toISOString()};
}
function nativeFeed(){const team=PEOPLE.filter(p=>p.department==='marketing');const items=Array.from({length:5},(_,i)=>task(50+i,pick(team,i),'marketing'));return {items,sources:[{id:'native-tasks',label:'Accepted request tasks',state:'ready',count:items.length}],scope:'marketing',observedAt:new Date().toISOString()};}

let adapter; // the app's own workStudioData, bundled once, for the non-browser projection
function studioData(feed){
 if(adapter===undefined){try{const os=require('os'),path=require('path'),out=path.join(os.tmpdir(),'localalike-preview-work-adapter.cjs');require('esbuild').buildSync({stdin:{contents:"export {workStudioData} from './lib/work/studio-adapter';",resolveDir:process.cwd(),loader:'ts'},bundle:true,platform:'node',format:'cjs',outfile:out,alias:{'@':process.cwd()},logLevel:'silent'});delete require.cache[require.resolve(out)];adapter=require(out).workStudioData;}catch(error){console.error('[preview] work adapter unavailable:',error.message);adapter=null;}}
 return adapter?adapter(feed,ME.email):{projection:'browser',workFeed:feed,currentUser:{email:ME.email}};
}
// Requests I sent and Approvals, built by the app's own lib/work/requests-approvals.ts from synthetic records.
let listFeeds;
function listFeed(scope){
 if(listFeeds===undefined){try{const os=require('os'),path=require('path'),out=path.join(os.tmpdir(),'localalike-preview-list-feeds.cjs');require('esbuild').buildSync({entryPoints:[path.join(process.cwd(),'lib/work/requests-approvals.ts')],bundle:true,platform:'node',format:'cjs',outfile:out,alias:{'@':process.cwd()},logLevel:'silent'});delete require.cache[require.resolve(out)];listFeeds=require(out);}catch(error){console.error('[preview] list feeds unavailable:',error.message);listFeeds=null;}}
 if(!listFeeds)return {items:[],sources:[],scope,observedAt:new Date().toISOString()};
 const boss=pick(PEOPLE,2),peer=pick(PEOPLE,5),at=(d)=>new Date(day(d)+'T03:00:00.000Z').toISOString();
 const step=(task,state,approver,requester,title,d,record='C-PV-001')=>({task,recordType:'Content',recordId:record,title,purpose:'general',approver:approver.email,approverName:approver.name,requester:requester.email,requesterName:requester.name,mode:'previous',prerequisites:[],deadline:{kind:'none'},blocking:true,message:'',destinations:[],state,round:1,revision:1,activatedAt:at(d-1),dueAt:at(d),decidedBy:null,decidedAt:null,attention:null,createdAt:at(d-3),updatedAt:at(d-1)});
 const approvals=[step('TRK-PV-A01','active',ME,boss,'Approve final caption · Koh Klang carousel',0),step('TRK-PV-A02','active',ME,peer,'อนุมัติภาพปกแคมเปญ Season of Seasoning',1,'C-PV-002'),step('TRK-PV-A03','planned',ME,boss,'Approve publishing · January content plan',4),step('TRK-PV-A04','approved',ME,peer,'Approve artwork · Nan slow-travel poster',-3),
  step('TRK-PV-A05','active',boss,ME,'Approve quotation · Preview Travel Co. study trip',2),step('TRK-PV-A06','changes',peer,ME,'Approve concept · UGC winter campaign',1),step('TRK-PV-A07','approved',boss,ME,'Approve final creative · roadshow flyer',-5)];
 const req=(i,state,done)=>{const id='REQ-preview-sent-'+(i+1),to=pick(['sales','operations','projects','finance'],i);return {id,revision:1,state,origin:origin(ME,to),brief:{outcome:pick(['Van and guide quote for the 45-person study trip','ขอใบเสนอราคาโฮมสเตย์บ้านแม่กำปอง','Deposit reconciliation for February departures','Accessibility check for the Bang Kachao route','Contract review · Preview Boat Cooperative'],i),requestedDate:day(pick([3,5,-2,8,1],i))},execution:[],events:[],createdAt:at(-4),updatedAt:at(-1),...(done?{currentTask:{status:'Done',ownerEmail:boss.email}}:{})};};
 return listFeeds.readRequestsOrApprovals(scope,ME.email,{approvals:async()=>approvals,requests:async()=>({requests:[req(0,'submitted'),req(1,'clarifying'),req(2,'accepted'),req(3,'accepted',true),req(4,'declined'),req(5,'draft')],nextCursor:null}),
  status:r=>({label:{submitted:'Waiting for acceptance',clarifying:'Needs info',accepted:'In progress',declined:'Declined'}[r.state]||r.state}),finished:r=>r.state==='declined'||r.currentTask?.status==='Done',
  aiReviews:async()=>[{key:'ai-review:TRK-PV-118',kind:'work.approval',label:'Needs your decision',department:'marketing',title:'Instagram caption set for the Trang homestay launch',status:'Needs your decision',owner:'',start:day(0),end:day(0),responsibility:'review',aiAgent:'social',reviewProfile:'social',reviewHref:'/ai-workforce?task=TRK-PV-118',source:{system:'Marketing',table:'Tracker',id:'TRK-PV-118',href:'/ai-workforce?task=TRK-PV-118'}}],
  companyApprovals:async()=>[{key:'company:expenses:EXP-PV-9',kind:'company.expenses',label:'Expenses & reimbursements',department:'finance',title:'Fuel and tolls · southern route survey',status:'Submitted',owner:peer.name,start:day(-1),end:day(-1),responsibility:'review',source:{system:'Company',table:'expenses',id:'EXP-PV-9',href:'/expenses-reimbursements?record=EXP-PV-9'}}]}).then(feed=>({feed,approvals}));
}
exports.feeds={personalFeed,teamFeed,nativeFeed};
exports.handle=(pathname,params)=>{
 if(pathname!=='/api/work/studio')return undefined;
 const scope=params.get('scope')||'personal';
 if(scope==='requests'||scope==='approvals')return listFeed(scope).then(({feed,approvals})=>{const data=studioData(feed);
  // The live route labels approval rows from the approval store by Original ID; do the same here.
  for(const row of data.tables?.Tracker?.rows||[]){const h=data.tables.Tracker.schema.headers,a=approvals.find(x=>x.task===row.values[h.indexOf('Original ID')]);if(a)row.approval={state:a.state,approverName:a.approverName,purpose:a.purpose};}
  return data;});
 const feed=params.get('native')==='1'?nativeFeed():scope==='personal'?personalFeed(params.get('attention')||''):scope==='team'?teamFeed():{items:[],sources:[],scope,observedAt:new Date().toISOString()};
 if(scope==='personal'&&!params.get('attention'))delete feed.counts;
 return params.get('projection')==='browser'?{projection:'browser',workFeed:feed,currentUser:{email:ME.email}}:studioData(feed);
};
