'use client';
import {useEffect,useState} from 'react';
import {ArrowDown,ArrowUp,Eye,EyeOff,LayoutTemplate,Plus,StickyNote,Trash2} from 'lucide-react';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import RecordEditor from '@/app/studio/record-editor';
import type {StudioData} from '@/app/studio/use-studio';
import {noteInk} from '@/lib/ideas/color';
import {colors,get,makeGroups,starterTemplates,type Board,type BoardTemplate,type Group,type Idea,type IdeaData,type IdeaLink} from '@/lib/ideas/model';
import ColorPicker from './color-picker';
import ContentFromIdea from './content-from-idea';

export async function ideaAction<T=Record<string,any>>(body:Record<string,unknown>):Promise<T>{
 const response=await fetch('/api/ideas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 let result:any;try{result=await response.json();}catch{throw Error('The server did not answer. Try again.');}
 if(!response.ok)throw Error(result?.error||'That change was not saved.');return result as T;
}
const Footer=({children}:{children:React.ReactNode})=><footer className="ib-dialog-actions">{children}</footer>;

/** A small preview of a template's layout: its frames and shapes as rectangles, its categories as colour chips. */
function TemplatePreview({template}:{template:BoardTemplate}){
 const items=template.items.filter(i=>['frame','rectangle','circle','text'].includes(i.kind));
 if(!items.length)return <div className="ib-template-thumb blank">{template.groups.slice(0,4).map(g=><i key={g.id} style={{background:g.color}}/>)}</div>;
 const x=Math.min(...items.map(i=>i.x)),y=Math.min(...items.map(i=>i.y)),w=Math.max(...items.map(i=>i.x+i.width))-x,h=Math.max(...items.map(i=>i.y+i.height))-y,pad=Math.max(w,h)*.06;
 return <svg className="ib-template-thumb" viewBox={`${x-pad} ${y-pad} ${w+pad*2} ${h+pad*2}`} preserveAspectRatio="xMidYMid meet" aria-hidden>{items.map(i=>i.kind==='text'?<rect key={i.id} x={i.x} y={i.y+20} width={Math.min(i.width,260)} height={16} rx={8} fill="currentColor" opacity={.25}/>:i.kind==='circle'?<ellipse key={i.id} cx={i.x+i.width/2} cy={i.y+i.height/2} rx={i.width/2} ry={i.height/2} fill="currentColor" opacity={.18}/>:<rect key={i.id} x={i.x} y={i.y} width={i.width} height={i.height} rx={24} fill="none" stroke="currentColor" strokeOpacity={.35} strokeWidth={Math.max(w,h)/140}/>)}</svg>;
}

export function NewBoardDialog({templates,folder,context='',onClose,onCreated,onTemplatesChange}:{templates:BoardTemplate[];folder:string;context?:''|'marketing';onClose:()=>void;onCreated:(board:Board)=>void;onTemplatesChange:(list:BoardTemplate[])=>void}){
 const all=[...starterTemplates(),...templates],[chosen,setChosen]=useState('blank'),[name,setName]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const template=all.find(t=>t.id===chosen)||all[0];
 async function create(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{const result=await ideaAction<{board:Board}>({action:'board.create',name:name.trim()||template.name,templateId:template.id,folder,...(context?{context}:{})});onCreated(result.board);}catch(reason){setError(reason instanceof Error?reason.message:'The board was not created.');setBusy(false);}}
 async function remove(id:string){try{const result=await ideaAction<{templates:BoardTemplate[]}>({action:'template.delete',id});onTemplatesChange(result.templates);if(chosen===id)setChosen('blank');}catch(reason){setError(reason instanceof Error?reason.message:'The template was not removed.');}}
 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose();}}><DialogContent className="ib-dialog ib-new-board"><DialogHeader><DialogTitle>{context?'New Marketing team board':'New board'}</DialogTitle><DialogDescription>Pick a starting layout. You can change everything later.</DialogDescription></DialogHeader>
  <form onSubmit={create}>
   <div className="ib-template-grid" role="radiogroup" aria-label="Template">{all.map(t=><div key={t.id} className={'ib-template'+(t.id===chosen?' on':'')}><button type="button" role="radio" aria-checked={t.id===chosen} onClick={()=>setChosen(t.id)}><TemplatePreview template={t}/><strong>{t.name}</strong><small>{t.about}</small></button>{t.own&&<button type="button" className="ib-template-remove" aria-label={'Remove template '+t.name} title="Remove template" onClick={()=>void remove(t.id)}><Trash2/></button>}</div>)}</div>
   <label className="ib-field">Board name<input data-plain maxLength={100} placeholder={template.name} value={name} onChange={e=>setName(e.target.value)} autoFocus/></label>
   {error&&<p role="alert" className="ib-error">{error}</p>}
   <Footer><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button disabled={busy}>{busy?'Creating…':'Create board'}</Button></Footer>
  </form></DialogContent></Dialog>;
}

