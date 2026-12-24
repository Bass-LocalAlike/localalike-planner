'use client';
import WebsiteRequests from '../pipeline/website-requests';
import WebsiteBookings from '../website/website-bookings';
import WebsiteChats from '../website/website-chats';
import '../website/website.css';
import {useState} from 'react';
import RequestWorkspace from '../assignments/request-workspace';
import type {Department} from '@/lib/assignments/model';
import {ArrowUpRight,Check,Clock3,Inbox,ClipboardList} from 'lucide-react';
import {DEPARTMENTS,STRUCTURE_PAGES} from './company-structure';
import './structure-workspace.css';
export default function StructureWorkspace({page,canView,onNavigate,onInbox,actorEmail}:{actorEmail:string;page:string;canView:(page:string)=>boolean;onNavigate:(page:string)=>void;onInbox:()=>void}){
 const [selected,setSelected]=useState<string>(''),[chats,setChats]=useState(false);
 const department=DEPARTMENTS.find(d=>d.hub===page||page.startsWith(d.id==='executive'?'Executive':d.id==='central'?'Central':d.id==='operations'?'Operations':d.id==='projects'?'Project':d.name));
 const salesPages=['Customers & Contacts','Proposals & Quotations','Bookings'];const context=department||(salesPages.includes(page)?DEPARTMENTS.find(d=>d.id==='sales'):page==='Company Support'?DEPARTMENTS.find(d=>d.id==='central'):page==='Tour Calendar'?DEPARTMENTS.find(d=>d.id==='operations'):undefined);
 const choice=DEPARTMENTS.find(d=>d.id===selected),description=STRUCTURE_PAGES.find(([name])=>name===page)?.[3];
 const tools=context?.tools.filter(canView)||[];
 // Website requests and the Sales page links belong to Sales pages only, never to a Work hub.
 if(['Bookings','Proposals & Quotations'].includes(page))return <section className="website-manager">
   <div className="wm-horizon wm-horizon-links">
     <div style={{flexWrap:'wrap'}}>{['Sales Pipeline','Bookings','Proposals & Quotations','Sales Work Hub'].filter(t=>t!==page&&canView(t)).map(t=><button key={t} onClick={()=>onNavigate(t)}>{t==='Proposals & Quotations'?'Proposals':t==='Sales Pipeline'?'Trips & requests':t}</button>)}</div>
   </div>
   <WebsiteRequests key={page} expanded={page==='Proposals & Quotations'} refresh={()=>{}}/>
   {page==='Bookings' && <div className="website-manager"><div className="wm-tabs" role="tablist" aria-label="Website bookings and chats">{[false,true].map(on=><button key={String(on)} role="tab" aria-selected={chats===on} className={chats===on?'active':''} onClick={()=>setChats(on)}>{on?'Website chats':'Website bookings'}</button>)}</div>{chats?<WebsiteChats/>:<WebsiteBookings sales/>}</div>}

 </section>;
 return <div className="structure-workspace"><header><p>{description}</p><span className="structure-state"><Clock3 size={14}/>{page==='Assign Work'?'Human acceptance required':'Updating · structure prepared'}</span></header>
 {page==='Assign Work'?<><section aria-labelledby="department-choice"><h2 id="department-choice">Choose a receiving department</h2><p>Save a private draft, then submit to a configured department head. The receiving head clarifies missing information and confirms the owner, scope and delivery date before accepting. Submission creates no execution work.</p><div className="structure-departments">{DEPARTMENTS.map(d=><button key={d.id} aria-pressed={selected===d.id} onClick={()=>setSelected(d.id)}><span className="structure-card-heading"><strong>{d.name}</strong>{selected===d.id&&<Check size={17}/>}</span><span>{d.description}</span><small>{d.id==='marketing'?'Marketing coordinator · Ari':'Department coordinator · setup pending'}</small></button>)}</div></section>{choice&&<RequestWorkspace key={choice.id+actorEmail} actorEmail={actorEmail} initialDepartment={choice.id as Department}/>}</>:page==='Inbox'?<section><Inbox size={24}/><h2>Your notifications</h2><p>Open the current inbox for notifications and decisions you can access. Department intake notifications will join this flow when assignment intake is ready.</p><button className="structure-action" onClick={onInbox}>Open inbox<ArrowUpRight size={15}/></button></section>:<><section><h2>{page.endsWith('Work Hub')?'Department workflow':'Workspace preparation'}</h2><p>{page==='My Requests'?'Your sent requests will keep their original sender, represented department and linked work. This request-tracking view is being prepared.':'This page is being prepared. Continue using the available working tools below.'}</p>{page.endsWith('Work Hub')&&<ol className="structure-stages">{['Incoming','Needs clarification','Awaiting acceptance','Active','Delivered & history'].map(stage=><li key={stage}><ClipboardList size={15}/>{stage}</li>)}</ol>}<p className="structure-muted">No request counts, assigned people or delivery commitments are implied by this preview.</p></section>{tools.length>0&&<section><h2>Available working tools</h2><div className="structure-tools">{tools.map(tool=><button key={tool} onClick={()=>onNavigate(tool)}><span>{tool}</span><ArrowUpRight size={16}/></button>)}</div></section>}</>}
 <footer><strong>Connected work, preserved origin</strong><p>Requests will retain their sender, on-behalf-of identity and original source through tasks, content and handovers. Existing records and access permissions stay in place.</p></footer></div>;
}
