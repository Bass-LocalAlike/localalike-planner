'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {Archive,ArchiveRestore,ArrowLeft,Copy,Ellipsis,ExternalLink,FolderInput,LayoutGrid,LayoutTemplate,List,Palette,Pencil,Plus,RefreshCw,Search,Send,Star,StickyNote,ThumbsUp,Trash2,Users,X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuLabel,DropdownMenuSeparator,DropdownMenuTrigger} from '@/components/ui/dropdown-menu';
import {noteInk} from '@/lib/ideas/color';
import {colors,get,type Board,type BoardItem,type BoardSummary,type BoardTemplate,type Idea,type IdeaData,type IdeaLink,type Position} from '@/lib/ideas/model';
import Canvas from './canvas';
import IdeaPanel from './idea-panel';
import useNoteAutosave,{type NoteDraft} from './use-note-autosave';
import useSceneAutosave from './use-scene-autosave';
import {CategoriesDialog,ConfirmDialog,ConvertDialog,FolderDialog,ideaAction,NewBoardDialog,RenameDialog,TemplateDialog} from './board-dialogs';

export {ideaAction};
type User={name:string;email:string};
type Home={boards:BoardSummary[];templates:BoardTemplate[];reviewer:boolean;user:User;team?:{view:boolean;edit:boolean}};
type TeamExtras={votes:Record<string,number>;mine:string[];plans:Record<string,{directionId:string;pillars:string[];audiences:string[]}>;shared:Record<string,string>};
type Workspace={data:IdeaData;board?:Board;boards:Board[];positions:Position[];scene:{items:BoardItem[];version:number};links:IdeaLink[];reviewer:boolean;user:User;canEdit?:boolean;team?:TeamExtras|null;shareTo?:{id:string;name:string}[]};
const UNASSIGNED='_unassigned';

function readBoardParam(){return typeof window==='undefined'?'':new URLSearchParams(window.location.search).get('board')||'';}
function ago(iso:string){const at=Date.parse(iso);if(!Number.isFinite(at))return '';const seconds=(at-Date.now())/1000,format=new Intl.RelativeTimeFormat('en',{numeric:'auto'});for(const [unit,size] of [['year',31536000],['month',2592000],['week',604800],['day',86400],['hour',3600],['minute',60]] as const)if(Math.abs(seconds)>=size)return format.format(Math.round(seconds/size),unit);return 'just now';}
function useMobile(){const [mobile,setMobile]=useState(()=>typeof window!=='undefined'&&window.matchMedia('(max-width: 760px)').matches);useEffect(()=>{const query=window.matchMedia('(max-width: 760px)'),update=()=>setMobile(query.matches);update();query.addEventListener('change',update);return()=>query.removeEventListener('change',update);},[]);return mobile;}
function remembered<T extends string>(key:string,fallback:T,allowed:readonly T[]){const [value,setValue]=useState<T>(fallback);useEffect(()=>{try{const saved=localStorage.getItem(key) as T|null;if(saved&&allowed.includes(saved))setValue(saved);}catch{/* the default is fine */}},[key]);// eslint-disable-line react-hooks/exhaustive-deps
 return [value,(next:T)=>{setValue(next);try{localStorage.setItem(key,next);}catch{/* only this visit remembers it */}}] as const;}

export default function IdeasPage(){
 const [boardId,setBoardId]=useState(readBoardParam);
 useEffect(()=>{const back=()=>setBoardId(readBoardParam());window.addEventListener('popstate',back);return()=>window.removeEventListener('popstate',back);},[]);
 const open=useCallback((id:string)=>{setBoardId(id);window.history.pushState({},'',id?'/ideation?board='+encodeURIComponent(id):'/ideation');window.scrollTo(0,0);},[]);
 return boardId?<BoardView key={boardId} id={boardId} onHome={()=>open('')} onOpen={open}/>:<MyBoards onOpen={open}/>;
}

/** A thumbnail drawn from a few rectangles the server sends with each board. No idea text is needed to draw it. */
function Thumbnail({board}:{board:BoardSummary}){
 const rects=board.preview,style={background:board.cover?board.cover+'33':undefined};
 if(!rects.length)return <div className="ib-thumb empty" style={style} aria-hidden><StickyNote/></div>;
 const x=Math.min(...rects.map(r=>r.x)),y=Math.min(...rects.map(r=>r.y)),w=Math.max(...rects.map(r=>r.x+r.w))-x,h=Math.max(...rects.map(r=>r.y+r.h))-y,pad=Math.max(w,h)*.08+40;
 return <div className="ib-thumb" style={style} aria-hidden><svg viewBox={`${x-pad} ${y-pad} ${w+pad*2} ${h+pad*2}`} preserveAspectRatio="xMidYMid meet">{rects.map((r,i)=>r.c?<rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} rx={14} fill={r.c}/>:<rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} rx={24} fill="none" stroke="currentColor" strokeOpacity={.3} strokeWidth={Math.max(w,h)/150}/>)}</svg></div>;
}