export function RenameDialog({board,onClose,onSaved}:{board:{id:string;name:string;description:string};onClose:()=>void;onSaved:()=>void}){
 const [name,setName]=useState(board.name),[description,setDescription]=useState(board.description),[busy,setBusy]=useState(false),[error,setError]=useState('');
 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose();}}><DialogContent className="ib-dialog ib-small"><DialogHeader><DialogTitle>Rename board</DialogTitle><DialogDescription className="sr-only">Change the board name and description.</DialogDescription></DialogHeader><form onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await ideaAction({action:'board.meta',id:board.id,name,description});onSaved();}catch(reason){setError(reason instanceof Error?reason.message:'Not saved.');setBusy(false);}}}>
  <label className="ib-field">Name<input data-plain required maxLength={100} value={name} onChange={e=>setName(e.target.value)} autoFocus/></label>
  <label className="ib-field">Description <span>optional</span><textarea data-plain maxLength={1000} rows={3} value={description} onChange={e=>setDescription(e.target.value)}/></label>
  {error&&<p role="alert" className="ib-error">{error}</p>}<Footer><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button disabled={busy||!name.trim()}>{busy?'Saving…':'Save'}</Button></Footer></form></DialogContent></Dialog>;
}

export function FolderDialog({board,folders,onClose,onSaved}:{board:{id:string;name:string;folder:string};folders:string[];onClose:()=>void;onSaved:()=>void}){
 const [folder,setFolder]=useState(board.folder),[busy,setBusy]=useState(false),[error,setError]=useState('');
 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose();}}><DialogContent className="ib-dialog ib-small"><DialogHeader><DialogTitle>Move to folder</DialogTitle><DialogDescription>Folders are only for you. Leave the name empty to take {board.name} out of its folder.</DialogDescription></DialogHeader><form onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await ideaAction({action:'board.meta',id:board.id,folder:folder.trim()});onSaved();}catch(reason){setError(reason instanceof Error?reason.message:'Not saved.');setBusy(false);}}}>
  <label className="ib-field">Folder name<input data-plain maxLength={60} list="ib-folders" value={folder} placeholder="For example: Campaigns" onChange={e=>setFolder(e.target.value)} autoFocus/></label><datalist id="ib-folders">{folders.map(f=><option key={f} value={f}/>)}</datalist>
  {folders.length>0&&<div className="ib-chips">{folders.map(f=><button key={f} type="button" aria-pressed={folder===f} onClick={()=>setFolder(f)}>{f}</button>)}</div>}
  {error&&<p role="alert" className="ib-error">{error}</p>}<Footer><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button disabled={busy}>{busy?'Saving…':'Move'}</Button></Footer></form></DialogContent></Dialog>;
}

export function ConfirmDialog({title,body,action,danger,onClose,onConfirm}:{title:string;body:string;action:string;danger?:boolean;onClose:()=>void;onConfirm:()=>Promise<void>}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose();}}><DialogContent className="ib-dialog ib-small" role="alertdialog"><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{body}</DialogDescription></DialogHeader>{error&&<p role="alert" className="ib-error">{error}</p>}<Footer><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="button" variant={danger?'destructive':'default'} disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await onConfirm();}catch(reason){setError(reason instanceof Error?reason.message:'That did not work.');setBusy(false);}}}>{busy?'Working…':action}</Button></Footer></DialogContent></Dialog>;
}

