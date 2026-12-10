import {timelineTasks} from '../studio/workflow-order.mjs';
/** The visible adjacent anchors are checked inside the same transaction as creation. */
export function insertionPlan(data,body){
 const p=body.placement,table=data.tables.Tracker;if(body.sheet!=='Tracker'||body.id||!p||!table)throw Error('Choose a saved parent and task position.');
 const read=(row,name)=>String(row.values[table.schema.headers.indexOf(name)]||''),type=String(body.changes?.['Related Record Type']||''),id=String(body.changes?.['Content Reference / Planner Row']||'');
 if(p.type!==type||p.id!==id||!id||!['Content','Project','Exhibition'].includes(type))throw Error('Task position does not match its parent.');
 const peers=table.rows.filter(row=>read(row,'Related Record Type')===type&&read(row,'Content Reference / Planner Row')===id).sort((a,b)=>{const x=Number(read(a,'Sequence')),y=Number(read(b,'Sequence'));return (x>0?x:Infinity)-(y>0?y:Infinity)||a.row-b.row;});
 if(peers.some(row=>!row.id||table.rows.filter(r=>r.id===row.id).length!==1))throw Error('Resolve missing or duplicate task IDs before inserting.');
 const before=p.before?peers.findIndex(row=>row.id===p.before):peers.length,after=p.after?peers.findIndex(row=>row.id===p.after):-1;
 if(before<0||p.after&&after<0||after+1!==before)throw Error('Task positions changed. Reopen the insertion point.');
 const index=before,updates=peers.map((row,i)=>({id:row.id,changes:{Sequence:String((i+(i>=index?1:0)+1)*1024)},expectedValues:Object.fromEntries(['Sequence','Workflow Stage','Related Record Type','Content Reference / Planner Row'].map(name=>[name,read(row,name)]))}));
 return {sequence:String((index+1)*1024),updates:updates.filter(u=>u.changes.Sequence!==read(peers.find(r=>r.id===u.id),'Sequence'))};
}

/** Validate the entire visible order before committing a drag as one transaction. */
export function movePlan(data,body){
 const p=body.order,table=data.tables.Tracker;if(body.sheet!=='Tracker'||!body.id||!p||!table||!['Content','Project','Exhibition'].includes(p.type)||!p.id)throw Error('Choose a saved task timeline.');
 const read=(row,name)=>String(row.values[table.schema.headers.indexOf(name)]||'');
 const peers=timelineTasks(table.rows.filter(r=>read(r,'Related Record Type')===p.type&&read(r,'Content Reference / Planner Row')===p.id),read);
 if(!Array.isArray(p.ids)||!Array.isArray(p.expected)||p.ids.length!==peers.length||new Set(p.ids).size!==peers.length||!p.ids.includes(body.id)||peers.some(r=>!r.id||table.rows.filter(x=>x.id===r.id).length!==1||!p.ids.includes(r.id)))throw Error('Task positions changed. Refresh before moving.');
 if(p.expected.length!==peers.length||peers.some((r,i)=>p.expected[i]?.id!==r.id||String(p.expected[i]?.sequence)!==read(r,'Sequence')))throw Error('Task positions changed. Refresh before moving.');
 return p.ids.map((id,i)=>{const row=peers.find(r=>r.id===id);return {id,changes:{Sequence:String((i+1)*1024)},expectedValues:Object.fromEntries(['Sequence','Related Record Type','Content Reference / Planner Row'].map(name=>[name,read(row,name)]))};}).filter(u=>u.changes.Sequence!==read(peers.find(r=>r.id===u.id),'Sequence'));
}
