'use client';
import {createContext,useContext,useLayoutEffect,useRef,forwardRef,useImperativeHandle,type ReactNode,type TextareaHTMLAttributes} from 'react';
import {createPortal} from 'react-dom';
export const ResponseDockContext=createContext<HTMLElement|null>(null);
// Only the form moves; its draft, task identity and save handlers stay with its card.
export function ResponseComposer({children,active=true}:{children:ReactNode;active?:boolean}){const target=useContext(ResponseDockContext);return target&&active?createPortal(children,target):children;}
export const GrowingTextarea=forwardRef<HTMLTextAreaElement,TextareaHTMLAttributes<HTMLTextAreaElement>>(function GrowingTextarea(props,ref){
 const input=useRef<HTMLTextAreaElement>(null);useImperativeHandle(ref,()=>input.current!,[]);
 useLayoutEffect(()=>{const el=input.current;if(!el)return;const fit=()=>{el.style.setProperty('--response-input-height','0px');const style=getComputedStyle(el),border=parseFloat(style.borderTopWidth)+parseFloat(style.borderBottomWidth);el.style.setProperty('--response-input-height',`${el.scrollHeight+border}px`);};fit();let width=el.parentElement?.clientWidth;const observer=new ResizeObserver(()=>{const next=el.parentElement?.clientWidth;if(next!==width){width=next;fit();}});if(el.parentElement)observer.observe(el.parentElement);window.addEventListener('resize',fit);return()=>{observer.disconnect();window.removeEventListener('resize',fit);};},[props.value]);
 return <textarea {...props} ref={input} className={'ai-growing-textarea '+(props.className||'')}/>;
});
