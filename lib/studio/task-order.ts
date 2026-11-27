import {entries,linkedTasks,value,type Dataset,type Entry,type RecordRow} from './model';
import {taskWorkflow} from './workflow';

/** Sequence controls presentation; refuse a move that changes inferred dependencies. */
export function insertionSequence(data:Dataset,rows:RecordRow[],index:number){
 const table=data.tables.Tracker;
 const field=table?.schema.fields.find(field=>field.name==='Sequence');
 if(!table||!field?.editable||field.formulaControlled)throw new Error('Task ordering is unavailable in the current sheet schema.');
 if(index<0||index>rows.length)throw new Error('Choose a valid task position.');
 const numbers=rows.map(row=>Number(value(table,row,'Sequence')));
 if(numbers.some(n=>!Number.isFinite(n)||n<=0)||new Set(numbers).size!==numbers.length)throw new Error('Set unique positive Sequence values in the task editor before inserting at a specific position.');
 const before=index?numbers[index-1]:0,after=numbers[index];
 const next=after===undefined?before+1:(before+after)/2;
 if(!Number.isFinite(next)||next<=before||after!==undefined&&next>=after)throw new Error('These Sequence values are too close. Space them apart in the task editor first.');
 return String(next);
}
export function planTaskMove(data:Dataset,parent:Entry,row:RecordRow,index:number){
 const table=data.tables.Tracker;
 const peers=linkedTasks(data,parent);
 if(!table||!peers.some(task=>task.id===row.id&&task.row===row.row))throw new Error('Refresh the linked tasks before reordering.');
 const next=insertionSequence(data,peers.filter(task=>task.id!==row.id),index);
 const field=table.schema.fields.find(field=>field.name==='Sequence')!;
 const values=[...row.values];values[field.column-1]=next;
 const proposed={...data,tables:{...data.tables,Tracker:{...table,rows:table.rows.map(task=>task.id===row.id&&task.row===row.row?{...task,values}:task)}}};
 const signature=(dataset:Dataset)=>entries(dataset).filter(e=>e.source==='Tracker'&&peers.some(r=>r.id===e.record.id)).map(task=>[task.record.id,taskWorkflow(dataset,task).previous.map(previous=>previous.record.id).sort().join(',')].join(':')).sort().join('|');
 if(signature(data)!==signature(proposed))throw new Error('This move would change the existing task dependencies. Adjust the workflow in the task editor first.');
 return {Sequence:next};
}
