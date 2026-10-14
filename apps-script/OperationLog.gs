/** LOCAL ALIKE — Tracker → Operation Log automation
 * Add as a NEW file named OperationLog.gs in the same Apps Script project.
 * Requires Code.gs functions: laSpreadsheet_, laLock_, laAssignIdsUnlocked_.
 * The script does not overwrite formula columns F or J in Operation Log.
 * No incidents are invented for historical changes.
 */
var OL = {
  tracker:'Tracker', log:'Operation Log',
  snapshotPrefix:'LA_OL_TRACKER_',
  statusDone:['completed','done'],
  revision:['revision required','revision','needs revision'],
  returned:['returned','reopened','re-opened','rebound','returned task'],
  maxEditRows:100
};
function olKey_(taskId){return OL.snapshotPrefix+String(taskId);}
function olDate_(v){
  if(!v)return '';
  var d=v instanceof Date?v:new Date(v);
  return isNaN(d.getTime())?'':Utilities.formatDate(d,Session.getScriptTimeZone(),'yyyy-MM-dd');
}
function olSnap_(row){
  var headers=getHeaders_(laSpreadsheet_().getSheetByName(OL.tracker),1);
  function value(name){var i=laV2HeaderIndex_(headers,name);return i<0?'':row[i];}
  return {id:String(value('Task ID')||'').trim(),content:String(value('Content Reference / Planner Row')||'').trim(),
    relatedType:String(value('Related Record Type')||'').trim(),assigned:String(value('Assigned To')||'').trim(),
    deadline:olDate_(value('Deadline')),status:String(value('Status')||'').trim(),completed:olDate_(value('Completed Date'))};
}
function olReadSnapshot_(id){
  var value=PropertiesService.getScriptProperties().getProperty(olKey_(id));
  if(!value)return null;
  try{return JSON.parse(value);}catch(e){return null;}
}
function olSaveSnapshot_(snapshot){
  PropertiesService.getScriptProperties().setProperty(olKey_(snapshot.id),JSON.stringify(snapshot));
}
function olStatus_(s){return String(s||'').trim().toLowerCase();}
function olContains_(values,s){return values.indexOf(olStatus_(s))>=0;}
function olDays_(a,b){
  if(!a||!b)return 0;
  return Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000);
}
/** Find a free incident row by actual incident fields, not getLastRow().
 * Formula-driven columns F and J may extend through 1000+ rows.
 * A:E are enough to detect existing incident data; we also check G:I and K:Q
 * to avoid writing over partially populated rows.
 */
function olNextAvailableLogRow_(sheet) {
  var last = Math.max(2, sheet.getLastRow());
  var chunk = 300;
  for (var start = 2; start <= last; start += chunk) {
    var count = Math.min(chunk, last - start + 1);
    var data = sheet.getRange(start, 1, count, 17).getValues();
    for (var i = 0; i < data.length; i++) {
      var v = data[i];
      var occupied = false;
      for (var c = 0; c < 17; c++) {
        if (c === 5 || c === 9) continue; // F and J: formula outputs
        if (v[c] !== '' && v[c] !== null) { occupied = true; break; }
      }
      if (!occupied) return start + i;
    }
  }
  return last + 1;
}

