/**
 * LOCAL ALIKE — Marketing Operations API v3 extension
 *
 * Add this as a new file in the SAME Apps Script project as Code.gs and
 * OperationLog.gs. It extends the existing v2 services; it does not replace
 * Planner, Asset, permanent-ID, or Operation Log functions.
 *
 * In the existing doPost(e), immediately after authorizeRequest_(body.secret),
 * add:
 *
 *   var v3 = laV3Dispatch_(body);
 *   if (v3 !== null) return apiJson_(v3);
 */

var LA_V3_VERSION = 'marketing-operations-v3';

var LA_V3_MODULES = {
  projects: {sheets:['Project'], page:'Projects & Campaigns'},
  exhibitions: {sheets:['Exhibition'], page:'Exhibitions & Booths'},
  content: {sheets:['Planner'], page:'Content Studio'},
  assets: {sheets:['Asset'], page:'Assets', dedicated:true},
  ideas: {sheets:['Ideas'], page:'Ideation'},
  tasks: {sheets:['Tracker'], page:'Task Management'},
  team: {sheets:['Team Directory','Team Performance'], page:'Team Management'},
  operationLog: {sheets:['Operation Log'], page:'Operation Log'},
  leads: {sheets:['Leads'], page:'Leads'},
  competition: {sheets:['Competitors','Competitor Activity'], page:'Competition'},
  joinTours: {sheets:['Project'], page:'Join Tours'},
  comments: {sheets:['Comments'], page:'Comments'},
  calendar: {sheets:['Planner','Tracker','Project','Exhibition','Operation Log'], page:'Calendar'},
  overview: {sheets:['Project','Planner','Tracker','Exhibition','Operation Log','Leads'], page:'Overview'}
};

function laV3Dispatch_(body) {
  var action = String(body.action || '');
  if(action==='v4.relationship')return laRelationshipWrite_(body);
  if(action==='v4.teamDirectory')return laTeamDirectory_();
  if(action==='v4.ensureTeamMember')return laEnsureTeamMember_(body);
  if(action==='v4.studio')return laV4Studio_(body);
  if(action==='v4.writeRecord')return laV4WriteRecord_(body);
  if(action==='v4.validateRecord')return laV4ValidateOnly_(body);
  if (action === 'v3.capabilities') return laV3Capabilities_(body);
  if (action === 'v3.schema') return laV3SchemaAction_(body);
  if (action === 'v3.readRecords') return laV3ReadRecords_(body);
  if (action === 'v3.writeRecord') return laV3WriteRecord_(body);
  if (action === 'v3.overview') return laV3Overview_(body);
  if (action === 'v3.resolveOperationLog') return laV3ResolveOperationLog_(body);
  if (action === 'v3.createTrackerTask') return laV3CreateTrackerTask_(body);
  if (action === 'v3.convertIdeaToPlanner') return laV3ConvertIdeaToPlanner_(body);
  if (action.indexOf('v3.') === 0) throw new Error('Unsupported API v3 action: ' + action);
  return null;
}

function laV3Sheet_(name) {
  var sheet = laSpreadsheet_().getSheetByName(String(name || ''));
  if (!sheet) throw new Error('Missing database sheet: ' + name);
  if (!Object.prototype.hasOwnProperty.call(LA_ID_CONFIG, sheet.getName()) && sheet.getName() !== ASSET_SHEET_NAME) {
    throw new Error('Sheet is not configured for safe API writes: ' + sheet.getName());
  }
  return sheet;
}

function laV3Capabilities_() {
  var ss = laSpreadsheet_();
  var modules = {};
  Object.keys(LA_V3_MODULES).forEach(function(key) {
    var definition = LA_V3_MODULES[key];
    var sheets = definition.sheets.map(function(name) {
      var sheet = ss.getSheetByName(name);
      var configured = !!sheet && (name === ASSET_SHEET_NAME || Object.prototype.hasOwnProperty.call(LA_ID_CONFIG, name));
      return {name:name, exists:!!sheet, configured:configured, lastRow:sheet ? sheet.getLastRow() : null};
    });
    modules[key] = {
      page:definition.page,
      ready:sheets.every(function(item){return item.exists && (item.configured || key === 'calendar' || key === 'overview');}),
      partial:sheets.some(function(item){return item.exists;}),
      sheets:sheets
    };
  });
  var triggers = ScriptApp.getProjectTriggers().map(function(trigger){return trigger.getHandlerFunction();});
  return {
    ok:true,
    apiVersion:LA_V3_VERSION,
    modules:modules,
    triggers:triggers,
    triggerHealth:{
      permanentIds:triggers.indexOf('laPermanentIdOnEdit') !== -1,
      operationLog:triggers.indexOf('olTrackerOnEdit') !== -1,
      duplicateLegacyIdTrigger:triggers.indexOf('permanentIdOnEdit') !== -1
    }
  };
}

