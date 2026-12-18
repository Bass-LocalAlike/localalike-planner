import {projectEntries} from '../studio/project-scope';
import {value,type Dataset} from '../studio/model';

// Allowlist both directions. New columns never become visible by default.
const fields:Record<string,string[]>={
 Project:['Project Name','Project Type','Objective','Owner','Target Audience','Platforms','Start Date','End Date','Departure Date','Status','Drive Folder / Brief','Remarks','Booking Deadline','Minimum Pax','Maximum Pax','Confirmed Pax','Booking / CTA Link'],
 Planner:['Topic / Campaign','Platform','Content Type','Publish Date','Caption','Words on Images/Videos','Call to Action','Brief or Raw Assets Link','Final URL','No Ads','Assigned by'],
 Tracker:['Task Description','Workflow Stage','Start Date','Deadline','Status','Task Brief','Assigned To','Assigned Email','Priority']
};
export function editorRecords(data:Dataset,id:string){
 const items=projectEntries(data,id,'Projects');
 if(!items.length||data.tables.Project?.rows.filter(r=>r.id===id).length!==1)throw Error('Unavailable project');
 return items.map(({source,record,title})=>{
  const t=data.tables[source]!;
  if(!record.id||t.rows.filter(r=>r.id===record.id).length!==1)throw Error('Ambiguous record');
  // projectEntries has already checked that these references resolve inside this grant.
  const parent=source==='Tracker'?{type:value(t,record,'Related Record Type').trim(),id:value(t,record,'Content Reference / Planner Row').trim()}:undefined;
  const status=source==='Planner'?value(t,record,'Prior/Status'):undefined;
  return {source,id:record.id,title,parent,status,plan:source==='Planner'?record.plan:undefined,fields:t.schema.headers.flatMap((name,i)=>{
   if(!fields[source]?.includes(name))return [];
   const field=t.schema.fields.find(f=>f.name===name);
   return [{name,value:String(record.values[i]||''),editable:!!field?.editable&&!field.formulaControlled&&!field.derived&&!field.id&&name!=='Project Type',options:field?.options||[]}];
  })};
 });
}
export function editorWrite(data:Dataset,id:string,input:any){
 const rec=editorRecords(data,id).find(r=>r.source===input.source&&r.id===input.id);
 if(!rec||!input.changes||!Object.keys(input.changes).length)throw Error('No matching record');
 const changes:Record<string,string>={},expectedValues:Record<string,string>={};
 for(const [key,v] of Object.entries(input.changes)){
  const f=rec.fields.find(f=>f.name===key);
  if(!f?.editable||typeof v!=='string'||v.length>20000||input.expected?.[key]!==f.value||/^\s*=/.test(v))throw Error('Invalid or stale field');
  changes[key]=v;expectedValues[key]=f.value;
 }
 const t=data.tables[rec.source]!, row=t.rows.find(r=>r.id===rec.id)!;
 for(const key of rec.source==='Planner'?['Preference ID','Project']:rec.source==='Tracker'?['Related Record Type','Content Reference / Planner Row']:['Project Type']){
  const i=t.schema.headers.indexOf(key);if(i>=0)expectedValues[key]=String(row.values[i]||'');
 }
 return {action:'v4.writeRecord',sheet:rec.source,id:rec.id,changes,expectedValues};
}