function MyBoards({onOpen}:{onOpen:(id:string)=>void}){
 const [home,setHome]=useState<Home|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [query,setQuery]=useState(''),[filter,setFilter]=useState<'all'|'recent'|'favorites'|'archived'>('all'),[folder,setFolder]=useState('');
 const [sort,setSort]=remembered('ideas:sort','edited',['edited','name','created'] as const),[layout,setLayout]=remembered('ideas:layout','grid',['grid','list'] as const);
 const [dialog,setDialog]=useState<null|{kind:'new'|'rename'|'folder'|'delete';board?:BoardSummary}>(null);
 const [chosenSpace,setSpace]=remembered('ideas:space','mine',['mine','team'] as const),space=home?.team?.view?chosenSpace:'mine',teamEdit=!!home?.team?.edit;
 const load=useCallback(async()=>{setLoading(true);setError('');try{const response=await fetch('/api/ideas',{cache:'no-store'}),result=await response.json() as Home&{error?:string};if(!response.ok)throw Error(result.error||'Your boards could not load.');setHome(result);}catch(e){setError(e instanceof Error?e.message:'Your boards could not load.');}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),5000);return()=>clearTimeout(timer);},[notice]);
 const boards=(home?.boards||[]).filter(b=>space==='team'?!!b.team:!b.team),folders=[...new Set(boards.map(b=>b.folder).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 const shown=useMemo(()=>{const text=query.trim().toLowerCase();let list=boards.filter(b=>filter==='archived'?b.archived:!b.archived);if(filter==='favorites')list=list.filter(b=>b.favorite);if(folder)list=list.filter(b=>b.folder===folder);if(text)list=list.filter(b=>(b.name+' '+b.description+' '+b.folder).toLowerCase().includes(text));
  list=[...list].sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):sort==='created'?b.created.localeCompare(a.created):b.edited.localeCompare(a.edited));if(filter==='recent')list=[...list].sort((a,b)=>b.edited.localeCompare(a.edited)).slice(0,8);return list;},[boards,query,filter,folder,sort]);
 async function meta(board:BoardSummary,change:Record<string,unknown>,message:string){try{const result=await ideaAction<{boards:BoardSummary[]}>({action:'board.meta',id:board.id,...change});setHome(h=>h?{...h,boards:result.boards}:h);setNotice(message);}catch(e){setError(e instanceof Error?e.message:'That change was not saved.');}}
 async function duplicate(board:BoardSummary){setNotice('Copying '+board.name+'…');try{const result=await ideaAction<{boards:BoardSummary[];copied:number;skipped:number}>({action:'board.duplicate',id:board.id});setHome(h=>h?{...h,boards:result.boards}:h);setNotice('Copy made'+(result.skipped?'. '+result.skipped+' idea'+(result.skipped===1?' was':'s were')+' not copied.':'.'));}catch(e){setNotice('');setError(e instanceof Error?e.message:'The board was not copied.');}}
 const menu=(b:BoardSummary)=><DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="ib-icon-button" aria-label={'Actions for '+b.name} title="Actions" onClick={e=>e.stopPropagation()}><Ellipsis/></button></DropdownMenuTrigger><DropdownMenuContent align="end" className="ib-menu">
  <DropdownMenuItem onSelect={()=>onOpen(b.id)}><ExternalLink/>Open</DropdownMenuItem>
  <DropdownMenuItem onSelect={()=>setDialog({kind:'rename',board:b})}><Pencil/>Rename</DropdownMenuItem>
  <DropdownMenuItem onSelect={()=>void duplicate(b)}><Copy/>Duplicate</DropdownMenuItem>
  <DropdownMenuItem onSelect={()=>setDialog({kind:'folder',board:b})}><FolderInput/>Move to folder</DropdownMenuItem>
  <DropdownMenuItem onSelect={()=>void meta(b,{favorite:!b.favorite},b.favorite?'Removed from favourites.':'Added to favourites.')}><Star/>{b.favorite?'Remove from favourites':'Add to favourites'}</DropdownMenuItem>
  <DropdownMenuSeparator/><DropdownMenuLabel><Palette/>Cover colour</DropdownMenuLabel>
  <div className="ib-cover-row">{['',...colors.slice(0,6)].map(c=><button key={c||'none'} type="button" aria-label={c?'Cover '+c:'No cover colour'} aria-pressed={b.cover===c} style={{background:c||undefined}} onClick={()=>void meta(b,{cover:c},'Cover updated.')}>{!c&&<X/>}</button>)}</div>
  <DropdownMenuSeparator/>
  {b.archived?<DropdownMenuItem onSelect={()=>void meta(b,{archived:false},'Board restored.')}><ArchiveRestore/>Restore</DropdownMenuItem>:<DropdownMenuItem onSelect={()=>void meta(b,{archived:true},'Board archived. Find it under Archived.')}><Archive/>Archive</DropdownMenuItem>}
  <DropdownMenuItem className="ib-danger" onSelect={()=>setDialog({kind:'delete',board:b})}><Trash2/>Delete</DropdownMenuItem>
 </DropdownMenuContent></DropdownMenu>;
 const star=(b:BoardSummary)=><button type="button" className={'ib-icon-button ib-star'+(b.favorite?' on':'')} aria-label={b.favorite?'Remove '+b.name+' from favourites':'Add '+b.name+' to favourites'} aria-pressed={b.favorite} onClick={e=>{e.stopPropagation();void meta(b,{favorite:!b.favorite},b.favorite?'Removed from favourites.':'Added to favourites.');}}><Star/></button>;
 const filters=[['all','All boards'],['recent','Recent'],['favorites','Favourites'],['archived','Archived']] as const;
 return <section className="ib-home">
  <header className="ib-home-head">
   <h2 className="sr-only">Ideas</h2>
   {home?.team?.view&&<div className="ib-segmented ib-space" role="group" aria-label="Whose boards"><button type="button" aria-pressed={space==='mine'} onClick={()=>{setSpace('mine');setFolder('');}}>My boards</button><button type="button" aria-pressed={space==='team'} onClick={()=>{setSpace('team');setFolder('');}}><Users/>Marketing team</button></div>}
   <label className="ib-search"><Search/><input data-plain type="search" aria-label="Search boards" placeholder="Search boards" value={query} onChange={e=>setQuery(e.target.value)}/></label>
   <select className="ib-select" aria-label="Sort boards" value={sort} onChange={e=>setSort(e.target.value as typeof sort)}><option value="edited">Last edited</option><option value="name">Name</option><option value="created">Date created</option></select>
   <div className="ib-segmented" role="group" aria-label="Layout"><button type="button" aria-pressed={layout==='grid'} aria-label="Grid" title="Grid" onClick={()=>setLayout('grid')}><LayoutGrid/></button><button type="button" aria-pressed={layout==='list'} aria-label="List" title="List" onClick={()=>setLayout('list')}><List/></button></div>
   {(space==='mine'||teamEdit)&&<Button onClick={()=>setDialog({kind:'new'})}><Plus/>New board</Button>}
  </header>
  {space==='team'&&<p className="ib-note-line">Marketing team boards are shared with everyone who has Ideation access. Your own boards stay private: an idea reaches the team only when you share a copy of it.</p>}
  <nav className="ib-filters" aria-label="Board filters">
   <div className="ib-pills" role="tablist">{filters.map(([key,label])=><button key={key} type="button" role="tab" aria-selected={filter===key} onClick={()=>setFilter(key)}>{label}</button>)}</div>
   {folders.length>0&&<div className="ib-pills ib-folders" role="group" aria-label="Folders"><button type="button" aria-pressed={!folder} onClick={()=>setFolder('')}>All folders</button>{folders.map(f=><button key={f} type="button" aria-pressed={folder===f} onClick={()=>setFolder(folder===f?'':f)}>{f}</button>)}</div>}
   {home?.reviewer&&space==='mine'&&<button type="button" className="ib-text-button" onClick={()=>onOpen(UNASSIGNED)}>Ideas without a board</button>}
  </nav>
  {error&&<div role="alert" className="ib-banner"><span>{error}</span><Button variant="outline" size="sm" onClick={()=>void load()}><RefreshCw/>Try again</Button></div>}
  {notice&&<p className="ib-toast" role="status">{notice}</p>}
  {!home&&loading&&<div className={'ib-board-grid'+(layout==='list'?' as-list':'')} aria-busy="true">{Array.from({length:6},(_,i)=><div key={i} className="ib-card skeleton"/>)}</div>}
  {home&&(shown.length?<div className={'ib-board-grid'+(layout==='list'?' as-list':'')}>{shown.map(b=><article key={b.id} className="ib-card" onClick={()=>onOpen(b.id)}>
    <Thumbnail board={b}/>
    <div className="ib-card-body"><h3><a href={'/ideation?board='+encodeURIComponent(b.id)} onClick={e=>{e.preventDefault();e.stopPropagation();onOpen(b.id);}}>{b.name}</a></h3>{b.description&&<p>{b.description}</p>}<small>{b.ideas} idea{b.ideas===1?'':'s'} · Edited {ago(b.edited)}{b.folder&&<> · {b.folder}</>}</small></div>
    <div className="ib-card-actions">{star(b)}{menu(b)}</div>
   </article>)}</div>
   :<div className="ib-empty-home">{boards.length?<><Search/><strong>No boards match</strong><p>Try another word or filter.</p></>:space==='team'?<><Users/><strong>No Marketing team boards yet</strong><p>{teamEdit?'Make the first one, then share ideas to it from your own boards.':'Team boards appear here when someone makes one.'}</p>{teamEdit&&<Button onClick={()=>setDialog({kind:'new'})}><Plus/>New team board</Button>}</>:<><StickyNote/><strong>Your first board</strong><p>Boards here are private to you. Start from a blank canvas or a template.</p><Button onClick={()=>setDialog({kind:'new'})}><Plus/>New board</Button></>}</div>)}
  {dialog?.kind==='new'&&home&&<NewBoardDialog templates={home.templates} folder={folder} context={space==='team'?'marketing':''} onClose={()=>setDialog(null)} onTemplatesChange={templates=>setHome(h=>h?{...h,templates}:h)} onCreated={board=>{setDialog(null);onOpen(board.id);}}/>}
  {dialog?.kind==='rename'&&dialog.board&&<RenameDialog board={dialog.board} onClose={()=>setDialog(null)} onSaved={()=>{setDialog(null);setNotice('Board renamed.');void load();}}/>}
  {dialog?.kind==='folder'&&dialog.board&&<FolderDialog board={dialog.board} folders={folders} onClose={()=>setDialog(null)} onSaved={()=>{setDialog(null);setNotice('Board moved.');void load();}}/>}
  {dialog?.kind==='delete'&&dialog.board&&<ConfirmDialog danger title={'Delete '+dialog.board.name+'?'} body={dialog.board.team?'The board leaves Marketing team boards for everyone. Its notes stay stored and are not deleted. Only the person who made it, or the Owner account, can delete it. Archive it instead if the team may want it back.':'The board leaves My Boards for good, including its layout and images. Its notes stay stored and are not deleted. Archive it instead if you may want it back.'} action="Delete board" onClose={()=>setDialog(null)} onConfirm={async()=>{const result=await ideaAction<{boards:BoardSummary[]}>({action:'board.delete',id:dialog.board!.id,confirm:true});setHome(h=>h?{...h,boards:result.boards}:h);setDialog(null);setNotice('Board deleted.');}}/>}
 </section>;
}

