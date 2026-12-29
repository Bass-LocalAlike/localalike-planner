import assert from 'node:assert/strict';
import {saveAssignment,queue} from '../lib/workforce/service.ts';
import {advance,decode,encode} from '../lib/workforce/model.ts';
const names=['Task Description','Task Brief','Assigned To','Related Record Type','Content Reference / Planner Row','Remarks','Deadline','Status'];
const table={sheet:'Tracker',schema:{headers:names,fields:names.map(name=>({name,editable:true,options:name==='Status'?['Not Started','Completed']:undefined}))},rows:[]};
let writes=0;
async function call(body){
 if(body.action==='v4.studio')return {tables:{Tracker:table}};
 if(body.action==='v3.readRecords')return {headers:['Display Name','Email'],rows:[{values:['Existing member','test@example.invalid']}]};
 assert.equal(body.action,'v4.writeRecord');assert.equal(body.sheet,'Tracker');
 let row=table.rows.find(r=>r.id===body.id);
 if(row&&body.expectedValues)for(const [key,v] of Object.entries(body.expectedValues))assert.equal(row.values[names.indexOf(key)],v,'optimistic write preserved');
 if(!row){row={id:'TEST-T1',row:2,values:names.map(()=> '')};table.rows.push(row);}
 for(const [key,value] of Object.entries(body.changes))row.values[names.indexOf(key)]=value;
 writes++;return {ok:true,id:row.id};
}
const actor='test@example.invalid';
const initial={action:'assign',requestId:'test-assign-001',profile:'social',title:'TEST ONLY: prepare a community travel caption',brief:'Return finished copy and a CTA. No posting.',parentSource:'Project',parentId:'TEST-P1',assignee:'Existing member',startDate:'2026-12-01',deadline:'2026-12-10',nextTaskAction:'Prepare a reviewable draft'};
await assert.rejects(()=>saveAssignment(call,{...initial,profile:'pipeline'},actor,async()=>true),/Complete supervision/);
assert.equal(writes,0,'disabled specialist cannot receive a new assignment');
await assert.rejects(()=>saveAssignment(call,initial,actor,async()=>false),/accessible/);assert.equal(writes,0);
await assert.rejects(()=>saveAssignment(call,{...initial,assignee:'Invented AI account'},actor,async()=>true),/existing/);assert.equal(writes,0);
await assert.rejects(()=>saveAssignment(call,{...initial,deadline:'2026-02-31'},actor,async()=>true),/deadline/);
await saveAssignment(call,initial,actor,async()=>true);assert.equal(writes,1);
await saveAssignment(call,initial,actor,async()=>true);assert.equal(writes,1,'assignment replay cannot duplicate records');
await assert.rejects(()=>saveAssignment(call,{...initial,title:'Changed payload'},actor,async()=>true),/different work/);
const original=queue(table)[0];
await assert.rejects(()=>saveAssignment(call,{action:'approve',id:original.id,requestId:'test-approve-early',expectedRemarks:original.raw,text:'Approve'},'bass@localalike.com',async()=>true),/returned deliverable/);
async function action(name,text,url){const current=queue(table)[0],body={action:name,id:current.id,requestId:'test-'+name+'-'+writes,expectedRemarks:current.raw,text,url};const reporter=['approve','revise'].includes(name)?'bass@localalike.com':actor;await saveAssignment(call,body,reporter,async()=>true);const count=writes;await saveAssignment(call,body,reporter,async()=>true);assert.equal(writes,count,'lost-response replay must not duplicate events');return body;}
await action('message','Prepare a complete caption, not an outline.');
await action('start','Test executor began drafting the supplied brief.');
const stale=queue(table)[0].raw;
await action('submit','Meet the people who make a place feel like home. Travel with curiosity, listen to local stories and leave with a deeper connection. Ask our team about community-led journeys.','https://example.invalid/test-deliverable');
assert.equal(queue(table)[0].assignment.state,'review');
await assert.rejects(()=>saveAssignment(call,{action:'message',id:'TEST-T1',requestId:'test-stale-write',expectedRemarks:stale,text:'Stale'},actor,async()=>true),/changed/);
await action('revise','Make the CTA shorter.');
await action('submit','Discover local stories, one community at a time. Explore community-led journeys with Local Alike.');
await action('approve','Test review accepted. No social publishing authorized.');
const final=queue(table)[0];assert.equal(final.assignment.state,'approved');assert.equal(final.assignment.events.length,7);assert.equal(final.assignment.deliverable.actor,actor);assert.equal(table.rows.length,1);assert.equal(final.taskStatus,'Not Started','workforce review does not change business workflow status');
assert.throws(()=>advance(final.assignment,'block',{text:'no'},actor,'now'),/Approved/);
assert.throws(()=>advance({...final.assignment,state:'working'},'submit',{text:'unsafe',url:'javascript:alert(1)'},actor,'now'),/HTTPS/);
assert.throws(()=>advance({...final.assignment,state:'working',profile:'video'},'submit',{text:'Only an editing plan'},actor,'now'),/playable/);
assert.equal(decode('[AI-WORKFORCE:v1]\n{}'),null);assert.equal(decode('Existing remarks are preserved'),null);
assert.throws(()=>encode({...final.assignment,events:[{at:'now',actor,action:'message',text:'x'.repeat(50000)}]}),/history is full/);
console.log('PASS workforce service: assignment → message → start → deliverable → revision → return → approval; replay, conflicts, parent access, directory and URL boundaries. Synthetic fixture only; not proof of live automation.');

