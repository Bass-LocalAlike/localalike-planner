'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {Archive,ArchiveRestore,BarChart3,Columns3,Copy,FolderCog,LayoutGrid,Link2,List,MoreHorizontal,Pencil,Plus,QrCode,Search,Star,Tags} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {DropdownMenu,DropdownMenuCheckboxItem,DropdownMenuContent,DropdownMenuItem,DropdownMenuLabel,DropdownMenuSeparator,DropdownMenuTrigger} from '@/components/ui/dropdown-menu';
import {filterLinks,noLinkFilters,utmSummary,type Category,type LinkFilters,type ManagedLink} from '@/lib/links/model';
import AnalyticsDialog from './analytics-dialog';
import CategoriesDialog from './categories-dialog';
import LinkDialog,{type LibraryData} from './link-dialog';
import ShareLinkDialog from './share-dialog';
import {useWords} from './words';
import './links.css';

const COLUMNS=[['category','Category'],['tracking','Tracking'],['created','Created'],['clicks','Clicks'],['activity','Last activity'],['status','Status']] as const;
type Column=(typeof COLUMNS)[number][0];
type Prefs={filters:LinkFilters;layout:'list'|'grid';hidden:Column[]};
const PREFS='links:view:v1',DEFAULT:Prefs={filters:noLinkFilters,layout:'list',hidden:['tracking']};
function readPrefs():Prefs{try{const raw=JSON.parse(localStorage.getItem(PREFS)||'null');if(raw&&typeof raw==='object')return {filters:{...noLinkFilters,...raw.filters,q:''},layout:raw.layout==='grid'?'grid':'list',hidden:Array.isArray(raw.hidden)?raw.hidden.filter((value:string)=>COLUMNS.some(([key])=>key===value)):DEFAULT.hidden};}catch{/* use the default view */}return DEFAULT;}
type Unresolved={id:number;slug:string;createdBy:string;createdAt:string};