function BoardView({id,onHome,onOpen}:{id:string;onHome:()=>void;onOpen:(id:string)=>void}){
 const [workspace,setWorkspace]=useState<Workspace|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 const load=useCallback(async()=>{setLoading(true);setError('');try{const response=await fetch('/api/ideas?board='+encodeURIComponent(id),{cache:'no-store'}),result=await response.json() as Workspace&{error?:string};if(!response.ok)throw Error(result.error||'This board could not load.');setWorkspace(result);}catch(e){setError(e instanceof Error?e.message:'This board could not load.');}finally{setLoading(false);}},[id]);
 useEffect(()=>{void load();},[load]);
 if(id===UNASSIGNED)return workspace?<StrayIdeas workspace={workspace} onHome={onHome} onReload={load}/>:<BoardShell onHome={onHome} title="Ideas without a board" loading={loading} error={error} onRetry={load}/>;
 if(!workspace?.board)return <BoardShell onHome={onHome} title="" loading={loading} error={error} onRetry={load}/>;
 return <OpenBoard workspace={workspace as Workspace&{board:Board}} setWorkspace={setWorkspace} onHome={onHome} onOpen={onOpen} reload={load}/>;
}
function BoardShell({onHome,title,loading,error,onRetry}:{onHome:()=>void;title:string;loading:boolean;error:string;onRetry:()=>void}){
 return <section className="ib-board"><header className="ib-board-head"><button type="button" className="ib-back" onClick={onHome}><ArrowLeft/>My Boards</button>{title&&<h2>{title}</h2>}</header><div className="ib-board-state">{loading?<p aria-busy="true">Opening board…</p>:<><strong>{/unavailable|not found/i.test(error)?'This board is not available':'The board could not open'}</strong><p>{/unavailable|not found/i.test(error)?'It may have been deleted, or it belongs to someone else. Boards are private to the person who made them.':error}</p><div className="ib-row"><Button variant="outline" onClick={onHome}>Back to My Boards</Button>{!/unavailable|not found/i.test(error)&&<Button onClick={onRetry}><RefreshCw/>Try again</Button>}</div></>}</div></section>;
}

