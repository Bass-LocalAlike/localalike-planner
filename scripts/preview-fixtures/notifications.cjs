// Synthetic bell-inbox data: /api/task-notifications, /api/work/responsibilities (notices, single follow-up, list)
// and /api/external-reviews (notices, sent/all list, single review). Nobody here is a real person.
const {ME,PEOPLE,day,iso}=require('./people.cjs');
const byName=name=>PEOPLE.find(p=>p.name.startsWith(name));
const niran=byName('Niran'),ploy=byName('Ploy'),krit=byName('Krit'),anong=byName('Anong');
const hex=n=>n.toString(16).padStart(32,'0');

/** Marketing-task and AI-teammate notices (the "legacy" inbox source). */
function taskNotifications(){
 const notices=[
  {id:'preview-task-901:question:q1:v1',threadId:'preview-task-901:question:q1',taskId:'preview-task-901',questionRef:'q1',profile:'social',kind:'question',category:'needs',tone:'question',title:'Needs your answer · Which photo set should lead the New Year post?',detail:'Milo has two approved photo sets for the Mae Kampong post and needs you to choose one before scheduling.',href:'/ai-workforce?task=preview-task-901',overdue:false,deadline:iso(1,17,0),deadlineLabel:'Reply deadline',deadlineReason:'The post is scheduled for the morning after; design needs half a day to finish the carousel.',lateConsequence:'The post moves to the following week’s slot.',read:false},
  {id:'preview-task-902:approval:v3',threadId:'preview-task-902:approval',taskId:'preview-task-902',profile:'research',kind:'approval',category:'needs',tone:'approval',title:'Ready for your review · สรุปแนวโน้มการท่องเที่ยวชุมชน ไตรมาส 1',detail:'Atlas finished the research summary. Review the findings and approve or ask for a revision.',href:'/ai-workforce?task=preview-task-902',overdue:false,read:false},
  {id:'preview-task-903:question:q2:v2',threadId:'preview-task-903:question:q2',taskId:'preview-task-903',questionRef:'q2',profile:'ads',kind:'overdue',category:'needs',tone:'question',title:'Answer overdue · Confirm the daily budget cap for the retargeting campaign across Facebook, Instagram and LINE Ads',detail:'Max is waiting for the budget cap before the campaign can be drafted.',href:'/ai-workforce?task=preview-task-903',overdue:true,deadline:iso(-1,12,0),deadlineLabel:'Reply deadline',read:true},
  {id:'preview-task-77:task:v1',threadId:'preview-task-77:task',taskId:'preview-task-77',kind:'reminder',category:'updates',tone:'update',title:'Key visual — Songkran early-bird campaign',detail:'Due tomorrow. '+ploy.name+' updated the status to Review.',href:'/studio?item='+encodeURIComponent('Tracker:preview-task-77'),overdue:false,read:false},
  {id:'preview-task-904:update:v1',threadId:'preview-task-904:update',taskId:'preview-task-904',profile:'quality',kind:'result',category:'updates',tone:'blocker',title:'ตรวจความสอดคล้องของแบรนด์: โบรชัวร์ทริปสุโขทัย',detail:'Clara found two logo-spacing issues and stopped before export.',href:'/ai-workforce?task=preview-task-904',overdue:false,read:true},
 ];
 const history=[
  {id:'preview-task-880:update:v1',threadId:'preview-task-880:update',taskId:'preview-task-880',profile:'coordinator',kind:'result',category:'updates',tone:'update',title:'Weekly plan prepared',detail:'Ari prepared last week’s plan. It has since been replaced.',href:'/ai-workforce?task=preview-task-880',overdue:false,read:true,history:true,dismissed:true,restoreable:true},
  {id:'preview-task-52:task:v1',threadId:'preview-task-52:task',taskId:'preview-task-52',kind:'reminder',category:'updates',tone:'update',title:'New Year website banner',detail:'Reminder deferred.',href:'/studio?item='+encodeURIComponent('Tracker:preview-task-52'),overdue:false,read:true,history:true,dismissed:false,restoreable:true,deferredUntil:iso(2,9,0)},
 ];
 return {notices,history,syncAvailable:true};
}
/** Notices from the native work/assignment tables. */
function workNotices(){
 const n=(i,kind,title,detail,href,extra={})=>({id:'work:'+hex(i),threadId:'work:'+hex(i),taskId:'TASK-preview-'+String(i).padStart(4,'0'),kind:kind==='review'?'approval':'result',category:['review','followup','acceptance','unassigned','progress','extension'].includes(kind)?'needs':'updates',tone:kind==='review'?'approval':kind==='blocker'?'blocker':kind==='overdue'?'overdue':'update',title,detail,href,overdue:kind==='overdue',read:false,...extra});
 return {notices:[
  n(13,'review','กระทบยอดค่าใช้จ่ายงานอีเวนต์เดือนพฤศจิกายน','The current submitted work needs your review.','/my-tasks?task=TASK-preview-0013'),
  n(10,'followup','รายชื่อลูกค้าองค์กรสำหรับแคมเปญ CSR ปีหน้า','Your follow-up is due.','/my-tasks?task=TASK-preview-0010'),
  n(12,'blocker','Confirm vegetarian menus with three Local Aroi kitchens','A blocker was reported.','/my-tasks?task=TASK-preview-0012'),
  n(11,'overdue','Exhibition booth brief — Thailand Travel Mart','The execution deadline has passed.','/my-tasks?task=TASK-preview-0011',{read:true}),
  n(15,'completed','Update the staff directory photos','The execution work is complete.','/my-tasks?task=TASK-preview-0015',{read:true}),
 ],history:[
  n(17,'cancelled','Pilot route scouting — cancelled with the season change','The original work changed.','/my-tasks?task=TASK-preview-0017',{read:false,history:true,dismissed:true,restoreable:true}),
 ]};
}
function workItem(ref){const id=ref.replace(/^[^:]*:/,'')||'preview';return {key:'local:task:'+id,kind:'work.task',label:'Task',department:'marketing',title:'Linked work · '+id,status:'In progress',owner:niran.name,ownerEmail:niran.email,start:day(3),end:day(3),progress:40,priority:'Normal',source:{system:'Local Alike',table:'Tasks',id,href:'/my-tasks?task='+encodeURIComponent(id)}};}
function followupFor(ref,i=0){const modes=[{mode:'deadline',reminders:true},{mode:'before',days:2,reminders:true},{mode:'recurring',at:iso(-7,9,0),intervalDays:7,reminders:false}];return {id:'FU-preview-'+String(i+1).padStart(3,'0'),ref,owner:ME.email,revision:2,schedule:modes[i%3],status:i%4===3?'paused':'active',lastAt:i%2?iso(-5,10,0):'',nextAt:i%4===3?'':iso(i-1,9,0),createdAt:iso(-10,9,0),updatedAt:iso(-2,9,0)};}
const hash=text=>[...text].reduce((sum,ch)=>(sum*31+ch.charCodeAt(0))>>>0,7);
function readFollowup(ref){const has=hash(ref)%2===0;return {actorEmail:ME.email,item:workItem(ref),followup:has?followupFor(ref,hash(ref)%3):null,history:has?[{action:'schedule',details_json:'{}',recorded_at:iso(-10,9,0)}]:[]};}
const followupList=()=>({followups:['request:REQ-preview-0003','request:REQ-preview-0010','request:REQ-preview-0020','sales-master:SALES PIPELINE:BK-PREVIEW-204'].map((ref,i)=>({item:{...workItem(ref),responsibility:'followup',originalRef:ref},followup:followupFor(ref,i)}))});

