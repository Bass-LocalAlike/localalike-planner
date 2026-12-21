'use client';
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import {AlignCenterHorizontal,AlignCenterVertical,AlignEndHorizontal,AlignEndVertical,AlignHorizontalSpaceAround,AlignStartHorizontal,AlignStartVertical,AlignVerticalSpaceAround,Archive,ArrowDownToLine,ArrowUpRight,ArrowUpToLine,Check,Circle,CloudOff,Copy,Ellipsis,ExternalLink,Flag,Frame,Group as GroupIcon,Hand,HelpCircle,Image as ImageIcon,LayoutGrid,Link2,LoaderCircle,Lock,LockOpen,Map as MapIcon,Maximize,Maximize2,Minimize2,Minus,MousePointer2,Paperclip,Pencil,Plus,Redo2,Scan,Send,Shapes,Square,Star,StickyNote,Trash2,TriangleAlert,Type,Undo2,Ungroup} from 'lucide-react';
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuLabel,DropdownMenuSeparator,DropdownMenuTrigger} from '@/components/ui/dropdown-menu';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
import {noteInk} from '@/lib/ideas/color';
import {colors,safeUrl,WORLD,type Board,type BoardItem,type IdeaLink} from '@/lib/ideas/model';
import type {NoteDraft} from './use-note-autosave';

type Queue={notes:NoteDraft[];field:(key:string,name:string,value:string)=>void;edit:(key:string,changes:Partial<NoteDraft>)=>void;create:(group:string,x:number,y:number)=>string;remove:(key:string)=>void;retry:(key:string)=>void;flush:(key:string)=>void;storageError:string;pending:number};
type Scene={items:BoardItem[];busy:boolean;dirty:boolean;error:string;set:(items:BoardItem[])=>void;retry:()=>void};
type Props={board:Board;notes:NoteDraft[];queue:Queue;scene:Scene;links:IdeaLink[];otherBoards:Board[];match:(note:NoteDraft)=>boolean;searching:boolean;focus:{key:string;at:number}|null;mobile:boolean;fullscreen:boolean;onFullscreen:()=>void;onDetails:(note:NoteDraft)=>void;onConvert:(note:NoteDraft)=>void;onCategories:()=>void;onMoveToBoard:(note:NoteDraft,boardId:string)=>void;loaded?:boolean};
type Box={x:number;y:number;w:number;h:number};
type Thing=Box&{id:string;note?:NoteDraft;item?:BoardItem;locked:boolean;group:string};
type View={x:number;y:number;k:number};
type Snapshot={items:BoardItem[];notes:Record<string,{x:number;y:number;archive:boolean}>};
type Gesture=
 |{kind:'pan';sx:number;sy:number;vx:number;vy:number}
 |{kind:'move';ids:string[];start:Record<string,Box>;ox:number;oy:number;moved:boolean;carried:string[]}
 |{kind:'resize';id:string;dir:[number,number];start:Box;ox:number;oy:number}
 |{kind:'marquee';ox:number;oy:number;add:boolean}
 |{kind:'pen';points:number[]}
 |{kind:'shape';tool:string;ox:number;oy:number}
 |{kind:'connect';from:string};

const NOTE_W=250,NOTE_H=150,LIMIT=WORLD-400,GRID=20;
const ICONS={Star,Check,Flag,HelpCircle};
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const inWorld=(n:number)=>clamp(Math.round(n),0,LIMIT);
const uid=()=>crypto.randomUUID();
const typing=(target:EventTarget|null)=>target instanceof HTMLElement&&!!target.closest('input,textarea,select,[contenteditable=true]');
const union=(boxes:Box[]):Box|null=>{if(!boxes.length)return null;const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));return {x,y,w:Math.max(...boxes.map(b=>b.x+b.w))-x,h:Math.max(...boxes.map(b=>b.y+b.h))-y};};
const overlap=(a:Box,b:Box)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
/** What was copied last, kept for this browser tab so it can be pasted on another of the person's boards. */
let clipboard:{items:BoardItem[];notes:{fields:Record<string,string>;x:number;y:number;w:number;h:number}[]}|null=null;

/** Shrinks a picture in the browser so a board never stores or downloads more than it shows. */
async function shrink(file:Blob):Promise<{blob:Blob;width:number;height:number}>{
 const bitmap=await createImageBitmap(file);let scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
 for(let attempt=0;attempt<5;attempt++){
  const width=Math.max(1,Math.round(bitmap.width*scale)),height=Math.max(1,Math.round(bitmap.height*scale)),canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  canvas.getContext('2d')!.drawImage(bitmap,0,0,width,height);
  for(const [type,quality] of [['image/webp',.86],['image/webp',.7],['image/jpeg',.72]] as const){const blob=await new Promise<Blob|null>(done=>canvas.toBlob(done,type,quality));if(blob&&blob.type===type&&blob.size<=640*1024)return {blob,width,height};}
  scale*=.7;
 }
 throw Error('That image could not be made small enough.');
}

