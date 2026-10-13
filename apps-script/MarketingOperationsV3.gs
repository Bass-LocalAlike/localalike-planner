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
  joinTours: {sheets:['Join Tour'], page:'Join Tours'},
  comments: {sheets:['Comments'], page:'Comments'},
  calendar: {sheets:['Planner','Tracker','Project','Exhibition','Join Tour','Operation Log'], page:'Calendar'},
  overview: {sheets:['Project','Planner','Tracker','Exhibition','Join Tour','Operation Log','Leads'], page:'Overview'}
};

function laV3Dispatch_(body) {
  var action = String(body.action || '');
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
  schema.apiVersion = LA_V3_VERSION;
  return schema;
}

function laV3SchemaAction_(body) {
  var sheet = laV3Sheet_(body.sheet);
  var cache = CacheService.getScriptCache();
  var key = 'LA_SCHEMA_V3_' + sheet.getSheetId();
  if (!body.refresh) {
    var cached = cache.get(key);
    if (cached) return JSON.parse(cached);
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
    joinTours:laV3Count_('Join Tour',laV3StatusOpen_),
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
