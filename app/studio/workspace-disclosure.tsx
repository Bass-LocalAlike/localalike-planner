'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ChevronDown} from "@/components/ui/chevron";
import {Button} from '@/components/ui/button';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';

/** Hover previews on a mouse; click/keyboard pins the controls for editing. */
export default function WorkspaceDisclosure({label,children,className=''}:{label:string;children:ReactNode;className?:string}){
 const [open,setOpen]=useState(false),[pinned,setPinned]=useState(false);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const cancel=()=>{if(timer.current)clearTimeout(timer.current);};
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 function enter(){cancel();if(window.matchMedia('(hover: hover) and (pointer: fine)').matches)setOpen(true);}
 function leave(){cancel();if(!pinned)timer.current=setTimeout(()=>setOpen(false),180);}
 return <Popover open={open} onOpenChange={next=>{cancel();setOpen(next);if(!next)setPinned(false);}}><PopoverTrigger asChild><Button type="button" variant="ghost" className="workspace-disclosure-trigger" aria-label={label} aria-pressed={pinned} onPointerEnter={enter} onPointerLeave={leave} onClick={e=>{e.preventDefault();cancel();setPinned(!pinned);setOpen(!pinned);}}>{label}<ChevronDown aria-hidden="true"/></Button></PopoverTrigger><PopoverContent align="end" sideOffset={8} collisionPadding={12} className={'workspace-disclosure '+className} onPointerEnter={cancel} onPointerLeave={leave} onOpenAutoFocus={e=>{if(!pinned)e.preventDefault();}}><div className="workspace-disclosure-heading"><strong>{label}</strong><small>{pinned?'Click outside or press Esc to close':'Click '+label+' to keep open'}</small></div>{children}</PopoverContent></Popover>;
}
