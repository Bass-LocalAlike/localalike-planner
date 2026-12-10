import {workflowRanks} from '../studio/workflow-order.mjs';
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
 // Re-spacing must not change an already defined dependency between existing tasks.
 const oldRanks=workflowRanks(peers,read,'__sequence__'),nextRead=(row,name)=>name==='Sequence'?updates.find(u=>u.id===row.id).changes.Sequence:read(row,name),nextRanks=workflowRanks(peers,nextRead,'__sequence__');
 if(oldRanks&&peers.some(a=>peers.some(b=>(oldRanks.get(a.id)<oldRanks.get(b.id))!==(nextRanks.get(a.id)<nextRanks.get(b.id)))))throw Error('Existing parallel task order needs explicit workflow stages before insertion.');
 return {sequence:String((index+1)*1024),updates:updates.filter(u=>u.changes.Sequence!==read(peers.find(r=>r.id===u.id),'Sequence'))};
}
