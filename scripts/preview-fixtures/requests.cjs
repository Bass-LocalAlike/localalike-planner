// Synthetic "My Requests" data: /api/assignments (context, sent, incoming, single), /api/work/ownership?view=sent,
// /api/work/coordination and the two attention feeds the request tabs read from /api/work. Nobody here is a real person.
const {ME,PEOPLE,day,iso}=require('./people.cjs');
const byName=name=>PEOPLE.find(p=>p.name.startsWith(name));
const somchai=byName('Somchai'),niran=byName('Niran'),ploy=byName('Ploy'),krit=byName('Krit'),anong=byName('Anong'),tawan=byName('Tawan'),dao=byName('Dao'),pim=byName('Pim'),lek=byName('Lek'),fah=byName('Fah'),chai=byName('Chai');
const DEPARTMENTS=['executive','marketing','central','sales','operations','projects','finance','local-aroi','local-alot'];
const HEADS={executive:[chai],marketing:[ME],central:[chai],sales:[somchai],operations:[krit],projects:[tawan],finance:[dao],'local-aroi':[lek],'local-alot':[lek]};
const person=p=>({email:p.email,name:p.name});
const members=d=>{const own=PEOPLE.filter(p=>p.department===d);return (own.length?own:HEADS[d]).map(person);};
const context=()=>({actorEmail:ME.email,incomingDepartments:['marketing'],receivingDepartments:[...DEPARTMENTS],routingAvailable:true,directOwners:Object.fromEntries(DEPARTMENTS.map(d=>[d,members(d)])),receivingHeads:Object.fromEntries(DEPARTMENTS.map(d=>[d,HEADS[d].map(p=>p.email)])),owners:{marketing:members('marketing')}});

