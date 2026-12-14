'use client';
import type {ReactNode} from 'react';
/** One field order and layout for tasks opened from content, projects or standalone. */
export default function TaskEditFields({id,title,render}:{id?:string;title?:ReactNode;render:(name:string)=>ReactNode}){
 return <div className="task-edit-fields">
  {id&&<small className="task-edit-id">Task · {id}</small>}{title}
  <div className="task-edit-copy">{render('Task Brief')}{render('Remarks')}</div>
  <div className="task-edit-assignment">{render('Priority')}{render('Assigned To')}{render('Assigned Email')}</div>
  <div className="task-edit-dates">{['Start Date','Deadline','Completed Date','Days Remaining'].map(render)}</div>
  <div className="task-edit-links">{render('Related Record Type')}{render('Content Reference / Planner Row')}</div>
 </div>;
}