function OpenBoard({workspace,setWorkspace,onHome,onOpen,reload}:{workspace:Workspace&{board:Board};setWorkspace:React.Dispatch<React.SetStateAction<Workspace|null>>;onHome:()=>void;onOpen:(id:string)=>void;reload:()=>Promise<void>}){
 const {board,data,user}=workspace,mobile=useMobile();
 const [view,setView]=remembered('ideas:view:'+board.id,'board',['board','list'] as const);
 const [query,setQuery]=useState(''),[fullscreen,setFullscreen]=useState(false),[focus,setFocus]=useState<{key:string;at:number}|null>(null),[notice,setNotice]=useState(''),[favorite,setFavorite]=useState<boolean|null>(null);
 const [details,setDetails]=useState<Idea|null>(null),[convert,setConvert]=useState<Idea|null>(null),[dialog,setDialog]=useState<''|'categories'|'rename'|'template'|'archive'>('');
 const onConfirmed=useCallback((record:Idea,position?:Position)=>setWorkspace(current=>current?{...current,positions:position?[...current.positions.filter(p=>p.ideaId!==position.ideaId),position]:current.positions,data:{...current.data,rows:current.data.rows.some(r=>r.id===record.id)?current.data.rows.map(r=>r.id===record.id?record:r):[...current.data.rows,record]}}:current),[setWorkspace]);
 const queue=useNoteAutosave({data,ideas:data.rows,positions:workspace.positions,boardId:board.id,userKey:user.email,onConfirmed});
 const scene=useSceneAutosave(board.id,user.email,workspace.scene);
 const notes=useMemo(()=>queue.notes.filter(n=>!n.archive),[queue.notes]);
 const text=query.trim().toLowerCase(),match=useCallback((n:NoteDraft)=>!text||Object.values(n.fields).join(' ').toLowerCase().includes(text),[text]);
 const hits=text?notes.filter(match):[];
 const used=useMemo(()=>{const count:Record<string,number>={};for(const n of queue.notes){const g=n.fields['Idea Group']||'';count[g]=(count[g]||0)+1;}return count;},[queue.notes]);
 const others=workspace.boards.filter(b=>b.id!==board.id);
 useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),6000);return()=>clearTimeout(timer);},[notice]);
 useEffect(()=>{document.documentElement.classList.toggle('ib-fullscreen-open',fullscreen);return()=>document.documentElement.classList.remove('ib-fullscreen-open');},[fullscreen]);
 useEffect(()=>{void fetch('/api/ideas',{cache:'no-store'}).then(r=>r.ok?r.json() as Promise<Home>:null).then((home:Home|null)=>{const mine=home?.boards.find(b=>b.id===board.id);if(mine)setFavorite(mine.favorite);}).catch(()=>{});},[board.id]);
 const ideaOf=(n:NoteDraft)=>n.id?data.rows.find(r=>r.id===n.id)||n.confirmed||null:null;
 async function moveTo(n:NoteDraft,target:string){const idea=ideaOf(n);if(!idea)return;try{await ideaAction({action:'idea.save',id:idea.id,expectedUpdatedAt:idea.updatedAt,changes:{'Board ID':target},requestId:crypto.randomUUID()});scene.set(scene.items.filter(i=>!(i.kind==='note'&&i.text===idea.id)&&i.from!==idea.id&&i.to!==idea.id));await reload();setNotice('Moved to '+(others.find(b=>b.id===target)?.name||'the other board')+'.');}catch(e){setNotice(e instanceof Error?e.message:'The idea was not moved.');}}
 async function saveIdea(action:string,changes:Record<string,string>,requestId:string){const saved=await ideaAction<{result:Idea}>({action,id:details?.id,expectedUpdatedAt:details?.updatedAt,changes,requestId});if(!saved.result?.id||!Array.isArray(saved.result.values))throw Error('The source did not return the saved idea. Your changes are kept here.');onConfirmed(saved.result);setDetails(saved.result);if(changes['Board ID']&&changes['Board ID']!==board.id){setDetails(null);await reload();}return saved.result;}
 const toggleFavorite=async()=>{const next=!favorite;setFavorite(next);try{await ideaAction({action:'board.meta',id:board.id,favorite:next});}catch{setFavorite(!next);}};
 const jump=()=>{if(hits.length){const index=focus?(hits.findIndex(h=>h.key===focus.key)+1)%hits.length:0;setFocus({key:hits[index].key,at:Date.now()});if(view==='list')setView('board');}};
 return <section className={'ib-board'+(fullscreen?' ib-full':'')+(mobile?' mobile':'')}>
  <header className="ib-board-head">
   <button type="button" className="ib-back" onClick={onHome} aria-label={board.team?'Back to Marketing boards':'Back to My Boards'}><ArrowLeft/><span>{board.team?'Team boards':'My Boards'}</span></button>
   <h2 title={board.name}>{board.name}</h2>{board.team&&<span className="ib-team-badge"><Users/>Marketing team</span>}
   {favorite!==null&&<button type="button" className={'ib-icon-button ib-star'+(favorite?' on':'')} aria-pressed={favorite} aria-label={favorite?'Remove from favourites':'Add to favourites'} title={favorite?'Remove from favourites':'Add to favourites'} onClick={()=>void toggleFavorite()}><Star/></button>}
   <span className="ib-spacer"/>
   <label className="ib-search ib-board-search"><Search/><input data-plain type="search" aria-label="Search this board" placeholder="Search" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();jump();}}}/>{text&&<small aria-live="polite">{hits.length}</small>}</label>
   <div className="ib-segmented" role="group" aria-label="View"><button type="button" aria-pressed={view==='board'} onClick={()=>setView('board')}><LayoutGrid/><span>Board</span></button><button type="button" aria-pressed={view==='list'} onClick={()=>setView('list')}><List/><span>List</span></button></div>
   <DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="ib-icon-button" aria-label="Board menu" title="Board menu"><Ellipsis/></button></DropdownMenuTrigger><DropdownMenuContent align="end" className="ib-menu">
    <DropdownMenuItem onSelect={()=>setDialog('rename')}><Pencil/>Rename</DropdownMenuItem>
    <DropdownMenuItem onSelect={()=>setDialog('categories')}><StickyNote/>Categories</DropdownMenuItem>
    <DropdownMenuItem onSelect={()=>setDialog('template')}><LayoutTemplate/>Save as template</DropdownMenuItem>
    <DropdownMenuItem onSelect={async()=>{try{const r=await ideaAction<{board:Board}>({action:'board.duplicate',id:board.id});onOpen(r.board.id);}catch(e){setNotice(e instanceof Error?e.message:'Not copied.');}}}><Copy/>Duplicate board</DropdownMenuItem>
    <DropdownMenuSeparator/><DropdownMenuItem onSelect={()=>setDialog('archive')}><Archive/>Archive board</DropdownMenuItem>
   </DropdownMenuContent></DropdownMenu>
  </header>
  {notice&&<p className="ib-toast" role="status">{notice}</p>}
  {view==='board'?<Canvas board={board} notes={notes} queue={queue} scene={scene} links={workspace.links} otherBoards={others} match={match} searching={!!text} focus={focus} mobile={mobile} fullscreen={fullscreen} onFullscreen={()=>setFullscreen(v=>!v)} onDetails={n=>setDetails(ideaOf(n))} onConvert={n=>setConvert(ideaOf(n))} onCategories={()=>setDialog('categories')} onMoveToBoard={(n,target)=>void moveTo(n,target)} loaded={queue.notes.length>0||data.rows.length===0}/>
   :<IdeaList board={board} data={data} notes={queue.notes} queue={queue} links={workspace.links} match={match} onDetails={n=>setDetails(ideaOf(n))} onConvert={n=>setConvert(ideaOf(n))}/>}
  {details&&<IdeaPanel key={details.id} idea={details} data={data} boards={workspace.boards} boardId={board.id} canEdit={workspace.canEdit!==false} user={user.email} onClose={()=>setDetails(null)} onSave={saveIdea} onContent={()=>{setConvert(details);setDetails(null);}} extra={board.team?<TeamSection idea={details} extras={workspace.team||null} canEdit={workspace.canEdit!==false} onChange={team=>setWorkspace(w=>w?{...w,team}:w)}/>:workspace.shareTo?.length?<ShareSection idea={details} boards={workspace.shareTo} onShared={message=>setNotice(message)}/>:null}/>}
  {convert&&<ConvertDialog idea={convert} data={data} links={workspace.links} canTask onClose={()=>setConvert(null)} onDone={message=>{setConvert(null);setNotice(message);void reload();}}/>}
  {dialog==='categories'&&<CategoriesDialog board={board} used={used} onClose={()=>setDialog('')} onSaved={pending=>{setDialog('');setNotice(pending?'Categories saved. '+pending+' archived or busy note'+(pending===1?'':'s')+' kept the old name.':'Categories saved.');void reload();}}/>}
  {dialog==='rename'&&<RenameDialog board={board} onClose={()=>setDialog('')} onSaved={()=>{setDialog('');void reload();}}/>}
  {dialog==='template'&&<TemplateDialog board={board} onClose={()=>setDialog('')} onSaved={()=>{setDialog('');setNotice('Template saved. Pick it under New board.');}}/>}
  {dialog==='archive'&&<ConfirmDialog title={'Archive '+board.name+'?'} body="It moves to Archived on My Boards. Nothing on it changes, and you can restore it any time." action="Archive board" onClose={()=>setDialog('')} onConfirm={async()=>{await ideaAction({action:'board.meta',id:board.id,archived:true});onHome();}}/>}
 </section>;
}

