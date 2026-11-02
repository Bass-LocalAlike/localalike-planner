// Unchanged shared ID helpers from the supplied Code.gs, isolated for local tests.
var PLANNER_SPREADSHEET_ID='TEST_ONLY';
var LA_ID_CONFIG = {
  'KPI Track': {prefix:'KPI',idCol:1,fields:[2,4],digits:4},
  'KPI Updates': {prefix:'KPU',idCol:1,fields:[2,3,4],digits:4},
  'Planner':             {prefix:'M',    idCol:2, fields:[1,6,7,8,9]},
  'Tracker':             {prefix:'T', idCol:1, fields:[2,4,5,6,7]},
  'Operation Log':       {prefix:'LOG',  idCol:1, fields:[3,4,5,11]},
  'Leads':               {prefix:'LEAD', idCol:1, fields:[3,4,5,6]},
  'Ideas':               {prefix:'IDEA', idCol:1, fields:[3,4]},
  'Competitors':         {prefix:'COMP', idCol:1, fields:[2,4,5,6]},
  'Competitor Activity': {prefix:'ACT',  idCol:1, fields:[2,3,5,6,7]},
  'Team Directory':      {prefix:'MKT',  idCol:1, fields:[2,3]},
  'Project':             {prefix:'PRJ',  idCol:1, fields:[2]},
  'Exhibition':          {prefix:'EXH',  idCol:1, fields:[2,3,10,11]}
};

function laSpreadsheet_() {
  return SpreadsheetApp.openById(PLANNER_SPREADSHEET_ID);
}
function laLock_() {
  // Always use the same lock for edits and web API writes.
  return LockService.getScriptLock();
}
function laCounterKey_(name) {return 'LA_PERMANENT_ID_V3_'+name;}
function laCursorKey_(name) {return 'LA_BACKFILL_V3_'+name;}
function laNonempty_(v) {return v !== '' && v !== null && v !== undefined;}
function laRegex_(prefix) {
  return new RegExp('^'+prefix.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(\\d+)$','i');
}
function laMaxId_(sheet, config) {
  var last=sheet.getLastRow(), max=0;
  if(last<2) return 0;
  var re=laRegex_(config.prefix);
  var values=sheet.getRange(2,config.idCol,last-1,1).getDisplayValues();
  values.forEach(function(r){var m=String(r[0]).trim().match(re);if(m)max=Math.max(max,Number(m[1]));});
  return max;
}
function laNextId_(sheet,config) {
  var props=PropertiesService.getScriptProperties(), key=laCounterKey_(sheet.getName());
  var stored=props.getProperty(key);
  var n=Math.max(stored===null ? 0 : Number(stored),laMaxId_(sheet,config));
  if(!Number.isFinite(n))throw new Error('Invalid ID counter for '+sheet.getName());
  n++;
  props.setProperty(key,String(n));
  return config.prefix+String(n).padStart(config.digits||3,'0');
}
