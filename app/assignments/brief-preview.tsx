'use client';
import {DateInput} from '@/components/ui/date-input';
import {useState} from 'react';
import {Check,UserRound,ClipboardList,MessageCircle,ShieldCheck} from 'lucide-react';
import {EMPTY_BRIEF,briefQuestions,type RequestBrief} from '@/lib/assignments/brief';
import './brief-preview.css';
export default function BriefPreview({department}:{department:string}){
 const [brief,setBrief]=useState<RequestBrief>({...EMPTY_BRIEF}),[review,setReview]=useState(false);
 const steps=[{icon:ClipboardList,label:'Prepare brief'},{icon:MessageCircle,label:'Clarify missing details'},{icon:UserRound,label:'Human lead accepts'},{icon:Check,label:'Create linked work'}];
 const questions=briefQuestions(brief),update=(patch:Partial<RequestBrief>)=>{setBrief(value=>({...value,...patch}));setReview(false);};
 return <section className="assignment-preview" aria-labelledby="assignment-preview-title"><div className="assignment-preview-heading"><div><h2 id="assignment-preview-title">Prepare a {department} request</h2><p>Explore the brief before request submission becomes available.</p></div><span className="assignment-human"><ShieldCheck size={15}/>Human acceptance required</span></div>
 <ol className="assignment-flow">{steps.map(({icon:Icon,label})=><li key={label}><Icon size={15}/><span>{label}</span></li>)}</ol>
 <p className="assignment-identity">Your signed-in identity will be recorded as the sender. Acting for a department will require verified authorisation. The original request will stay linked to the resulting work.</p>
 <form onSubmit={event=>{event.preventDefault();setReview(true);}}><label>Intended outcome<input maxLength={1000} value={brief.outcome} onChange={e=>update({outcome:e.target.value})} placeholder="What should this work achieve?"/></label><label>Deliverables<textarea maxLength={4000} value={brief.deliverables} onChange={e=>update({deliverables:e.target.value})} placeholder="What do you need the team to deliver?"/></label><label>Context and source references<textarea maxLength={4000} value={brief.context} onChange={e=>update({context:e.target.value})} placeholder="Background, existing record references and useful links"/></label><label>Requested deadline <span>(optional)</span><DateInput type="date" value={brief.requestedDate} onChange={e=>update({requestedDate:e.target.value})}/><small>This is a request. The receiving human lead confirms the agreed deadline.</small></label><div className="assignment-preview-actions"><button type="submit">Review brief preview</button><small>Preview only · kept on this page until you leave · nothing sent</small></div></form>
 {review&&<div className="assignment-brief-check" aria-live="polite"><h3>{questions.length?'Details to clarify':'Brief preview prepared'}</h3>{questions.length?<ul>{questions.map(question=><li key={question}>{question}</li>)}</ul>:<p>The brief has an outcome and deliverables. This preparation check does not accept or assign the work.</p>}<p><strong>Before execution:</strong> the receiving human lead confirms acceptance, an authorised owner, the agreed scope and deadline.</p><p>Acceptance covers this work request. Publishing, spending and final approvals keep their own rules.</p></div>}
 <p className="structure-muted">Updating — request sending and lead setup are still being prepared. No request, task or content record has been created.</p></section>;
}
