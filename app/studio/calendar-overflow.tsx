'use client';
import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {ChevronDown} from '@/components/ui/chevron';
import {Popover,PopoverAnchor,PopoverContent} from '@/components/ui/popover';
import type {Entry} from '@/lib/studio/model';
/** Shared disclosure: a transient hover/focus preview, persistent inline expansion on activation. */
export default function CalendarOverflow({items,label,context,record,finished=false,expandedContent}:{items:Entry[];label:string;context:string;record:(entry:Entry)=>ReactNode;finished?:boolean;expandedContent?:ReactNode}){
 const [expanded,setExpanded]=useState(false),[preview,setPreview]=useState(false);
 const id=useId(),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),trigger=useRef<HTMLButtonElement>(null);
 const stop=()=>{clearTimeout(timer.current);};
 const close=()=>{stop();timer.current=setTimeout(()=>setPreview(false),160);};
 const show=()=>{stop();if(!expanded)setPreview(true);};
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 if(!items.length)return null;
 const records=<div className="studio-calendar-overflow-list">{items.map(entry=><div key={entry.key}>{record(entry)}</div>)}</div>;
 return <div className={'studio-calendar-count-group'+(finished?' is-finished':'')+(expandedContent?' is-timeline-group':'')} data-expanded={expanded}>
  <Popover open={preview&&!expanded} onOpenChange={setPreview}><PopoverAnchor asChild><button ref={trigger} type="button" className={'studio-calendar-overflow '+(finished?'is-finished':'')} aria-label={label+' · '+context} aria-expanded={expanded} aria-controls={id} onPointerEnter={e=>{if(e.pointerType==='mouse')show();}} onPointerLeave={close} onFocus={show} onBlur={close} onKeyDown={e=>{if(e.key==='Escape'){stop();setPreview(false);setExpanded(false);}}} onClick={()=>{stop();setPreview(false);setExpanded(value=>!value);}}>{label}<ChevronDown aria-hidden="true"/></button></PopoverAnchor>
   <PopoverContent className={'studio-calendar-overflow-panel'+(finished?' is-finished':'')} align="start" sideOffset={5} collisionPadding={12} onOpenAutoFocus={e=>e.preventDefault()} onCloseAutoFocus={e=>e.preventDefault()} onPointerEnter={stop} onPointerLeave={close} onFocusCapture={stop} onBlurCapture={close} aria-label={label+' preview · '+context} onEscapeKeyDown={()=>setPreview(false)} onInteractOutside={()=>setPreview(false)} onClick={e=>{if((e.target as HTMLElement).closest('.studio-calendar-item'))setPreview(false);}}><header><strong>{label}</strong><small>{context}</small></header>{records}</PopoverContent>
  </Popover>
  <div id={id} role="region" aria-label={label+' · '+context} hidden={!expanded} className="studio-calendar-expanded" onKeyDown={e=>{if(e.key==='Escape'){setExpanded(false);trigger.current?.focus();setPreview(false);}}}>{expanded&&(expandedContent??records)}</div>
 </div>;
}