const LONG_EN='Prepare the complete bilingual sales kit for the Chiang Rai hill-tribe homestay programme, including the rate sheet, community code of conduct, sample three-day itinerary and partner FAQ, ready for the January trade roadshow';
const LONG_TH='ขอทีมปฏิบัติการช่วยประสานงานชุมชนบ้านแม่กำปองเพื่อยืนยันจำนวนบ้านพัก รถรับส่ง และวิทยากรท้องถิ่นสำหรับกรุ๊ปศึกษาดูงานองค์กร 45 ท่าน พร้อมแผนสำรองกรณีฝนตก';
let seq=0;
/** One saved request. `t` (optional) describes the linked execution task. */
function make(o){
 seq++;const id='REQ-preview-'+String(seq).padStart(4,'0'),sender=o.from||ME,dept=o.to,created=iso(-(o.age||6),9,15),updated=iso(-(o.touched??1),10+seq%7,(seq*7)%60);
 const work={priority:o.priority||'Normal',approvalRequired:!!o.review,reviewer:sender.email,...(o.recipient?{recipientEmail:o.recipient.email}:{}),...(o.followup?{followupOwner:sender.email,followup:{mode:'deadline',reminders:true}}:{})};
 const origin={originalRequester:sender.email,senderDepartment:sender.department,submittedBy:sender.email,representation:{kind:'personal'},receivingDepartment:dept,...(o.source?{source:o.source}:{})};
 const brief={requesterEmail:sender.email,work,outcome:o.title,deliverables:o.deliverables===undefined?'1. Draft for review\n2. Final files in the shared folder\n3. Short hand-over note':o.deliverables,context:o.context||'Background and references are in the linked planning document. Synthetic preview data.',requestedDate:o.due===undefined?'':day(o.due)};
 const head=HEADS[dept][0],owner=o.owner===null?'':(o.owner||o.recipient||head).email,agreed=day(o.t?.due??o.due??7);
 const request={receivingHeads:HEADS[dept].map(p=>p.email),id,revision:o.state==='draft'?1:o.state==='submitted'?2:4,state:o.state,origin,brief,execution:[],events:[],createdAt:created,updatedAt:updated};
 if(o.state==='clarifying')request.prepared={summary:o.title,deliverables:'',questions:['Which audience is this for — trade partners or direct travellers?','Is the requested date fixed, or can it move by two working days?']};
 if(['awaiting_acceptance','accepted'].includes(o.state))request.prepared={summary:o.title,deliverables:brief.deliverables||'Deliverables as agreed with the sender.',questions:[],proposedOwner:owner||undefined,proposedDate:agreed};
 if(o.state==='accepted')request.acceptance={actor:head.email,at:iso(-(o.touched??1)-1,14,0),ownerEmail:owner,agreedDate:agreed,scope:brief.deliverables||'Agreed scope as discussed.',approvalScope:'work-intake'};
 if(o.t){const taskId='TASK-preview-'+String(seq).padStart(4,'0');request.execution=[{domain:'company.task',id:taskId,requestId:id,submittedBy:sender.email,representation:{kind:'personal'}}];
  request.currentTask={id:taskId,requestId:id,revision:3,title:o.title,scope:request.acceptance.scope,ownerEmail:owner,department:dept,dueDate:agreed,status:o.t.status,priority:work.priority,progress:o.t.progress??0,progressUpdatedAt:iso(-1,16,30),...(o.t.status==='Blocked'?{blocker:'Waiting for the community to confirm availability.'}:{}),approval:{required:!!o.review,reviewer:sender.email,state:o.t.status==='Submitted for review'?'submitted':o.t.status==='Revision required'?'revision':o.t.status==='Done'&&o.review?'approved':'not_submitted',...(o.t.status==='Submitted for review'?{submittedAt:iso(-1,17,0),submissionRevision:3,submissionNote:'Ready for your review.'}:{})},monitoring:{progressHours:48},origin,acceptance:request.acceptance,createdBy:head.email,createdAt:request.acceptance.at,updatedAt:updated};}
 const ev=(n,actor,action,offset,text)=>({requestId:id+'-event-'+n,actor:actor.email,at:iso(-offset,11,n*5),action,fingerprint:('f'+seq+n).padEnd(64,'0'),...(text?{text}:{})});
 const history=[ev(1,sender,'create',o.age||6)];
 if(o.state!=='draft')history.push(ev(2,sender,'submit',(o.age||6)-1));
 if(['clarifying','awaiting_acceptance','accepted'].includes(o.state))history.push(ev(3,head,'prepare',2));
 if(o.state==='accepted')history.push(ev(4,head,'accept',(o.touched??1)+1));
 if(o.t)history.push(ev(5,head,'execute',o.touched??1));
 if(o.state==='declined')history.push(ev(3,head,'decline',1,'The team is at capacity until the new year. Please resubmit in January.'));
 if(o.state==='withdrawn')history.push(ev(3,sender,'withdraw',1));
 request.__history=history;return request;
}
// 20 sent by the signed-in user: every state, every task status, overdue / today / future / no deadline.
const SENT=[
 make({to:'sales',state:'draft',title:'Quote comparison for the Nan slow-travel series',due:14,touched:0,deliverables:''}),
 make({to:'operations',state:'draft',title:'ร่างคำขอ: ตรวจสอบเส้นทางเดินป่าดอยหลวงเชียงดาวก่อนเปิดฤดูกาล',priority:'Low',touched:0}),
 make({to:'sales',state:'submitted',title:LONG_EN,priority:'High',due:9,recipient:anong,followup:true,source:{system:'Marketing',kind:'Project',id:'PRJ-PREVIEW-012'}}),
 make({to:'finance',state:'submitted',title:'อนุมัติงบโฆษณาไตรมาส 1',priority:'Urgent',due:0,review:true}),
 make({to:'operations',state:'clarifying',title:LONG_TH,priority:'High',due:5,recipient:krit}),
 make({to:'projects',state:'awaiting_acceptance',title:'Impact report layout for the community fund',due:12,review:true}),
 make({to:'central',state:'awaiting_acceptance',title:'จองห้องประชุมและอุปกรณ์สำหรับเวิร์กช็อปพันธมิตร',priority:'Low',due:3}),
 make({to:'sales',state:'accepted',title:'Partner price list refresh (awaiting task creation)',due:10,owner:null}),
 make({to:'operations',state:'accepted',title:'Photo permissions from Ban Mae Kampong hosts',due:8,owner:lek,t:{status:'Pending',progress:0}}),
 make({to:'sales',state:'accepted',title:'รายชื่อลูกค้าองค์กรสำหรับแคมเปญ CSR ปีหน้า',priority:'High',due:4,owner:fah,followup:true,t:{status:'In progress',progress:45}}),
 make({to:'projects',state:'accepted',title:'Exhibition booth brief — Thailand Travel Mart',priority:'Urgent',due:0,owner:tawan,review:true,t:{status:'In progress',progress:70,due:0}}),
 make({to:'operations',state:'accepted',title:'Confirm vegetarian menus with three Local Aroi kitchens',priority:'High',due:-3,owner:krit,t:{status:'Blocked',progress:30,due:-3}}),
 make({to:'finance',state:'accepted',title:'กระทบยอดค่าใช้จ่ายงานอีเวนต์เดือนพฤศจิกายน',due:-1,owner:dao,review:true,t:{status:'Submitted for review',progress:100,due:-1}}),
 make({to:'sales',state:'accepted',title:'Rewrite the corporate retreat proposal template',due:6,owner:somchai,review:true,t:{status:'Revision required',progress:80}}),
 make({to:'central',state:'accepted',title:'Update the staff directory photos',priority:'Low',due:-9,owner:chai,age:20,touched:8,t:{status:'Done',progress:100,due:-9}}),
 make({to:'operations',state:'accepted',title:'สรุปผลตอบรับจากนักท่องเที่ยวทริปเชียงราย เดือนตุลาคม',due:-14,owner:lek,review:true,age:25,touched:12,t:{status:'Done',progress:100,due:-14}}),
 make({to:'projects',state:'accepted',title:'Pilot route scouting — cancelled with the season change',due:-5,owner:tawan,age:18,touched:6,t:{status:'Cancelled',progress:20,due:-5}}),
 make({to:'finance',state:'declined',title:'Extra budget for influencer familiarisation trip',priority:'High',due:-2,age:10}),
 make({to:'sales',state:'withdrawn',title:'ขอข้อมูลยอดจองย้อนหลัง 3 ปี (ยกเลิกคำขอ)',due:2,age:9}),
 make({to:'operations',state:'accepted',title:'Driver and guide roster for the New Year departures',priority:'Urgent',due:2,owner:krit,followup:true,t:{status:'In progress',progress:55}}),
];
// 8 addressed to Marketing (the department the signed-in user leads), from other departments.
const INCOMING=[
 make({from:somchai,to:'marketing',state:'submitted',title:'One-page flyer for the Japanese trade delegation',priority:'Urgent',due:1}),
 make({from:krit,to:'marketing',state:'submitted',title:'ป้ายต้อนรับและป้ายชื่อสำหรับกรุ๊ปวันที่ 28',due:6,recipient:ploy}),
 make({from:tawan,to:'marketing',state:'clarifying',title:'Social media plan for the community fund launch, covering Facebook, Instagram, LINE OA and a short video series with host interviews',priority:'High',due:15}),
 make({from:dao,to:'marketing',state:'awaiting_acceptance',title:'Annual report infographics',due:20,owner:ploy,review:true}),
 make({from:anong,to:'marketing',state:'awaiting_acceptance',title:'วิดีโอสั้นแนะนำทริปน่านสำหรับลูกค้าองค์กร',priority:'High',due:-1,recipient:ME}),
 make({from:somchai,to:'marketing',state:'accepted',title:'Refresh the pipeline pitch deck photos',due:3,owner:niran,t:{status:'In progress',progress:35}}),
 make({from:chai,to:'marketing',state:'accepted',title:'Year-end message from the Managing Director',priority:'High',due:0,owner:pim,review:true,t:{status:'Submitted for review',progress:100,due:0}}),
 make({from:fah,to:'marketing',state:'accepted',title:'แปลโบรชัวร์ทริปสุโขทัยเป็นภาษาอังกฤษ',priority:'Low',due:-6,owner:niran,age:15,touched:5,t:{status:'Done',progress:100,due:-6}}),
];
const ALL=[...SENT,...INCOMING];
const byUpdated=(a,b)=>b.updatedAt.localeCompare(a.updatedAt)||b.id.localeCompare(a.id);
const listed=r=>{const {__history,...rest}=r;return {...rest,events:[]};};
const full=r=>{const {__history,...rest}=r;return {...rest,events:__history,historyHasMore:false};};

