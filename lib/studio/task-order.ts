import {linkedTasks,relationship,value,type Dataset,type Entry,type RecordRow} from './model';

/** Sequence controls both presentation and workflow. */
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
 const table=data.tables.Tracker,peers=linkedTasks(data,parent);
 if(!table||!peers.some(task=>task.id===row.id&&task.row===row.row)||index<0||index>=peers.length)throw new Error('Refresh the linked tasks before reordering.');
 const ids=peers.filter(task=>task.id!==row.id).map(task=>task.id);ids.splice(index,0,row.id);
 return {...relationship(parent),ids,expected:peers.map(task=>({id:task.id,sequence:value(table,task,'Sequence')}))};
}