// Real request state transitions and delivery evidence remain separate from preparation.
const {directoryContacts,requestContact,requestEmail}=await import('../lib/workforce/email.ts');
const contacts=directoryContacts({headers:['Display Name','Email'],rows:[{values:['A','a@example.invalid']},{values:['Bass','bass@localalike.com']}]});
assert.equal(requestContact('A',contacts).email,'bass@localalike.com');
assert.equal(requestContact('A',[...contacts,contacts[0]]),null,'ambiguous names block delivery');
assert.equal(requestContact('Missing',contacts),null);
assert.equal(requestContact('A',[...contacts,{name:'Another person',email:'a@example.invalid'}]).email,'bass@localalike.com','owner explicitly confirmed central routing for all Local Alike tasks');
assert.equal(requestContact('Bow',[{name:'Bow',email:''}]).email,'bass@localalike.com','missing personal email does not block confirmed central routing');
let coordinator={version:1,profile:'coordinator',state:'working',events:[],request:{department:'Projects',recipient:'A',stage:'requested'}};
const task={id:'TEST-DATA',title:'TEST ONLY: source request',brief:'Provide the source and confirmed date.',deadline:'2026-12-01',assignee:'A',assignment:coordinator};
const draft=requestEmail(task,contacts,'2026-12-01T10:00:00Z');
assert.equal(draft.to,'bass@localalike.com');assert.equal(draft.canSend,true);assert.equal(coordinator.request.email,undefined,'preparing never records a send');
assert.throws(()=>advance(coordinator,'verify',{text:'Unreceived',url:'https://example.invalid/source'},actor,'2026-12-01T10:00:00Z'),/received/);
assert.throws(()=>advance(coordinator,'submit',{text:'Done'},actor,'2026-12-01T10:00:00Z'),/Verify/);
const sent={text:'Actual test provider receipt (synthetic fixture only)',providerMessageId:'test-message-1',providerThreadId:'test-thread-1',senderEmail:'bass@localalike.com',recipientEmail:'bass@localalike.com',emailKind:'request'};
coordinator=advance(coordinator,'recordEmailSent',sent,actor,'2026-11-30T16:00:00Z');
assert.equal(coordinator.request.email.sentCount,1);
assert.equal(requestEmail({...task,assignment:coordinator},contacts,'2026-12-01T17:01:00Z').canSend,true,'Bangkok Dec 2 allows overdue follow-up even while UTC is Dec 1');
assert.equal(requestEmail({...task,assignment:coordinator},contacts,'2026-12-01T16:59:00Z').canSend,false,'Bangkok deadline day has not ended');
assert.equal(requestEmail({...task,assignee:'Bass',assignment:coordinator},contacts,'2026-12-02T18:00:00Z').canSend,false,'recipient changes require reconciliation');
assert.throws(()=>advance(coordinator,'recordEmailSent',{...sent,emailKind:'followup'},actor,'2026-12-02T18:00:00Z'),/already recorded/);
for(let n=2;n<=3;n++)coordinator=advance(coordinator,'recordEmailSent',{...sent,emailKind:'followup',providerMessageId:'test-message-'+n},actor,`2026-12-0${n}T18:00:00Z`);
assert.equal(requestEmail({...task,assignment:coordinator},contacts,'2026-12-05T18:00:00Z').canSend,false,'two follow-ups then escalation');
assert.throws(()=>advance(coordinator,'recordEmailSent',{...sent,emailKind:'followup',providerMessageId:'test-message-4'},actor,'2026-12-05T18:00:00Z'),/Escalate/);
coordinator=advance(coordinator,'recordEmailUnknown',{text:'Uncertain acknowledgement'},actor,'2026-12-05T18:00:00Z');
assert.match(requestEmail({...task,assignment:coordinator},contacts).blocked,/uncertain/);
coordinator=advance(coordinator,'receive',{text:'Actual reply received; contents unchecked'},actor,'2026-12-05T18:00:00Z');
assert.equal(coordinator.request.stage,'received');
assert.throws(()=>advance(coordinator,'verify',{text:'Checked'},actor,'2026-12-05T18:00:00Z'),/source link/);
coordinator=advance(coordinator,'verify',{text:'Compared the reply with its original source',url:'https://example.invalid/source'},actor,'2026-12-05T18:00:00Z');
coordinator=advance(coordinator,'submit',{text:'Verified data and source returned to Bass'},actor,'2026-12-05T18:00:00Z');
assert.equal(coordinator.state,'review');
assert.throws(()=>advance(coordinator,'followup',{text:'Another reminder'},actor,'2026-12-06T18:00:00Z'),/closed or verified/);
const quality={version:1,profile:'quality',state:'working',events:[],ciSourceUrl:'https://example.invalid/ci'};
assert.throws(()=>advance(quality,'submit',{text:'Pass',qualityDecision:'pass'},actor,'now'),/reviewed creative/);
assert.throws(()=>advance({...quality,ciSourceUrl:undefined},'submit',{text:'Pass',qualityDecision:'pass',url:'https://example.invalid/art'},actor,'now'),/CI source/);
const review=advance(quality,'submit',{text:'Evidence-based corrections to A’s asset',qualityDecision:'changes_requested',url:'https://example.invalid/art'},actor,'now');
assert.equal(review.state,'review');assert.equal(review.qualityReview.decision,'changes_requested');assert.equal(decode(encode(review)).profile,'quality');
assert.equal(decode(encode({...quality,profile:'video',ciSourceUrl:undefined})).profile,'video','historical video remains readable');
await assert.rejects(()=>saveAssignment(call,{...initial,requestId:'test-retired-video',profile:'video'},actor,async()=>true),/profile/);
await assert.rejects(()=>saveAssignment(call,{...initial,requestId:'test-data-no-date',deadline:'',profile:'coordinator',requestDepartment:'Projects'},actor,async()=>true),/deadline/);
await assert.rejects(()=>saveAssignment(call,{...initial,requestId:'test-quality-no-ci',profile:'quality'},actor,async()=>true),/CI/);
console.log('PASS coordinator directory/email evidence, Bangkok deadlines, duplicate receipts, capped follow-ups, received/verified gates, quality CI/assets and retained video history. Synthetic only; no email sent.');
// Server receipt attribution must use the explicit shared mailbox, not a supplied personal address.
const emailAssignment={version:1,profile:'coordinator',state:'working',events:[],request:{department:'Test',recipient:'Existing member',stage:'requested'}};
table.rows[0].values[names.indexOf('Remarks')]=encode(emailAssignment);
const sharedCurrent=queue(table)[0];
const receiptBody={action:'recordEmailSent',id:sharedCurrent.id,requestId:'test-shared-routing',expectedRemarks:sharedCurrent.raw,text:'Synthetic Gmail receipt only',providerMessageId:'test-central-message',senderEmail:'bass@localalike.com',recipientEmail:'personal@example.invalid',emailKind:'request'};
await assert.rejects(()=>saveAssignment(call,receiptBody,actor,async()=>true),/current unique planner recipient/);
await saveAssignment(call,{...receiptBody,recipientEmail:'bass@localalike.com'},actor,async()=>true);
assert.equal(queue(table)[0].assignment.request.email.to,'bass@localalike.com');
console.log('PASS owner-confirmed central mailbox retains named ownership and rejects mismatched receipt attribution. Synthetic only.');

