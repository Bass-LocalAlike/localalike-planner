/** Task reminders — same Apps Script project. Sends only after an explicit website click.
 * In Code.gs, after authorizeRequest_(body.secret), dispatch laReminderDispatch_(body)
 * before laV3Dispatch_. The supplied replacement Code.gs already includes this hook.
 * Run setupTaskReminderEmail() AS bass@localalike.com to authorize sending.
 */
var LAR={from:'bass@localalike.com',url:'https://planner.localalike.com/studio?types=Tasks',enabled:'LA_TASK_REMINDERS_ENABLED',log:'Task Reminder Log'};
function larNorm_(v){return String(v||'').trim().toLowerCase().replace(/\s+/g,' ');}
function larEmail_(v){var s=String(v||'').trim();return /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(s)?s:'';}
function larSender_(){return larNorm_(Session.getEffectiveUser().getEmail())===LAR.from;}
function setupTaskReminderEmail(){
 if(!larSender_())throw new Error('Run and deploy as bass@localalike.com. No other sending identity is allowed.');
 MailApp.getRemainingDailyQuota(); // requests only the send-mail permission; never sends a test email
 PropertiesService.getScriptProperties().setProperty(LAR.enabled,'true');
 Logger.log('Reminders enabled for Bass. No email was sent. Deploy a new version of the EXISTING web app.');
}
function disableTaskReminderEmail(){PropertiesService.getScriptProperties().deleteProperty(LAR.enabled);}
function laReminderDispatch_(body){
 if(body.action==='v4.reminderPreview')return larPreview_(body);
 if(body.action==='v4.sendReminder')return larSend_(body);
 return null;
}
function larRead_(name){var sheet=laSpreadsheet_().getSheetByName(name);if(!sheet)throw new Error('Missing sheet: '+name);var width=sheet.getLastColumn(),count=Math.max(0,sheet.getLastRow()-1);return {sheet:sheet,headers:sheet.getRange(1,1,1,width).getDisplayValues()[0],rows:count?sheet.getRange(2,1,count,width).getValues():[]};}
function larValue_(table,row,name){var i=laV2HeaderIndex_(table.headers,name);return i<0?'':row[i];}
function larDate_(v){if(v instanceof Date&&!isNaN(v.getTime()))return Utilities.formatDate(v,'Asia/Bangkok','yyyy-MM-dd');var s=String(v||'').trim();return /^\d{4}-\d{2}-\d{2}$/.test(s)?s:'';}
function larToday_(){return Utilities.formatDate(new Date(),'Asia/Bangkok','yyyy-MM-dd');}
function larOverdue_(table,row){var status=larNorm_(larValue_(table,row,'Status')),deadline=larDate_(larValue_(table,row,'Deadline'));return ['completed','done','cancelled','canceled'].indexOf(status)<0&&deadline&&deadline<larToday_();}
function larFind_(table,id){var rows=table.rows.filter(function(row){return String(larValue_(table,row,'Task ID')).trim()===String(id).trim();});if(rows.length!==1)throw new Error('Refresh: task ID is missing or duplicated.');return rows[0];}
function larTeam_(){var table=larRead_('Team Directory');return table.rows.map(function(row){return {name:String(larValue_(table,row,'Display Name')||'').trim(),email:larEmail_(larValue_(table,row,'Email')||larValue_(table,row,'Email Address'))};}).filter(function(p){return p.name&&p.email;});}
function larContext_(body){
 var table=larRead_('Tracker'),row=larFind_(table,body.taskId);if(!larOverdue_(table,row))throw new Error('This task is no longer overdue. Refresh before notifying.');
 var team=larTeam_(),assignee=String(larValue_(table,row,'Assigned To')||'').trim(),matches=team.filter(function(p){return larNorm_(p.name)===larNorm_(assignee);});
 if(matches.length>1)throw new Error('The assignee has multiple directory entries. Resolve the directory first.');
 var to=matches.length===1?matches[0].email:larEmail_(larValue_(table,row,'Assigned Email'));
 var waiting=null;if(body.waitingId){waiting=larFind_(table,body.waitingId);var same=String(larValue_(table,row,'Content Reference / Planner Row'))===String(larValue_(table,waiting,'Content Reference / Planner Row'))&&larNorm_(larValue_(table,row,'Related Record Type'))===larNorm_(larValue_(table,waiting,'Related Record Type'));if(!same||!String(larValue_(table,row,'Content Reference / Planner Row')).trim())throw new Error('The task relationship changed. Refresh the records.');}
 var stored=PropertiesService.getScriptProperties().getProperty('LA_TASK_ASSIGNER_'+body.taskId),assigner=null;try{assigner=stored?JSON.parse(stored):null;}catch(e){}
 return {table:table,row:row,waiting:waiting,team:team,assignee:assignee,to:to,assigner:assigner,title:String(larValue_(table,row,'Task Description')||body.taskId),deadline:larDate_(larValue_(table,row,'Deadline'))};
}
function larLog_(){return laSpreadsheet_().getSheetByName(LAR.log);}
function larLogRows_(){var sheet=larLog_();return sheet&&sheet.getLastRow()>1?sheet.getRange(2,1,sheet.getLastRow()-1,10).getValues():[];}
function larLast_(taskId){var rows=larLogRows_().filter(function(row){return String(row[1])===String(taskId);});return rows.length?rows[rows.length-1]:null;}
function larFooter_(assigner){return 'Thank you,\n'+assigner+'\n\nThis automated reminder is sent from Bass’s email on behalf of the task assigner. Please update your task in Planner rather than replying to this email.';}
function larPreview_(body){
 if(!larEmail_(body.actorEmail))throw new Error('Authenticated requester is required.');
 var c=larContext_(body),name=c.assigner&&c.assigner.name||'',email=c.assigner&&c.assigner.email||'',days=Math.floor((Date.parse(larToday_()+'T12:00:00Z')-Date.parse(c.deadline+'T12:00:00Z'))/86400000),last=larLast_(body.taskId),uncertain=last&&['Sending','Unknown'].indexOf(String(last[6]))>=0;
 var enabled=PropertiesService.getScriptProperties().getProperty(LAR.enabled)==='true'&&larSender_(),draftId=Utilities.getUuid();
 var message='Hi '+(c.assignee||'[Name]')+',\n\n“'+c.title+'” was due on '+c.deadline+' and is '+days+' '+(days===1?'day':'days')+' overdue. It is still marked incomplete.\n\n'+(c.waiting?'The next task, “'+larValue_(c.table,c.waiting,'Task Description')+'”, is waiting on this work.\n\n':'')+'Please update the task status if it’s finished. If you need more time, please revise the deadline and add a short note so the team can adjust.\n\nOpen Task Management:\n'+LAR.url+'\n\n'+larFooter_(name||'[Assigner’s name]');
 CacheService.getScriptCache().put('LAR_DRAFT_'+draftId,JSON.stringify({taskId:String(body.taskId),waitingId:String(body.waitingId||''),actor:larNorm_(body.actorEmail),to:c.to,deadline:c.deadline,assigner:c.assigner,expires:Date.now()+15*60*1000}),900);
 return {ok:true,taskId:body.taskId,waitingId:body.waitingId||'',draftId:draftId,from:LAR.from,to:c.to,assignee:c.assignee,assignerName:name,assignerEmail:email,subject:('[No-Reply] Overdue task — '+c.title).slice(0,250),body:message,team:c.team,sendingAvailable:!!enabled&&!uncertain,lastNotified:last&&last[7]?new Date(last[7]).toISOString():'',lastNotifiedBy:last?String(last[4]):'',setupMessage:uncertain?'A previous sending attempt is unconfirmed. Bass must review Task Reminder Log and Sent mail before another reminder.':!enabled?'Email setup required: Bass must run setupTaskReminderEmail and deploy the reminder handler. No email has been sent.':!c.to?'Assign an owner/email first.':''};
}
function larSend_(body){
 var lock=laLock_();lock.waitLock(30000);
 try{
  if(!larSender_()||PropertiesService.getScriptProperties().getProperty(LAR.enabled)!=='true')throw new Error('Email setup required: sending must be authorized as bass@localalike.com.');
  if(!/^[a-zA-Z0-9_-]{16,100}$/.test(String(body.requestId||'')))throw new Error('A valid request ID is required.');
  var previous=larLogRows_().filter(function(row){return String(row[0])===body.requestId;});
  if(previous.length){if(String(previous[0][4]).toLowerCase()!==larNorm_(body.actorEmail))throw new Error('Request identity mismatch.');if(previous[0][6]==='Sent')return {ok:true,sentAt:new Date(previous[0][7]).toISOString()};throw new Error('This request is unconfirmed. Bass must check Sent mail and Task Reminder Log before retrying.');}
  var cached=CacheService.getScriptCache().get('LAR_DRAFT_'+body.draftId);if(!cached)throw new Error('Draft expired. Open a fresh reminder preview.');var draft=JSON.parse(cached);
  if(draft.actor!==larNorm_(body.actorEmail)||draft.expires<Date.now())throw new Error('Draft expired or requester changed.');
  var c=larContext_({taskId:draft.taskId,waitingId:draft.waitingId});if(!c.to||c.to!==draft.to||c.deadline!==draft.deadline)throw new Error('Task owner or deadline changed. Review a fresh draft.');
  var assigner=draft.assigner||c.team.filter(function(p){return larNorm_(p.email)===larNorm_(body.assignerEmail);})[0];if(!assigner||!larEmail_(assigner.email)||!assigner.name)throw new Error('Choose the actual task assigner before sending.');
  var subject=String(body.subject||''),message=String(body.body||'');if(subject.indexOf('[No-Reply]')!==0||/[\r\n]/.test(subject)||subject.length>250||!message.trim()||message.length>15000)throw new Error('Review the subject and message.');
  if(message.indexOf(LAR.url)<0)message+='\n\nOpen Task Management: '+LAR.url;
  if(message.indexOf(larFooter_(assigner.name))<0)message+='\n\n'+larFooter_(assigner.name);
  var last=larLast_(draft.taskId);if(last&&['Sending','Unknown'].indexOf(String(last[6]))>=0)throw new Error('A previous reminder is unconfirmed. Check Task Reminder Log first.');if(last&&last[7]&&Date.now()-new Date(last[7]).getTime()<60000)throw new Error('This task was just notified. Check Last notified before sending again.');
  if(MailApp.getRemainingDailyQuota()<1)throw new Error('Bass’s daily sending quota is exhausted.');
  var sheet=larLog_();if(!sheet){sheet=laSpreadsheet_().insertSheet(LAR.log);sheet.getRange(1,1,1,10).setValues([['Request ID','Task ID','Recipient','Sender','Requested By','Started At','Status','Sent At','Waiting Task ID','Error']]);sheet.setFrozenRows(1);}
  var logRow=sheet.getLastRow()+1;sheet.getRange(logRow,1,1,10).setValues([[body.requestId,draft.taskId,c.to,LAR.from,body.actorEmail,new Date(),'Sending','',draft.waitingId,'']]);SpreadsheetApp.flush();
  try{MailApp.sendEmail({to:c.to,subject:subject,body:message,name:'Bass · Planner reminders',replyTo:assigner.email});var at=new Date();sheet.getRange(logRow,7,1,2).setValues([['Sent',at]]);SpreadsheetApp.flush();return {ok:true,sentAt:at.toISOString()};}
  catch(error){sheet.getRange(logRow,7).setValue('Unknown');sheet.getRange(logRow,10).setValue(String(error.message||error).slice(0,500));SpreadsheetApp.flush();throw new Error('Sending was not confirmed. Bass must check Sent mail and Task Reminder Log before retrying.');}
 }finally{lock.releaseLock();}
}
/** Hook after website task creation/reassignment, before readiness checks. */
function laReminderAfterWrite_(body,result){
 if(!result||result.ok===false||!larEmail_(body.actorEmail))return;
 var task=body.sheet==='Tracker'||body.action==='v3.createTrackerTask';if(!task||!result.id)return;
 var props=PropertiesService.getScriptProperties(),key='LA_TASK_ASSIGNER_'+result.id;
 if(result.created||body.changes&&Object.prototype.hasOwnProperty.call(body.changes,'Assigned To'))props.setProperty(key,JSON.stringify({name:String(body.actorName||body.actorEmail),email:body.actorEmail}));
}