function laV3FormulaColumns_(sheet, headers) {
  var result = {};
  var count = Math.max(0, Math.min(250, sheet.getMaxRows() - 1));
  if (!count) return result;
  var formulas = sheet.getRange(2, 1, count, headers.length).getFormulas();
  for (var column = 0; column < headers.length; column++) {
    for (var row = 0; row < formulas.length; row++) {
      if (formulas[row][column]) {
        result[normalizeHeader_(headers[column])] = true;
        break;
      }
    }
  }
  return result;
}

function laV3SchemaUnlocked_(sheet) {
  if (sheet.getName() === ASSET_SHEET_NAME) {
    var assetHeaders = getHeaders_(sheet, ASSET_HEADER_ROW);
    var formulaColumns = laV3FormulaColumns_(sheet, assetHeaders);
    var assetIdHeader = normalizeHeader_(ASSET_FIELD_HEADERS.assetId);
    return {
      ok:true,
      sheet:sheet.getName(),
      headers:assetHeaders,
      fields:assetHeaders.map(function(name,index){
        var normalized=normalizeHeader_(name), formula=!!formulaColumns[normalized], id=normalized===assetIdHeader;
        return {column:index+1,name:name,editable:!formula&&!id,id:id,derived:formula,formulaControlled:formula,type:LA_V2.dates.test(name)?'date':'text'};
      }),
      apiVersion:LA_V3_VERSION
    };
  }
  var schema = laV2SchemaUnlocked_(sheet);
  var formulas = laV3FormulaColumns_(sheet, schema.headers);
  schema.fields = schema.fields.map(function(field) {
    var formula = !!formulas[normalizeHeader_(field.name)];
    return Object.assign({}, field, {
      editable:field.editable && !formula,
      derived:field.derived || formula,
      formulaControlled:formula
    });
  });
  laTeamAssignmentSchema_(sheet,schema);
  schema.apiVersion = LA_V3_VERSION;
  return schema;
}

function laV3SchemaAction_(body) {
  var sheet = laV3Sheet_(body.sheet);
  var cache = CacheService.getScriptCache();
  var key = 'LA_SCHEMA_V3_' + sheet.getSheetId();
  if (!body.refresh) {
    var cached = cache.get(key);
    if (cached) {var cachedSchema=JSON.parse(cached);laTeamAssignmentSchema_(sheet,cachedSchema);return cachedSchema;}
  }
  var schema = laV3SchemaUnlocked_(sheet);
  var json = JSON.stringify(schema);
  if (json.length < 95000) cache.put(key, json, 90);
  return schema;
}

function laV3Compare_(left, right, direction) {
  var a=String(left==null?'':left).trim(), b=String(right==null?'':right).trim();
  var an=Number(a.replace(/,/g,'')), bn=Number(b.replace(/,/g,''));
  var result;
  if(a!==''&&b!==''&&Number.isFinite(an)&&Number.isFinite(bn))result=an-bn;
  else result=a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'});
  return direction==='desc'?-result:result;
}

function laV3ReadRecords_(body) {
  var sheet = laV3Sheet_(body.sheet);
  if (sheet.getName() === ASSET_SHEET_NAME) {
    var assetResult = readAssets_({search:body.search});
    return Object.assign({}, assetResult, {apiVersion:LA_V3_VERSION});
  }
  var schema = laV3SchemaUnlocked_(sheet), headers=schema.headers, cfg=LA_ID_CONFIG[sheet.getName()];
  var last=sheet.getLastRow(), rows=[];
  if(last>=2)rows=sheet.getRange(2,1,last-1,headers.length).getDisplayValues().map(function(values,index){
    return {row:index+2,id:String(values[cfg.idCol-1]||''),values:values};
  }).filter(function(record){return record.values.some(function(value){return String(value).trim()!=='';});});

  var requestedId=String(body.id||'').trim();
  if(requestedId)rows=rows.filter(function(record){return record.id===requestedId;});
  var search=String(body.search||'').trim().toLowerCase();
  if(search)rows=rows.filter(function(record){return record.values.join(' ').toLowerCase().indexOf(search)!==-1;});
  var filters=body.filters&&typeof body.filters==='object'&&!Array.isArray(body.filters)?body.filters:{};
  Object.keys(filters).forEach(function(header){
    var index=laV2HeaderIndex_(headers,header);if(index<0)throw new Error('Unknown filter column: '+header);
    var accepted=Array.isArray(filters[header])?filters[header]:[filters[header]];
    accepted=accepted.map(function(value){return String(value).trim().toLowerCase();}).filter(Boolean);
    if(accepted.length)rows=rows.filter(function(record){return accepted.indexOf(String(record.values[index]).trim().toLowerCase())!==-1;});
  });
  if(body.sort&&body.sort.field){
    var sortIndex=laV2HeaderIndex_(headers,body.sort.field);if(sortIndex<0)throw new Error('Unknown sort column: '+body.sort.field);
    var direction=String(body.sort.direction||'asc').toLowerCase()==='desc'?'desc':'asc';
    rows.sort(function(a,b){return laV3Compare_(a.values[sortIndex],b.values[sortIndex],direction)||a.row-b.row;});
  }
  var total=rows.length,offset=Math.max(0,Math.floor(Number(body.offset)||0));
  var limit=Math.min(500,Math.max(1,Math.floor(Number(body.limit)||100)));
  return {ok:true,sheet:sheet.getName(),headers:headers,rows:rows.slice(offset,offset+limit),total:total,offset:offset,limit:limit,
    hasMore:offset+limit<total,schema:body.includeSchema===false?undefined:schema,apiVersion:LA_V3_VERSION};
}