assert.deepEqual(directoryContacts({headers:['Display Name','Active Members','Email','Status'],rows:[{values:['Stale','Canonical','real@example.invalid','Active']},{values:['Old','Inactive','old@example.invalid','Inactive']}]}),[{name:'Canonical',email:'real@example.invalid'}],'workforce uses the canonical active assignment roster');

// Owner controls and question replies must remain safe through replay and conflicts.
const {agentEnabled,controlTask,pendingQuestions}=await import('../lib/workforce/controls.ts');
const control={version:1,profile:'coordinator',state:'queued',events:[]};
const controlRow={id:'TEST-CONTROL',row:3,values:names.map(name=>name==='Task Description'?'Standing charter — Team Coordinator':name==='Remarks'?encode(control):name==='Related Record Type'?'Project':name==='Content Reference / Planner Row'?'TEST-P1':'')};
table.rows.push(controlRow);
assert.equal(agentEnabled('social',control),true);
assert.equal(agentEnabled('ads',control),false);
const toggle={action:'setAgent',id:'TEST-CONTROL',profile:'social',enabled:false,requestId:'test-toggle-off-001',expectedRemarks:encode(control)};
await assert.rejects(()=>saveAssignment(call,toggle,actor,async()=>true),/Only an Admin/);
await assert.rejects(()=>saveAssignment(call,{...toggle,enabled:true,profile:'costing'},'bass@localalike.com',async()=>true),/active supervision/);
await saveAssignment(call,toggle,'bass@localalike.com',async()=>true);
const countBeforeReplay=writes;await saveAssignment(call,toggle,'bass@localalike.com',async()=>true);assert.equal(writes,countBeforeReplay);
assert.equal(agentEnabled('social',controlTask(queue(table)).assignment),false);
table.rows.push({id:'TEST-PAUSED-SOCIAL',row:4,values:names.map(name=>name==='Task Description'?'Paused execution test':name==='Assigned To'?'Existing member':name==='Remarks'?encode({version:1,profile:'social',state:'queued',events:[]}):name==='Related Record Type'?'Project':name==='Content Reference / Planner Row'?'TEST-P1':'')});
const currentSocial=queue(table).find(t=>t.id==='TEST-PAUSED-SOCIAL');
await assert.rejects(()=>saveAssignment(call,{action:'start',id:currentSocial.id,requestId:'test-paused-start',expectedRemarks:currentSocial.raw,text:'Attempt execution'},actor,async()=>true),/agent is off/);
await assert.rejects(()=>saveAssignment(call,{...toggle,requestId:'test-stale-toggle',enabled:true},'bass@localalike.com',async()=>true),/changed/);
const question1=advance(control,'ask',{text:'Who owns the confirmed campaign report?'},actor,'2026-12-02T10:00:00Z');
const question2=advance(question1,'ask',{text:'What deadline has the data owner agreed?'},actor,'2026-12-02T10:01:00Z');
const first=pendingQuestions(question2)[0];
const answered=advance(question2,'answer',{text:'Use the existing project owner.',questionRef:first.ref},'bass@localalike.com','2026-12-02T10:02:00Z');
assert.equal(pendingQuestions(answered).length,1);assert.equal(answered.state,'queued','reply does not approve or execute');
assert.throws(()=>advance(answered,'answer',{text:'repeat',questionRef:first.ref},actor,'2026-12-02T10:03:00Z'),/already answered/);
assert.throws(()=>advance(answered,'answer',{text:'invented',questionRef:'not-a-question'},actor,'2026-12-02T10:03:00Z'),/unavailable/);
const definition={version:1,profile:'quality',purpose:'definition_review',state:'working',events:[]};
const proposal=advance(definition,'submit',{text:'Proposed brief, acceptance criteria and unresolved questions.'},actor,'2026-12-02T10:04:00Z');
assert.equal(proposal.state,'review');assert.equal(proposal.qualityReview,undefined,'brief improvement is not a quality pass');
assert.equal(decode(encode(proposal)).purpose,'definition_review');
console.log('PASS owner-only agent controls, paused execution gate, optimistic/replayed toggles, independent question replies and definition-only review.');

