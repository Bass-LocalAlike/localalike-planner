'use client';
import type {ReactNode} from 'react';
import {Star,CheckCircle2,X} from 'lucide-react';
import {Button} from '@/components/ui/button';
export default function TaskDeadlineRow({title,subtitle,owner,date,status,disabled,completeDisabled,reason,onComplete,onCancel,shared,children}:{children?:ReactNode;title:string;subtitle:string;owner:ReactNode;date:ReactNode;status:ReactNode;disabled:boolean;completeDisabled?:boolean;reason?:string;onComplete:()=>void;onCancel:()=>void;shared:boolean}){
 return <section className="task-final-card task-timeline-card" aria-label="Final deadline">
  <span className="task-timeline-number task-final-star" aria-label="Final milestone"><Star size={16}/></span>
  <div className="task-timeline-main"><div className="task-timeline-title"><strong>{title}</strong><small>{subtitle}</small></div><div className="task-final-controls"><div className="task-final-owner">{owner}</div><div className="task-final-date">{date}</div><div className="task-final-status">{status}</div><span className="task-action-space" aria-hidden="true"/>{!shared&&<><Button type="button" variant="ghost" size="icon" aria-label="Complete remaining tasks" title="Complete remaining tasks" disabled={disabled||completeDisabled} onClick={onComplete}><CheckCircle2 size={18}/></Button><Button type="button" variant="ghost" size="icon" aria-label="Cancel remaining tasks" title="Cancel remaining tasks" disabled={disabled} onClick={onCancel}><X size={17}/></Button></>}</div></div>
  {reason&&<small className="task-final-reason">{reason}</small>}
  {children&&<div className="task-final-body">{children}</div>}
 </section>;
}