type Queue=ReturnType<typeof useNoteAutosave>;
function IdeaList({board,data,notes,queue,links,match,onDetails,onConvert}:{board:Board;data:IdeaData;notes:NoteDraft[];queue:Queue;links:IdeaLink[];match:(n:NoteDraft)=>boolean;onDetails:(n:NoteDraft)=>void;onConvert:(n:NoteDraft)=>void}){
 const [archived,setArchived]=useState(false),[category,setCategory]=useState('*'),[status,setStatus]=useState('*'),[sort,setSort]=useState<{key:'title'|'category'|'status'|'updated';dir:1|-1}>({key:'updated',dir:-1}),[picked,setPicked]=useState<string[]>([]);
 const statuses=data.schema.fields.find(f=>f.name==='Evaluation Status')?.options||[];
 const updated=(n:NoteDraft)=>n.confirmed?.updatedAt||'';
 const rows=useMemo(()=>notes.filter(n=>n.archive===archived&&match(n)&&(category==='*'||(n.fields['Idea Group']||'')===category)&&(status==='*'||(n.fields['Evaluation Status']||'')===status)).sort((a,b)=>{const pick=(n:NoteDraft)=>sort.key==='title'?n.fields['Idea Title']||'':sort.key==='category'?n.fields['Idea Group']||'':sort.key==='status'?n.fields['Evaluation Status']||'':updated(n);return pick(a).localeCompare(pick(b))*sort.dir;}),[notes,archived,match,category,status,sort]);
 const all=rows.length>0&&rows.every(r=>picked.includes(r.key));
 const head=(key:typeof sort.key,label:string)=><th scope="col" aria-sort={sort.key===key?(sort.dir===1?'ascending':'descending'):'none'}><button type="button" onClick={()=>setSort(s=>({key,dir:s.key===key?(s.dir===1?-1:1):1}))}>{label}</button></th>;
 const bulk=(name:string,value:string)=>{for(const key of picked){queue.field(key,name,value);queue.flush(key);}};
 const linkText=(n:NoteDraft)=>[n.fields['Content ID']&&'Content '+n.fields['Content ID'],...links.filter(l=>l.ideaId===n.id).map(l=>(l.kind==='task'?'Task ':'Project ')+l.recordId)].filter(Boolean).join(', ');
 const color=(name:string)=>board.groups.find(g=>g.name===name)?.color||'#fff0aa';
 return <div className="ib-list">
  <div className="ib-list-tools">
   <select className="ib-select" aria-label="Filter by category" value={category} onChange={e=>setCategory(e.target.value)}><option value="*">All categories</option>{board.groups.map(g=><option key={g.id} value={g.name}>{g.name}</option>)}<option value="">No category</option></select>
   {statuses.length>0&&<select className="ib-select" aria-label="Filter by status" value={status} onChange={e=>setStatus(e.target.value)}><option value="*">All statuses</option>{statuses.map(s=><option key={s}>{s}</option>)}</select>}
   <div className="ib-segmented" role="group" aria-label="Show"><button type="button" aria-pressed={!archived} onClick={()=>{setArchived(false);setPicked([]);}}>Active</button><button type="button" aria-pressed={archived} onClick={()=>{setArchived(true);setPicked([]);}}>Archived</button></div>
   <small>{rows.length} idea{rows.length===1?'':'s'}</small>
  </div>
  {picked.length>0&&<div className="ib-bulk" role="toolbar" aria-label="Selected ideas"><strong>{picked.length} selected</strong>
   {!archived&&<select className="ib-select" aria-label="Set category" value="" onChange={e=>{if(e.target.value!=='-')bulk('Idea Group',e.target.value==='_none'?'':e.target.value);}}><option value="" disabled>Set category…</option>{board.groups.map(g=><option key={g.id} value={g.name}>{g.name}</option>)}<option value="_none">No category</option></select>}
   {!archived&&statuses.length>0&&<select className="ib-select" aria-label="Set status" value="" onChange={e=>bulk('Evaluation Status',e.target.value)}><option value="" disabled>Set status…</option>{statuses.map(s=><option key={s}>{s}</option>)}</select>}
   <Button variant="outline" size="sm" onClick={()=>{for(const key of picked)queue.edit(key,{archive:!archived});setPicked([]);}}>{archived?<><ArchiveRestore/>Restore</>:<><Archive/>Archive</>}</Button>
   <button type="button" className="ib-text-button" onClick={()=>setPicked([])}>Clear</button></div>}
  <div className="ib-table-wrap"><table className="ib-table">
   <thead><tr><th scope="col" className="ib-check"><input type="checkbox" aria-label="Select all" checked={all} onChange={e=>setPicked(e.target.checked?rows.map(r=>r.key):[])}/></th>{head('title','Idea')}{head('category','Category')}{head('status','Status')}<th scope="col">Tags</th><th scope="col">Linked</th>{head('updated','Updated')}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
   <tbody>{rows.map(n=>{const tags=[n.fields['Content Type'],...(n.fields.Platform||'').split(',')].map(t=>t?.trim()).filter(Boolean);return <tr key={n.key} className={picked.includes(n.key)?'on':''}>
    <td className="ib-check"><input type="checkbox" aria-label={'Select '+(n.fields['Idea Title']||'idea')} checked={picked.includes(n.key)} onChange={e=>setPicked(p=>e.target.checked?[...p,n.key]:p.filter(k=>k!==n.key))}/></td>
    <td className="ib-idea-cell"><button type="button" className="ib-link" disabled={!n.id} onClick={()=>onDetails(n)}>{n.fields['Idea Title']||<em>Untitled</em>}</button>{n.fields.Description&&<p>{n.fields.Description}</p>}{n.error&&<small className="ib-error-text">{n.error}</small>}</td>
    <td><span className="ib-cat"><i style={{background:color(n.fields['Idea Group']||'')}}/><select className="ib-select ib-inline" aria-label={'Category for '+(n.fields['Idea Title']||'idea')} disabled={archived} value={n.fields['Idea Group']||''} onChange={e=>{queue.field(n.key,'Idea Group',e.target.value);queue.flush(n.key);}}><option value="">No category</option>{board.groups.map(g=><option key={g.id} value={g.name}>{g.name}</option>)}</select></span></td>
    <td>{statuses.length?<select className="ib-select ib-inline" aria-label={'Status for '+(n.fields['Idea Title']||'idea')} disabled={archived} value={n.fields['Evaluation Status']||''} onChange={e=>{queue.field(n.key,'Evaluation Status',e.target.value);queue.flush(n.key);}}><option value="">—</option>{n.fields['Evaluation Status']&&!statuses.includes(n.fields['Evaluation Status'])&&<option>{n.fields['Evaluation Status']}</option>}{statuses.map(s=><option key={s}>{s}</option>)}</select>:n.fields['Evaluation Status']}</td>
    <td><span className="ib-tags">{tags.map(t=><span key={t}>{t}</span>)}</span></td>
    <td className="ib-muted">{linkText(n)||'—'}</td>
    <td className="ib-muted">{updated(n)?ago(updated(n)):n.id?'':'Not saved yet'}</td>
    <td className="ib-actions-cell"><span className="ib-row-actions"><button type="button" aria-label="Open details" title="Details" disabled={!n.id} onClick={()=>onDetails(n)}><ExternalLink/></button><button type="button" aria-label="Convert to…" title="Convert to…" disabled={!n.id||archived} onClick={()=>onConvert(n)}><Send/></button><button type="button" aria-label={archived?'Restore':'Archive'} title={archived?'Restore':'Archive'} onClick={()=>queue.edit(n.key,{archive:!archived})}>{archived?<ArchiveRestore/>:<Archive/>}</button></span></td>
   </tr>;})}</tbody>
  </table>{!rows.length&&<p className="ib-list-empty">{archived?'No archived ideas.':'No ideas match. Switch to Board and double-click to add one.'}</p>}</div>
 </div>;
}

