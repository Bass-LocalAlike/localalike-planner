'use client';
import {useState,type ReactNode} from 'react';
import {ChevronDown} from "@/components/ui/chevron";
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
import type {Entry} from '@/lib/studio/model';
export default function CalendarOverflow({items,label,context,record,finished=false}:{items:Entry[];label:string;context:string;record:(entry:Entry)=>ReactNode;finished?:boolean}){
 const [open,setOpen]=useState(false);
 if(!items.length)return null;
 return <Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><button type="button" className={'studio-calendar-overflow '+(finished?'is-finished':'')} aria-label={label+' · '+context}>{label}<ChevronDown aria-hidden="true"/></button></PopoverTrigger><PopoverContent className="studio-calendar-overflow-panel" align="start" sideOffset={5} collisionPadding={12} onOpenAutoFocus={e=>e.preventDefault()} aria-label={label+' · '+context} onClick={e=>{if((e.target as HTMLElement).closest('.studio-calendar-item'))setOpen(false);}}><header><strong>{label}</strong><small>{context}</small></header><div className="studio-calendar-overflow-list">{items.map(entry=><div key={entry.key}>{record(entry)}</div>)}</div></PopoverContent></Popover>;
}