{
const {reviewPackets}=await import('../lib/workforce/review.ts');
const returned=(id,profile,parentId,state='review')=>({id,title:'A real proposal '+id,parentId,parentSource:'Project',assignment:{version:1,profile,state,events:[],deliverable:{text:'A returned result',url:'',actor,at:'2026-12-02T10:00:00Z'}}});
const primary=returned('DEMO-PLAN','social','DEMO-PROJECT'),research=returned('DEMO-RESEARCH','research','DEMO-PROJECT'),quality=returned('DEMO-QUALITY','quality','DEMO-PROJECT');
let packets=reviewPackets([primary,research,quality,{...primary,id:'DEMO-TEST',title:'TEST ONLY — retained history'},{...primary,id:'DEMO-CHARTER',title:'Standing charter — retained'}]);
assert.equal(packets.length,3);assert.deepEqual(packets[0].support.map(t=>t.id),['DEMO-RESEARCH','DEMO-QUALITY']);
assert.equal(reviewPackets([primary,research,{...quality,parentId:'OTHER'}]).length,3,'unrelated parent evidence is not attached');
assert.equal(reviewPackets([primary,{...primary,id:'OTHER-PLAN'},research]).length,3,'separate deliverables on the same project are not hidden');
assert.equal(reviewPackets([{...primary,assignment:{...primary.assignment,state:'approved'}},research,quality]).filter(p=>p.primary.assignment.state==='review').length,2,'approving a proposal does not implicitly approve its separately returned supporting reports');
assert.equal(reviewPackets([returned('NO-PARENT','social',''),returned('NO-PARENT-REPORT','research','')]).length,2,'missing relationships are never guessed');
assert.equal(queue(table).find(t=>t.id==='TEST-CONTROL').parentSource,'Project');
assert.equal(reviewPackets([{...primary,parentSource:undefined},{...research,parentSource:undefined}]).length,2,'unknown parent types do not merge work');
console.log('PASS review packets: real returned work discoverable, exact-parent reports, separate proposals retained, archived tests suppressed without deletion.');

}