function laV3FindRowById_(sheet, id) {
  var cfg=LA_ID_CONFIG[sheet.getName()];
  if(!cfg)throw new Error('Permanent ID is not configured for '+sheet.getName());
  var value=String(id||'').trim(),last=sheet.getLastRow();
  if(!value||last<2)return null;
  var ids=sheet.getRange(2,cfg.idCol,last-1,1).getDisplayValues();
  for(var i=0;i<ids.length;i++)if(String(ids[i][0]).trim()===value)return i+2;
  return null;
}

function laV3RequestId_(body) {
  var value=String(body.requestId||'').trim();
  if(!value)return '';
  if(!/^[A-Za-z0-9._:-]{8,100}$/.test(value))throw new Error('Invalid requestId');
  return value;
}

function laV3WriteRecord_(body) {
  if(body.sheet==='Planner'&&Object.keys(body.changes||{}).some(function(k){return ['Creator IDs','UGC Deliverable ID'].indexOf(k)>=0;}))throw Error('Use Studio v4 relationship-safe writes.');
  var requestId=laV3RequestId_(body),cache=CacheService.getScriptCache(),cacheKey=requestId?'LA_V3_REQ_'+requestId:'';
  if(cacheKey){
    var idempotencyLock=LockService.getScriptLock();idempotencyLock.waitLock(30000);
    try{
      var previous=cache.get(cacheKey);
      if(previous){
        var decoded=JSON.parse(previous);
        if(decoded.pending)throw new Error('This request is already being processed');
        return decoded;
      }
      cache.put(cacheKey,JSON.stringify({pending:true}),120);
    }finally{idempotencyLock.releaseLock();}
  }
  try{
    var sheet=laV3Sheet_(body.sheet);
    if(sheet.getName()===ASSET_SHEET_NAME) {
      var assetResult=body.row||body.id?writeAsset_(body):createAsset_(body);
      assetResult.apiVersion=LA_V3_VERSION;
      if(cacheKey)cache.put(cacheKey,JSON.stringify(assetResult),21600);
      return assetResult;
    }
    var row=body.row;
    if((row===undefined||row===null||row==='')&&body.id){
      row=laV3FindRowById_(sheet,body.id);
      if(!row)throw new Error('Record ID not found: '+body.id);
    }
    var input={sheet:sheet.getName(),row:row,changes:body.changes||{},expectedId:body.expectedId||body.id,expectedValues:body.expectedValues};
    var result=laWriteTable_(input);result.apiVersion=LA_V3_VERSION;
    if(cacheKey)cache.put(cacheKey,JSON.stringify(result),21600);
    return result;
  }catch(error){
    if(cacheKey)cache.remove(cacheKey);
    throw error;
  }
}

function laV3Count_(sheetName, predicate) {
  var sheet=laSpreadsheet_().getSheetByName(sheetName);if(!sheet||sheet.getLastRow()<2)return 0;
  var headers=getHeaders_(sheet,1),rows=sheet.getRange(2,1,sheet.getLastRow()-1,headers.length).getDisplayValues();
  return rows.filter(function(values){return values.some(function(value){return String(value).trim()!=='';})&&(!predicate||predicate(headers,values));}).length;
}

function laV3StatusOpen_(headers,values) {
  var index=headers.findIndex(function(header){return /status/i.test(header);});
  if(index<0)return true;
  return ['completed','complete','done','resolved','cancelled','canceled','archived'].indexOf(String(values[index]).trim().toLowerCase())===-1;
}