export default function LinksWorkspace(){
 const {t,locale}=useWords();
 const [data,setData]=useState<LibraryData|null>(null),[error,setError]=useState(''),[prefs,setPrefs]=useState<Prefs>(DEFAULT),[ready,setReady]=useState(false),[selected,setSelected]=useState<Set<number>>(new Set()),[busy,setBusy]=useState(false);
 const [editing,setEditing]=useState<{link:ManagedLink|null}|null>(null),[sharing,setSharing]=useState<ManagedLink|null>(null),[stats,setStats]=useState<ManagedLink|null>(null),[managing,setManaging]=useState(false),[reconcile,setReconcile]=useState<Unresolved[]|null>(null),[assign,setAssign]=useState<Record<number,string>>({});
 useEffect(()=>{setPrefs(readPrefs());setReady(true);},[]);
 useEffect(()=>{if(ready)try{localStorage.setItem(PREFS,JSON.stringify(prefs));}catch{/* the view still works for this visit */}},[prefs,ready]);
 const load=useCallback(async(signal?:AbortSignal)=>{try{const response=await fetch('/api/links',{cache:'no-store',signal}),next=await response.json() as LibraryData&{error?:string};if(!response.ok)throw new Error(next.error||'Could not load your links');setData(next);setError('');}catch(reason){if(!signal?.aborted)setError(reason instanceof Error?reason.message:'Could not load your links');}},[]);
 useEffect(()=>{const controller=new AbortController();void load(controller.signal);return ()=>controller.abort();},[load]);
 const links=useMemo(()=>data?.links??[],[data]),categories=useMemo(()=>data?.categories??[],[data]),byId=useMemo(()=>new Map(categories.map(item=>[item.id,item])),[categories]);
 const filters=prefs.filters,setFilters=(change:Partial<LinkFilters>)=>{setPrefs(current=>({...current,filters:{...current.filters,...change}}));setSelected(new Set());};
 const rows=useMemo(()=>filterLinks(links,filters),[links,filters]);
 const shown=(column:Column)=>!prefs.hidden.includes(column);
 const counts=useMemo(()=>({all:links.filter(link=>!link.archived).length,favorites:links.filter(link=>!link.archived&&link.favorite).length,archived:links.filter(link=>link.archived).length}),[links]);
 // A dialog always shows the saved version of its link, also after an edit made from another dialog.
 const fresh=(link:ManagedLink|null)=>link?links.find(item=>item.id===link.id)||link:null;
 const date=(value:string|null)=>value?new Date(value).toLocaleDateString(locale,{day:'numeric',month:'short',year:'2-digit'}):'—';
 async function send(body:Record<string,unknown>,done?:string){
  if(busy)return false;setBusy(true);
  try{const response=await fetch('/api/links',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),next=await response.json() as LibraryData&{error?:string};if(!response.ok)throw new Error(next.error||'Could not save');setData(current=>({...current,...next}));if(done)toast.success(done);return true;}
  catch(reason){toast.error(reason instanceof Error?reason.message:'Could not save');void load();return false;}finally{setBusy(false);}
 }
 const patch=(link:ManagedLink,change:Record<string,unknown>,done?:string)=>send({id:link.id,revision:link.revision,...change},done);
 async function copy(link:ManagedLink){try{await navigator.clipboard.writeText(link.shortUrl);toast.success(t('Copied')+' · '+link.shortUrl.replace('https://',''));}catch{setSharing(link);}}
 const bulk=(change:Record<string,unknown>,done:string)=>send({action:'bulk',ids:[...selected],...change},done).then(ok=>{if(ok)setSelected(new Set());});
 const allChosen=rows.length>0&&rows.every(link=>selected.has(link.id));
 function toggle(id:number){setSelected(current=>{const next=new Set(current);if(next.has(id))next.delete(id);else next.add(id);return next;});}
 async function openReconcile(){try{const response=await fetch('/api/links?mode=unresolved',{cache:'no-store'}),next=await response.json() as {links?:Unresolved[];error?:string};if(!response.ok)throw new Error(next.error);setReconcile(next.links||[]);}catch(reason){toast.error(reason instanceof Error&&reason.message?reason.message:'Could not load the list');}}
 const chip=(link:ManagedLink)=>{const category=byId.get(link.categoryId);return category?<span className="links-chip" style={{'--chip':category.color} as React.CSSProperties}>{category.name}</span>:<span className="links-chip is-none">{t('Uncategorized')}</span>;};
 const menu=(link:ManagedLink)=><DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="links-tool" aria-label={'More actions for '+link.name}><MoreHorizontal size={16}/></button></DropdownMenuTrigger><DropdownMenuContent align="end" className="links-menu">
  <DropdownMenuItem onSelect={()=>setEditing({link})}><Pencil/>{t('Edit link')}</DropdownMenuItem><DropdownMenuItem onSelect={()=>setStats(link)}><BarChart3/>{t('View analytics')}</DropdownMenuItem>
  <DropdownMenuItem onSelect={()=>void patch(link,{favorite:!link.favorite})}><Star/>{t(link.favorite?'Remove from favorites':'Add to favorites')}</DropdownMenuItem>
  <DropdownMenuSeparator/><DropdownMenuLabel>{t('Move to category')}</DropdownMenuLabel><DropdownMenuCheckboxItem checked={!link.categoryId} onSelect={()=>void patch(link,{categoryId:''})}>{t('Uncategorized')}</DropdownMenuCheckboxItem>{categories.map(item=><DropdownMenuCheckboxItem key={item.id} checked={link.categoryId===item.id} onSelect={()=>void patch(link,{categoryId:item.id})}>{item.name}</DropdownMenuCheckboxItem>)}
  <DropdownMenuSeparator/><DropdownMenuItem onSelect={()=>void patch(link,{archived:!link.archived},link.archived?'Restored':'Archived. The short link still works.')}>{link.archived?<ArchiveRestore/>:<Archive/>}{t(link.archived?'Restore':'Archive')}</DropdownMenuItem>
 </DropdownMenuContent></DropdownMenu>;
 const actions=(link:ManagedLink)=><div className="links-actions"><button type="button" className="links-tool" title={t('Copy link')} aria-label={'Copy the short link of '+link.name} onClick={()=>void copy(link)}><Copy size={15}/></button><button type="button" className="links-tool" title={t('QR code')} aria-label={'QR code for '+link.name} onClick={()=>setSharing(link)}><QrCode size={15}/></button>{menu(link)}</div>;
 const star=(link:ManagedLink)=><button type="button" className={'links-star'+(link.favorite?' on':'')} aria-pressed={link.favorite} aria-label={t(link.favorite?'Remove from favorites':'Add to favorites')+': '+link.name} disabled={busy} onClick={()=>void patch(link,{favorite:!link.favorite})}><Star size={15}/></button>;
 const status=(link:ManagedLink)=><span className={'links-status'+(link.active?' on':'')}>{link.archived?t('Archived'):link.active?t('Active'):t('Off')}</span>;
 const identity=(link:ManagedLink)=><button type="button" className="links-name" onClick={()=>setEditing({link})}><strong>{link.name}</strong><small><span>{link.shortUrl.replace('https://','')}</span><span>→ {link.host||'—'}</span></small></button>;

 return <section className="links-ws" aria-labelledby="links-title">
  <header className="links-head"><h2 id="links-title" className="sr-only">{t('Links & QR')}</h2><p>{t('Your links are private to you.')}</p><Button onClick={()=>setEditing({link:null})}><Plus/>{t('Create link')}</Button></header>
  {!!data?.unresolved&&<p className="links-notice">{data.unresolved} older link{data.unresolved===1?' has':'s have'} no recorded creator. The short link{data.unresolved===1?'':'s'} still work. <button type="button" className="links-text-button" onClick={()=>void openReconcile()}>Review</button></p>}
  <div className="links-bar">
   <div className="links-seg" role="tablist" aria-label="Which links">{([['all','All links'],['favorites','Favorites'],['archived','Archived']] as const).map(([value,label])=><button type="button" role="tab" key={value} aria-selected={filters.view===value} className={filters.view===value?'active':''} onClick={()=>setFilters({view:value})}>{t(label)}<small>{counts[value]}</small></button>)}</div>
   <div className="links-tools">
    <label className="links-search"><Search size={15}/><input type="search" data-plain aria-label="Search links" placeholder={t('Search links…')} value={filters.q} onChange={event=>setFilters({q:event.target.value})}/></label>
    <select aria-label="Category" value={filters.category} onChange={event=>setFilters({category:event.target.value})}><option value="">{t('All categories')}</option><option value="none">{t('Uncategorized')}</option>{categories.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
    <select aria-label="Created" value={filters.date} onChange={event=>setFilters({date:event.target.value as LinkFilters['date']})}><option value="">{t('Any date')}</option><option value="7">{t('Last 7 days')}</option><option value="30">{t('Last 30 days')}</option><option value="90">{t('Last 90 days')}</option></select>
    <select aria-label="Sort" value={filters.sort} onChange={event=>setFilters({sort:event.target.value as LinkFilters['sort']})}><option value="created">{t('Newest first')}</option><option value="activity">{t('Last activity')}</option><option value="name">{t('Name')}</option><option value="clicks">{t('Most clicks')}</option></select>
    <button type="button" className="links-tool" title={t('Manage categories')} aria-label={t('Manage categories')} onClick={()=>setManaging(true)}><FolderCog size={16}/></button>
    <DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="links-tool" title={t('Columns')} aria-label={t('Columns')}><Columns3 size={16}/></button></DropdownMenuTrigger><DropdownMenuContent align="end" className="links-menu"><DropdownMenuLabel>{t('Columns')}</DropdownMenuLabel>{COLUMNS.map(([key,label])=><DropdownMenuCheckboxItem key={key} checked={shown(key)} onSelect={event=>event.preventDefault()} onCheckedChange={on=>setPrefs(current=>({...current,hidden:on?current.hidden.filter(value=>value!==key):[...current.hidden,key]}))}>{t(label)}</DropdownMenuCheckboxItem>)}</DropdownMenuContent></DropdownMenu>
    <div className="links-seg is-icons" role="group" aria-label="Layout">{([['list',List,'List'],['grid',LayoutGrid,'Grid']] as const).map(([value,Icon,label])=><button type="button" key={value} aria-pressed={prefs.layout===value} aria-label={t(label)} title={t(label)} onClick={()=>setPrefs(current=>({...current,layout:value}))}><Icon size={15}/></button>)}</div>
   </div>
   {selected.size>0&&<div className="links-bulk" role="region" aria-label="Selected links"><strong>{selected.size} {t('selected')}</strong>
    <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="outline" disabled={busy}><Tags/>{t('Move to category')}</Button></DropdownMenuTrigger><DropdownMenuContent className="links-menu"><DropdownMenuItem onSelect={()=>void bulk({categoryId:''},'Moved')}>{t('Uncategorized')}</DropdownMenuItem>{categories.map(item=><DropdownMenuItem key={item.id} onSelect={()=>void bulk({categoryId:item.id},'Moved to '+item.name)}>{item.name}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
    <Button size="sm" variant="outline" disabled={busy} onClick={()=>void bulk({archived:filters.view!=='archived'},filters.view==='archived'?'Restored':'Archived. The short links still work.')}>{filters.view==='archived'?<ArchiveRestore/>:<Archive/>}{t(filters.view==='archived'?'Restore':'Archive')}</Button>
    <Button size="sm" variant="ghost" onClick={()=>setSelected(new Set())}>{t('Clear')}</Button></div>}
  </div>
  {error&&!data?<div className="links-empty" role="alert"><p>{error}</p><Button variant="outline" onClick={()=>void load()}>Try again</Button></div>
  :!data?<div className="links-empty" role="status">{t('Loading links…')}</div>
  :!rows.length?<div className="links-empty"><Link2 size={26}/><strong>{t(links.length?'No matching links':'No links yet')}</strong><p>{links.length?'Try another search, category or tab.':'Create a short link with an optional QR code and UTM tracking.'}</p>{!links.length&&<Button onClick={()=>setEditing({link:null})}><Plus/>{t('Create link')}</Button>}</div>
  :prefs.layout==='grid'?<ul className="links-grid">{rows.map(link=><li key={link.id} className={selected.has(link.id)?'is-chosen':''}>
    <div className="links-card-top"><input type="checkbox" aria-label={'Select '+link.name} checked={selected.has(link.id)} onChange={()=>toggle(link.id)}/>{star(link)}{shown('status')&&status(link)}</div>
    {identity(link)}
    <div className="links-card-meta">{shown('category')&&chip(link)}{shown('tracking')&&utmSummary(link)&&<span className="links-muted">{utmSummary(link)}</span>}</div>
    <dl className="links-card-facts">{shown('clicks')&&<div><dt>{t('Clicks')}</dt><dd>{link.totalClicks.toLocaleString()}</dd></div>}{shown('activity')&&<div><dt>{t('Last activity')}</dt><dd>{date(link.lastClicked)}</dd></div>}{shown('created')&&<div><dt>{t('Created')}</dt><dd>{date(link.createdAt)}</dd></div>}</dl>
    {actions(link)}</li>)}</ul>
  :<div className="links-table-wrap"><table className="links-table"><thead><tr><th className="links-pick"><input type="checkbox" aria-label="Select all shown" checked={allChosen} onChange={()=>setSelected(allChosen?new Set():new Set(rows.map(link=>link.id)))}/></th><th>{t('Name')}</th>{shown('category')&&<th>{t('Category')}</th>}{shown('tracking')&&<th>{t('Tracking')}</th>}{shown('created')&&<th>{t('Created')}</th>}{shown('clicks')&&<th className="is-number">{t('Clicks')}</th>}{shown('activity')&&<th>{t('Last activity')}</th>}{shown('status')&&<th>{t('Status')}</th>}<th><span className="sr-only">Actions</span></th></tr></thead>
   <tbody>{rows.map(link=><tr key={link.id} className={selected.has(link.id)?'is-chosen':''}>
    <td className="links-pick"><input type="checkbox" aria-label={'Select '+link.name} checked={selected.has(link.id)} onChange={()=>toggle(link.id)}/></td>
    <th scope="row"><div className="links-identity">{star(link)}{identity(link)}</div></th>
    {shown('category')&&<td data-label={t('Category')}>{chip(link)}</td>}{shown('tracking')&&<td data-label={t('Tracking')} className="links-muted">{utmSummary(link)||'—'}</td>}{shown('created')&&<td data-label={t('Created')}>{date(link.createdAt)}</td>}{shown('clicks')&&<td data-label={t('Clicks')} className="is-number">{link.totalClicks.toLocaleString()}</td>}{shown('activity')&&<td data-label={t('Last activity')}>{date(link.lastClicked)}</td>}{shown('status')&&<td data-label={t('Status')}>{status(link)}</td>}
    <td className="links-row-actions">{actions(link)}</td></tr>)}</tbody></table></div>}
  {editing&&<LinkDialog key={editing.link?.id??'new'} link={fresh(editing.link)} categories={categories} onClose={()=>setEditing(null)} onSaved={next=>setData(current=>({...current,...next}))} onShare={link=>{setEditing(null);setSharing(link);}} onAnalytics={link=>{setEditing(null);setStats(link);}}/>}
  {sharing&&<ShareLinkDialog key={sharing.id} link={fresh(sharing)!} category={byId.get(fresh(sharing)!.categoryId)} onClose={()=>setSharing(null)} onEdit={()=>{const link=fresh(sharing);setSharing(null);setEditing({link});}} onAnalytics={()=>{const link=fresh(sharing);setSharing(null);setStats(link);}}/>}
  {stats&&<AnalyticsDialog key={stats.id} link={fresh(stats)!} onClose={()=>setStats(null)} onEdit={()=>{const link=fresh(stats);setStats(null);setEditing({link});}} onShare={()=>{const link=fresh(stats);setStats(null);setSharing(link);}}/>}
  {managing&&<CategoriesDialog categories={categories} links={links} onClose={()=>setManaging(false)} onSaved={next=>setData(current=>({...current,...next}))}/>}
  {reconcile&&<Dialog open onOpenChange={open=>{if(!open)setReconcile(null);}}><DialogContent className="links-dialog links-categories" aria-describedby="links-reconcile-about"><header className="links-dialog-head"><div><DialogTitle>Links with no recorded creator</DialogTitle><DialogDescription id="links-reconcile-about">Only the Owner account sees this. Record an owner only when you know who made the link; nothing is assigned automatically.</DialogDescription></div></header>
   <div className="links-dialog-body"><ul className="links-category-list">{reconcile.map(item=><li key={item.id}><span className="links-category-name"><b>{item.slug}</b><small>{item.createdBy||'no creator stored'} · {date(item.createdAt)}</small></span><form onSubmit={event=>{event.preventDefault();void send({action:'assign',id:item.id,email:assign[item.id]||''},'Owner recorded').then(ok=>{if(ok)setReconcile(current=>current?.filter(row=>row.id!==item.id)||null);});}}><Input type="email" aria-label={'Owner email for '+item.slug} placeholder="name@localalike.com" value={assign[item.id]||''} onChange={event=>setAssign(current=>({...current,[item.id]:event.target.value}))}/><Button size="sm" type="submit" disabled={busy||!assign[item.id]}>Record owner</Button></form></li>)}{!reconcile.length&&<li className="links-muted">Every link has an owner.</li>}</ul></div>
   <footer className="links-dialog-foot"><span/><Button onClick={()=>setReconcile(null)}>{t('Close')}</Button></footer></DialogContent></Dialog>}
 </section>;
}
