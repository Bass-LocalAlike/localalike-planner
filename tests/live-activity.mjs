import assert from 'node:assert/strict';
import {saveAssignment,queue} from '../lib/workforce/service.ts';
import {encode,decode} from '../lib/workforce/model.ts';
import {ACTIVITY_TTL_MS,activeSession,openMeeting,controlStamp} from '../lib/workforce/activity.ts';
import {officeStatus} from '../app/workforce/office-status.ts';
const names=['Task Description','Task Brief','Assigned To','Related Record Type','Content Reference / Planner Row','Remarks','Deadline','Status'];
const table={sheet:'Tracker',schema:{headers:names,fields:names.map(name=>({name,editable:true}))},rows:[]};
const base={version:1,state:'working',events:[]};
for(const [id,profile,title] of [['C','coordinator','Standing charter — Team Coordinator'],['S','social','Real social work'],['S2','social','Other social work'],['R','research','Real research']])table.rows.push({id,values:names.map(name=>name==='Task Description'?title:name==='Remarks'?encode({...base,profile,...(id==='C'?{agentControls:{social:true,research:true,coordinator:true}}:{})}):name==='Status'?'Not Started':'')});
let writes=0;async function call(body){if(body.action==='v4.studio')return {tables:{Tracker:table}};assert.equal(body.action,'v4.writeRecord');const row=table.rows.find(r=>r.id===body.id);assert.equal(row.values[5],body.expectedValues.Remarks);row.values[5]=body.changes.Remarks;writes++;return {ok:true,id:row.id};}
const owner='bass@localalike.com',worker='worker@example.test',other='other@example.test',epoch=Date.parse('2026-12-03T00:00:00Z');let time=epoch,n=0;const task=id=>queue(table).find(t=>t.id===id);
async function send(id,action,extra={},actor=worker){const body={id,action,requestId:'activity-test-'+(++n),expectedRemarks:task(id).raw,...extra};await saveAssignment(call,body,actor,async()=>true,new Date(time).toISOString());return body;}
await send('S','activity_start',{phase:'working'});let live=task('S').assignment.activity;assert.equal(live.actor,worker);assert.equal(Date.parse(live.expiresAt)-Date.parse(live.heartbeatAt),ACTIVITY_TTL_MS);assert.equal(task('S').taskStatus,'Not Started');
await assert.rejects(()=>send('S','activity_start',{phase:'working'},other),/already active/);
await assert.rejects(()=>send('S2','activity_start',{phase:'working'}),/other session/);
await assert.rejects(()=>send('S','activity_heartbeat',{sessionId:live.id},other),/expired or changed/);
const events=task('S').assignment.events.length;
for(let i=0;i<22;i++){time+=45000;const body=await send('S','activity_heartbeat',{sessionId:live.id,phase:i%2?'thinking':'working'});const before=writes;await saveAssignment(call,body,worker,async()=>true,new Date(time).toISOString());assert.equal(writes,before,'same heartbeat replay must not write twice');}
assert.equal(task('S').assignment.events.length,events,'pulses must not fill permanent task history');assert.equal(task('S').assignment.activityReceipts.length,16);assert.ok(decode(task('S').raw));
const context={control:task('C').assignment,allTasks:queue(table)};assert.equal(officeStatus([task('S')],true,false,time,context).kind,'thinking');assert.equal(officeStatus([task('S')],true,false,time,{...context,sourceAvailable:false}).kind,'unknown');
time+=ACTIVITY_TTL_MS+1;assert.equal(activeSession(task('S').assignment,time),undefined);assert.equal(officeStatus([task('S')],true,false,time,context).kind,'unknown');await assert.rejects(()=>send('S','activity_heartbeat',{sessionId:live.id}),/expired/);
await send('S','activity_end',{sessionId:live.id});assert.ok(decode(task('S').raw),'ending an expired lease must retain a valid assignment');
await assert.rejects(()=>send('C','meeting_open',{participants:['social'],text:'Actual agenda'}),/Marketing Lead/);
await send('C','meeting_open',{participants:['social'],text:'Review the actual draft'},owner);const meeting=task('C').assignment.meeting;assert.ok(openMeeting(task('C').assignment,time));
await assert.rejects(()=>send('R','activity_start',{phase:'meeting',meetingTaskId:'C',meetingId:meeting.id}),/no open invitation/);
await send('S','activity_start',{phase:'meeting',meetingTaskId:'C',meetingId:meeting.id});assert.equal(officeStatus([task('S')],true,false,time,{control:task('C').assignment,allTasks:queue(table)}).kind,'meeting');
await send('C','meeting_close',{meetingId:meeting.id},owner);assert.equal(officeStatus([task('S')],true,false,time,{control:task('C').assignment,allTasks:queue(table)}).kind,'unknown');await assert.rejects(()=>send('S','activity_heartbeat',{sessionId:task('S').assignment.activity.id,phase:'meeting',meetingTaskId:'C',meetingId:meeting.id}),/no open invitation/);
await send('S','activity_end',{sessionId:task('S').assignment.activity.id});await send('S','activity_start',{phase:'working'});await send('S','ask',{text:'Please confirm the genuine decision.'});assert.ok(task('S').assignment.activity.endedAt);assert.equal(officeStatus([task('S')],true,false,time).kind,'waiting');
await send('R','activity_start',{phase:'working'});const old=task('R').assignment.activity;time+=1000;await send('C','setAgent',{profile:'research',enabled:false},owner);assert.equal(officeStatus([task('R')],false,false,time).kind,'offline');await assert.rejects(()=>send('R','activity_heartbeat',{sessionId:old.id}),/off/);time+=1000;await send('C','setAgent',{profile:'research',enabled:true},owner);assert.equal(activeSession(task('R').assignment,time,controlStamp(task('C').assignment,'research')),undefined,'turning back on cannot revive the pre-pause lease');
assert.equal(table.rows.length,4);console.log('PASS live worker activity: expiry, fencing, actor ownership, pulse replay/bounds, source outage, invite-backed meetings, automatic ask end and pause invalidation. No live worker invoked.');
