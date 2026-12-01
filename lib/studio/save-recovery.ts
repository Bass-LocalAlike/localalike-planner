import {isoDate,value,type Dataset,type Source} from './model';
type Body={sheet:Source;id?:string;changes?:Record<string,unknown>;expectedValues?:Record<string,string>;requestId?:string;intent?:string};
type Call=(body:Record<string,unknown>,attempts?:number)=>Promise<unknown>;
/** Verify saved edits; only a guarded existing standalone completion may resume the original source request. */
export function studioSaveRecovery(body:Body,call:Call,actor?:{email:string;name:string}){
 if(!body.id||body.intent)return {};
 return {preflight:async()=>{await call({...body,action:'v4.validateRecord'},1);},recover:async()=>{
  const data=await call({action:'v4.studio',sheets:[body.sheet]},1) as Dataset,table=data.tables[body.sheet],rows=table?.rows.filter(row=>row.id===body.id)||[];
  if(!table||rows.length!==1)return null;const row=rows[0],changes=Object.entries(body.changes||{});if(!changes.length)return null;
  for(const [name,wanted] of changes){const field=table.schema.fields.find(f=>f.name===name);if(!field?.editable||field.formulaControlled||field.id)return null;const expected=Array.isArray(wanted)?wanted.join(', '):String(wanted??''),actual=value(table,row,name);if(field.type==='date'&&/^\d{4}-\d{2}-\d{2}$/.test(expected)){if(isoDate(actual)!==expected)return null;}else if(actual!==expected)return null;}
  return {ok:true,id:row.id,row:row.row,values:row.values,recovered:true};
 },resumeIdempotentUpdate:async()=>{
  // Only the owner-requested completion of an existing standalone task can resume.
  // The original source request ID, unique permanent ID, script lock/cache and expected status remain mandatory.
  if(!actor||body.sheet!=='Tracker'||Object.keys(body.changes||{}).length!==1||body.changes?.Status!=='Completed'||!body.expectedValues?.Status||body.expectedValues.Status==='Completed'||!body.requestId)return null;
  const data=await call({action:'v4.studio',sheets:['Tracker']},1) as Dataset,table=data.tables.Tracker,rows=table?.rows.filter(row=>row.id===body.id)||[];
  if(!table||rows.length!==1)return null;const row=rows[0];const relatedType=value(table,row,'Related Record Type').trim();if((relatedType&&relatedType!=='General')||value(table,row,'Content Reference / Planner Row').trim()||value(table,row,'Status')!==body.expectedValues.Status)return null;
  return await call({...body,action:'v4.writeRecord',actorEmail:actor.email,actorName:actor.name},1) as Record<string,unknown>;
 }};
}