export default function Canvas({board,notes,queue,scene,links,otherBoards,match,searching,focus,mobile,fullscreen,onFullscreen,onDetails,onConvert,onCategories,onMoveToBoard,loaded=true}:Props){
 const viewport=useRef<HTMLDivElement>(null),fileInput=useRef<HTMLInputElement>(null),gesture=useRef<Gesture|null>(null),pointers=useRef(new Map<number,{x:number;y:number}>()),pinch=useRef<{d:number;cx:number;cy:number;view:View}|null>(null),spaceDown=useRef(false);
 const viewKey='ideas:view:v1:'+board.id;
 const [view,setView]=useState<View>({x:40,y:40,k:.85}),[size,setSize]=useState({w:1200,h:700}),[ready,setReady]=useState(false);
 const [tool,setTool]=useState('select'),[selected,setSelected]=useState<string[]>([]),[editing,setEditing]=useState(''),[paint,setPaint]=useState('#526b96'),[category,setCategory]=useState('');
 const [drag,setDrag]=useState<{dx:number;dy:number;ids:string[]}|null>(null),[resizing,setResizing]=useState<{id:string;box:Box}|null>(null),[marquee,setMarquee]=useState<Box|null>(null),[guides,setGuides]=useState<{x?:number;y?:number}>({}),[stroke,setStroke]=useState<number[]|null>(null),[ghost,setGhost]=useState<Box|null>(null),[linkFrom,setLinkFrom]=useState('');
 const [past,setPast]=useState<Snapshot[]>([]),[future,setFuture]=useState<Snapshot[]>([]),[snap,setSnap]=useState(true),[minimap,setMinimap]=useState(false),[online,setOnline]=useState(true),[notice,setNotice]=useState(''),[linkDraft,setLinkDraft]=useState<{open:boolean;url:string;busy:boolean;error:string}>({open:false,url:'',busy:false,error:''});
 const items=scene.items,viewRef=useRef(view);viewRef.current=view;
 const visibleGroups=board.groups.filter(g=>!g.hidden);
 const metaOf=useCallback((n:NoteDraft)=>items.find(i=>i.kind==='note'&&(i.text===n.id||i.text===n.key)),[items]);
 const noteById=useCallback((id:string)=>notes.find(n=>n.key===id||n.id===id),[notes]);

 // One list of everything that can be selected, moved and aligned.
 const things=useMemo<Thing[]>(()=>[
  ...items.filter(i=>i.kind!=='note'&&!(i.from&&i.to)).map(i=>({id:i.id,x:i.x,y:i.y,w:i.width,h:i.height,item:i,locked:!!i.locked,group:i.group||''})),
  ...notes.map(n=>{const m=metaOf(n);return {id:n.key,x:n.x,y:n.y,w:m?.width||NOTE_W,h:m?.height||NOTE_H,note:n,locked:!!m?.locked,group:m?.group||''};}),
 ],[items,notes,metaOf]);
 const byId=useMemo(()=>new Map(things.map(t=>[t.id,t])),[things]);
 const live=useCallback((t:Thing):Box=>resizing?.id===t.id?resizing.box:drag?.ids.includes(t.id)?{x:t.x+drag.dx,y:t.y+drag.dy,w:t.w,h:t.h}:t,[drag,resizing]);
 const boxOf=useCallback((ref:string):Box|null=>{const t=byId.get(ref)||byId.get(noteById(ref)?.key||'');return t?live(t):null;},[byId,noteById,live]);
 const picked=selected.map(id=>byId.get(id)).filter(Boolean) as Thing[];
 const pickedBox=union(picked.map(live));

 // ---- view: remembered for each board, never sent to the server ----
 useLayoutEffect(()=>{const el=viewport.current;if(!el)return;const measure=()=>setSize({w:el.clientWidth,h:el.clientHeight});measure();const observer=new ResizeObserver(measure);observer.observe(el);return()=>observer.disconnect();},[]);
 const fit=useCallback((boxes:Box[],least=.1)=>{const all=union(boxes),el=viewport.current;if(!el)return;if(!all){setView({x:40,y:40,k:.85});return;}const pad=mobile?24:90,k=clamp(Math.min((el.clientWidth-pad*2)/Math.max(all.w,200),(el.clientHeight-pad*2)/Math.max(all.h,200)),least,1.25);setView({k,x:(el.clientWidth-all.w*k)/2-all.x*k,y:(el.clientHeight-all.h*k)/2-all.y*k});},[mobile]);
 useEffect(()=>{if(ready||!viewport.current)return;try{const saved=JSON.parse(localStorage.getItem(viewKey)||'null');if(saved&&[saved.x,saved.y,saved.k].every(Number.isFinite)){setView({x:saved.x,y:saved.y,k:clamp(saved.k,.1,3)});setReady(true);return;}}catch{/* start from a fitted view */}if(loaded&&things.length&&viewport.current.clientHeight>120){const notesOnly=things.filter(t=>t.note);/* a phone opens on the notes at a readable size; Fit all still shows everything */if(mobile)fit(notesOnly.length?notesOnly:things,.35);else fit(things);setReady(true);}},[ready,things,fit,viewKey,size,mobile,loaded]);
 useEffect(()=>{if(!ready)return;const timer=setTimeout(()=>{try{localStorage.setItem(viewKey,JSON.stringify(view));}catch{/* the view still works for this visit */}},400);return()=>clearTimeout(timer);},[view,ready,viewKey]);
 useEffect(()=>{setOnline(navigator.onLine);const on=()=>setOnline(true),off=()=>setOnline(false);window.addEventListener('online',on);window.addEventListener('offline',off);return()=>{window.removeEventListener('online',on);window.removeEventListener('offline',off);};},[]);
 useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),5000);return()=>clearTimeout(timer);},[notice]);
 const zoomAt=useCallback((factor:number,cx?:number,cy?:number)=>setView(v=>{const el=viewport.current,px=cx??(el?el.clientWidth/2:0),py=cy??(el?el.clientHeight/2:0),k=clamp(v.k*factor,.1,3),r=k/v.k;return {k,x:px-(px-v.x)*r,y:py-(py-v.y)*r};}),[]);
 // The wheel pans; a pinch or Ctrl/Cmd + wheel zooms around the pointer. Registered by hand so the page itself never scrolls or zooms.
 useEffect(()=>{const el=viewport.current;if(!el)return;const wheel=(e:WheelEvent)=>{if(typing(e.target)&&(e.target as HTMLElement).scrollHeight>(e.target as HTMLElement).clientHeight)return;e.preventDefault();const r=el.getBoundingClientRect();if(e.ctrlKey||e.metaKey)zoomAt(Math.exp(-e.deltaY*(e.deltaMode?0.05:0.0022)),e.clientX-r.left,e.clientY-r.top);else setView(v=>({...v,x:v.x-(e.shiftKey&&!e.deltaX?e.deltaY:e.deltaX),y:v.y-(e.shiftKey&&!e.deltaX?0:e.deltaY)}));};el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel);},[zoomAt]);
 useEffect(()=>{if(!focus)return;const t=byId.get(focus.key),el=viewport.current;if(!t||!el)return;setSelected([t.id]);setView(v=>({...v,x:el.clientWidth/2-(t.x+t.w/2)*v.k,y:el.clientHeight/2-(t.y+t.h/2)*v.k}));},[focus]);// eslint-disable-line react-hooks/exhaustive-deps
 // Editing a note while zoomed far out brings it to a readable size, centred. The view change is not part of undo.
 useEffect(()=>{if(!editing)return;const t=byId.get(editing),el=viewport.current;if(!t?.note||!el||viewRef.current.k>=.75)return;const k=mobile?.9:1;setView({k,x:el.clientWidth/2-(t.x+t.w/2)*k,y:el.clientHeight/2-(t.y+t.h/2)*k});},[editing]);// eslint-disable-line react-hooks/exhaustive-deps
 const world=(e:{clientX:number;clientY:number})=>{const r=viewport.current!.getBoundingClientRect(),v=viewRef.current;return {x:(e.clientX-r.left-v.x)/v.k,y:(e.clientY-r.top-v.y)/v.k};};
 const centre=()=>{const v=viewRef.current;return {x:inWorld((size.w/2-v.x)/v.k-NOTE_W/2),y:inWorld((size.h/2-v.y)/v.k-NOTE_H/2)};};

 // ---- history: every committed change can be undone, including moves and removals ----
 const snapshot=():Snapshot=>({items,notes:Object.fromEntries(queue.notes.map(n=>[n.key,{x:n.x,y:n.y,archive:n.archive}]))});
 const remember=()=>{setPast(p=>[...p.slice(-39),snapshot()]);setFuture([]);};
 const restore=(to:Snapshot)=>{scene.set(to.items);for(const n of queue.notes){const was=to.notes[n.key];if(!was){if(!n.archive)queue.edit(n.key,{archive:true});continue;}if(was.x!==n.x||was.y!==n.y||was.archive!==n.archive)queue.edit(n.key,was);}};
 const undo=()=>{const last=past.at(-1);if(!last)return;setFuture(f=>[snapshot(),...f]);setPast(p=>p.slice(0,-1));restore(last);setSelected([]);};
 const redo=()=>{const next=future[0];if(!next)return;setPast(p=>[...p,snapshot()]);setFuture(f=>f.slice(1));restore(next);setSelected([]);};
 const commit=(next:BoardItem[])=>{remember();scene.set(next);};
 const setMeta=(list:BoardItem[],n:NoteDraft,change:Partial<BoardItem>)=>{const ref=n.id||n.key,current=list.find(i=>i.kind==='note'&&(i.text===n.id||i.text===n.key));const next:BoardItem={id:current?.id||'note-'+ref,kind:'note',x:0,y:0,width:current?.width||NOTE_W,height:current?.height||NOTE_H,color:'#ffffff',...(current?.locked?{locked:true}:{}),...(current?.group?{group:current.group}:{}),...change,text:ref};if(next.locked===false)delete next.locked;if(!next.group)delete next.group;return [...list.filter(i=>i!==current),next];};
 const patch=(ids:string[],change:(t:Thing)=>Partial<BoardItem>)=>{let next=items;for(const id of ids){const t=byId.get(id);if(!t)continue;next=t.note?setMeta(next,t.note,change(t)):next.map(i=>i.id===id?(()=>{const merged={...i,...change(t)};if(merged.locked===false)delete merged.locked;if(!merged.group)delete merged.group;return merged;})():i);}commit(next);};
 const place=(moves:Record<string,{x:number;y:number}>,base=items)=>{remember();let changed=false;const next=base.map(i=>{const to=moves[i.id];if(!to)return i;changed=true;return {...i,x:inWorld(to.x),y:inWorld(to.y)};});if(changed||base!==items)scene.set(next);const moved=Object.keys(moves).filter(id=>byId.get(id)?.note);for(const id of moved){queue.edit(id,{x:inWorld(moves[id].x),y:inWorld(moves[id].y)});if(moved.length===1)queue.flush(id);}};

 // ---- creating things ----
 const defaultGroup=()=>visibleGroups.some(g=>g.name===category)?category:visibleGroups[0]?.name||'';
 const newNote=(group:string,at:{x:number;y:number},fields:Record<string,string>={})=>{remember();const key=queue.create(group,inWorld(at.x),inWorld(at.y));for(const [name,value] of Object.entries(fields))if(value)queue.field(key,name,value);setCategory(group);setSelected([key]);setEditing(key);setTool('select');return key;};
 const addItem=(item:Omit<BoardItem,'id'>,edit=false)=>{const id=uid();commit([...items,{...item,id,x:inWorld(item.x),y:inWorld(item.y)}]);setSelected([id]);if(edit)setEditing(id);setTool('select');return id;};
 async function addImages(files:Blob[],at?:{x:number;y:number}){
  let n=0;for(const file of files.slice(0,6)){try{const made=await shrink(file),response=await fetch('/api/ideas/file?board='+encodeURIComponent(board.id),{method:'POST',headers:{'Content-Type':made.blob.type},body:made.blob}),result=await response.json() as {id?:string;error?:string};if(!response.ok||!result.id)throw Error(result.error||'The image was not saved.');
   const width=Math.min(420,made.width),height=Math.max(20,Math.round(width*made.height/made.width)),p=at||centre();scene.set([...sceneRef.current,{id:uid(),kind:'image',file:result.id,x:inWorld(p.x+n*30),y:inWorld(p.y+n*30),width,height,text:'',color:'#8a94a6'}]);n++;}catch(e){setNotice(e instanceof Error?e.message:'The image was not saved.');}}
  if(n)setTool('select');
 }
 const sceneRef=useRef(items);sceneRef.current=items;
 async function addLink(raw:string,at?:{x:number;y:number}){
  const url=safeUrl(raw.trim().replace(/^(?!https?:\/\/)/i,'https://'));if(!url){setLinkDraft(d=>({...d,error:'Enter a full web address.'}));return;}
  setLinkDraft(d=>({...d,busy:true,error:''}));let title='',text='';
  try{const response=await fetch('/api/ideas/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})});if(response.ok){const found=await response.json() as {title?:string;description?:string};title=found.title||'';text=found.description||'';}}catch{/* a link without a preview is still a useful card */}
  const p=at||centre();addItem({kind:'link',url,title,text:text.slice(0,300),x:p.x,y:p.y,width:300,height:text?118:86,color:'#8a94a6'});setLinkDraft({open:false,url:'',busy:false,error:''});
 }

 // ---- pointer work ----
 const targetOf=(e:{target:EventTarget|null})=>{const el=e.target as HTMLElement,handle=el.closest<HTMLElement>('[data-handle]'),thing=el.closest<HTMLElement>('[data-thing]');return {handle:handle?.dataset.handle||'',id:thing?.dataset.thing||''};};
 const expand=(ids:string[])=>{const groups=new Set(ids.map(id=>byId.get(id)?.group).filter(Boolean));return groups.size?[...new Set([...ids,...things.filter(t=>t.group&&groups.has(t.group)).map(t=>t.id)])]:ids;};
 function down(e:React.PointerEvent<HTMLDivElement>){
  const el=viewport.current!;pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.current.size===2){const [a,b]=[...pointers.current.values()];pinch.current={d:Math.hypot(a.x-b.x,a.y-b.y),cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,view:viewRef.current};gesture.current=null;setDrag(null);setMarquee(null);setStroke(null);setGhost(null);return;}
  if((e.target as HTMLElement).closest('[data-ui]')||typing(e.target))return;
  const {handle,id}=targetOf(e),p=world(e),touch=e.pointerType==='touch';
  if(e.button===1||spaceDown.current||tool==='hand'||(e.button===0&&!id&&touch&&tool==='select')){e.preventDefault();el.setPointerCapture(e.pointerId);gesture.current={kind:'pan',sx:e.clientX,sy:e.clientY,vx:viewRef.current.x,vy:viewRef.current.y};return;}
  if(e.button!==0)return;el.focus({preventScroll:true});
  if(editing&&editing!==id)setEditing('');
  if(tool==='pen'){el.setPointerCapture(e.pointerId);gesture.current={kind:'pen',points:[p.x,p.y]};setStroke([p.x,p.y]);return;}
  if(tool==='arrow'&&id){const t=byId.get(id);const ref=t?.note?t.note.id||'':id;if(!ref){setNotice('Give this note a title first, then connect it.');return;}el.setPointerCapture(e.pointerId);gesture.current={kind:'connect',from:ref};return;}
  if(['rectangle','circle','line','frame','arrow'].includes(tool)&&!id){el.setPointerCapture(e.pointerId);gesture.current={kind:'shape',tool,ox:p.x,oy:p.y};return;}
  if(tool==='text'&&!id){addItem({kind:'text',x:p.x,y:p.y,width:260,height:60,text:'',color:paint},true);return;}
  if(tool==='note'&&!id){newNote(defaultGroup(),{x:p.x-NOTE_W/2,y:p.y-20});return;}
  if(tool.startsWith('icon:')&&!id){addItem({kind:'icon',x:p.x-36,y:p.y-36,width:72,height:72,text:tool.slice(5),color:paint});return;}
  if(handle&&id){const t=byId.get(id);if(!t||t.locked)return;const [dx,dy]=handle.split(',').map(Number);e.preventDefault();el.setPointerCapture(e.pointerId);gesture.current={kind:'resize',id,dir:[dx,dy],start:{x:t.x,y:t.y,w:t.w,h:t.h},ox:p.x,oy:p.y};return;}
  if(id){
   const already=selected.includes(id),ids=expand(e.shiftKey?(already?selected.filter(x=>x!==id):[...selected,id]):already?selected:[id]);setSelected(ids);
   if(editing===id||e.shiftKey&&already)return;
   const movable=ids.map(x=>byId.get(x)!).filter(t=>t&&!t.locked);if(!movable.length)return;
   // A frame carries whatever sits inside it.
   const carried=movable.filter(t=>t.item?.kind==='frame').flatMap(f=>things.filter(t=>!ids.includes(t.id)&&!t.locked&&t.item?.kind!=='frame'&&t.x+t.w/2>f.x&&t.x+t.w/2<f.x+f.w&&t.y+t.h/2>f.y&&t.y+t.h/2<f.y+f.h).map(t=>t.id));
   const all=[...new Set([...movable.map(t=>t.id),...carried])];
   el.setPointerCapture(e.pointerId);gesture.current={kind:'move',ids:all,start:Object.fromEntries(all.map(x=>{const t=byId.get(x)!;return [x,{x:t.x,y:t.y,w:t.w,h:t.h}];})),ox:p.x,oy:p.y,moved:false,carried};return;
  }
  el.setPointerCapture(e.pointerId);gesture.current={kind:'marquee',ox:p.x,oy:p.y,add:e.shiftKey};if(!e.shiftKey)setSelected([]);setLinkFrom('');
 }
 function move(e:React.PointerEvent<HTMLDivElement>){
  if(pointers.current.has(e.pointerId))pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pinch.current&&pointers.current.size>=2){const [a,b]=[...pointers.current.values()],start=pinch.current,r=viewport.current!.getBoundingClientRect(),d=Math.hypot(a.x-b.x,a.y-b.y),cx=(a.x+b.x)/2,cy=(a.y+b.y)/2,k=clamp(start.view.k*d/Math.max(1,start.d),.1,3),ratio=k/start.view.k,px=start.cx-r.left,py=start.cy-r.top;setView({k,x:px-(px-start.view.x)*ratio+(cx-start.cx),y:py-(py-start.view.y)*ratio+(cy-start.cy)});return;}
  const g=gesture.current;if(!g)return;const p=world(e);
  if(g.kind==='pan'){setView(v=>({...v,x:g.vx+e.clientX-g.sx,y:g.vy+e.clientY-g.sy}));return;}
  if(g.kind==='pen'){const last=g.points.length-2;if(Math.hypot(p.x-g.points[last],p.y-g.points[last+1])*viewRef.current.k>2&&g.points.length<2400){g.points.push(p.x,p.y);setStroke([...g.points]);}return;}
  if(g.kind==='shape'){setGhost({x:Math.min(g.ox,p.x),y:Math.min(g.oy,p.y),w:Math.abs(p.x-g.ox),h:Math.abs(p.y-g.oy)});return;}
  if(g.kind==='marquee'){setMarquee({x:Math.min(g.ox,p.x),y:Math.min(g.oy,p.y),w:Math.abs(p.x-g.ox),h:Math.abs(p.y-g.oy)});return;}
  if(g.kind==='resize'){const s=g.start,dx=p.x-g.ox,dy=p.y-g.oy,t=byId.get(g.id),min=t?.note?[180,90]:[40,24];let w=s.w+dx*g.dir[0],h=s.h+dy*g.dir[1];if(snap&&!e.altKey){w=Math.round(w/GRID)*GRID;h=Math.round(h/GRID)*GRID;}w=clamp(w,min[0],2400);h=clamp(h,min[1],2400);setResizing({id:g.id,box:{x:g.dir[0]<0?s.x+s.w-w:s.x,y:g.dir[1]<0?s.y+s.h-h:s.y,w,h}});return;}
  if(g.kind==='move'){
   let dx=p.x-g.ox,dy=p.y-g.oy;if(!g.moved&&Math.hypot(dx,dy)*viewRef.current.k<4)return;g.moved=true;
   const box=union(Object.values(g.start))!,near=6/viewRef.current.k,guide:{x?:number;y?:number}={};
   if(!e.altKey){
    // Line up with what is nearby first; fall back to the grid.
    const others=things.filter(t=>!g.ids.includes(t.id)&&Math.abs(t.x-box.x-dx)<1600&&Math.abs(t.y-box.y-dy)<1600);let bx=near,by=near;
    for(const o of others){for(const [mine,theirs] of [[box.x,o.x],[box.x+box.w/2,o.x+o.w/2],[box.x+box.w,o.x+o.w],[box.x,o.x+o.w],[box.x+box.w,o.x]]){const d=theirs-(mine+dx);if(Math.abs(d)<bx){bx=Math.abs(d);guide.x=theirs;dx+=d;}}
     for(const [mine,theirs] of [[box.y,o.y],[box.y+box.h/2,o.y+o.h/2],[box.y+box.h,o.y+o.h],[box.y,o.y+o.h],[box.y+box.h,o.y]]){const d=theirs-(mine+dy);if(Math.abs(d)<by){by=Math.abs(d);guide.y=theirs;dy+=d;}}}
    if(snap){if(guide.x===undefined)dx=Math.round((box.x+dx)/GRID)*GRID-box.x;if(guide.y===undefined)dy=Math.round((box.y+dy)/GRID)*GRID-box.y;}
   }
   dx=clamp(dx,-box.x,LIMIT-box.x-Math.min(box.w,LIMIT));dy=clamp(dy,-box.y,LIMIT-box.y-Math.min(box.h,LIMIT));setGuides(guide);setDrag({dx,dy,ids:g.ids});
  }
 }
 function up(e:React.PointerEvent<HTMLDivElement>){
  pointers.current.delete(e.pointerId);if(pointers.current.size<2)pinch.current=null;
  const g=gesture.current;gesture.current=null;if(!g)return;const p=world(e);
  if(g.kind==='pen'){setStroke(null);const pts=g.points;if(pts.length<6)return;const xs=pts.filter((_,i)=>i%2===0),ys=pts.filter((_,i)=>i%2===1),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(20,Math.max(...xs)-x),h=Math.max(20,Math.max(...ys)-y),step=Math.ceil(pts.length/2/500),points:number[]=[];for(let i=0;i<pts.length;i+=2*step)points.push(clamp((pts[i]-x)/w,0,1),clamp((pts[i+1]-y)/h,0,1));if(points.length<4)return;const id=uid();commit([...items,{id,kind:'pen',x:inWorld(x),y:inWorld(y),width:Math.round(w),height:Math.round(h),text:'',color:paint,points}]);return;}
  if(g.kind==='shape'){const box=ghost;setGhost(null);const dragged=!!box&&(box.w>12||box.h>12);
   if(g.tool==='arrow'||g.tool==='line'){const b=dragged?box!:{x:g.ox,y:g.oy-20,w:180,h:40};addItem({kind:g.tool as 'arrow'|'line',x:b.x,y:b.y,width:Math.max(40,b.w),height:Math.max(24,b.h),text:dragged&&(p.x<g.ox)!==(p.y<g.oy)?'up':'',color:paint});return;}
   const b=dragged?box!:g.tool==='frame'?{x:g.ox,y:g.oy,w:640,h:420}:{x:g.ox,y:g.oy,w:180,h:120};addItem({kind:g.tool as 'rectangle'|'circle'|'frame',x:b.x,y:b.y,width:Math.max(g.tool==='frame'?160:40,b.w),height:Math.max(g.tool==='frame'?120:24,b.h),text:g.tool==='frame'?'Section':'',color:g.tool==='frame'?'#8a94a6':paint},g.tool==='frame');return;}
  if(g.kind==='connect'){const {id}=targetOf({target:document.elementFromPoint(e.clientX,e.clientY)}),t=byId.get(id),to=t?.note?t.note.id||'':id;
   const from=linkFrom&&linkFrom!==g.from&&to===g.from?linkFrom:g.from;
   if(to&&to!==from){commit([...items,{id:uid(),kind:'arrow',x:0,y:0,width:100,height:100,text:'',color:paint,from,to}]);setLinkFrom('');setTool('select');}
   else if(to===g.from&&linkFrom&&linkFrom!==g.from){commit([...items,{id:uid(),kind:'arrow',x:0,y:0,width:100,height:100,text:'',color:paint,from:linkFrom,to:g.from}]);setLinkFrom('');setTool('select');}
   else setLinkFrom(g.from);return;}
  if(g.kind==='marquee'){const box=marquee;setMarquee(null);if(box&&(box.w>4||box.h>4)){const hit=things.filter(t=>overlap(box,t)&&t.item?.kind!=='frame'||t.item?.kind==='frame'&&box.x<=t.x&&box.y<=t.y&&box.x+box.w>=t.x+t.w&&box.y+box.h>=t.y+t.h).map(t=>t.id);setSelected(expand(g.add?[...new Set([...selected,...hit])]:hit));}return;}
  if(g.kind==='resize'){const r=resizing;setResizing(null);if(!r)return;const t=byId.get(g.id);if(!t)return;
   if(t.note){remember();scene.set(setMeta(items,t.note,{width:Math.round(r.box.w),height:Math.round(r.box.h)}));if(r.box.x!==t.x||r.box.y!==t.y){queue.edit(t.id,{x:inWorld(r.box.x),y:inWorld(r.box.y)});queue.flush(t.id);}}
   else commit(items.map(i=>i.id===g.id?{...i,x:inWorld(r.box.x),y:inWorld(r.box.y),width:Math.round(r.box.w),height:Math.round(r.box.h)}:i));return;}
  if(g.kind==='move'){const d=drag;setDrag(null);setGuides({});if(!g.moved||!d)return;place(Object.fromEntries(g.ids.map(id=>[id,{x:g.start[id].x+d.dx,y:g.start[id].y+d.dy}])));}
 }
 function cancel(e:React.PointerEvent<HTMLDivElement>){pointers.current.delete(e.pointerId);pinch.current=null;gesture.current=null;setDrag(null);setResizing(null);setMarquee(null);setGuides({});setStroke(null);setGhost(null);}
 function doubleClick(e:React.MouseEvent<HTMLDivElement>){const hit=document.elementFromPoint(e.clientX,e.clientY)||e.target;if((hit as HTMLElement).closest?.('[data-ui]')||typing(hit))return;/* pointer capture retargets the event to the canvas, so find what is really under the pointer */const {id}=targetOf({target:hit}),t=byId.get(id);if(t){if(!t.locked&&(t.note||['text','rectangle','circle','frame'].includes(t.item!.kind))){setSelected([id]);setEditing(id);}return;}const p=world(e);newNote(defaultGroup(),{x:p.x-NOTE_W/2,y:p.y-20});}

 // ---- actions on the selection ----
 const duplicate=(source=picked,offset=30)=>{if(!source.length)return;remember();const made:string[]=[];let next=items;const groups=new Map<string,string>();const regroup=(g:string)=>g?(groups.get(g)||groups.set(g,uid()).get(g)!):'';
  for(const t of source){if(t.item){const id=uid();next=[...next,{...t.item,id,x:inWorld(t.x+offset),y:inWorld(t.y+offset),...(t.group?{group:regroup(t.group)}:{}),locked:undefined}];made.push(id);}
   else if(t.note){const key=queue.create(t.note.fields['Idea Group']||'',inWorld(t.x+offset),inWorld(t.y+offset));for(const name of ['Idea Title','Description','Priority','Content Type','Platform','Reference Link','Remarks'])if(t.note.fields[name])queue.field(key,name,t.note.fields[name]);const copy={key} as NoteDraft;next=setMeta(next,copy,{width:t.w,height:t.h,...(t.group?{group:regroup(t.group)}:{})});made.push(key);}}
  scene.set(next.map(i=>{const c={...i};if(c.locked===undefined)delete c.locked;return c;}));setSelected(made);};
 const removeSelected=()=>{const free=picked.filter(t=>!t.locked);if(!free.length)return;remember();const gone=new Set(free.map(t=>t.id)),refs=new Set(free.map(t=>t.note?.id||t.id));for(const t of free)if(t.note)queue.remove(t.id);scene.set(items.filter(i=>!gone.has(i.id)&&!(i.from&&refs.has(i.from))&&!(i.to&&refs.has(i.to))&&!selected.includes(i.id)));const count=free.filter(t=>t.note).length;if(count)setNotice(count+' idea'+(count===1?'':'s')+' archived. Undo brings '+(count===1?'it':'them')+' back.');setSelected([]);};
 const copy=()=>{if(!picked.length)return;clipboard={items:picked.filter(t=>t.item).map(t=>t.item!),notes:picked.filter(t=>t.note).map(t=>({fields:{...t.note!.fields},x:t.x,y:t.y,w:t.w,h:t.h}))};setNotice('Copied. Paste here or on another of your boards.');};
 const pasteClipboard=()=>{const c=clipboard;if(!c)return false;const all=union([...c.items.map(i=>({x:i.x,y:i.y,w:i.width,h:i.height})),...c.notes]),at=centre();if(!all)return false;remember();const dx=at.x-all.x-all.w/2+NOTE_W/2,dy=at.y-all.y-all.h/2+NOTE_H/2,made:string[]=[];let next=items;
  for(const i of c.items){if(i.from||i.to)continue;const id=uid();const {locked:_l,group:_g,...rest}=i;void _l;void _g;next=[...next,{...rest,id,x:inWorld(i.x+dx),y:inWorld(i.y+dy)}];made.push(id);}
  for(const n of c.notes){const group=board.groups.some(g=>g.name===n.fields['Idea Group'])?n.fields['Idea Group']:'';const key=queue.create(group,inWorld(n.x+dx),inWorld(n.y+dy));for(const name of ['Idea Title','Description','Priority','Content Type','Platform','Reference Link','Remarks'])if(n.fields[name])queue.field(key,name,n.fields[name]);next=setMeta(next,{key} as NoteDraft,{width:n.w,height:n.h});made.push(key);}
  scene.set(next);setSelected(made);return true;};
 const align=(how:'l'|'c'|'r'|'t'|'m'|'b')=>{const free=picked.filter(t=>!t.locked),box=union(free);if(free.length<2||!box)return;place(Object.fromEntries(free.map(t=>[t.id,{x:how==='l'?box.x:how==='c'?box.x+(box.w-t.w)/2:how==='r'?box.x+box.w-t.w:t.x,y:how==='t'?box.y:how==='m'?box.y+(box.h-t.h)/2:how==='b'?box.y+box.h-t.h:t.y}])));};
 const distribute=(axis:'x'|'y')=>{const free=picked.filter(t=>!t.locked);if(free.length<3)return;const sorted=[...free].sort((a,b)=>a[axis]-b[axis]),dim=axis==='x'?'w':'h',first=sorted[0],last=sorted.at(-1)!,space=(last[axis]+last[dim]-first[axis]-sorted.reduce((sum,t)=>sum+t[dim],0))/(sorted.length-1);let at=first[axis];const moves:Record<string,{x:number;y:number}>={};for(const t of sorted){moves[t.id]={x:axis==='x'?at:t.x,y:axis==='y'?at:t.y};at+=t[dim]+space;}place(moves);};
 const layer=(front:boolean)=>{const ids=new Set(selected),chosen=items.filter(i=>ids.has(i.id)),rest=items.filter(i=>!ids.has(i.id));if(chosen.length)commit(front?[...rest,...chosen]:[...chosen,...rest]);};
 /** Tidy notes into columns by category. Only ever runs from its menu item, and one Undo puts everything back. */
 const arrange=()=>{const live=things.filter(t=>t.note&&!t.locked&&(picked.length>1?selected.includes(t.id):true));if(live.length<2)return;const origin=union(live)!,columns=new Map<string,Thing[]>();for(const t of live){const g=t.note!.fields['Idea Group']||'';columns.set(g,[...(columns.get(g)||[]),t]);}const order=[...board.groups.map(g=>g.name),''].filter(g=>columns.has(g)),moves:Record<string,{x:number;y:number}>={};let x=origin.x;for(const g of order){const list=columns.get(g)!.sort((a,b)=>a.y-b.y||a.x-b.x),wide=Math.max(...list.map(t=>t.w)),perColumn=Math.max(4,Math.ceil(Math.sqrt(list.length*1.6)));let col=0,y=origin.y;list.forEach((t,index)=>{if(index&&index%perColumn===0){col++;y=origin.y;}moves[t.id]={x:x+col*(wide+20),y};y+=t.h+20;});x+=(col+1)*(wide+20)+60;}place(moves);setNotice('Notes arranged by category. Undo restores the previous layout.');};
 const group=()=>{const free=picked.filter(t=>!t.locked);if(free.length<2)return;const id=uid();patch(free.map(t=>t.id),()=>({group:id}));};
 const ungroup=()=>patch(picked.filter(t=>t.group).map(t=>t.id),()=>({group:''}));
 const nudge=(dx:number,dy:number)=>{const free=picked.filter(t=>!t.locked);if(free.length)place(Object.fromEntries(free.map(t=>[t.id,{x:t.x+dx,y:t.y+dy}])));};

 // ---- keyboard, paste and drop: never while the person is typing ----
 const keys=useRef<(e:KeyboardEvent)=>void>(()=>{});
 keys.current=(e:KeyboardEvent)=>{
  if(e.key===' '&&!typing(e.target)){if(viewport.current?.contains(document.activeElement)||document.activeElement===document.body){spaceDown.current=true;e.preventDefault();}return;}
  if(e.key==='Escape'){if(editing){setEditing('');viewport.current?.focus({preventScroll:true});return;}if(document.querySelector('[role=dialog],[role=menu]'))return;if(fullscreen&&!selected.length&&tool==='select'){onFullscreen();return;}setSelected([]);setTool('select');setLinkFrom('');return;}
  if(typing(e.target)||document.querySelector('[role=dialog],[role=alertdialog],[role=menu]'))return;
  const active=document.activeElement;if(active&&active!==document.body&&!viewport.current?.contains(active))return;
  const mod=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();
  if(mod&&key==='z'){e.preventDefault();if(e.shiftKey)redo();else undo();return;}
  if(mod&&key==='y'){e.preventDefault();redo();return;}
  if(mod&&key==='c'){if(picked.length){e.preventDefault();copy();}return;}
  if(mod&&key==='d'){e.preventDefault();duplicate();return;}
  if(mod&&key==='a'){e.preventDefault();setSelected(things.map(t=>t.id));return;}
  if(mod&&key==='g'){e.preventDefault();if(e.shiftKey)ungroup();else group();return;}
  if(mod||e.altKey)return;
  if(e.key==='Delete'||e.key==='Backspace'){if(selected.length){e.preventDefault();removeSelected();}return;}
  if(e.key.startsWith('Arrow')&&selected.length){e.preventDefault();const step=e.shiftKey?GRID:2;nudge(e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0,e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0);return;}
  if(e.key==='Enter'&&picked.length===1&&!picked[0].locked){e.preventDefault();setEditing(picked[0].id);return;}
  if(e.shiftKey&&e.code==='Digit1'){e.preventDefault();fit(things);return;}
  if(e.shiftKey&&e.code==='Digit2'){e.preventDefault();if(picked.length)fit(picked);return;}
  if(e.key==='+'||e.key==='='){zoomAt(1.2);return;}if(e.key==='-'){zoomAt(1/1.2);return;}
  const shortcut:Record<string,string>={v:'select',h:'hand',n:'note',t:'text',c:'arrow',r:'rectangle',o:'circle',l:'line',p:'pen',f:'frame'};
  if(!e.shiftKey&&shortcut[key]){e.preventDefault();setTool(shortcut[key]);setLinkFrom('');}
 };
 useEffect(()=>{const press=(e:KeyboardEvent)=>keys.current(e),release=(e:KeyboardEvent)=>{if(e.key===' ')spaceDown.current=false;};window.addEventListener('keydown',press);window.addEventListener('keyup',release);return()=>{window.removeEventListener('keydown',press);window.removeEventListener('keyup',release);};},[]);
 const pasting=useRef<(e:ClipboardEvent)=>void>(()=>{});
 pasting.current=(e:ClipboardEvent)=>{if(typing(e.target)||document.querySelector('[role=dialog],[role=alertdialog]'))return;const data=e.clipboardData;if(!data)return;const images=[...data.files].filter(f=>f.type.startsWith('image/'));if(images.length){e.preventDefault();void addImages(images);return;}const text=data.getData('text/plain').trim();if(/^https?:\/\/\S+$/i.test(text)){e.preventDefault();void addLink(text);return;}if(pasteClipboard()){e.preventDefault();return;}if(text){e.preventDefault();const [first,...rest]=text.split(/\r?\n/);const key=newNote(defaultGroup(),centre(),{'Idea Title':first.slice(0,200),Description:rest.join('\n').trim().slice(0,4000)});setEditing('');setSelected([key]);}};
 useEffect(()=>{const paste=(e:ClipboardEvent)=>pasting.current(e);window.addEventListener('paste',paste);return()=>window.removeEventListener('paste',paste);},[]);
 function drop(e:React.DragEvent<HTMLDivElement>){e.preventDefault();const at=world(e),group=e.dataTransfer.getData('text/idea-category');if(group!==''&&e.dataTransfer.types.includes('text/idea-category')){newNote(group==='\u0000'?'':group,{x:at.x-NOTE_W/2,y:at.y-20});return;}const images=[...e.dataTransfer.files].filter(f=>f.type.startsWith('image/'));if(images.length){void addImages(images,at);return;}const url=e.dataTransfer.getData('text/uri-list')||e.dataTransfer.getData('text/plain');if(/^https?:\/\/\S+$/i.test(url.trim()))void addLink(url.trim(),at);}

 // ---- drawing ----
 const visible:Box={x:-view.x/view.k-300,y:-view.y/view.k-300,w:size.w/view.k+600,h:size.h/view.k+600};
 const shown=things.filter(t=>overlap(visible,live(t))||selected.includes(t.id));
 const linkOf=new Map<string,IdeaLink[]>();for(const l of links)linkOf.set(l.ideaId,[...(linkOf.get(l.ideaId)||[]),l]);
 const failed=queue.notes.filter(n=>n.error),saving=scene.busy||queue.notes.some(n=>n.busy),waiting=queue.pending>0||scene.dirty;
 const state=scene.error||failed.length||queue.storageError?'failed':!online?'offline':saving||waiting?'saving':'saved';
 const retryAll=()=>{if(scene.error)scene.retry();for(const n of failed)queue.retry(n.key);};
 const editBox=(t:Thing)=>t.id===editing;
 const tools:[string,typeof Star,string,string][]=[['select',MousePointer2,'Select','V'],['hand',Hand,'Pan','H']];
 const toolButton=(id:string,Icon:typeof Star,label:string,key:string)=><button key={id} type="button" className={tool===id?'on':''} aria-pressed={tool===id} aria-label={label+(key?' ('+key+')':'')} title={label+(key?' · '+key:'')} onClick={()=>{setTool(id);setLinkFrom('');}}><Icon/></button>;
 const notePicker=<Popover><PopoverTrigger asChild><button type="button" className={tool==='note'?'on':''} aria-label="Sticky note (N)" title="Sticky note · N"><StickyNote/></button></PopoverTrigger><PopoverContent side={mobile?'top':'right'} align="start" className="ib-pop ib-note-picker" data-ui><strong>Sticky note</strong><p>Tap one to add it, or drag it onto the board.</p><div>{[...visibleGroups.map(g=>[g.name,g.color] as const),['','#fff0aa'] as const].map(([name,color])=><button key={name||'none'} type="button" draggable onDragStart={e=>{e.dataTransfer.setData('text/idea-category',name||'\u0000');e.dataTransfer.effectAllowed='copy';}} onClick={()=>newNote(name,centre())} style={{background:color,color:noteInk(color)}}>{name||'No category'}</button>)}</div><button type="button" className="ib-text-button" onClick={onCategories}>Manage categories</button></PopoverContent></Popover>;
 const shapePicker=<DropdownMenu><DropdownMenuTrigger asChild><button type="button" className={['rectangle','circle','line'].includes(tool)||tool.startsWith('icon:')?'on':''} aria-label="Shapes" title="Shapes"><Shapes/></button></DropdownMenuTrigger><DropdownMenuContent side={mobile?'top':'right'} align="start" className="ib-menu" data-ui>{([['rectangle',Square,'Rectangle','R'],['circle',Circle,'Ellipse','O'],['line',Minus,'Line','L'],['icon:Star',Star,'Star',''],['icon:Check',Check,'Check',''],['icon:Flag',Flag,'Flag',''],['icon:HelpCircle',HelpCircle,'Question','']] as const).map(([id,Icon,label,key])=><DropdownMenuItem key={id} onSelect={()=>setTool(id)}><Icon/>{label}{key&&<kbd>{key}</kbd>}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>;
 const linkPicker=<Popover open={linkDraft.open} onOpenChange={open=>setLinkDraft(d=>({...d,open,error:''}))}><PopoverTrigger asChild><button type="button" aria-label="Link" title="Link"><Link2/></button></PopoverTrigger><PopoverContent side={mobile?'top':'right'} align="start" className="ib-pop" data-ui><form onSubmit={e=>{e.preventDefault();void addLink(linkDraft.url);}}><strong>Add a link</strong><input data-plain autoFocus inputMode="url" placeholder="https://…" aria-label="Web address" value={linkDraft.url} onChange={e=>setLinkDraft(d=>({...d,url:e.target.value,error:''}))}/>{linkDraft.error&&<p role="alert">{linkDraft.error}</p>}<button type="submit" className="ib-primary" disabled={linkDraft.busy||!linkDraft.url.trim()}>{linkDraft.busy?'Reading the page…':'Add link'}</button></form></PopoverContent></Popover>;
 const moreTools=<DropdownMenu><DropdownMenuTrigger asChild><button type="button" aria-label="More tools" title="More tools"><Ellipsis/></button></DropdownMenuTrigger><DropdownMenuContent side={mobile?'top':'right'} align="end" className="ib-menu" data-ui>{mobile&&<><DropdownMenuItem onSelect={()=>setTool('text')}><Type/>Text</DropdownMenuItem><DropdownMenuItem onSelect={()=>setTool('arrow')}><ArrowUpRight/>Connector</DropdownMenuItem><DropdownMenuItem onSelect={()=>setTool('pen')}><Pencil/>Draw</DropdownMenuItem><DropdownMenuItem onSelect={()=>setTool('frame')}><Frame/>Frame</DropdownMenuItem><DropdownMenuItem onSelect={()=>setTool('rectangle')}><Square/>Rectangle</DropdownMenuItem><DropdownMenuSeparator/></>}<DropdownMenuItem onSelect={arrange}><LayoutGrid/>Arrange notes by category</DropdownMenuItem><DropdownMenuItem onSelect={()=>setSnap(v=>!v)}>{snap?<Check/>:<span className="ib-blank"/>}Snap to grid</DropdownMenuItem><DropdownMenuItem onSelect={()=>setMinimap(v=>!v)}>{minimap?<Check/>:<span className="ib-blank"/>}Minimap</DropdownMenuItem><DropdownMenuSeparator/><DropdownMenuItem onSelect={onCategories}><StickyNote/>Categories</DropdownMenuItem></DropdownMenuContent></DropdownMenu>;
 const one=picked.length===1?picked[0]:null,anyLocked=picked.some(t=>t.locked),hasItems=picked.some(t=>t.item),onlyNotes=picked.length>0&&picked.every(t=>t.note);
 const swatches=(current:string,choose:(color:string)=>void)=><div className="ib-swatches">{['#526b96','#1f2937','#dc2626','#ea580c','#ca8a04','#16a34a','#0891b2','#7c3aed','#db2777',...colors.slice(0,3)].map(c=><button key={c} type="button" aria-label={'Colour '+c} aria-pressed={current===c} style={{background:c}} onClick={()=>choose(c)}/>)}</div>;
 const barAt=pickedBox&&!drag&&!resizing&&!editing?{left:clamp(view.x+(pickedBox.x+pickedBox.w/2)*view.k,mobile?150:190,Math.max(mobile?150:190,size.w-(mobile?150:190))),top:view.y+pickedBox.y*view.k-52<(mobile?56:8)?Math.min(size.h-110,view.y+(pickedBox.y+pickedBox.h)*view.k+12):view.y+pickedBox.y*view.k-52}:null;
 const contextBar=barAt&&<div className="ib-context" data-ui style={barAt as CSSProperties} role="toolbar" aria-label="Selection">
  {onlyNotes&&<Popover><PopoverTrigger asChild><button type="button" aria-label="Category and colour" title="Category and colour"><i style={{background:board.groups.find(g=>g.name===picked[0].note!.fields['Idea Group'])?.color||'#fff0aa'}}/></button></PopoverTrigger><PopoverContent side="top" className="ib-pop ib-note-picker" data-ui><strong>Category</strong><div>{[...visibleGroups.map(g=>[g.name,g.color] as const),['','#fff0aa'] as const].map(([name,color])=><button key={name||'none'} type="button" style={{background:color,color:noteInk(color)}} onClick={()=>{for(const t of picked){queue.field(t.id,'Idea Group',name);queue.flush(t.id);}setCategory(name);}}>{name||'No category'}</button>)}</div><button type="button" className="ib-text-button" onClick={onCategories}>Manage categories</button></PopoverContent></Popover>}
  {hasItems&&!onlyNotes&&picked.every(t=>t.item&&t.item.kind!=='image')&&<Popover><PopoverTrigger asChild><button type="button" aria-label="Colour" title="Colour"><i style={{background:picked.find(t=>t.item)!.item!.color}}/></button></PopoverTrigger><PopoverContent side="top" className="ib-pop" data-ui>{swatches(picked.find(t=>t.item)!.item!.color,color=>{setPaint(color);commit(items.map(i=>selected.includes(i.id)&&i.kind!=='note'?{...i,color}:i));})}</PopoverContent></Popover>}
  {one?.note&&<button type="button" aria-label="Edit" title="Edit · Enter" disabled={one.locked} onClick={()=>setEditing(one.id)}><Pencil/></button>}
  <button type="button" aria-label="Duplicate" title="Duplicate · Ctrl+D" onClick={()=>duplicate()}><Copy/></button>
  <button type="button" aria-label={anyLocked?'Unlock':'Lock'} title={anyLocked?'Unlock':'Lock'} aria-pressed={anyLocked} onClick={()=>patch(selected,()=>({locked:!anyLocked}))}>{anyLocked?<Lock/>:<LockOpen/>}</button>
  {picked.length>1&&<DropdownMenu><DropdownMenuTrigger asChild><button type="button" aria-label="Align and arrange" title="Align and arrange"><AlignStartVertical/></button></DropdownMenuTrigger><DropdownMenuContent side="top" className="ib-menu" data-ui><DropdownMenuItem onSelect={()=>align('l')}><AlignStartVertical/>Align left</DropdownMenuItem><DropdownMenuItem onSelect={()=>align('c')}><AlignCenterVertical/>Align centre</DropdownMenuItem><DropdownMenuItem onSelect={()=>align('r')}><AlignEndVertical/>Align right</DropdownMenuItem><DropdownMenuSeparator/><DropdownMenuItem onSelect={()=>align('t')}><AlignStartHorizontal/>Align top</DropdownMenuItem><DropdownMenuItem onSelect={()=>align('m')}><AlignCenterHorizontal/>Align middle</DropdownMenuItem><DropdownMenuItem onSelect={()=>align('b')}><AlignEndHorizontal/>Align bottom</DropdownMenuItem><DropdownMenuSeparator/><DropdownMenuItem disabled={picked.length<3} onSelect={()=>distribute('x')}><AlignHorizontalSpaceAround/>Distribute across</DropdownMenuItem><DropdownMenuItem disabled={picked.length<3} onSelect={()=>distribute('y')}><AlignVerticalSpaceAround/>Distribute down</DropdownMenuItem><DropdownMenuSeparator/><DropdownMenuItem onSelect={group}><GroupIcon/>Group<kbd>Ctrl G</kbd></DropdownMenuItem><DropdownMenuItem disabled={!picked.some(t=>t.group)} onSelect={ungroup}><Ungroup/>Ungroup</DropdownMenuItem><DropdownMenuItem onSelect={()=>fit(picked)}><Scan/>Zoom to selection</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
  {hasItems&&<><button type="button" aria-label="Bring to front" title="Bring to front" onClick={()=>layer(true)}><ArrowUpToLine/></button><button type="button" aria-label="Send to back" title="Send to back" onClick={()=>layer(false)}><ArrowDownToLine/></button></>}
  {one?.note&&<DropdownMenu><DropdownMenuTrigger asChild><button type="button" aria-label="More for this idea" title="More"><Ellipsis/></button></DropdownMenuTrigger><DropdownMenuContent side="top" align="end" className="ib-menu" data-ui><DropdownMenuItem disabled={!one.note.id} onSelect={()=>onDetails(one.note!)}><ExternalLink/>Open details</DropdownMenuItem><DropdownMenuItem disabled={!one.note.id} onSelect={()=>onConvert(one.note!)}><Send/>Convert to…</DropdownMenuItem>{otherBoards.length>0&&<><DropdownMenuSeparator/><DropdownMenuLabel>Move to board</DropdownMenuLabel>{otherBoards.slice(0,12).map(b=><DropdownMenuItem key={b.id} disabled={!one.note!.id} onSelect={()=>onMoveToBoard(one.note!,b.id)}>{b.name}</DropdownMenuItem>)}</>}</DropdownMenuContent></DropdownMenu>}
  {one?.item?.kind==='link'&&<a href={one.item.url} target="_blank" rel="noreferrer noopener" aria-label="Open link" title="Open link"><ExternalLink/></a>}
  <button type="button" aria-label={onlyNotes?'Archive':'Delete'} title={(onlyNotes?'Archive':'Delete')+' · Del'} disabled={picked.every(t=>t.locked)} onClick={removeSelected}>{onlyNotes?<Archive/>:<Trash2/>}</button>
 </div>;
 const handles=(t:Thing)=>!t.locked&&selected.length===1&&selected[0]===t.id&&!editBox(t)&&[[-1,-1],[1,-1],[-1,1],[1,1]].map(([dx,dy])=><i key={dx+','+dy} className="ib-handle" data-handle={dx+','+dy} style={{left:dx<0?-6:undefined,right:dx>0?-6:undefined,top:dy<0?-6:undefined,bottom:dy>0?-6:undefined,cursor:dx*dy>0?'nwse-resize':'nesw-resize'}}/>);
 const textArea=(value:string,onChange:(text:string)=>void,label:string)=><textarea data-plain autoFocus aria-label={label} maxLength={4000} value={value} onChange={e=>onChange(e.target.value)} onBlur={()=>setEditing('')} onFocus={e=>e.currentTarget.setSelectionRange(e.currentTarget.value.length,e.currentTarget.value.length)}/>;
 const setText=(id:string,text:string)=>scene.set(items.map(i=>i.id===id?{...i,text}:i));
 function renderItem(t:Thing):ReactNode{const i=t.item!,b=live(t),on=selected.includes(t.id),style:CSSProperties={left:b.x,top:b.y,width:b.w,height:b.h,color:i.color},cls='ib-item ib-'+i.kind+(on?' on':'')+(t.locked?' locked':'');const Icon=ICONS[i.text as keyof typeof ICONS]||Star;
  const body=i.kind==='frame'?<>{editBox(t)?<input data-plain autoFocus className="ib-frame-name" aria-label="Section name" maxLength={120} value={i.text} onChange={e=>setText(i.id,e.target.value)} onBlur={()=>setEditing('')} onKeyDown={e=>{if(e.key==='Enter')setEditing('');}}/>:<span className="ib-frame-name">{i.text||'Section'}</span>}</>
   :i.kind==='icon'?<Icon/>
   :i.kind==='image'?<img src={'/api/ideas/file?id='+i.file} alt={i.text||'Board image'} loading="lazy" decoding="async" draggable={false}/>
   :i.kind==='link'?<><span className="ib-link-host"><Link2/>{(()=>{try{return new URL(i.url||'').hostname.replace(/^www\./,'');}catch{return 'Link';}})()}</span><strong>{i.title||i.url}</strong>{i.text&&<p>{i.text}</p>}</>
   :i.kind==='pen'?<svg viewBox="0 0 1 1" preserveAspectRatio="none"><polyline points={(i.points||[]).reduce((s,n,index)=>s+(index%2?','+n+' ':n),'')} fill="none" stroke={i.color} strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/></svg>
   :i.kind==='arrow'||i.kind==='line'?<svg width="100%" height="100%"><line x1="2" y1={i.text==='up'?'100%':i.kind==='line'&&!i.text?'50%':'0'} x2="100%" y2={i.text==='up'?'0':i.kind==='line'&&!i.text?'50%':'100%'} stroke={i.color} strokeWidth="2.5" strokeLinecap="round" markerEnd={i.kind==='arrow'?'url(#ib-arrowhead)':undefined} transform={i.kind==='arrow'?'scale(.97)':undefined}/></svg>
   :editBox(t)?textArea(i.text,text=>setText(i.id,text),'Text'):<span className="ib-text">{i.text||(i.kind==='text'?'Type something':'')}</span>;
  return <div key={t.id} data-thing={t.id} className={cls} style={style}>{body}{t.locked&&on&&<Lock className="ib-lock"/>}{handles(t)}</div>;}
 function renderNote(t:Thing):ReactNode{const n=t.note!,b=live(t),on=selected.includes(t.id),cat=board.groups.find(g=>g.name===n.fields['Idea Group']),color=cat?.color||'#fff0aa',ink=noteInk(color),isEditing=editBox(t),status=n.fields['Evaluation Status']||'',related=[...(n.id?linkOf.get(n.id)||[]:[])],dim=searching&&!match(n);
  return <article key={t.id} data-thing={t.id} className={'ib-note'+(on?' on':'')+(t.locked?' locked':'')+(dim?' dim':'')+(isEditing?' editing':'')} style={{left:b.x,top:b.y,width:b.w,minHeight:b.h,background:color,color:ink}} aria-label={(n.fields['Idea Title']||'New idea')+(cat?', '+cat.name:'')}>
   {(cat||on)&&<header>{cat&&<span><i/>{cat.name}</span>}</header>}
   {isEditing?<div className="ib-note-edit" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node)){setEditing('');queue.flush(n.key);}}}>
     <textarea data-plain autoFocus rows={1} className="ib-note-title" aria-label="Idea title" placeholder="Your idea…" maxLength={500} value={n.fields['Idea Title']||''} onChange={e=>queue.field(n.key,'Idea Title',e.target.value.replace(/\n/g,' '))} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();(e.currentTarget.nextElementSibling as HTMLTextAreaElement|null)?.focus();}}}/>
     <textarea data-plain className="ib-note-text" aria-label="Description" placeholder="Add details…" maxLength={8000} value={n.fields.Description||''} onChange={e=>queue.field(n.key,'Description',e.target.value)}/>
    </div>
    :<><strong className="ib-note-title">{n.fields['Idea Title']||<em>Double-click to write</em>}</strong>{n.fields.Description&&<p className="ib-note-text">{n.fields.Description}</p>}</>}
   <footer>{status&&!/^new$/i.test(status)&&<span className="ib-status">{status}</span>}{n.error&&<span className="ib-note-error" title={n.error}><TriangleAlert/></span>}<span className="ib-note-marks">{t.locked&&<Lock aria-label="Locked"/>}{(n.fields['Content ID']||related.length>0)&&<span title={'Linked: '+[n.fields['Content ID']&&'content '+n.fields['Content ID'],...related.map(l=>l.kind+' '+l.recordId)].filter(Boolean).join(', ')}><Send aria-label="Has linked work"/></span>}{safeUrl(n.fields['Reference Link'])&&<a data-ui href={safeUrl(n.fields['Reference Link'])} target="_blank" rel="noreferrer noopener" title="Open reference" aria-label="Open reference"><Paperclip/></a>}</span></footer>
   {handles(t)}
  </article>;}
 const lines=items.filter(i=>i.from&&i.to).map(i=>{const a=boxOf(i.from!),b=boxOf(i.to!);if(!a||!b)return null;const ax=a.x+a.w/2,ay=a.y+a.h/2,bx=b.x+b.w/2,by=b.y+b.h/2,edge=(box:Box,cx:number,cy:number,tx:number,ty:number)=>{const dx=tx-cx,dy=ty-cy;if(!dx&&!dy)return {x:cx,y:cy};const s=Math.min(dx?box.w/2/Math.abs(dx):Infinity,dy?box.h/2/Math.abs(dy):Infinity);return {x:cx+dx*s,y:cy+dy*s};},p1=edge(a,ax,ay,bx,by),p2=edge(b,bx,by,ax,ay),on=selected.includes(i.id);
  return <g key={i.id} className={on?'on':''} onPointerDown={e=>{e.stopPropagation();setSelected(e.shiftKey?[...new Set([...selected,i.id])]:[i.id]);viewport.current?.focus({preventScroll:true});}}><line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="transparent" strokeWidth={14/view.k}/><line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={i.color} strokeWidth={on?3.5:2} strokeLinecap="round" markerEnd="url(#ib-arrowhead)"/></g>;});
 const connectorPicked=selected.length>0&&selected.every(id=>items.some(i=>i.id===id&&i.from&&i.to));
 const all=union(things);
 return <div className={'ib-canvas-wrap'+(mobile?' mobile':'')}>
  <div ref={viewport} tabIndex={0} className={'ib-canvas tool-'+tool.split(':')[0]+(gesture.current?.kind==='pan'?' panning':'')} aria-label={'Whiteboard: '+board.name} style={{backgroundSize:`${GRID*2*view.k}px ${GRID*2*view.k}px`,backgroundPosition:`${view.x}px ${view.y}px`,['--dot' as string]:view.k<.4?'0px':Math.max(1,1.2*view.k)+'px'}} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onDoubleClick={doubleClick} onDragOver={e=>e.preventDefault()} onDrop={drop}>
   <div className="ib-world" style={{transform:`translate(${view.x}px,${view.y}px) scale(${view.k})`}}>
    {shown.filter(t=>t.item?.kind==='frame').map(renderItem)}
    {shown.filter(t=>t.item&&t.item.kind!=='frame').map(renderItem)}
    <svg className="ib-lines" width={WORLD} height={WORLD}><defs><marker id="ib-arrowhead" markerWidth="9" markerHeight="9" refX="7.5" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0.5,0.5 L8,4 L0.5,7.5" fill="none" stroke="context-stroke" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></marker></defs>{lines}{stroke&&<polyline points={stroke.reduce((s,n,index)=>s+(index%2?','+n+' ':n),'')} fill="none" stroke={paint} strokeWidth={3/view.k} strokeLinecap="round" strokeLinejoin="round"/>}</svg>
    {shown.filter(t=>t.note).map(renderNote)}
    {ghost&&<div className="ib-ghost" style={{left:ghost.x,top:ghost.y,width:ghost.w,height:ghost.h}}/>}
    {marquee&&<div className="ib-marquee" style={{left:marquee.x,top:marquee.y,width:marquee.w,height:marquee.h}}/>}
    {guides.x!==undefined&&<i className="ib-guide" style={{left:guides.x,top:visible.y,width:1/view.k,height:visible.h}}/>}{guides.y!==undefined&&<i className="ib-guide" style={{top:guides.y,left:visible.x,height:1/view.k,width:visible.w}}/>}
    {picked.length>1&&pickedBox&&<div className="ib-selection" style={{left:pickedBox.x-6,top:pickedBox.y-6,width:pickedBox.w+12,height:pickedBox.h+12}}/>}
   </div>
   {!things.length&&!items.length&&<div className="ib-empty"><StickyNote/><strong>Start with a note</strong><p>{mobile?'Tap the note button below.':'Double-click anywhere, or press N.'} Paste a screenshot or a link to collect references.</p></div>}
   {contextBar}
   {connectorPicked&&<div className="ib-context" data-ui style={{left:size.w/2,top:12}}><button type="button" aria-label="Delete connector" title="Delete · Del" onClick={()=>{commit(items.filter(i=>!selected.includes(i.id)));setSelected([]);}}><Trash2/></button></div>}
   {(tool==='arrow'||linkFrom)&&<p className="ib-hint" data-ui role="status">{linkFrom?'Now choose the note or shape it leads to.':'Drag from one note or shape to another. Drag on empty space for a free arrow.'}</p>}
   {tool==='pen'&&<p className="ib-hint" data-ui role="status">Draw with the pointer. Press V when you are done.</p>}
  </div>
  <div className="ib-tools" data-ui role="toolbar" aria-label="Whiteboard tools" aria-orientation={mobile?'horizontal':'vertical'}>
   {tools.map(([id,Icon,label,key])=>toolButton(id,Icon,label,key))}<span/>
   {notePicker}{!mobile&&toolButton('text',Type,'Text','T')}{!mobile&&toolButton('arrow',ArrowUpRight,'Connector','C')}{!mobile&&shapePicker}{!mobile&&toolButton('pen',Pencil,'Draw','P')}
   <button type="button" aria-label="Image" title="Image · or paste a screenshot" onClick={()=>fileInput.current?.click()}><ImageIcon/></button>{linkPicker}{!mobile&&toolButton('frame',Frame,'Frame','F')}{moreTools}
   <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={e=>{const files=[...(e.target.files||[])];e.target.value='';void addImages(files);}}/>
  </div>
  <div className={'ib-save is-'+state} data-ui role="status" aria-live="polite">{state==='saved'?<><Check/>Saved</>:state==='saving'?<><LoaderCircle className="ib-spin"/>Saving…</>:state==='offline'?<><CloudOff/>Offline · kept on this device</>:<><TriangleAlert/><span title={scene.error||failed[0]?.error||queue.storageError}>Save failed · kept on this device</span><button type="button" onClick={retryAll}>Retry</button></>}</div>
  {notice&&<div className="ib-notice" data-ui role="status">{notice}{/archived/.test(notice)&&<button type="button" onClick={()=>{undo();setNotice('');}}>Undo</button>}</div>}
  <div className="ib-zoom" data-ui role="toolbar" aria-label="History and zoom">
   <button type="button" aria-label="Undo (Ctrl+Z)" title="Undo · Ctrl+Z" disabled={!past.length} onClick={undo}><Undo2/></button><button type="button" aria-label="Redo (Ctrl+Shift+Z)" title="Redo · Ctrl+Shift+Z" disabled={!future.length} onClick={redo}><Redo2/></button><span/>
   <button type="button" aria-label="Zoom out" title="Zoom out · −" onClick={()=>zoomAt(1/1.2)}><Minus/></button><button type="button" className="ib-zoom-value" aria-label={'Zoom '+Math.round(view.k*100)+'%. Reset to 100%'} title="Reset to 100%" onClick={()=>zoomAt(1/view.k)}>{Math.round(view.k*100)}%</button><button type="button" aria-label="Zoom in" title="Zoom in · +" onClick={()=>zoomAt(1.2)}><Plus/></button>
   <button type="button" aria-label="Fit all (Shift+1)" title="Fit all · Shift+1" onClick={()=>fit(things)}><Maximize/></button>{!mobile&&<button type="button" aria-label="Minimap" title="Minimap" aria-pressed={minimap} onClick={()=>setMinimap(v=>!v)}><MapIcon/></button>}
   <button type="button" aria-label={fullscreen?'Leave fullscreen':'Fullscreen'} title={fullscreen?'Leave fullscreen · Esc':'Fullscreen'} aria-pressed={fullscreen} onClick={onFullscreen}>{fullscreen?<Minimize2/>:<Maximize2/>}</button>
  </div>
  {minimap&&all&&!mobile&&(()=>{const pad=200,box={x:all.x-pad,y:all.y-pad,w:all.w+pad*2,h:all.h+pad*2},scale=Math.min(180/box.w,120/box.h);return <svg className="ib-minimap" data-ui width={box.w*scale} height={box.h*scale} viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} role="img" aria-label="Minimap. Click to move there." onPointerDown={e=>{const r=e.currentTarget.getBoundingClientRect(),wx=box.x+(e.clientX-r.left)/scale,wy=box.y+(e.clientY-r.top)/scale;setView(v=>({...v,x:size.w/2-wx*v.k,y:size.h/2-wy*v.k}));}}>{things.map(t=><rect key={t.id} x={t.x} y={t.y} width={t.w} height={t.h} rx={12} fill={t.note?board.groups.find(g=>g.name===t.note!.fields['Idea Group'])?.color||'#fff0aa':t.item!.kind==='frame'?'none':'#94a3b8'} stroke={t.item?.kind==='frame'?'#94a3b8':'none'} strokeWidth={8}/>)}<rect className="ib-minimap-view" x={-view.x/view.k} y={-view.y/view.k} width={size.w/view.k} height={size.h/view.k} strokeWidth={2/scale}/></svg>;})()}
 </div>;
}
