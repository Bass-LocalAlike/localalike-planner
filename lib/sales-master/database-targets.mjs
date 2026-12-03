import {decimal,decimalText} from './decimal.mjs';
import {rowVersion} from './database-versions.mjs';
const fields=['Year','Month','Owner / Team','Monthly Winning Goal (THB)','Monthly Pipeline Goal (THB)','Notes'];
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
export const targetKey=values=>JSON.stringify([String(values.Year),String(Number(values.Month)),String(values['Owner / Team']).trim().toLowerCase()]);
export function saveTarget(book,body,initial,now,uuid){
 if(body.module!=='performance'||body.canEditTargets!==true)fail('Target editing is not available for your account',403);
 if(!body.actor||typeof body.requestId!=='string'||body.requestId.length<16)fail('A signed-in editor and save reference are required');
 const table=book.state.TARGETS;if(!table||fields.some(f=>!table.headers.includes(f)))fail('Target fields are unavailable',503);
 const changes=body.changes;if(!changes||typeof changes!=='object'||Array.isArray(changes)||Object.keys(changes).some(f=>!fields.includes(f)))fail('Unknown target field');
 const values=Object.fromEntries(fields.map(f=>[f,String(changes[f]??'').trim()]));
 if(!/^\d{4}$/.test(values.Year)||Number(values.Year)<2020||Number(values.Year)>2100||!/^\d{1,2}$/.test(values.Month)||Number(values.Month)<1||Number(values.Month)>12)fail('Choose a valid reporting year and month');
 values.Month=String(Number(values.Month));
 if(!values['Owner / Team']||values['Owner / Team'].length>200||values.Notes.length>5000)fail('Enter an owner or team and keep notes within 5,000 characters');
 for(const f of fields.slice(3,5)){if(values[f]==='')continue;try{const n=decimal(values[f]);if(n.coefficient<0n||values[f].length>100)throw Error();values[f]=decimalText(n);}catch{fail('Targets must be positive amounts or zero; leave blank for an unset target');}}
 const key=targetKey(values),matches=table.rows.map((r,i)=>({r,i,values:Object.fromEntries(table.headers.map((h,c)=>[h,String(r[c]??'')]))})).filter(r=>r.r[0]&&targetKey(r.values)===key);
 if(matches.length>1)fail('Duplicate targets need reconciliation before editing',409);
 const existing=matches[0];
 if(body.id&&body.id!==key)fail('The reporting period and owner cannot change on an existing target');
 if(existing){if(!body.id||body.expectedVersion!==rowVersion('TARGETS',existing.r,existing.i,initial))fail('Target changed. Refresh before editing again.',409);}
 else if(body.id||body.expectedVersion)fail('Target no longer exists. Refresh before editing again.',409);
 const index=existing?existing.i:table.rows.length,row=existing?[...existing.r]:Array(table.headers.length).fill('');
 for(const f of fields)row[table.headers.indexOf(f)]=values[f];
 table.rows[index]=row;
 // Keep a permanent, actor-attributed change record alongside existing workflow events.
 const events=book.state['STATUS EVENTS'];if(!events)fail('Target history is unavailable',503);
 const audit={'Event ID':'EVT-'+uuid(),'Recorded At':now.toISOString(),'Effective Date':now.toISOString().slice(0,10),'Event Type':'target.save',Owner:body.actor,Reason:JSON.stringify({key,before:existing?.values||null,after:values}),'Source':'Planner','Idempotency Key':body.requestId};
 events.rows.push(events.headers.map(h=>audit[h]||''));
 return {item:{id:key,row:index+2,version:rowVersion('TARGETS',row,index,initial),values}};
}
