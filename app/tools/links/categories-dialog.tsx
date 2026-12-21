'use client';
import {useState} from 'react';
import {ArrowDown,ArrowUp,Check,Plus,Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {CATEGORY_COLORS,type Category,type ManagedLink} from '@/lib/links/model';
import type {LibraryData} from './link-dialog';
import {useWords} from './words';

/** The person's own categories: add, rename, recolour, reorder, remove. Removing one never removes a link. */
export default function CategoriesDialog({categories,links,onClose,onSaved}:{categories:Category[];links:ManagedLink[];onClose:()=>void;onSaved:(data:LibraryData)=>void}){
 const {t}=useWords();
 const [name,setName]=useState(''),[color,setColor]=useState<string>(CATEGORY_COLORS[1]),[edit,setEdit]=useState<{id:string;name:string}|null>(null),[remove,setRemove]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const count=(id:string)=>links.filter(link=>link.categoryId===id).length;
 async function send(body:Record<string,unknown>){
  if(busy)return false;setBusy(true);setError('');
  try{const response=await fetch('/api/links',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),data=await response.json() as LibraryData&{error?:string};if(!response.ok)throw new Error(data.error||'Could not save');onSaved(data);return true;}
  catch(reason){setError(reason instanceof Error?reason.message:'Could not save');return false;}finally{setBusy(false);}
 }
 function move(index:number,by:number){const ids=categories.map(item=>item.id),to=index+by;if(to<0||to>=ids.length)return;[ids[index],ids[to]]=[ids[to],ids[index]];void send({action:'orderCategories',ids});}
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="links-dialog links-categories" aria-describedby="links-categories-about">
  <header className="links-dialog-head"><div><DialogTitle>{t('Manage categories')}</DialogTitle><DialogDescription id="links-categories-about">Your own list. Other people have theirs.</DialogDescription></div></header>
  <div className="links-dialog-body">
   <form className="links-category-add" onSubmit={event=>{event.preventDefault();if(name.trim())void send({action:'category',category:{name,color}}).then(ok=>{if(ok)setName('');});}}>
    <Input aria-label="New category name" placeholder="New category" maxLength={40} value={name} onChange={event=>setName(event.target.value)}/>
    <div className="links-swatches" role="radiogroup" aria-label="Colour">{CATEGORY_COLORS.map(value=><button type="button" role="radio" key={value} aria-checked={color===value} aria-label={'Colour '+value} style={{background:value}} onClick={()=>setColor(value)}>{color===value&&<Check size={12}/>}</button>)}</div>
    <Button type="submit" disabled={busy||!name.trim()}><Plus/>Add</Button>
   </form>
   {error&&<p className="links-foot-msg" role="alert">{error}</p>}
   <ul className="links-category-list">{categories.map((item,index)=><li key={item.id}>
    {remove===item.id?<div className="links-category-remove" role="alertdialog" aria-label={'Remove '+item.name}><span>Remove “{item.name}”? {count(item.id)?`Its ${count(item.id)} link${count(item.id)===1?'':'s'} become uncategorized; none is deleted.`:'No link uses it.'}</span><Button size="sm" variant="outline" onClick={()=>setRemove('')}>{t('Cancel')}</Button><Button size="sm" variant="destructive" disabled={busy} onClick={()=>void send({action:'removeCategory',id:item.id}).then(ok=>{if(ok)setRemove('');})}>Remove</Button></div>
    :<>
     <div className="links-swatches is-small" role="radiogroup" aria-label={'Colour of '+item.name}>{CATEGORY_COLORS.map(value=><button type="button" role="radio" key={value} aria-checked={item.color===value} aria-label={'Colour '+value} style={{background:value}} disabled={busy} onClick={()=>void send({action:'category',category:{id:item.id,name:item.name,color:value}})}/>)}</div>
     {edit?.id===item.id?<form onSubmit={event=>{event.preventDefault();void send({action:'category',category:{id:item.id,name:edit.name,color:item.color}}).then(ok=>{if(ok)setEdit(null);});}}><Input autoFocus aria-label={'Rename '+item.name} maxLength={40} value={edit.name} onChange={event=>setEdit({id:item.id,name:event.target.value})} onBlur={()=>{if(edit.name.trim()===item.name)setEdit(null);}}/><Button size="sm" type="submit" disabled={busy||!edit.name.trim()}>Save</Button></form>
     :<button type="button" className="links-category-name" title="Rename" onClick={()=>setEdit({id:item.id,name:item.name})}><i style={{background:item.color}}/>{item.name}<small>{count(item.id)}</small></button>}
     <span className="links-category-tools"><button type="button" className="links-tool" aria-label={'Move '+item.name+' up'} disabled={busy||index===0} onClick={()=>move(index,-1)}><ArrowUp size={14}/></button><button type="button" className="links-tool" aria-label={'Move '+item.name+' down'} disabled={busy||index===categories.length-1} onClick={()=>move(index,1)}><ArrowDown size={14}/></button><button type="button" className="links-tool" aria-label={'Remove '+item.name} disabled={busy} onClick={()=>setRemove(item.id)}><Trash2 size={14}/></button></span>
    </>}
   </li>)}{!categories.length&&<li className="links-muted">No categories yet. Add one above.</li>}</ul>
  </div>
  <footer className="links-dialog-foot"><span/><Button onClick={onClose}>{t('Close')}</Button></footer>
 </DialogContent></Dialog>;
}