/** Only the Owner account sees this: ideas from before boards became private that sit on no board, to be placed on one. */
function StrayIdeas({workspace,onHome,onReload}:{workspace:Workspace;onHome:()=>void;onReload:()=>Promise<void>}){
 const {data,boards}=workspace,[target,setTarget]=useState(boards[0]?.id||''),[busy,setBusy]=useState(''),[error,setError]=useState('');
 const rows=data.rows.filter(r=>!get(data,r,'Archived At'));
 const adopt=async(idea:Idea)=>{setBusy(idea.id);setError('');try{await ideaAction({action:'idea.adopt',id:idea.id,boardId:target,requestId:crypto.randomUUID()});await onReload();}catch(e){setError(e instanceof Error?e.message:'Not moved.');}finally{setBusy('');}};
 return <section className="ib-board"><header className="ib-board-head"><button type="button" className="ib-back" onClick={onHome}><ArrowLeft/>My Boards</button><h2>Ideas without a board</h2><span className="ib-spacer"/>{boards.length>0&&<select className="ib-select" aria-label="Board to place ideas on" value={target} onChange={e=>setTarget(e.target.value)}>{boards.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select>}</header>
  <p className="ib-note-line">These ideas were saved before boards became private and sit on no board, so nobody else can see them now. Place each on one of your boards, or leave them here.</p>
  {error&&<p role="alert" className="ib-error">{error}</p>}
  <div className="ib-table-wrap"><table className="ib-table"><thead><tr><th scope="col">Idea</th><th scope="col">Suggested by</th><th scope="col">Created</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td className="ib-idea-cell"><strong>{get(data,r,'Idea Title')||r.id}</strong>{get(data,r,'Description')&&<p>{get(data,r,'Description')}</p>}</td><td className="ib-muted">{get(data,r,'Suggested By')}</td><td className="ib-muted">{get(data,r,'Created Date')}</td><td><Button size="sm" variant="outline" disabled={!target||!!busy} onClick={()=>void adopt(r)}>{busy===r.id?'Moving…':'Place on board'}</Button></td></tr>)}</tbody></table>{!rows.length&&<p className="ib-list-empty">Every idea is on a board.</p>}</div>
 </section>;
}