function olAppendIssue_(tracker, current, type, original, revised, description){
  var log=laSpreadsheet_().getSheetByName(OL.log);
  if(!log)throw new Error('Operation Log tab missing');
  var row=olNextAvailableLogRow_(log);
  if(row>log.getMaxRows())log.insertRowsAfter(log.getMaxRows(),1);
  // A:Q: A LOG ID, B Date, C Content ID, D Task ID, E Type,
  // F Assigned To [ARRAYFORMULA], G Reported By, H Original Deadline,
  // I Revised Deadline, J Delay [ARRAYFORMULA], K Description,
  // L Reason, M Action, N Resolution Status, O Resolved Date,
  // P Impact, Q Remarks.
  log.getRange(row,2,1,4).setValues([[new Date(),current.content,current.id,type]]);
  log.getRange(row,7,1,3).setValues([['',original?new Date(original+'T12:00:00'): '',revised?new Date(revised+'T12:00:00'):'']]);
  log.getRange(row,11,1,7).setValues([[description,'','Review and resolve','Open','','','Automatically created from Tracker']]);
  laAssignIdsUnlocked_(log,row,1);
  return row;
}
function olProcessTrackerRowUnlocked_(sheet,row){
  if(row<2||row>sheet.getLastRow())return {created:0,reason:'out-of-range'};
  var values=sheet.getRange(row,1,1,sheet.getLastColumn()).getValues()[0];
  var now=olSnap_(values);
  if(!now.id)return {created:0,reason:'missing-task-id'};
  var before=olReadSnapshot_(now.id);
  if(!before||before.relatedType===undefined){olSaveSnapshot_(now);return {created:0,reason:'baseline-initialized'};}
  var created=0;
  if(before.deadline&&now.deadline&&olDays_(before.deadline,now.deadline)>0){
    olAppendIssue_(sheet,now,'Deadline Delay',before.deadline,now.deadline,'Task deadline extended (deadline-change incident)');created++;
  }
  if(olStatus_(before.status)!==olStatus_(now.status)){
    if(olContains_(OL.revision,now.status)){
      olAppendIssue_(sheet,now,'Revision Required',before.deadline,now.deadline,'Task moved to revision status');created++;
    }else if(olContains_(OL.returned,now.status)||
      (olContains_(OL.statusDone,before.status)&&!olContains_(OL.statusDone,now.status))){
      olAppendIssue_(sheet,now,'Rebound / Returned Task',before.deadline,now.deadline,'Completed task reopened or returned');created++;
    }
  }
  if(!before.completed&&now.completed&&now.deadline&&olDays_(now.deadline,now.completed)>0){
    olAppendIssue_(sheet,now,'Deadline Delay',now.deadline,now.completed,'Task completed after revised/current deadline (late-completion incident)');created++;
  }
  olSaveSnapshot_(now);
  return {created:created,taskId:now.id};
}
/** Install this additional on-edit trigger once. It coexists with laPermanentIdOnEdit. */
function olInstallTrigger(){
  var ss=laSpreadsheet_();
  ScriptApp.getProjectTriggers().forEach(function(t){
    if(t.getHandlerFunction()==='olTrackerOnEdit')ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('olTrackerOnEdit').forSpreadsheet(ss).onEdit().create();
  Logger.log('Operation Log trigger installed');
}
function olTrackerOnEdit(e){
  if(!e||!e.range||e.range.getSheet().getName()!==OL.tracker)return;
  var sheet=e.range.getSheet(),first=Math.max(2,e.range.getRow());
  var last=Math.min(sheet.getLastRow(),e.range.getLastRow());
  if(last<first)return;
  if(last-first+1>OL.maxEditRows)throw new Error('Too many Tracker rows edited at once; process in smaller batches.');
  var lock=laLock_();lock.waitLock(30000);
  try{
    // Trigger ordering is not guaranteed: ensure Tracker ID exists first.
    laAssignIdsUnlocked_(sheet,first,last-first+1);
    for(var row=first;row<=last;row++)olProcessTrackerRowUnlocked_(sheet,row);
  }finally{lock.releaseLock();}
}
/** Call this from laWriteTable_ AFTER the Tracker row has been written,
 * while the API's script lock is still held. Do NOT call olTrackerOnEdit manually.
 * Usage: if(sheet.getName()==='Tracker')olProcessTrackerRowUnlocked_(sheet,row);
 */
function olProcessApiTrackerWriteUnlocked_(sheet,row){
  if(sheet.getName()!=='Tracker')return {created:0};
  return olProcessTrackerRowUnlocked_(sheet,row);
}
/** Establish baseline for EXISTING Tracker records. Safe: creates no incidents.
 * Run once before relying on incident detection; repeat if needed.
 */
function olInitializeTrackerBaseline(){
  var sheet=laSpreadsheet_().getSheetByName(OL.tracker);
  if(!sheet)throw new Error('Tracker tab missing');
  var last=sheet.getLastRow(),props=PropertiesService.getScriptProperties();
  var cursor=Number(props.getProperty('LA_OL_BASELINE_CURSOR')||2);
  var end=Math.min(last,cursor+199);
  if(cursor>last){Logger.log('Baseline completed');return;}
  var lock=laLock_();lock.waitLock(30000);
  try{
    laAssignIdsUnlocked_(sheet,cursor,end-cursor+1);
    var data=sheet.getRange(cursor,1,end-cursor+1,sheet.getLastColumn()).getValues();
    var created=0;
    data.forEach(function(values){
      var snap=olSnap_(values);
      if(snap.id&&!olReadSnapshot_(snap.id)){olSaveSnapshot_(snap);created++;}
    });
    props.setProperty('LA_OL_BASELINE_CURSOR',String(end+1));
    Logger.log('Baseline rows '+cursor+'–'+end+'; saved '+created+' snapshots.');
  }finally{lock.releaseLock();}
}
/** Update an incident resolution, without touching formula columns F or J.
 * Can be called from API when issue is resolved.
 */
function olResolveIssue(logId,remarks){
  var lock=laLock_();lock.waitLock(30000);
  try{
    var sheet=laSpreadsheet_().getSheetByName(OL.log);
    var last=sheet.getLastRow();if(last<2)throw new Error('No incidents');
    var ids=sheet.getRange(2,1,last-1,1).getDisplayValues();
    var index=ids.findIndex(function(r){return r[0]===String(logId);});
    if(index<0)throw new Error('Log ID not found: '+logId);
    var row=index+2;
    sheet.getRange(row,14).setValue('Resolved');
    sheet.getRange(row,15).setValue(new Date());
    if(remarks!==undefined)sheet.getRange(row,17).setValue(String(remarks));
    return {ok:true,row:row,id:logId};
  }finally{lock.releaseLock();}
}

/** One-time migration: move existing incidents from distant rows (e.g. 1001+)
 * to the earliest free visible rows. PRESERVES Log IDs and formulas in F/J.
 * Back up the spreadsheet first. Run once after replacing this file.
 * Never moves rows 2–999; only moves incidents at or after row 1000.
 */
function olMoveExistingLogsToTop() {
  var lock = laLock_(); lock.waitLock(30000);
  try {
    var log = laSpreadsheet_().getSheetByName(OL.log);
    if (!log) throw new Error('Operation Log tab missing');
    var last = log.getLastRow();
    if (last < 1000) { Logger.log('No distant records to move.'); return; }
    var source = log.getRange(1000, 1, last - 999, 17).getValues();
    var moved = 0;
    for (var i = 0; i < source.length; i++) {
      var v = source[i];
      if (!String(v[0] || '').trim()) continue; // only identified incidents
      var sourceRow = i + 1000;
      var destination = olNextAvailableLogRow_(log);
      if (destination >= sourceRow) continue;
      // Copy only non-formula-managed columns.
      log.getRange(destination, 1, 1, 5).setValues([v.slice(0, 5)]);
      log.getRange(destination, 7, 1, 3).setValues([v.slice(6, 9)]);
      log.getRange(destination, 11, 1, 7).setValues([v.slice(10, 17)]);
      SpreadsheetApp.flush();
      // Clear source only after successful copy, never touch F/J formulas.
      log.getRange(sourceRow, 1, 1, 5).clearContent();
      log.getRange(sourceRow, 7, 1, 3).clearContent();
      log.getRange(sourceRow, 11, 1, 7).clearContent();
      moved++;
      Logger.log('Moved ' + v[0] + ': row ' + sourceRow + ' → ' + destination);
    }
    Logger.log('Migration completed. Incidents moved: ' + moved);
  } finally { lock.releaseLock(); }
}

/** Diagnostic wrapper visible in Apps Script Run dropdown. */
function checkOperationLogConnection() {
  var ss = laSpreadsheet_();
  var log = ss.getSheetByName(OL.log);
  Logger.log('Spreadsheet ID: ' + ss.getId());
  Logger.log('Operation Log last row: ' + (log ? log.getLastRow() : 'missing'));
  Logger.log('Next available incident row: ' + (log ? olNextAvailableLogRow_(log) : 'missing'));
}

/** Creates one intentional TEST incident for T003, restores Tracker deadline.
 * Run only when you explicitly want another test incident.
 */
function runOperationLogTest() {
  var lock = laLock_(); lock.waitLock(30000);
  var tracker = laSpreadsheet_().getSheetByName(OL.tracker);
  var row = 4, cell = tracker.getRange(row, laV2HeaderIndex_(getHeaders_(tracker,1),'Deadline')+1);
  var oldDeadline = cell.getValue();
  var originalSnapshot = null;
  try {
    if (tracker.getRange(row, 1).getDisplayValue() !== 'T003')
      throw new Error('Expected test task T003 in Tracker row 4');
    originalSnapshot = olSnap_(tracker.getRange(row, 1, 1, tracker.getLastColumn()).getValues()[0]);
    if (!originalSnapshot.deadline) throw new Error('T003 has no deadline');
    olSaveSnapshot_(originalSnapshot);
    var updated = new Date(oldDeadline);
    updated.setDate(updated.getDate() + 2);
    cell.setValue(updated); SpreadsheetApp.flush();
    var result = olProcessApiTrackerWriteUnlocked_(tracker, row);
    Logger.log('Test result: ' + JSON.stringify(result));
    if (result.created < 1) throw new Error('No incident created');
    Logger.log('SUCCESS: Incident written at the next available visible row.');
  } finally {
    cell.setValue(oldDeadline); SpreadsheetApp.flush();
    if (originalSnapshot) olSaveSnapshot_(originalSnapshot);
    lock.releaseLock();
  }
}
