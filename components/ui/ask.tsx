'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {AlertDialog,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogTitle} from '@/components/ui/alert-dialog';
import {Button} from '@/components/ui/button';

// The planner's own question box, used in place of the browser's confirm(), prompt() and alert().
// AskHost sits once in the root layout; anything in the browser can then ask and wait for the answer.
type Text={title:string;label?:string;value?:string;action?:string;required?:boolean;range?:[number,number]};
type Question={title:string;detail:string;action:string;danger:boolean;cancel:boolean;text?:Text;answer:(value:string|null)=>void};
let show:((question:Question)=>void)|null=null;

/** The question goes in the title; whatever follows it is the explanation under it. */
function split(message:string){const end=message.search(/[?.] /);return end<0?{title:message,detail:''}:{title:message.slice(0,end+1),detail:message.slice(end+2)};}
const put=(question:Omit<Question,'answer'>,without:()=>string|null)=>show?new Promise<string|null>(answer=>show!({...question,answer})):Promise.resolve(without());

/** Resolves true when the person agrees. `danger` marks what cannot be undone, or throws work away. */
export async function askConfirm(message:string,action='Continue',danger=false){
 return await put({...split(message),action,danger,cancel:true},()=>window.confirm(message)?'':null)!==null;
}
/** Resolves to what was typed, or null when the person cancels. */
export function askText(text:Text){
 return put({title:text.title,detail:'',action:text.action||'Save',danger:false,cancel:true,text},()=>window.prompt(text.label?`${text.title}: ${text.label}`:text.title,text.value));
}
export async function tell(message:string){
 await put({...split(message),action:'OK',danger:false,cancel:false},()=>{window.alert(message);return null;});
}

export function AskHost(){
 const [queue,setQueue]=useState<Question[]>([]),answered=useRef<Question|null>(null),input=useRef<HTMLInputElement>(null),action=useRef<HTMLButtonElement>(null),id=useId();
 useEffect(()=>{show=question=>setQueue(list=>[...list,question]);return()=>{show=null;};},[]);
 const now=queue[0];
 if(!now)return null;
 const finish=(value:string|null)=>{if(answered.current===now)return;answered.current=now;setQueue(list=>list.filter(q=>q!==now));now.answer(value);};
 const {text}=now;
 return <AlertDialog open onOpenChange={open=>{if(!open)finish(null);}}>
  <AlertDialogContent className="ask-box" key={now.title+now.detail} {...(now.detail?{}:{'aria-describedby':undefined})}
   onOpenAutoFocus={e=>{e.preventDefault();if(input.current)input.current.select();else action.current?.focus();}}
   onEscapeKeyDown={e=>e.stopPropagation()}>
   <form onSubmit={e=>{e.preventDefault();e.stopPropagation();finish(input.current?.value??'');}}>
    <AlertDialogTitle>{now.title}</AlertDialogTitle>
    {now.detail&&<AlertDialogDescription>{now.detail}</AlertDialogDescription>}
    {text&&<div className="ask-field">{text.label&&<label htmlFor={id}>{text.label}</label>}<input id={id} ref={input} data-plain aria-label={text.label?undefined:text.title} defaultValue={text.value} required={text.required||!!text.range} {...(text.range?{type:'number',inputMode:'decimal' as const,step:'any',min:text.range[0],max:text.range[1]}:{type:'text',autoComplete:'off'})}/></div>}
    <AlertDialogFooter>{now.cancel&&<AlertDialogCancel type="button">Cancel</AlertDialogCancel>}<Button ref={action} type="submit" variant={now.danger?'destructive':'default'}>{now.action}</Button></AlertDialogFooter>
   </form>
  </AlertDialogContent>
 </AlertDialog>;
}