/** Share to Marketing: a copy of one private idea goes to a team board. The private idea stays where it is. */
function ShareSection({idea,boards,onShared}:{idea:Idea;boards:{id:string;name:string}[];onShared:(message:string)=>void}){
 const [target,setTarget]=useState(boards[0]?.id||''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(''),[requestId]=useState(()=>crypto.randomUUID());
 async function share(){setBusy(true);setError('');try{const r=await ideaAction<{shared:{boardName:string}}>({action:'idea.share',id:idea.id,boardId:target,requestId:requestId+target.slice(-6)});setDone('A copy is on '+r.shared.boardName+'.');onShared('Shared a copy to '+r.shared.boardName+'. Your idea stays private.');}catch(e){setError(e instanceof Error?e.message:'The idea was not shared.');}finally{setBusy(false);}}
 return <div className="idea-content-link ib-share"><strong>Share to Marketing</strong><p>A copy goes to the Marketing team board you choose, with your name as the suggester. This idea stays on your private board, and later edits here are not copied.</p>
  <div className="ib-row"><select className="ib-select" aria-label="Marketing board" value={target} onChange={e=>{setTarget(e.target.value);setDone('');}}>{boards.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select><Button type="button" variant="outline" disabled={busy||!target||!!done} onClick={()=>void share()}><Users/>{busy?'Sharing…':'Share a copy'}</Button></div>
  {done&&<small role="status">{done}</small>}{error&&<small role="alert" className="ib-error-text">{error}</small>}</div>;
}

type Strategy={id:string;kind:string;status:string;data:{name?:string}};
/** Votes and the strategy an idea on a team board is planned for. Votes show as a count; voters are not listed. */
function TeamSection({idea,extras,canEdit,onChange}:{idea:Idea;extras:TeamExtras|null;canEdit:boolean;onChange:(team:TeamExtras)=>void}){
 const plan=extras?.plans[idea.id],[records,setRecords]=useState<Strategy[]|null>(null),[direction,setDirection]=useState(plan?.directionId||''),[pillars,setPillars]=useState<string[]>(plan?.pillars||[]),[audiences,setAudiences]=useState<string[]>(plan?.audiences||[]);
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[saved,setSaved]=useState(false);
 useEffect(()=>{void fetch('/api/marketing-direction',{cache:'no-store'}).then(r=>r.ok?r.json() as Promise<{records:Strategy[]}>:null).then(d=>setRecords(d?d.records.filter(r=>r.status!=='archived'):[])).catch(()=>setRecords([]));},[]);
 const voted=!!extras?.mine.includes(idea.id),votes=extras?.votes[idea.id]||0,shared=extras?.shared[idea.id];
 const of=(kind:string)=>(records||[]).filter(r=>r.kind===kind),name=(r:Strategy)=>r.data.name||r.id;
 const changed=direction!==(plan?.directionId||'')||JSON.stringify(pillars)!==JSON.stringify(plan?.pillars||[])||JSON.stringify(audiences)!==JSON.stringify(plan?.audiences||[]);
 async function send(body:Record<string,unknown>,kind:string){setBusy(kind);setError('');try{const r=await ideaAction<{team:TeamExtras}>({id:idea.id,...body});onChange(r.team);if(kind==='plan')setSaved(true);}catch(e){setError(e instanceof Error?e.message:'Not saved.');}finally{setBusy('');}}
 const toggle=(list:string[],set:(v:string[])=>void,id:string)=>{setSaved(false);set(list.includes(id)?list.filter(v=>v!==id):[...list,id].slice(0,5));};
 return <div className="idea-content-link ib-team-plan"><strong>Marketing team</strong>
  {shared&&<p>Shared from a teammate&apos;s private board {ago(shared)}.</p>}
  <div className="ib-row"><Button type="button" variant={voted?'default':'outline'} disabled={!canEdit||busy==='vote'} aria-pressed={voted} onClick={()=>void send({action:'idea.vote',on:!voted},'vote')}><ThumbsUp/>{voted?'Voted':'Vote'}</Button><span className="ib-muted">{votes} vote{votes===1?'':'s'}</span></div>
  {records===null?<p className="ib-muted">Loading strategy…</p>:records.length===0?<p className="ib-muted">Strategy fields appear once Marketing Direction has directions, audiences or pillars you can view.</p>:<>
   <label>Direction<select className="ib-select" disabled={!canEdit} value={direction} onChange={e=>{setDirection(e.target.value);setSaved(false);}}><option value="">None</option>{of('direction').map(r=><option key={r.id} value={r.id}>{name(r)}</option>)}</select></label>
   {of('pillar').length>0&&<fieldset><legend>Content pillars</legend><div className="ib-chips">{of('pillar').map(r=><label key={r.id}><input type="checkbox" disabled={!canEdit} checked={pillars.includes(r.id)} onChange={()=>toggle(pillars,setPillars,r.id)}/>{name(r)}</label>)}</div></fieldset>}
   {of('audience').length>0&&<fieldset><legend>Audiences</legend><div className="ib-chips">{of('audience').map(r=><label key={r.id}><input type="checkbox" disabled={!canEdit} checked={audiences.includes(r.id)} onChange={()=>toggle(audiences,setAudiences,r.id)}/>{name(r)}</label>)}</div></fieldset>}
   {canEdit&&<div className="ib-row"><Button type="button" variant="outline" disabled={!changed||busy==='plan'} onClick={()=>void send({action:'idea.plan',directionId:direction,pillars,audiences},'plan')}>{busy==='plan'?'Saving…':'Save strategy'}</Button>{saved&&!changed&&<small role="status">Saved. Content made from this idea will carry the direction and pillars.</small>}</div>}
  </>}
  {error&&<small role="alert" className="ib-error-text">{error}</small>}
 </div>;
}