function laV3Overview_() {
  return {ok:true,apiVersion:LA_V3_VERSION,summary:{
    activeProjects:laV3Count_('Project',laV3StatusOpen_),
    content:laV3Count_('Planner'),
    openTasks:laV3Count_('Tracker',laV3StatusOpen_),
    openIssues:laV3Count_('Operation Log',laV3StatusOpen_),
    exhibitions:laV3Count_('Exhibition',laV3StatusOpen_),
    joinTours:laV3Count_('Project',function(h,v){return String(v[laV2HeaderIndex_(h,'Project Type')]||'').trim()==='Join Tour';}),
    leads:laV3Count_('Leads',laV3StatusOpen_)
  },capabilities:laV3Capabilities_().modules};
}

function laV3ResolveOperationLog_(body) {
  var id=String(body.id||body.logId||'').trim();if(!id)throw new Error('Operation Log ID is required');
  if(typeof olResolveIssue!=='function')throw new Error('OperationLog.gs resolution function is missing');
  var result=olResolveIssue(id,body.remarks);result.apiVersion=LA_V3_VERSION;return result;
}

function laV3CreateTrackerTask_(body) {
  var changes=body.changes||{};
  if(!Object.keys(changes).length)throw new Error('Tracker task changes are required');
  return laV3WriteRecord_({action:'v3.writeRecord',sheet:'Tracker',changes:changes,requestId:body.requestId});
}

function laV3ConvertIdeaToPlanner_(body) {
  var ideaId=String(body.ideaId||'').trim();if(!ideaId)throw new Error('Idea ID is required');
  var ideas=laV3Sheet_('Ideas'),ideaRow=laV3FindRowById_(ideas,ideaId);if(!ideaRow)throw new Error('Idea not found: '+ideaId);
  var planner=laV3Sheet_('Planner'),plannerHeaders=getHeaders_(planner,1);
  var referenceHeaders=['Idea ID','Source Idea ID','Related Idea ID'];
  var reference=referenceHeaders.filter(function(name){return laV2HeaderIndex_(plannerHeaders,name)>=0;})[0];
  if(!reference)throw new Error('Planner needs an Idea ID reference column before conversion can be enabled');
  var existing=laV3ReadRecords_({sheet:'Planner',filters:(function(){var x={};x[reference]=ideaId;return x;})(),limit:1,includeSchema:false});
  if(existing.total)throw new Error('This idea is already linked to Planner record '+existing.rows[0].id);
  var changes=Object.assign({},body.changes||{});changes[reference]=ideaId;
  return laV3WriteRecord_({sheet:'Planner',changes:changes,requestId:body.requestId});
}

function runMarketingOperationsV3Diagnostics() {
  var result=laV3Capabilities_();
  Logger.log(JSON.stringify(result,null,2));
  return result;
}