// A full standing record must not break the single chat or duplicate a lost reply.
const chatRoot={id:'T900',row:900,values:names.map(()=> '')};
chatRoot.values[names.indexOf('Task Description')]='Standing charter — Team Coordinator';
chatRoot.values[names.indexOf('Assigned To')]='Existing member';
chatRoot.values[names.indexOf('Related Record Type')]='Project';
chatRoot.values[names.indexOf('Content Reference / Planner Row')]='TEST-P1';
chatRoot.values[names.indexOf('Remarks')]=encode({version:1,profile:'coordinator',state:'queued',agentControls:{ads:false},events:[{action:'message',actor,at:'2026-12-01T00:00:00Z',text:'x'.repeat(27400)}]});
const originalRoot=chatRoot.values[names.indexOf('Remarks')],chatTable={...table,rows:[chatRoot]};let chatWrites=0;
async function chatCall(body){
 if(body.action==='v4.studio')return {tables:{Tracker:chatTable}};
 assert.equal(body.action,'v4.writeRecord');
 let row=chatTable.rows.find(r=>r.id===body.id);
 if(row)for(const [key,v]of Object.entries(body.expectedValues||{}))assert.equal(row.values[names.indexOf(key)],v);
 if(!row){row={id:'T'+(901+chatWrites),row:901+chatWrites,values:names.map(()=> '')};chatTable.rows.push(row);}
 for(const [key,v]of Object.entries(body.changes))row.values[names.indexOf(key)]=v;
 chatWrites++;return {ok:true,id:row.id};
}
const chatBody={action:'chat',id:'T900',requestId:'chat-full-history-001',text:'A real new request. '.repeat(80)};
await assert.rejects(()=>saveAssignment(chatCall,chatBody,actor,async()=>false),/access/);
const chatResult=await saveAssignment(chatCall,chatBody,actor,async()=>true,'2026-12-03T00:00:00Z');
assert.equal(chatTable.rows.length,2);assert.notEqual(chatResult.id,'T900');
assert.equal(chatRoot.values[names.indexOf('Remarks')],originalRoot,'never trim or overwrite the standing scope/history');
const continuation=queue(chatTable).find(t=>t.id!==chatRoot.id);
assert.equal(continuation.assignment.conversationRootId,'T900');assert.equal(continuation.assignment.profile,'coordinator');assert.equal(continuation.assignment.agentControls,undefined,'continuation cannot replace controls');
await saveAssignment(chatCall,chatBody,actor,async()=>true);assert.equal(chatWrites,1,'lost acknowledgement reuses the same source record');
await saveAssignment(chatCall,{...chatBody,requestId:'chat-next-message-002',text:'Next message'},actor,async()=>true,'2026-12-03T00:01:00Z');
assert.equal(chatTable.rows.length,2);assert.equal(queue(chatTable).find(t=>t.id===continuation.id).assignment.events.length,2);
await assert.rejects(()=>saveAssignment(chatCall,{...chatBody,id:continuation.id,requestId:'chat-reject-root-003'},actor,async()=>true),/standing conversation/);
console.log('PASS full chat rolls over without trimming history, changing controls, inventing business work, bypassing parent access or duplicating retries.');
// Reserve space above the normal conversation rollover for decisions on old questions.
const nearCapacity={version:1,profile:'coordinator',state:'working',events:[{at:'2026-01-01T00:00:00Z',actor,action:'message',text:'x'.repeat(27900)}]};
assert.ok(encode(nearCapacity).length>28000);assert.throws(()=>encode(nearCapacity,28000),/history is full/);