const DEPT_LABEL={marketing:'marketing',sales:'sales',operations:'operations',projects:'projects',finance:'finance',central:'central'};
function workFromRequest(r,responsibility){const t=r.currentTask,owner=PEOPLE.find(p=>p.email===(t?.ownerEmail||''));return {key:'local:task:'+(t?.id||r.id),kind:'work.task',label:responsibility==='review'?'Review':'Follow-up',department:DEPT_LABEL[r.origin.receivingDepartment]||'central',title:r.brief.outcome,status:t?.status||'Pending',owner:owner?.name||'',ownerEmail:t?.ownerEmail||'',start:t?.dueDate||r.brief.requestedDate,end:t?.dueDate||r.brief.requestedDate,progress:t?.progress||0,priority:t?.priority||'Normal',...(t?.blocker?{blocker:t.blocker}:{}),approvalState:t?.approval?.state||'not_submitted',responsibility,originalRef:'request:'+r.id,requestId:r.id,origin:r.origin,source:{system:'Local Alike',table:'Tasks',id:t?.id||r.id,href:'/my-tasks?task='+encodeURIComponent(t?.id||r.id)}};}
function attentionFeed(kind){
 const items=kind==='review'?ALL.filter(r=>r.currentTask?.approval?.state==='submitted'&&r.currentTask.approval.reviewer===ME.email).map(r=>workFromRequest(r,'review')):ALL.filter(r=>r.brief.work.followup&&r.origin.submittedBy===ME.email&&r.state!=='draft').map(r=>({...workFromRequest(r,'followup'),followupId:'FU-'+r.id}));
 if(kind==='review')items.push({key:'marketing:Planner:preview-post-31',kind:'marketing.Content',label:'Content',department:'marketing',title:'รีวิวโพสต์: เทศกาลอาหารพื้นบ้าน Local Aroi สัปดาห์ปีใหม่',status:'Waiting for approval',owner:niran.name,ownerEmail:niran.email,start:day(1),end:day(1),responsibility:'review',approvalState:'submitted',source:{system:'Marketing',table:'Planner',id:'preview-post-31',href:'/studio?item='+encodeURIComponent('Planner:preview-post-31')}},{key:'marketing:Tracker:preview-task-77',kind:'marketing.Tasks',label:'Marketing task',department:'marketing',title:'Approve the revised key visual for the Songkran early-bird campaign (three size variants and the LINE rich-menu crop)',status:'Review',owner:ploy.name,ownerEmail:ploy.email,start:'',end:'',responsibility:'review',approvalState:'submitted',source:{system:'Marketing',table:'Tracker',id:'preview-task-77',href:'/studio?item='+encodeURIComponent('Tracker:preview-task-77')}});
 else items.push({key:'sales-master:SALES PIPELINE:BK-PREVIEW-204',kind:'sales-master.booking',label:'Sales booking',department:'sales',title:'Follow up: Bangkok international school — Grade 9 service-learning trip',status:'Quotation sent',owner:anong.name,ownerEmail:anong.email,start:day(-2),end:day(-2),responsibility:'followup',followupId:'FU-BK-PREVIEW-204',source:{system:'Sales & Operations',table:'SALES PIPELINE',id:'BK-PREVIEW-204',href:'/pipeline?booking=BK-PREVIEW-204'}},{key:'sales-master:TOUR OPERATIONS:OP-PREVIEW-118',kind:'sales-master.tour',label:'Tour operation',department:'operations',title:'ติดตามการยืนยันที่พักโฮมสเตย์ บ้านผาหมี',status:'Preparing',owner:krit.name,ownerEmail:krit.email,start:day(4),end:day(6),responsibility:'followup',followupId:'FU-OP-PREVIEW-118',source:{system:'Sales & Operations',table:'TOUR OPERATIONS',id:'OP-PREVIEW-118',href:'/operation?booking=BK-PREVIEW-118'}});
 return {counts:{all:items.length+6,assigned:6,followups:kind==='followups'?items.length:5,review:kind==='review'?items.length:4},teamDepartments:['marketing'],items,sources:[{id:'tasks',label:'Tasks',state:'ready',count:items.length},{id:'marketing',label:'Marketing',state:'ready',count:2},{id:'sales',label:'Sales & Operations',state:'ready',count:2}],scope:'personal',observedAt:new Date().toISOString()};
}
function coordination(){
 const today=day(0),risks=[],name=email=>email;
 for(const r of ALL){const t=r.currentTask,href='/my-tasks?task='+encodeURIComponent(t?.id||'');if(t&&!['Done','Cancelled'].includes(t.status)){if(t.status==='Blocked')risks.push({key:t.id+':blocker',title:t.title,state:'Blocked',owner:name(t.ownerEmail),date:t.dueDate,nextAction:t.blocker||'Review the recorded blocker before deciding recovery.',href});if(t.dueDate<today)risks.push({key:t.id+':overdue',title:t.title,state:'Overdue',owner:name(t.ownerEmail),date:t.dueDate,nextAction:'Ask for an update or agree recovery; do not change the deadline automatically.',href});if(t.approval?.state==='submitted')risks.push({key:t.id+':review',title:t.title,state:'Pending review',owner:t.approval.reviewer,date:t.dueDate,nextAction:'The designated human reviewer must review the submitted version.',href});}
  if(['submitted','clarifying','awaiting_acceptance'].includes(r.state))risks.push({key:r.id,title:r.brief.outcome,state:'Awaiting acceptance',owner:r.brief.work.recipientEmail||r.origin.receivingDepartment,date:r.brief.requestedDate,nextAction:'The receiving human resolves missing information and accepts the request.',href:'/my-requests?request='+encodeURIComponent(r.id)});
  if(r.state==='accepted'&&!t)risks.push({key:r.id+':unassigned',title:r.brief.outcome,state:'Unassigned',owner:'',date:r.brief.requestedDate,nextAction:'Receiving head: assign an eligible individual.',href:'/my-requests?request='+encodeURIComponent(r.id)});}
 return {risks,incomplete:false,observedAt:new Date().toISOString(),policy:'Read-only saved-state summary. Synthetic preview data.'};
}
const historical=()=>({items:[
 {key:'marketing:Tracker:preview-task-41',kind:'marketing.Tasks',label:'Marketing task',department:'marketing',title:'Caption set for the Loy Krathong community series',status:'Done',owner:niran.name,ownerEmail:niran.email,start:day(-32),end:day(-30),source:{system:'Marketing',table:'Tracker',id:'preview-task-41',href:'/studio?item='+encodeURIComponent('Tracker:preview-task-41')}},
 {key:'marketing:Tracker:preview-task-52',kind:'marketing.Tasks',label:'Marketing task',department:'marketing',title:'ออกแบบแบนเนอร์เว็บไซต์ช่วงเทศกาลปีใหม่ พร้อมเวอร์ชันมือถือและเวอร์ชันสำหรับส่งอีเมลถึงพันธมิตร',status:'In progress',owner:ploy.name,ownerEmail:ploy.email,start:day(-4),end:day(2),source:{system:'Marketing',table:'Tracker',id:'preview-task-52',href:'/studio?item='+encodeURIComponent('Tracker:preview-task-52')}},
 {key:'marketing:Tracker:preview-task-58',kind:'marketing.Tasks',label:'Marketing task',department:'marketing',title:'Weekly LINE OA broadcast schedule',status:'Review',owner:pim.name,ownerEmail:pim.email,start:day(-1),end:day(-1),source:{system:'Marketing',table:'Tracker',id:'preview-task-58',href:'/studio?item='+encodeURIComponent('Tracker:preview-task-58')}},
 {key:'marketing:Tracker:preview-task-63',kind:'marketing.Tasks',label:'Marketing task',department:'marketing',title:'Archive unused stock photography licences',status:'Not started',owner:'',ownerEmail:'',start:'',end:'',source:{system:'Marketing',table:'Tracker',id:'preview-task-63',href:'/studio?item='+encodeURIComponent('Tracker:preview-task-63')}},
]});