/* Studio v4: projections and header-based, formula-safe writes. */
var LA_V4_SHEETS=['Planner','Tracker','Project','Exhibition'];
var LA_V4_PARENT_SHEETS={Content:'Planner',Project:'Project',Exhibition:'Exhibition'};
function laV4Studio_(body){
 var requested=Array.isArray(body.sheets)?body.sheets:LA_V4_SHEETS;
 var tables={};
 requested.forEach(function(name){
  if(LA_V4_SHEETS.indexOf(name)<0)throw new Error('Unsupported Studio source');
  var sheet=laV3Sheet_(name),schema=laV3SchemaUnlocked_(sheet),headers=schema.headers,cfg=LA_ID_CONFIG[name];
  var ids=sheet.getLastRow()>1?sheet.getRange(2,cfg.idCol,sheet.getLastRow()-1,1).getDisplayValues():[],count=0;ids.forEach(function(row,index){if(String(row[0]).trim())count=index+1;});
  var raw=count?sheet.getRange(2,1,count,headers.length).getValues():[];
  var rows=count?sheet.getRange(2,1,count,headers.length).getDisplayValues().map(function(values,index){var rawDates={};headers.forEach(function(header,col){if(raw[index][col] instanceof Date)rawDates[header]=Utilities.formatDate(raw[index][col],Session.getScriptTimeZone(),/date.*time/i.test(header)?"yyyy-MM-dd'T'HH:mm":'yyyy-MM-dd');});return {row:index+2,id:String(values[cfg.idCol-1]||''),values:values,rawDates:rawDates};}).filter(function(row){return !!row.id;}):[];
  tables[name]={sheet:name,schema:schema,rows:rows};
 });
 var assigneeNames=[],email=String(body.currentUserEmail||'').trim().toLowerCase();
 if(email){
  if(tables.Tracker)tables.Tracker.rows.forEach(function(row){var h=tables.Tracker.schema.headers;if(String(row.values[h.indexOf('Assigned Email')]||'').trim().toLowerCase()===email){var name=row.values[h.indexOf('Assigned To')];if(name&&assigneeNames.indexOf(name)<0)assigneeNames.push(name);}});
  var team=laSpreadsheet_().getSheetByName('Team Directory');if(team&&team.getLastRow()>1){var h=team.getRange(1,1,1,team.getLastColumn()).getDisplayValues()[0],emailCol=h.findIndex(function(v){return /^(email|email address|assigned email)$/i.test(v);}),nameCol=h.indexOf('Display Name');if(emailCol>=0&&nameCol>=0)team.getRange(2,1,team.getLastRow()-1,h.length).getDisplayValues().forEach(function(row){if(String(row[emailCol]).trim().toLowerCase()===email&&row[nameCol]&&assigneeNames.indexOf(row[nameCol])<0)assigneeNames.push(row[nameCol]);});}
 }
 return {ok:true,apiVersion:'studio-v4',tables:tables,assigneeNames:assigneeNames,completedStatuses:OL.statusDone,syncedAt:new Date().toISOString()};
}
function laV4Prepare_(body){
 var sheet=laV3Sheet_(body.sheet),schema=laV3SchemaUnlocked_(sheet),headers=schema.headers,cfg=LA_ID_CONFIG[body.sheet];
 var row=body.id?laV3FindRowById_(sheet,body.id):null;
 if(body.id)laV4UniqueId_(sheet,body.id);
 if(body.id&&!row)throw new Error('Record not found; refresh before saving');
 var existing=row?sheet.getRange(row,1,1,headers.length).getDisplayValues()[0]:headers.map(function(){return '';});
 var changes=body.changes||{},keys=Object.keys(changes);
 if(!keys.length)throw new Error('No changes supplied');
 if(body.expectedValues)Object.keys(body.expectedValues).forEach(function(name){var i=laV2HeaderIndex_(headers,name);if(i<0||String(existing[i])!==String(body.expectedValues[name]))throw new Error('Concurrent edit detected for '+name);});
 var prepared=keys.map(function(name){
  var index=laV2HeaderIndex_(headers,name),field=schema.fields[index];
  if(index<0||!field||!field.editable||field.formulaControlled||field.id)throw new Error('Protected or unknown column: '+name);
  if(body.sheet==='Planner'&&normalizeHeader_(name)===normalizeHeader_('Prior/Status')){var nextStatus=String(changes[name]),oldStatus=String(existing[index]||'').trim();var cancelling=!!row&&nextStatus==='Cancelled'&&body.intent!=='markPosted'&&!/^(posted|published)$/i.test(oldStatus);if(!cancelling&&!(body.intent==='markPosted'&&nextStatus==='Posted'))throw new Error('Use Mark Posted to update Content status');}
  var value=changes[name];if(value===null||value===undefined)value='';
  if(Array.isArray(value)){if(!field.multiple)throw new Error('Multiple selection not permitted: '+name);value=value.join(', ');}
  // Studio supplies the authenticated actor on the server. Keep legacy name choices valid.
  var selfAssignedBy=body.sheet==='Planner'&&name==='Assigned by'&&typeof value==='string'&&value.includes('@')&&value.toLowerCase()===String(body.actorEmail||'').toLowerCase();
  if(field.options&&!selfAssignedBy){var selections=field.multiple?String(value).split(',').map(function(v){return v.trim();}).filter(Boolean):[String(value)];selections.forEach(function(v){if(v&&field.options.indexOf(v)<0)throw new Error('Invalid dropdown value: '+name);});}
  // Only fully specified dates are converted. Provisional annotations remain text.
  if(field.type==='date'&&/^\d{4}-\d{2}-\d{2}$/.test(String(value)))value=laV2Date_(value);
  else if(field.type==='date'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(value)))value=Utilities.parseDate(String(value),Session.getScriptTimeZone(),"yyyy-MM-dd'T'HH:mm");
  if(typeof value==='string'&&/^[=+@\t\r]/.test(value))value="'"+value;
  laV2ValidateRef_(body.sheet,name,value);
  return {index:index,value:value};
 });
 function merged(name){var i=laV2HeaderIndex_(headers,name);return Object.prototype.hasOwnProperty.call(changes,name)?String(changes[name]||'').trim():String(existing[i]||'').trim();}
 if(body.sheet==='Tracker'){
  var type=merged('Related Record Type'),id=merged('Content Reference / Planner Row');
  // A task may stand alone. Removing an existing link requires an explicit,
  // version-checked choice; a missing/broken reference never becomes standalone implicitly.
  var existingRef=String(existing[laV2HeaderIndex_(headers,'Content Reference / Planner Row')]||'').trim();
  var explicitStandalone=!!row&&body.intent==='standaloneTask'&&body.expectedValues&&body.expectedValues['Related Record Type']!==undefined&&body.expectedValues['Content Reference / Planner Row']!==undefined&&keys.indexOf('Related Record Type')>=0&&keys.indexOf('Content Reference / Planner Row')>=0;
  var standalone=!id&&(!row||!existingRef||explicitStandalone);
  var unlink=!!row&&body.intent==='unlinkTask'&&!type&&!id&&keys.length===2&&keys.indexOf('Related Record Type')>=0&&keys.indexOf('Content Reference / Planner Row')>=0&&body.expectedValues&&body.expectedValues['Related Record Type']!==undefined&&body.expectedValues['Content Reference / Planner Row']!==undefined;
  // Unrelated task edits preserve historical links, even when the parent is absent.
  var unchangedLink=!!row&&keys.indexOf('Related Record Type')<0&&keys.indexOf('Content Reference / Planner Row')<0;
  if(!standalone&&!unlink&&!unchangedLink){
  var parentSheet=LA_V4_PARENT_SHEETS[type];
  if(parentSheet&&id)laV4UniqueId_(laV3Sheet_(parentSheet),id);
  if(!parentSheet||!id||!laV3FindRowById_(laV3Sheet_(parentSheet),id))throw new Error('Select a valid related record for '+(type||'this task'));
  if(Object.prototype.hasOwnProperty.call(changes,'Related Record Type')&&String(existing[laV2HeaderIndex_(headers,'Related Record Type')])!==type&&!Object.prototype.hasOwnProperty.call(changes,'Content Reference / Planner Row'))throw new Error('Select a new related record when changing its type');
  }
 }
 return {sheet:sheet,schema:schema,headers:headers,row:row,existing:existing,prepared:prepared,cfg:cfg};
}
function laV4ValidateOnly_(body){var p=laV4Prepare_(body);return {ok:true,sheet:body.sheet,editableColumns:p.prepared.map(function(x){return p.headers[x.index];}),relatedRecordValidated:body.sheet==='Tracker'};}
function laV4WriteRecord_(body){
 var requestId=laV3RequestId_(body);if(!requestId)throw new Error('requestId is required');
 var lock=laLock_();lock.waitLock(30000);
 try{
  var cache=CacheService.getScriptCache(),key='LA_STUDIO_REQ_'+requestId,previous=cache.get(key);
  if(previous)return JSON.parse(previous);
  laRelationshipGuardUnlocked_(body.sheet,String(body.id||body.expectedId||''),body.changes||{});
  var p=laV4Prepare_(body),row=p.row;
  if(!row){
   // Formula spill ranges do not determine the next record row.
   var ids=p.sheet.getRange(2,p.cfg.idCol,Math.max(1,p.sheet.getLastRow()-1),1).getDisplayValues();
   row=2;for(var i=0;i<ids.length;i++)if(String(ids[i][0]).trim())row=i+3;
   if(row>p.sheet.getMaxRows())p.sheet.insertRowsAfter(p.sheet.getMaxRows(),row-p.sheet.getMaxRows());
   var candidate=p.sheet.getRange(row,1,1,p.headers.length).getDisplayValues()[0];
   if(p.schema.fields.some(function(f){return f.editable&&candidate[f.column-1];}))throw new Error('The next record row contains unfinished data; review the source sheet');
  }
  p.prepared.forEach(function(item){p.sheet.getRange(row,item.index+1).setValue(item.value);});
  laAssignIdsUnlocked_(p.sheet,row,1);
  if(body.sheet==='Tracker')olProcessApiTrackerWriteUnlocked_(p.sheet,row);
  SpreadsheetApp.flush();
  var values=p.sheet.getRange(row,1,1,p.headers.length).getDisplayValues()[0];
  var result={ok:true,sheet:body.sheet,row:row,id:String(values[p.cfg.idCol-1]),values:values,created:!p.row,apiVersion:'studio-v4'};
  cache.put(key,JSON.stringify(result),21600);return result;
 }finally{lock.releaseLock();}
}

