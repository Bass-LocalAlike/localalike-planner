import {createHash} from 'node:crypto';
import {TRACKER_HEADERS,DATE_FIELDS,CUTOVER_GATES} from './contract.mjs';
export function canonical(value){if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical(value[key])).join(',')+'}';return JSON.stringify(value);}
export const digest=value=>createHash('sha256').update(canonical(value)).digest('hex');
export function cellText(cell={}){if(typeof cell.formattedValue==='string')return cell.formattedValue;const v=cell.effectiveValue||cell.userEnteredValue||{};if('stringValue'in v)return v.stringValue;if('numberValue'in v)return String(v.numberValue);if('boolValue'in v)return String(v.boolValue).toUpperCase();return '';}
function serialDate(cell){const n=cell?.effectiveValue?.numberValue;if(typeof n!=='number'||!Number.isFinite(n))return '';const date=new Date(Date.UTC(1899,11,30)+Math.floor(n)*86400000);return Number.isNaN(date.getTime())?'':date.toISOString().slice(0,10);}
function contextRows(context,title){const sheet=context?.sheets?.find(s=>s.properties.title===title);return (sheet?.data||[]).flatMap(d=>(d.rowData||[]).map((row,i)=>({row:(d.startRow||0)+i+1,startColumn:d.startColumn||0,cells:row.values||[]})));}
function parentIds(context,title){return new Set(contextRows(context,title).filter(r=>r.row>1).map(r=>cellText(r.cells[0])).filter(Boolean));}
export function normalizeSnapshot(snapshot,context={},inventory={},journals=[]){
 if(snapshot?.format!=='tracker-native-v1'||!snapshot.coverage||!Array.isArray(snapshot.chunks))throw Error('A bounded native Tracker snapshot is required.');
 const {startRow,endRow,startColumn,endColumn}=snapshot.coverage;if(startRow!==1||startColumn!==1||endColumn!==TRACKER_HEADERS.length||!Number.isInteger(endRow)||endRow<2)throw Error('Invalid source coverage.');
 const native=new Map();let next=1;
 for(const chunk of snapshot.chunks){if(chunk.start!==next||!Number.isInteger(chunk.end)||chunk.end<chunk.start||chunk.end>endRow)throw Error('Missing or overlapping source coverage.');next=chunk.end+1;
  const sheets=chunk.result?.sheets;if(!Array.isArray(sheets)||sheets.length!==1||sheets[0].properties.title!=='Tracker')throw Error('Wrong source sheet.');
  for(const data of sheets[0].data||[]){if((data.startColumn||0)!==0)throw Error('Partial-width source snapshot.');const first=(data.startRow||0)+1;if(first<chunk.start||first>chunk.end)throw Error('Source range mismatch.');for(const [i,row]of(data.rowData||[]).entries()){const n=first+i;if(n>chunk.end||native.has(n)||(row.values||[]).length>endColumn)throw Error('Overlapping or overflowing source cells.');native.set(n,row.values||[]);}}
 }
 if(next!==endRow+1)throw Error('Incomplete source coverage.');
 const headers=Array.from({length:endColumn},(_,i)=>cellText(native.get(1)?.[i]));if(canonical(headers)!==canonical(TRACKER_HEADERS))throw Error('Tracker headers changed; review the contract before importing.');
 const archive=[],tasks=[],issues=[],counts={physicalRows:endRow-1,populatedRows:0,taskRows:0,unidentifiedRows:0,blankRows:0,formulaCells:0,cellErrors:0,unreconciledParents:0,standaloneTasks:0,journalHeads:0,journalEvents:0,journalReceipts:0},seen=new Set(),parents={Content:parentIds(context,'Planner'),Project:parentIds(context,'Project'),Exhibition:parentIds(context,'Exhibition')};
 for(let row=2;row<=endRow;row++){const cells=Array.from({length:endColumn},(_,i)=>native.get(row)?.[i]||{}),values=cells.map(cellText),id=values[0];const populated=cells.some(c=>c.userEnteredValue!==undefined||c.effectiveValue!==undefined||!!c.formattedValue);
  const record={sourceRow:row,taskId:id,cells,values,version:digest({headers,cells})};archive.push(record);
  cells.forEach((c,i)=>{if(c.userEnteredValue?.formulaValue)counts.formulaCells++;if(c.effectiveValue?.errorValue){counts.cellErrors++;issues.push({row,field:headers[i],code:'source_cell_error'});}});
  if(!populated){counts.blankRows++;continue;}counts.populatedRows++;
  if(!id){counts.unidentifiedRows++;issues.push({row,code:'populated_without_id'});continue;}
  if(seen.has(id))issues.push({row,code:'duplicate_id'});seen.add(id);if(id!==id.trim())issues.push({row,code:'padded_id'});
  const read=field=>values[headers.indexOf(field)],type=read('Related Record Type'),parent=read('Content Reference / Planner Row');
  if((!type||type==='General')&&!parent)counts.standaloneTasks++;else if(!(Object.prototype.hasOwnProperty.call(parents,type)&&parents[type].has(parent))){counts.unreconciledParents++;issues.push({row,code:'unreconciled_parent'});}
  const rawDates=Object.fromEntries(DATE_FIELDS.flatMap(field=>{const date=serialDate(cells[headers.indexOf(field)]);return date?[[field,date]]:[];}));
  tasks.push({id,row,values,rawDates,version:record.version});counts.taskRows++;
 }
 const formulaDependencies=(inventory.formulas||[]).filter(f=>/\bTracker!|'Tracker'!/i.test(f.formula));
 if(!Array.isArray(journals)||journals.length!==3||journals.some(r=>r.success!==true||!Array.isArray(r.results)))throw Error('Complete successful journal table exports are required.');
 const headRows=journals[0]?.results||[],eventRows=journals[1]?.results||[],receiptRows=journals[2]?.results||[];counts.journalHeads=headRows.length;counts.journalEvents=eventRows.length;counts.journalReceipts=receiptRows.length;
 const eventIndex=new Map(eventRows.map(e=>[e.task+':'+e.event_hash,e]));
 for(const h of headRows){const task=tasks.find(t=>t.id===h.task);if(!task){issues.push({code:'journal_task_missing'});continue;}const raw=task.values[headers.indexOf('Remarks')];if(createHash('sha256').update(raw).digest('hex')!==h.base_hash)issues.push({row:task.row,code:'journal_base_mismatch'});try{const refs=JSON.parse(h.event_hashes);if(!Array.isArray(refs))throw Error('Invalid references');for(const ref of refs){const event=eventIndex.get(h.task+':'+ref);if(!event)issues.push({row:task.row,code:'journal_event_missing'});else if(createHash('sha256').update(event.payload).digest('hex')!==ref)issues.push({row:task.row,code:'journal_event_hash_mismatch'});}}catch{issues.push({row:task.row,code:'invalid_journal_head'});}}
 const formulaSummary=formulaDependencies.reduce((out,f)=>(out[f.sheet]=(out[f.sheet]||0)+1,out),{});
 return {format:'tracker-stage-v1',headers,archive,tasks,journals,formulaDependencies,sourceDigest:digest({headers,archive}),report:{archiveComplete:true,counts,issues,formulaDependencies:formulaSummary,cutoverReady:false,remainingGates:[...CUTOVER_GATES]}};
}