exports.handle=(pathname,params)=>{
 if(pathname==='/api/assignments'){
  if(params.get('mode')==='context')return context();
  const isDone=r=>['declined','withdrawn'].includes(r.state)||['Done','Cancelled'].includes(r.currentTask?.status||'');
  const counted=r=>({...listed(r),messageCount:(r.__history||[]).filter(e=>['prepare','respond','follow_up','decline'].includes(e.action)).length,fileCount:r.id.charCodeAt(r.id.length-1)%3});
  if(params.get('mode')==='workspace')return {requests:ALL.filter(r=>!isDone(r)).sort(byUpdated).map(counted),truncated:false,context:context()};
  if(params.get('view')==='completed')return {requests:ALL.filter(isDone).sort(byUpdated).map(counted),nextCursor:null};
  if(params.has('id')){const found=ALL.find(r=>r.id===params.get('id'));return found?{request:full(found)}:{__status:404,body:{error:'Request unavailable.'}};}
  const view=params.get('view');if(params.has('view')&&!['sent','incoming'].includes(view))return {__status:400,body:{error:'Choose a valid request view.'}};
  if(params.has('beforeAt'))return {requests:[],nextCursor:null};
  if(view==='incoming'){if(params.has('department')&&params.get('department')!=='marketing')return {__status:403,body:{error:'This department inbox is unavailable for your account.'}};return {requests:INCOMING.slice().sort(byUpdated).map(listed),nextCursor:null};}
  return {requests:SENT.slice().sort(byUpdated).map(listed),nextCursor:null};
 }
 if(pathname==='/api/assignments/files')return params.has('request')?{files:params.get('request').endsWith('1')?[{key:'work-request/x/1',name:'brief-reference.pdf',size:182000,type:'application/pdf',owner:ME.email,at:new Date(Date.now()-86400000).toISOString(),url:'#'}]:[]}:{__status:404,body:{error:'File unavailable.'}};
 if(pathname==='/api/private-uploads')return {enabled:true};
 if(pathname==='/api/work/ownership'&&params.get('view')==='sent')return historical();
 if(pathname==='/api/work/coordination')return coordination();
 if(pathname==='/api/work'&&(params.get('scope')||'personal')==='personal'&&['followups','review'].includes(params.get('attention')))return attentionFeed(params.get('attention'));
 return undefined;
};