/** Controlled acceptance checks. Only records created by this invocation are cleared. */
function runStudioAcceptanceTests(){
 var created=[],checks=[],stamp=Utilities.getUuid();
 function create(sheet,changes){var result=laV4WriteRecord_({sheet:sheet,changes:changes,requestId:'test-'+Utilities.getUuid()});created.push(result);return result;}
 function check(name,condition){if(!condition)throw new Error('Acceptance failed: '+name);checks.push(name);}
 try{
  var formulaBefore=laV3Sheet_('Tracker').getRange(2,1,1,20).getFormulas()[0];
  var source=laV4Studio_({});check('Tracker has B + F headers',source.tables.Tracker.schema.headers[1]==='Content Reference / Planner Row'&&source.tables.Tracker.schema.headers[5]==='Related Record Type');
  var content=create('Planner',{'Topic / Campaign':'TEST ONLY — Studio verification '+stamp});
  var project=create('Project',{'Project Name':'TEST ONLY — Studio verification '+stamp});
  var exhibition=create('Exhibition',{'Event / Exhibition Name':'TEST ONLY — Studio verification '+stamp,'Start Date':'2026-11-06','End Date':'2026-11-15'});
  var tour=create('Project',{'Project Name':'TEST ONLY — Studio Join Tour '+stamp,'Project Type':'Join Tour'});
  var taskSchema=source.tables.Tracker.schema;
  var completed=OL.statusDone.map(function(s){return taskSchema.fields.filter(function(f){return f.name==='Status';})[0];})[0];
  var completedValue=completed&&completed.options?completed.options.filter(function(s){return OL.statusDone.indexOf(String(s).toLowerCase())>=0;})[0]:null;
  var contexts=[['Content',content],['Project',project],['Exhibition',exhibition],['Project',tour]];
  contexts.forEach(function(pair,index){
   var changes={'Task Description':'TEST ONLY — linked task '+stamp,'Related Record Type':pair[0],'Content Reference / Planner Row':pair[1].id};
   var task=create('Tracker',changes);
   var row=laV3ReadRecords_({sheet:'Tracker',id:task.id,limit:1}).rows[0];
   check('Create linked task '+index,row.values[1]===pair[1].id&&row.values[5]===pair[0]);
   var update=laV4WriteRecord_({sheet:'Tracker',id:task.id,changes:{Remarks:'TEST ONLY — update same record'},requestId:'test-'+Utilities.getUuid()});
   check('Update same task '+index,update.id===task.id&&update.row===task.row);
   if(completedValue){var result=laV4WriteRecord_({sheet:'Tracker',id:task.id,changes:{Status:completedValue},requestId:'test-'+Utilities.getUuid()});check('Complete same task '+index,result.id===task.id);}
  });
  var posted=laV4WriteRecord_({sheet:'Planner',id:content.id,changes:{'Prior/Status':'Posted'},intent:'markPosted',requestId:'test-'+Utilities.getUuid()});check('Mark Posted updates same permanent content ID',posted.id===content.id);
  [content,project,exhibition].forEach(function(record){var name=record.sheet==='Planner'?'Note':'Remarks';var result=laV4WriteRecord_({sheet:record.sheet,id:record.id,changes:(function(){var x={};x[name]='TEST ONLY — verified update';return x;})(),requestId:'test-'+Utilities.getUuid()});check('Edit '+record.sheet,result.id===record.id);});
  var updated=laV4Studio_({});check('All temporary linked tasks refresh',updated.tables.Tracker.rows.filter(function(row){return contexts.some(function(pair){return row.values[1]===pair[1].id&&row.values[5]===pair[0];});}).length===4);
  var blocked=false;try{laV4ValidateOnly_({sheet:'Tracker',id:created.filter(function(r){return r.sheet==='Tracker';})[0].id,changes:{'Assigned Email':''}});}catch(e){blocked=true;}check('Formula write blocked',blocked);
  check('Formulas unchanged',JSON.stringify(formulaBefore)===JSON.stringify(laV3Sheet_('Tracker').getRange(2,1,1,20).getFormulas()[0]));
  Logger.log(JSON.stringify({ok:true,checks:checks}));return {ok:true,checks:checks};
 }finally{
  var cleanupLock=laLock_();cleanupLock.waitLock(30000);
  try{created.reverse().forEach(function(record){var sheet=laV3Sheet_(record.sheet),row=laV3FindRowById_(sheet,record.id);if(!row)return;var schema=laV3SchemaUnlocked_(sheet);schema.fields.forEach(function(field){if((field.editable||field.id)&&!field.formulaControlled)sheet.getRange(row,field.column).clearContent();});if(record.sheet==='Tracker')PropertiesService.getScriptProperties().deleteProperty(olKey_(record.id));});SpreadsheetApp.flush();Logger.log('Temporary verification records removed; formulas retained.');}finally{cleanupLock.releaseLock();}
 }
}