export function TemplateDialog({board,onClose,onSaved}:{board:Board;onClose:()=>void;onSaved:()=>void}){
 const [name,setName]=useState(board.name+' template'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose();}}><DialogContent className="ib-dialog ib-small"><DialogHeader><DialogTitle>Save as template</DialogTitle><DialogDescription>Keeps this board's frames, shapes, headings and categories. Your notes, images and links are not copied into the template.</DialogDescription></DialogHeader><form onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await ideaAction({action:'template.save',boardId:board.id,name});onSaved();}catch(reason){setError(reason instanceof Error?reason.message:'Not saved.');setBusy(false);}}}>
  <label className="ib-field">Template name<input data-plain required maxLength={100} value={name} onChange={e=>setName(e.target.value)} autoFocus/></label>
  {error&&<p role="alert" className="ib-error">{error}</p>}<Footer><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button disabled={busy||!name.trim()}><LayoutTemplate/>{busy?'Saving…':'Save template'}</Button></Footer></form></DialogContent></Dialog>;
}

/** Categories belong to one board. Renaming takes the notes along; removing one leaves its notes in place, uncategorised. */
export function CategoriesDialog({board,used,onClose,onSaved}:{board:Board;used:Record<string,number>;onClose:()=>void;onSaved:(pending:number)=>void}){
 const [groups,setGroups]=useState<Group[]>(board.groups),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const change=(id:string,patch:Partial<Group>)=>setGroups(list=>list.map(g=>g.id===id?{...g,...patch}:g));
 const move=(index:number,by:number)=>setGroups(list=>{const next=[...list],[item]=next.splice(index,1);next.splice(index+by,0,item);return next;});
 const removed=board.groups.filter(g=>!groups.some(n=>n.id===g.id)),orphaned=removed.reduce((sum,g)=>sum+(used[g.name]||0),0);
 async function save(){setBusy(true);setError('');try{const result=await ideaAction<{pending:number}>({action:'board.update',id:board.id,version:board.version,name:board.name,description:board.description,groups:groups.map(g=>({...g,name:g.name.trim()}))});onSaved(result.pending||0);}catch(reason){setError(reason instanceof Error?reason.message:'Categories were not saved.');setBusy(false);}}
 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose();}}><DialogContent className="ib-dialog ib-categories"><DialogHeader><DialogTitle>Categories</DialogTitle><DialogDescription>Colour-code the notes on this board. Hidden categories stay on their notes but leave the note picker.</DialogDescription></DialogHeader>
  <ol>{groups.map((g,index)=><li key={g.id} className={g.hidden?'hidden-category':''}>
   <ColorPicker label={'Colour for '+(g.name||'category')} value={g.color} preview disabled={busy} onChange={color=>change(g.id,{color})}/>
   <input data-plain aria-label={'Category '+(index+1)+' name'} maxLength={100} value={g.name} disabled={busy} onChange={e=>change(g.id,{name:e.target.value})} style={{background:g.color,color:noteInk(g.color)}}/>
   <small>{used[board.groups.find(o=>o.id===g.id)?.name||'']||0} notes</small>
   <span className="ib-row-actions"><button type="button" aria-label={'Move '+g.name+' up'} title="Move up" disabled={busy||index===0} onClick={()=>move(index,-1)}><ArrowUp/></button><button type="button" aria-label={'Move '+g.name+' down'} title="Move down" disabled={busy||index===groups.length-1} onClick={()=>move(index,1)}><ArrowDown/></button><button type="button" aria-label={(g.hidden?'Show ':'Hide ')+g.name} title={g.hidden?'Show in picker':'Hide from picker'} aria-pressed={!!g.hidden} disabled={busy} onClick={()=>change(g.id,{hidden:!g.hidden})}>{g.hidden?<EyeOff/>:<Eye/>}</button><button type="button" aria-label={'Remove '+g.name} title="Remove" disabled={busy||groups.length===1} onClick={()=>setGroups(list=>list.filter(o=>o.id!==g.id))}><Trash2/></button></span>
  </li>)}</ol>
  <Button type="button" variant="outline" disabled={busy||groups.length>=12} onClick={()=>setGroups(list=>[...list,...makeGroups(['New category'],[colors[list.length%colors.length]])])}><Plus/>Add category</Button>
  {orphaned>0&&<p className="ib-warning" role="status"><StickyNote/>{orphaned} note{orphaned===1?'':'s'} will keep {orphaned===1?'its':'their'} text and place and become uncategorised.</p>}
  {error&&<p role="alert" className="ib-error">{error}</p>}
  <Footer><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="button" disabled={busy||groups.some(g=>!g.name.trim())} onClick={()=>void save()}>{busy?'Saving…':'Save categories'}</Button></Footer>
 </DialogContent></Dialog>;
}

