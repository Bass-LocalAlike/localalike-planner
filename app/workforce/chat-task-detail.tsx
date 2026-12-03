'use client';
import {useEffect,useState} from 'react';
import {reviewPackets} from '@/lib/workforce/review';
import {pendingQuestions} from '@/lib/workforce/controls';
import type {Assignment} from '@/lib/workforce/model';
import type {Command} from '@/lib/workforce/service';
import ApprovalCards from './approval-cards';
import ReviewDocument from './review-document';
import {QuickReview} from './agent-brief';
type Task={id:string;title:string;raw:string;parentId?:string;parentSource?:string;assignment:Assignment};
export default function ChatTaskDetail({task,tasks,canEdit,canControl,actorEmail,locked,onSave}:{task:Task;tasks:Task[];canEdit:boolean;canControl:boolean;actorEmail?:string;locked:boolean;onSave:(action:string,extra?:Partial<Command>)=>Promise<boolean>}){
 const [drafts,setDrafts]=useState<Record<string,string>>({}),[owner,setOwner]=useState('');
 const key='la-office-replies:'+actorEmail;
 useEffect(()=>{let saved:Record<string,string>={};try{const value=JSON.parse(sessionStorage.getItem(key)||'{}');if(value&&typeof value==='object'&&!Array.isArray(value))saved=Object.fromEntries(Object.entries(value).filter((entry):entry is [string,string]=>typeof entry[1]==='string'&&entry[1].length<=3000));}catch{}queueMicrotask(()=>{setDrafts(saved);setOwner(key);});},[key]);
 useEffect(()=>{if(owner===key)try{sessionStorage.setItem(key,JSON.stringify(drafts));}catch{}},[drafts,key,owner]);

 useEffect(()=>{function confirmed(event:Event){const c=(event as CustomEvent<Command>).detail;if(c.id&&c.questionRef&&['answer','message'].includes(c.action)){const id=JSON.stringify([c.id,c.questionRef]);setDrafts(d=>d[id]===c.text?{...d,[id]:''}:d);}}window.addEventListener('la-workforce-confirmed',confirmed);return()=>window.removeEventListener('la-workforce-confirmed',confirmed);},[]);
 const packet=reviewPackets(tasks).find(p=>p.primary.id===task.id||p.support.some(t=>t.id===task.id));
 const questions=pendingQuestions(task.assignment);
 return <div className="office-chat-detail"><h3>{task.title}</h3>{questions.map(q=>{const id=JSON.stringify([task.id,q.ref]),text=drafts[id]||'';async function save(action:'answer'|'message'){if(await onSave(action,{id:task.id,expectedRemarks:task.raw,questionRef:q.ref,text}))setDrafts(d=>({...d,[id]:''}));}return <section key={q.ref}><QuickReview brief={q.brief}/><ReviewDocument text={q.text} question/>{canControl&&canEdit&&<><label>Your reply<textarea value={text} maxLength={3000} disabled={locked||owner!==key} onChange={e=>setDrafts(d=>({...d,[id]:e.target.value}))}/></label><div className="office-chat-actions"><button disabled={locked||!text.trim()} onClick={()=>void save('message')}>Add comment</button><button disabled={locked||!text.trim()} onClick={()=>void save('answer')}>Send answer</button></div><small>A comment keeps this open. An answer resolves it.</small></>}{(!canControl||!canEdit)&&<p>Read only. An authorised reviewer can answer this question.</p>}</section>;})}{task.assignment.deliverable&&<ApprovalCards packets={[packet||{primary:task,support:[]}]} focusTaskId={task.id} actorEmail={actorEmail} canEdit={canEdit} canControl={canControl} locked={locked} onSave={onSave} onSelect={()=>{}}/>}{!questions.length&&!task.assignment.deliverable&&<p>No pending question or returned report on this task.</p>}</div>;
}