function runStudioPreviewSnapshot(){
 var snapshot=JSON.stringify(laV4Studio_({}));
 for(var i=0;i<snapshot.length;i+=5000)Logger.log('STUDIO_SNAPSHOT '+String(i/5000)+' '+snapshot.slice(i,i+5000));
}

function laV4UniqueId_(sheet,id){
 var cfg=LA_ID_CONFIG[sheet.getName()],count=0;
 if(sheet.getLastRow()>1)sheet.getRange(2,cfg.idCol,sheet.getLastRow()-1,1).getDisplayValues().forEach(function(row){if(String(row[0]).trim()===String(id).trim())count++;});
 if(count>1)throw new Error('Duplicate permanent ID '+id+' in '+sheet.getName()+'. Resolve the source conflict before editing or linking tasks.');
}

/** Canonical roster names come from editable identity, never a stale formula spill. */
function laTeamDirectory_(){
 var sheet=laV3Sheet_('Team Directory'),h=sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0],name=h.indexOf('Active Members');if(name<0)name=h.indexOf('Display Name');
 var email=h.findIndex(function(n){return /^(email|email address)$/i.test(n);}),status=h.indexOf('Status'),cfg=LA_ID_CONFIG['Team Directory'];
 if(name<0||email<0||!cfg)throw new Error('Team identity columns are unavailable');
 var rows=sheet.getLastRow()>1?sheet.getRange(2,1,sheet.getLastRow()-1,h.length).getDisplayValues():[];
 return {ok:true,people:rows.map(function(v,i){return {id:String(v[cfg.idCol-1]||''),row:i+2,name:String(v[name]||'').trim(),email:String(v[email]||'').trim().toLowerCase(),status:String(v[status]||'').trim()};}).filter(function(p){return p.id&&p.name;})};
}
function laTeamAssignmentSchema_(sheet,schema){
 var fields=schema.fields.filter(function(f){return f.editable&&['Assigned To','Owner','Assigned by'].indexOf(f.name)>=0;});if(!fields.length||sheet.getName()==='Team Directory')return;
 var people=laTeamDirectory_().people.filter(function(p){return p.status.toLowerCase()==='active';});
 var names=people.filter(function(p){return people.filter(function(q){return q.name.toLowerCase()===p.name.toLowerCase();}).length===1;}).map(function(p){return p.name;});
 fields.forEach(function(f){f.options=names;f.type='dropdown';});
}
/** Email-keyed create is idempotent even if a response is lost. Never changes access or existing profile fields. */
function laEnsureTeamMember_(body){
 var email=String(body.email||'').trim().toLowerCase(),name=String(body.name||email).trim();if(!/^\S+@\S+\.\S+$/.test(email)||!name||name.length>160)throw new Error('Valid member name and email required');
 var lock=laLock_();lock.waitLock(30000);try{
 var sheet=laV3Sheet_('Team Directory'),schema=laV3SchemaUnlocked_(sheet),h=schema.headers,people=laTeamDirectory_().people,matches=people.filter(function(p){return p.email===email;});
 if(matches.length>1)throw new Error('Duplicate team email; resolve the directory before changing access');
 var row=matches.length?matches[0].row:null;
 if(!row){var cfg=LA_ID_CONFIG['Team Directory'],ids=sheet.getRange(2,cfg.idCol,Math.max(1,sheet.getLastRow()-1),1).getDisplayValues();row=2;ids.forEach(function(v,i){if(v[0])row=i+3;});if(row>sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),row-sheet.getMaxRows());
 var existing=sheet.getRange(row,1,1,h.length).getDisplayValues()[0];if(schema.fields.some(function(f){return f.editable&&existing[f.column-1];}))throw new Error('Next team row contains unfinished data');
 var changes={'Active Members':name,'Email':email,'Status':'Active'};
 Object.keys(changes).forEach(function(n){var f=schema.fields.find(function(f){return f.name===n;});if(!f||!f.editable||f.formulaControlled)throw new Error('Team identity field unavailable: '+n);});
 Object.keys(changes).forEach(function(n){var v=changes[n];sheet.getRange(row,h.indexOf(n)+1).setValue(/^[=+@\t\r]/.test(v)?"'"+v:v);});laAssignIdsUnlocked_(sheet,row,1);
 }
 // Extend an existing single-row display formula only into a genuinely empty cell.
 var col=h.indexOf('Display Name')+1;if(col>0){var cell=sheet.getRange(row,col);if(!cell.getFormula()&&!cell.getDisplayValue()){for(var r=2;r<row;r++){var formula=sheet.getRange(r,col).getFormulaR1C1();if(formula&&!/ARRAYFORMULA|FILTER|QUERY|SEQUENCE/i.test(formula)){cell.setFormulaR1C1(formula);break;}}}}
 SpreadsheetApp.flush();return {ok:true,person:laTeamDirectory_().people.filter(function(p){return p.email===email;})[0]};
 }finally{lock.releaseLock();}
}