const LINK_FIELDS:Record<'task'|'project',{source:'Tracker'|'Project';title:string;defaults:(title:string,description:string)=>Record<string,string>}>={
 task:{source:'Tracker',title:'Task',defaults:(title,description)=>({'Task Description':title,'Task Brief':description})},
 project:{source:'Project',title:'Project or campaign',defaults:(title,description)=>({'Project Name':title,Objective:description})},
};
/** Opens the shared Studio editor, prefilled from the idea. Nothing is created until the person saves it there. */
function RecordFromIdea({kind,idea,data,onClose,onSaved}:{kind:'task'|'project';idea:Idea;data:IdeaData;onClose:()=>void;onSaved:(note:string)=>void}){
 const spec=LINK_FIELDS[kind],[studio,setStudio]=useState<StudioData|null>(null),[error,setError]=useState('');
 useEffect(()=>{void fetch('/api/studio?mode=create&source='+spec.source,{cache:'no-store'}).then(async r=>{const b=await r.json() as StudioData&{error?:string};if(!r.ok)throw Error(b.error||'The editor is not available for your account.');setStudio(b);}).catch(e=>setError(e instanceof Error?e.message:'The editor could not open.'));},[spec.source]);
 if(error||!studio)return <div className="ideas-floating-error" role="alert">{error||'Opening the editor…'}<button onClick={onClose}>Close</button></div>;
 return <RecordEditor target={{source:spec.source,defaults:spec.defaults(get(data,idea,'Idea Title'),get(data,idea,'Description'))}} data={studio} onClose={onClose} onOpen={()=>{}} recommendTasks={false} onSaved={async()=>{}} saveOverride={async payload=>{
  const response=await fetch('/api/studio',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),result=await response.json() as {error?:string;id?:string;row?:number;values?:string[];result?:{id?:string}};
  if(!response.ok)throw Error(result.error||spec.title+' was not saved.');
  const id=result.id||result.result?.id;
  if(id){try{await ideaAction({action:'idea.link',id:idea.id,kind,recordId:String(id),title:get(data,idea,'Idea Title')});onSaved(spec.title+' '+id+' created and linked to this idea.');}catch{onSaved(spec.title+' '+id+' created. The link back to the idea was not recorded.');}}
  else onSaved(spec.title+' created. Open Studio to find it.');
  return result;
 }}/>;
}

export function ConvertDialog({idea,data,links,canTask,onClose,onDone}:{idea:Idea;data:IdeaData;links:IdeaLink[];canTask:boolean;onClose:()=>void;onDone:(note:string)=>void}){
 const [kind,setKind]=useState<''|'content'|'task'|'project'>('');
 const contentId=get(data,idea,'Content ID'),status=get(data,idea,'Evaluation Status'),ready=/^(approved|planned)$/i.test(status),linked=(k:string)=>links.find(l=>l.ideaId===idea.id&&l.kind===k);
 if(kind==='content')return <ContentFromIdea idea={idea} data={data} onClose={onClose} onSaved={()=>onDone('Content saved and linked to this idea.')}/>;
 if(kind==='task'||kind==='project')return <RecordFromIdea kind={kind} idea={idea} data={data} onClose={onClose} onSaved={onDone}/>;
 const option=(key:'content'|'task'|'project',title:string,about:string,disabled:string)=><button type="button" className="ib-convert-option" disabled={!!disabled} onClick={()=>setKind(key)}><strong>{title}</strong><small>{disabled||about}</small></button>;
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="ib-dialog ib-small"><DialogHeader><DialogTitle>Convert to…</DialogTitle><DialogDescription>The editor opens with this idea's title and details filled in. Check them, then save. Only what you save leaves this board; the note stays here with a link.</DialogDescription></DialogHeader>
  <div className="ib-convert">
   {contentId?<button type="button" className="ib-convert-option" onClick={()=>setKind('content')}><strong>Studio content</strong><small>Already linked to {contentId}. Open it.</small></button>:option('content','Studio content','A content record in Studio.',ready?'':'Set the status to Approved or Planned first.')}
   {option('task','Task','A task with this idea as its brief.',linked('task')?'Already linked to task '+linked('task')!.recordId+'.':canTask?'':'Tasks are not available for your account.')}
   {option('project','Project or campaign','A project or campaign record.',linked('project')?'Already linked to '+linked('project')!.recordId+'.':'')}
  </div>
  <Footer><Button type="button" variant="outline" onClick={onClose}>Cancel</Button></Footer></DialogContent></Dialog>;
}
