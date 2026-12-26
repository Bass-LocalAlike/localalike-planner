export const taskSchema="CREATE TABLE IF NOT EXISTS program_task_history (slug TEXT NOT NULL,revision INTEGER NOT NULL,mutation TEXT UNIQUE NOT NULL,actor TEXT NOT NULL,updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,steps TEXT NOT NULL,PRIMARY KEY(slug,revision))";
export const statuses=["Not started","In progress","Blocked","Done","Cancelled"];
export const priorities=["Low","Normal","High","Urgent"];
export const fields=["Task Description","Task Brief","Remarks","Assigned Email","Priority","Start Date","Deadline","Status"];
export type Step={id:string;values:Record<string,string>};
export function applyStep(current:Step[],input:{id:string;remove?:boolean;move?:number;changes?:Record<string,string>;before?:string},people:string[]){
 const steps=current.slice(),index=steps.findIndex(s=>s.id===input.id);
 if(!/^PT-[a-f0-9-]{36}$/.test(input.id))throw Error("Invalid task.");
 if(input.remove!==undefined){
  if(input.remove!==true||index<0||input.move!==undefined||input.changes!==undefined||input.before!==undefined)throw Error("Invalid task removal.");
  steps.splice(index,1);
  return steps;
 }
 if(input.move!==undefined){
  if(index<0||![-1,1].includes(input.move)||!steps[index+input.move])throw Error("Invalid step position.");
  steps.splice(index+input.move,0,...steps.splice(index,1));
  return steps;
 }
 const changes=input.changes;
 if(!changes||typeof changes!=="object"||Array.isArray(changes)||Object.entries(changes).some(([k,v])=>!fields.includes(k)||typeof v!=="string"||v.length>5000))throw Error("Check the task fields.");
 const values:Record<string,string>={Priority:"Normal",Status:"Not started",...steps[index]?.values,...changes};
 const title=values["Task Description"]?.trim();
 if(!title||title.length>250)throw Error("Enter a task title up to 250 characters.");
 values["Task Description"]=title;
 if(!statuses.includes(values.Status)||!priorities.includes(values.Priority))throw Error("Check priority and status.");
 if(changes["Assigned Email"]&&!people.includes(changes["Assigned Email"]))throw Error("Choose a program team member.");
 const start=values["Start Date"],end=values.Deadline;
 for(const d of [start,end])if(d&&(!/^\d{4}-\d\d-\d\d$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d))throw Error("Check the dates.");
 if(start&&end&&end<start)throw Error("Deadline must be on or after the start date.");
 const step={id:input.id,values};
 if(index>=0)steps[index]=step;
 else{
 const at=input.before?steps.findIndex(s=>s.id===input.before):steps.length;
 if(at<0)throw Error("Refresh the task order.");
 steps.splice(at,0,step);
 }
 if(new TextEncoder().encode(JSON.stringify(steps)).length>800000)throw Error("Task storage limit reached.");
 return steps;
}