function review(i,o){
 const id='REV-preview-'+String(i).padStart(3,'0'),values={Title:o.title,Status:o.status||'Waiting for approval','Publish date':day(o.due)},rounds=Array.from({length:o.rounds||1},(_,n)=>({id:id+'-round-'+(n+1),number:n+1,version:'v'+(n+1)+'-'+hex(i*16+n).slice(-12),at:iso(-6+n*2,10,0),values,reviewers:o.reviewers,rule:o.rule||'all',conditions:o.conditions||[]})),current=rounds.at(-1);
 return {id,revision:rounds.length+1,itemId:id+'-item',grantId:id+'-grant',type:o.type||'marketing.Planner',recordId:o.recordId,title:o.title,state:o.state,conflicting:false,rule:o.rule||'all',goal:o.goal||'approve',reviewers:o.reviewers,deadline:iso(o.due,17,0),instructions:o.instructions||'Please check the wording, dates and prices, then approve or request changes.',conditions:o.conditions||[],version:current.version,roundNumber:current.number,roundId:current.id,submittedAt:current.at,decisions:(o.decisions||[]).map((d,n)=>({id:id+'-decision-'+(n+1),roundId:rounds[d.round??rounds.length-1].id,reviewer:d.reviewer,decision:d.decision,at:iso(-2+n,15,0),feedback:d.feedback})),rounds,actions:['approve','request-changes','reject'],canDecide:false,canComment:true,canUpload:true,mode:'live',canResubmit:true,canRemind:!['approved','rejected','withdrawn'].includes(o.state),canCopyLink:true,canManage:true,originalHref:o.href,unansweredFeedback:0,sourceVersion:current.version,currentValues:values,owner:o.owner||ME.email,issuer:ME.email,followupOwner:ME.email,allowAgentReminders:false,reminderHours:24,lastReminderAt:o.reminded?iso(-1,9,0):null};
}
const REVIEWS=[
 review(1,{title:'Corporate retreat proposal — Example Bank Foundation',state:'awaiting-review',recordId:'BK-PREVIEW-204',type:'sales-master.booking',href:'/pipeline?booking=BK-PREVIEW-204',due:3,reviewers:['client.reviewer@example.test','procurement@example.test'],conditions:['Prices are valid for 30 days','Dates are tentative until deposit']}),
 review(2,{title:'โบรชัวร์ทริปสุโขทัย ฉบับพันธมิตรต่างประเทศ (ฉบับร่างที่ 2 พร้อมราคาและเงื่อนไขการยกเลิกสำหรับกรุ๊ป 20 ท่านขึ้นไป)',state:'changes-requested',recordId:'preview-post-18',href:'/studio?item='+encodeURIComponent('Planner:preview-post-18'),due:-1,rounds:2,reviewers:['partner.agency@example.test'],rule:'one',decisions:[{reviewer:'partner.agency@example.test',decision:'request-changes',feedback:'Please replace the cover photo and correct the child rate.'}],owner:ploy.email,reminded:true}),
 review(3,{title:'Community fund impact summary',state:'approved',recordId:'preview-post-09',href:'/studio?item='+encodeURIComponent('Planner:preview-post-09'),due:-8,reviewers:['funder.contact@example.test'],rule:'any',goal:'approve',decisions:[{reviewer:'funder.contact@example.test',decision:'approve',feedback:'Approved. Thank you.'}],owner:niran.email}),
 review(4,{title:'Itinerary confirmation — Grade 9 service-learning trip',state:'under-review',recordId:'IT-PREVIEW-077',type:'sales-master.itinerary',href:'/operations-itinerary?booking=BK-PREVIEW-204',due:0,goal:'acknowledge',reviewers:['school.coordinator@example.test','head.teacher@example.test'],instructions:'Please acknowledge the final itinerary and rooming list.',owner:krit.email}),
];
function reviewNotices(){
 const n=(i,r,kind,extra={})=>({id:'external:'+hex(500+i),threadId:'external:'+hex(500+i),taskId:r.id,kind:'result',category:['changes-requested','request-changes','reject','needs-resubmission','expired'].includes(kind)?'needs':'updates',tone:kind==='expired'?'overdue':'update',title:r.title,detail:kind.replaceAll('-',' ')+' · '+r.state,href:'/my-tasks?externalReview='+encodeURIComponent(r.id),deadline:r.deadline,read:false,history:false,restoreable:false,...extra});
 return {notices:[n(1,REVIEWS[1],'request-changes'),n(2,REVIEWS[3],'comment'),n(3,REVIEWS[0],'review-requested',{read:true})],history:[n(4,REVIEWS[2],'review-requested',{read:true,history:true,restoreable:true})],enabled:true,syncAvailable:true};
}

exports.handle=(pathname,params)=>{
 if(pathname==='/api/task-notifications')return taskNotifications();
 if(pathname==='/api/work/responsibilities'){if(params.get('notices')==='1')return workNotices();const ref=params.get('ref');return ref?readFollowup(ref):followupList();}
 if(pathname==='/api/external-reviews'){
  if(params.get('notices'))return reviewNotices();
  if(params.get('id')){const found=REVIEWS.find(r=>r.id===params.get('id'));return found||{__status:404,body:{error:'Review unavailable.'}};}
  return (params.get('mode')||'all')==='sent'?REVIEWS.filter(r=>r.issuer===ME.email):REVIEWS;
 }
 return undefined;
};
