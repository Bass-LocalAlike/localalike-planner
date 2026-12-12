'use client';
import {useEffect,useRef,useState} from 'react';
import {Maximize2,Minimize2} from 'lucide-react';
/** Resize the existing popup in place: forms, focus and scroll containers stay mounted. */
export function PopupExpand({inline=false}:{inline?:boolean}){
 const [expanded,setExpanded]=useState(false),root=useRef<HTMLElement|null>(null);
 useEffect(()=>()=>{root.current?.removeAttribute('data-popup-expanded');},[]);
 return <button type="button" className={'popup-expand'+(inline?' popup-expand-inline':'')} aria-label={expanded?'Restore popup size':'Expand popup'} title={expanded?'Restore size':'Expand'} aria-pressed={expanded} onClick={event=>{const popup=event.currentTarget.closest<HTMLElement>('[data-slot="dialog-content"],[data-slot="alert-dialog-content"],[data-slot="sheet-content"],[data-popup-root]');if(!popup)return;root.current=popup;popup.setAttribute('data-popup-expanded',String(!expanded));setExpanded(!expanded);}}>{expanded?<Minimize2 size={17}/>:<Maximize2 size={17}/>}</button>;
}
