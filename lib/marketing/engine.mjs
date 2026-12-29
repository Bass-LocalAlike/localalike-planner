import {createHash,createHmac,randomUUID} from 'node:crypto';
import {MarketingBook,formatDate} from './book.mjs';
import {calculateMarketing} from './calculations.mjs';
import {calculateUGC} from './ugc-calculations.mjs';
import {executeUGCContract} from './ugc-contract.mjs';
import {insertionPlan,movePlan} from './insert-workflow.mjs';
import {taskGroupPlan} from './task-group.mjs';
import {completionPlan} from './complete-workflow.mjs';
import {executeContract} from './contract.mjs';
import {cancellationPlan,cancelsParent,parentCancelled} from './cancel-plan.mjs';
export function executeMarketingAction(state,body,{ownerKpi=false,siteAdmin=false,properties={},now=new Date(),calculateKpis,relationshipSecret}={}){
 if(body.action==='v4.writeRecord'&&body.id&&(body.sheet==='Planner'&&/^(posted|published)$/i.test(String(body.changes?.['Prior/Status']||'').trim())||body.sheet==='Project'&&/^(completed|done)$/i.test(String(body.changes?.Status||'').trim())))body={...body,action:'v4.completeWorkflow'};
 if(body.sheet==='Project' && /^join[ -]?tours?$/i.test(String(body.changes?.['Project Type']??'').trim()))
   throw Error('Manage Join Tour departures in Sales → Tour programs.');
 const props=structuredClone(properties),cache=new Map();
 // Budget columns are additive and materialize only inside a successful budget write.
 const budgetColumns=String(body.action).startsWith('kpi.records.')?['Planned Budget','Actual Spend','Budget KPI ID','Budget Allocation ID','Committed Spend','Refund Amount','Spend Approval','Archived At','KPI Inclusion']:['kpi.create','kpi.updateDefinition'].includes(body.action)?['Planned Budget','Budget Source KPI ID']:[];
 const budgetTable=String(body.action).startsWith('kpi.records.')?'KPI Records':'KPI Track';
 if(budgetColumns.some(h=>Object.hasOwn(body.changes||{},h))){state=structuredClone(state);const table=state[budgetTable];if(table)for(const h of budgetColumns)if(!table.headers.includes(h)){table.headers.push(h);if(table.schema?.fields)table.schema.fields.push({name:h,column:table.headers.length,editable:true});}}
 const primary=Object.fromEntries(Object.entries(state).filter(([k])=>!k.startsWith('UGC:'))),ugcState=Object.fromEntries(Object.entries(state).filter(([k])=>k.startsWith('UGC:')).map(([k,v])=>[k.slice(4),v]));
 const ugcBook=new MarketingBook(ugcState,b=>calculateUGC(b,now));ugcBook.getId=()=> '194BLVzJrrr9m0SHIHxxtxcGjzcl6xIdLlXLRveLC7EM';ugcBook.dirty=true;
 const combined=()=>({...book.state,...Object.fromEntries(Object.entries(ugcBook.state).map(([k,v])=>['UGC:'+k,v]))});
 const book=new MarketingBook(primary,b=>calculateMarketing(b,now,calculateKpis));book.dirty=true;
 class ClockDate extends Date{constructor(...args){super(...(args.length?args:[now.getTime()]));}static now(){return now.getTime();}static [Symbol.hasInstance](v){return v instanceof globalThis.Date;}}
 const services={Date:ClockDate,
  Utilities:{getUuid:randomUUID,DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,v)=>[...createHash('sha256').update(String(v)).digest()],computeHmacSha256Signature:(v,k)=>[...createHmac('sha256',String(k)).update(String(v)).digest()],base64EncodeWebSafe:v=>Buffer.from(v).toString('base64url'),formatDate,parseDate:(v,zone,pattern)=>{if(zone!=='Asia/Bangkok'||!['yyyy-MM-dd',"yyyy-MM-dd'T'HH:mm"].includes(pattern))throw Error('Unsupported date format');return new Date(String(v)+(String(v).length===10?'T12:00:00+07:00':':00+07:00'));}},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>{
   // Transaction-local authorization. Never write the derived role into stored grants.
   if(ownerKpi&&k==='LA_KPI_ACCESS_'+body.projectId&&body.action!=='kpi.setAccess')
    return JSON.stringify({...JSON.parse(props[k]||'{}'),[body.actorEmail.trim().toLowerCase()]:'admin'});
   // An Admin of the site is a KPI admin and has every Creator partnerships right, for this call only.
   if(siteAdmin&&k==='KPI_ACCESS_JSON'&&body.actorEmail)
    return JSON.stringify({...JSON.parse(props[k]||'{}'),[String(body.actorEmail).trim().toLowerCase()]:'admin'});
   // Who may grant or change a KPI admin: the signed-in site Admin, for this call only. Never read from stored settings.
   if(k==='KPI_SITE_ADMIN')return siteAdmin&&body.actorEmail?String(body.actorEmail).trim().toLowerCase():null;
   if(siteAdmin&&k==='UGC_APPROVER_EMAILS'&&body.userEmail)
    return [props[k],String(body.userEmail).trim().toLowerCase()].filter(Boolean).join(',');
   if(k==='UGC_SITE_ADMIN')return siteAdmin&&body.userEmail?String(body.userEmail).trim().toLowerCase():null;
   return k==='UGC_RELATIONSHIP_SECRET'?(relationshipSecret||null):props[k]??null;},getProperties:()=>structuredClone(props),setProperty:(k,v)=>{props[k]=String(v);},deleteProperty:k=>{delete props[k];}})},
  CacheService:{getScriptCache:()=>({get:k=>cache.get(k)??null,put:(k,v)=>cache.set(k,v),remove:k=>cache.delete(k)})},
  SpreadsheetApp:{openById:id=>{if(id===book.getId())return book;if(id===ugcBook.getId()&&Object.keys(ugcState).length)return ugcBook;throw Error('Unexpected marketing data source');},flush:()=>{book.recompute();ugcBook.recompute();},DataValidationCriteria:{VALUE_IN_LIST:'VALUE_IN_LIST',VALUE_IN_RANGE:'VALUE_IN_RANGE'},newDataValidation:()=>{let rule={condition:{type:'ONE_OF_LIST',values:[]},strict:true};return {requireValueInList(values){rule.condition.values=values.map(userEnteredValue=>({userEnteredValue}));return this;},setAllowInvalid(v){rule.strict=!v;return this;},build(){return rule;}};}},
  Sheets:{Spreadsheets:{batchUpdate:({requests},id)=>{if(id!==book.getId())throw Error('Unexpected marketing data source');for(const request of requests){const u=request.updateCells;if(!u||u.fields!=='userEnteredValue')throw Error('Unsupported database update');const s=book.getSheets().find(s=>s.getSheetId()===u.range.sheetId);if(!s)throw Error('Database table unavailable');for(const [ri,row]of u.rows.entries())for(const [ci,cell]of row.values.entries()){const v=cell.userEnteredValue||{};if('formulaValue'in v)throw Error('Formula input is not allowed');s.getRange(u.range.startRowIndex+1+ri,u.range.startColumnIndex+1+ci).setValue(v.stringValue??v.numberValue??v.boolValue??'');}}}}},
  tableRules:(sheet)=>{const result={};for(const f of sheet.data.schema?.fields||[]){if(!f.options)continue;const rule=sheet.getRange(2,f.column).getDataValidation();const opts=sheet.getName()==='Planner'&&f.name==='Project'?[...new Set([...f.options,...(book.state.Project?.rows||[]).filter(r=>['Idea','Planning','Active','Paused'].includes(String(r[book.state.Project.headers.indexOf('Status')]))).map(r=>String(r[book.state.Project.headers.indexOf('Project Name')])).filter(Boolean)])]:rule?.getCriteriaType()==='VALUE_IN_RANGE'?rule.getCriteriaValues()[0].getDisplayValues().flat().filter(Boolean):rule?.getCriteriaType()==='VALUE_IN_LIST'?rule.getCriteriaValues()[0]:f.options;result[f.column-1]={options:opts,source:'database',allowInvalid:!!f.allowInvalid};}return result;}
 };
 if(['Team Performance','Data Sources','Database Guide'].includes(body.sheet)&&['v3.readRecords','readTable','v3.schema','getSheetSchema'].includes(body.action)){
  book.recompute();const sheet=book.getSheetByName(body.sheet);if(!sheet)throw Error('Database table unavailable');const headers=sheet.data.headers,schema={...(sheet.data.schema||{}),headers,fields:headers.map((name,i)=>({...sheet.data.schema?.fields?.[i],name,column:i+1,editable:false}))};
  if(['v3.schema','getSheetSchema'].includes(body.action))return {result:{ok:true,...schema,sheet:body.sheet},state:combined(),properties:props};
  let rows=sheet.getLastRow()>1?sheet.getRange(2,1,sheet.getLastRow()-1,headers.length).getDisplayValues().map((values,i)=>({row:i+2,id:String(values[0]||''),values})).filter(r=>r.values.some(Boolean)):[];
  const search=String(body.search||'').toLowerCase();if(search)rows=rows.filter(r=>r.values.join(' ').toLowerCase().includes(search));const column=headers.indexOf(body.sort?.field);if(column>=0)rows.sort((a,b)=>a.values[column].localeCompare(b.values[column],undefined,{numeric:true})*(body.sort.direction==='desc'?-1:1));
  const offset=Math.max(0,Math.floor(Number(body.offset)||0)),limit=Math.min(5000,Math.max(1,Math.floor(Number(body.limit)||100)));return {result:{ok:true,sheet:body.sheet,headers,schema,rows:rows.slice(offset,offset+limit),total:rows.length,offset,limit,apiVersion:'marketing-database-v1'},state:combined(),properties:props};
 }
 if(body.action==='v4.deleteWorkflowTask'){
  if(body.sheet!=='Tracker'||!body.id||body.intent!=='deleteTask'||body.taskDeletionAllowed!==true||Object.keys(body.changes||{}).length)throw Error('Task deletion requires explicit task edit access.');
  const data=executeContract(book,{action:'v4.studio',sheets:['Tracker']},services),table=data.tables.Tracker,rows=table?.rows.filter(row=>row.id===body.id)||[];
  if(rows.length!==1)throw Error('Task is missing or duplicated. Refresh before deleting.');
  const row=rows[0];
  if(!body.expectedValues||table.schema.headers.some((name,i)=>!Object.hasOwn(body.expectedValues,name)||String(body.expectedValues[name])!==String(row.values[i]||'')))throw Error('Task changed. Refresh before deleting.');
  // Clear this permanent record slot without shifting other row references or recycling its ID.
  const counter='LA_PERMANENT_ID_V3_Tracker';props[counter]=String(Math.max(Number(props[counter])||0,...table.rows.map(r=>Number(/^T(\d+)$/i.exec(r.id)?.[1])||0)));
  const target=book.state.Tracker;target.rows[row.row-2]=Array(target.headers.length).fill('');
  for(const map of ['display','formulas'])for(const key of Object.keys(target[map]||{}))if(key.startsWith(row.row+':'))delete target[map][key];
  book.dirty=true;book.recompute();
  return {result:{ok:true,id:body.id,deletedTaskId:body.id},state:combined(),properties:props};
 }
 if(body.action==='v4.moveWorkflowTask'){
  const data=executeContract(book,{action:'v4.studio',sheets:['Tracker']},services),plan=movePlan(data,body);
  const updates=plan.map(task=>({...task,sheet:'Tracker',actorEmail:body.actorEmail,actorName:body.actorName,action:'v4.writeRecord',requestId:'move-'+createHash('sha256').update(JSON.stringify([body.requestId,task.id])).digest('hex')}));
  for(const update of updates)executeContract(book,{...update,action:'v4.validateRecord'},services);
  for(const update of updates)executeContract(book,update,services);
  return {result:{ok:true,id:body.id,orderedTaskIds:body.order.ids},state:combined(),properties:props};
 }
 if(body.action==='v4.insertWorkflowTask'){
  const data=executeContract(book,{action:'v4.studio',sheets:['Tracker','Project','Planner']},services),plan=insertionPlan(data,body);
  const root={...structuredClone(body),action:'v4.writeRecord',changes:{...body.changes,Sequence:plan.sequence}};
  executeContract(book,{...root,action:'v4.validateRecord'},services);
  const updates=plan.updates.map(task=>({...task,sheet:'Tracker',actorEmail:body.actorEmail,actorName:body.actorName,action:'v4.writeRecord',requestId:'insert-'+createHash('sha256').update(JSON.stringify([body.requestId,task.id])).digest('hex')}));
  for(const update of updates)executeContract(book,{...update,action:'v4.validateRecord'},services);
  for(const update of updates)executeContract(book,update,services);
  const result=executeContract(book,root,services);
  return {result,state:combined(),properties:props};
 }
 if(body.action==='v4.finishTaskGroup'){
  const data=executeContract(book,{action:'v4.studio',sheets:['Tracker','Project','Planner']},services),plan=taskGroupPlan(data,body);
  const updates=plan.map(task=>({...task,sheet:'Tracker',actorEmail:body.actorEmail,actorName:body.actorName,action:'v4.writeRecord',requestId:'group-'+createHash('sha256').update(JSON.stringify([body.requestId,task.id])).digest('hex')}));
  for(const update of updates)executeContract(book,{...update,action:'v4.validateRecord'},services);
  for(const update of updates)executeContract(book,update,services);
  return {result:{ok:true,id:body.id,updatedTaskIds:updates.map(update=>update.id),updatedTaskStatus:updates[0]?.changes.Status||'',taskGroupMode:body.taskGroup.mode},state:combined(),properties:props};
 }
 // Cancelling content or a project cancels its open linked tasks in this same transaction (cancel-plan.mjs), so the
 // record can never be saved Cancelled with work still open under it, whichever screen or service saved it.
 if(body.action==='v4.writeRecord'&&cancelsParent(body)){
  const root=structuredClone(body);
  executeContract(book,{...root,action:'v4.validateRecord'},services);
  const data=executeContract(book,{action:'v4.studio',sheets:['Tracker','Project','Planner']},services),plan=cancellationPlan(data,body);
  const updates=plan.tasks.map(task=>({...task,sheet:'Tracker',actorEmail:body.actorEmail,actorName:body.actorName,action:'v4.writeRecord',requestId:'cancel-'+createHash('sha256').update(JSON.stringify([body.requestId,task.id])).digest('hex')}));
  for(const update of updates)executeContract(book,{...update,action:'v4.validateRecord'},services);
  for(const update of updates)executeContract(book,update,services);
  const result=executeContract(book,root,services);
  return {result:{...result,cancelledTaskIds:updates.map(u=>u.id),cancelledTaskStatus:plan.status,cancelledContentIds:plan.contentIds},state:combined(),properties:props};
 }
 // Repair for a record that is already Cancelled but still has open linked tasks (saved before this rule, or edited
 // directly). The caller names the exact open task set it reviewed in the dry run; any difference refuses the whole
 // repair, so nothing is cancelled that was not reviewed.
 if(body.action==='v4.cancelOpenLinkedTasks'){
  if(!['Planner','Project'].includes(body.sheet)||!body.id||!Array.isArray(body.expectedTaskIds))throw Error('Choose a cancelled record and the open tasks reviewed in the dry run.');
  const data=executeContract(book,{action:'v4.studio',sheets:['Tracker','Project','Planner']},services);
  if(!parentCancelled(data,body.sheet,body.id))throw Error('This record is not Cancelled. Nothing was changed.');
  const plan=cancellationPlan(data,body),ids=plan.tasks.map(t=>t.id).sort(),expected=[...new Set(body.expectedTaskIds.map(String))].sort();
  if(JSON.stringify(ids)!==JSON.stringify(expected))throw Error('The open linked tasks changed since the dry run. Run the dry run again.');
  const updates=plan.tasks.map(task=>({...task,sheet:'Tracker',actorEmail:body.actorEmail,actorName:body.actorName,action:'v4.writeRecord',requestId:'repair-'+createHash('sha256').update(JSON.stringify([body.requestId,task.id])).digest('hex')}));
  for(const update of updates)executeContract(book,{...update,action:'v4.validateRecord'},services);
  for(const update of updates)executeContract(book,update,services);
  return {result:{ok:true,id:body.id,cancelledTaskIds:updates.map(u=>u.id),cancelledTaskStatus:plan.status,cancelledContentIds:plan.contentIds},state:combined(),properties:props};
 }
 if(body.action==='v4.completeWorkflow'){
  if(body.expectedValues?.[body.sheet==='Planner'?'Prior/Status':'Status']===undefined)throw Error('Refresh the current status before completing.');
  const root={...structuredClone(body),action:'v4.writeRecord',...(body.sheet==='Planner'?{intent:'markPosted'}:{})};
  executeContract(book,{...root,action:'v4.validateRecord'},services);
  const data=executeContract(book,{action:'v4.studio',sheets:['Tracker','Project','Planner',...(book.state.Exhibition?['Exhibition']:[])]},services),plan=completionPlan(data,body);
  if(plan.tasks.length&&!body.taskCompletionAllowed)throw Error('Completing linked tasks requires Task Tracker edit access.');
  const updates=plan.tasks.map(task=>({...task,sheet:'Tracker',actorEmail:body.actorEmail,actorName:body.actorName,action:'v4.writeRecord',requestId:'cascade-'+createHash('sha256').update(JSON.stringify([body.requestId,task.id])).digest('hex')}));
  for(const update of updates)executeContract(book,{...update,action:'v4.validateRecord'},services);
  for(const update of updates)executeContract(book,update,services);
  const result=executeContract(book,root,services);
  return {result:{...result,completedTaskIds:updates.map(u=>u.id),completedTaskStatus:plan.status},state:combined(),properties:props};
 }
 const result=String(body.action).startsWith('ugc.')?executeUGCContract(ugcBook,{...structuredClone(body),action:body.action.slice(4)},services):executeContract(book,structuredClone(body),services);
 return {result,state:combined(),properties:props};
}
