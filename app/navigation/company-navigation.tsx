'use client';
import Link from "next/link";
import {Fragment,useLayoutEffect,useEffect,useRef,useState,type ReactNode} from 'react';
import {Bot,FolderOpen,ListTodo,LogOut,Mail,Menu,MessagesSquare,PanelLeftClose,PanelLeftOpen,Plus,Search,ShieldCheck,Star,UserRound,X} from 'lucide-react';
import {CategoryIcon} from '../projects/category-icon';
import type {KeyCategoryMenu} from '@/lib/projects/key-categories';
import {ChevronRight} from '@/components/ui/chevron';
import {signOut} from 'next-auth/react';
import './compact-chrome.css';
import {AppearanceControl} from '../appearance';
import {salesSidebar,SALES_SHORTCUT,MENU_ITEMS,SIDEBAR_TIERS,sidebarSectionFor,sidebarSections} from './company-menu';

type Props={managePartners?:boolean;keyCategories?:KeyCategoryMenu;kinds?:Record<string,number>;activeCategory?:string;activeDepartment?:string;onCategory?:(id:string)=>void;onProjects?:(department:string)=>void;accountAvatar?:ReactNode;editorProjects?:string[];activePage:string;pageTitle:string;userKey:string;userName:string;userEmail:string;mobileOpen:boolean;collapsed:boolean;onMobileChange:(open:boolean)=>void;onCollapse:()=>void;onNavigate:(page:string)=>void;canView:(page:string)=>boolean;isUpdating:(page:string)=>boolean;utilities:ReactNode};
/** Project departments, by the sidebar section their key categories sit in. */
const CATEGORY_SECTIONS:Record<string,string[]>={marketing:['Marketing'],projects:['Project'],sales:['Sales'],operations:['Operations'],finance:['Finance'],central:['Central'],products:['Local Aroi','Local Alot'],executive:['Executive']};
const PROJECT_PAGES=['Projects & Campaigns','Project Management'];
/** Exhibitions and join tours are Marketing project categories kept as their own pages, so their records, links and access stay as they are. */
const KIND_OF_PAGE:Record<string,string>={'Exhibitions & Booths':'Exhibitions'};
type Item={page:string;label:string;icon:(typeof MENU_ITEMS)[number]['icon'];groupId:string;groupLabel:string};

/** One sidebar for the whole back office: sections of pages, and page search. The assistant floats on its own. */
export default function CompanyNavigation({managePartners,keyCategories={},kinds={},activeCategory='',activeDepartment='',onCategory,onProjects,accountAvatar,editorProjects=[],activePage,pageTitle,userKey,userName,userEmail,mobileOpen,collapsed,onMobileChange,onCollapse,onNavigate,canView,isUpdating,utilities}:Props){
 const activeSection=sidebarSectionFor(activePage);
 const [openSections,setOpenSections]=useState<Record<string,boolean>>({});
 const [search,setSearch]=useState(''),[searchOpen,setSearchOpen]=useState(false);
 const [favourites,setFavourites]=useState<string[]>([]),[recent,setRecent]=useState<string[]>([]);
 const [ready,setReady]=useState(false),[loadedKey,setLoadedKey]=useState('');
 const inputRef=useRef<HTMLInputElement>(null),drawerRef=useRef<HTMLElement>(null),mobileTrigger=useRef<HTMLButtonElement>(null),searchTriggerRef=useRef<HTMLButtonElement>(null),accountRef=useRef<HTMLDetailsElement>(null);
 const visibleItems:Item[]=MENU_ITEMS.filter(item=>canView(item.page));
 const sections=sidebarSections(visibleItems as unknown as readonly (typeof MENU_ITEMS)[number][]);
 const iconOnly=collapsed&&!mobileOpen;
 // A section is open when the person opened it, or by default when it holds the current page.
 const sales=salesSidebar<Item>(sections.find(s=>s.id==='sales')?.blocks??[],activePage,recent);
 const searchable=sales.shortcut?[...visibleItems,sales.shortcut]:visibleItems;
 const isOpen=(id:string)=>openSections[id]??(id===activeSection.id||id==='my-work'||id==='favourites');

 // Only one floating panel at a time: page search, account menu, notifications.
 const announce=(name:string)=>window.dispatchEvent(new CustomEvent('la-overlay',{detail:name}));
 useEffect(()=>{if(searchOpen){announce('search');inputRef.current?.focus();}},[searchOpen]);
 useEffect(()=>{const other=(event:Event)=>{const name=(event as CustomEvent<string>).detail;if(name!=='search')setSearchOpen(false);if(name!=='account'&&accountRef.current?.open)accountRef.current.open=false;};window.addEventListener('la-overlay',other);return()=>window.removeEventListener('la-overlay',other);},[]);

 // Favourites, recent pages and opened sections are remembered per person in this browser.
 const storageKey='back-office-navigation-v1:'+userKey;
 useLayoutEffect(()=>{setReady(false);try{const saved=JSON.parse(localStorage.getItem(storageKey)||'{}');const strings=(value:unknown,limit:number)=>Array.isArray(value)?value.filter((v:unknown)=>typeof v==='string').slice(0,limit) as string[]:[];setFavourites(strings(saved.favourites,12));setRecent(strings(saved.recent,6));setOpenSections(saved.sections&&typeof saved.sections==='object'&&!Array.isArray(saved.sections)?Object.fromEntries(Object.entries(saved.sections).filter(([,value])=>typeof value==='boolean')) as Record<string,boolean>:{});}catch{setFavourites([]);setRecent([]);setOpenSections({});}setLoadedKey(storageKey);setReady(true);},[storageKey]);
 useEffect(()=>{if(!ready||loadedKey!==storageKey)return;setRecent(rows=>[activePage,...rows.filter(page=>page!==activePage)].slice(0,6));},[activePage,ready,loadedKey,storageKey]);
 useEffect(()=>{if(ready&&loadedKey===storageKey)try{localStorage.setItem(storageKey,JSON.stringify({favourites,recent,sections:openSections}));}catch{/* The menu still works without saved preferences. */}},[storageKey,favourites,recent,openSections,ready,loadedKey]);
 // Arriving on a page always reveals its section.
 useLayoutEffect(()=>{setOpenSections(current=>current[activeSection.id]===false?{...current,[activeSection.id]:true}:current);},[activePage,activeSection.id]);

 function closeDrawer(restore=false){if(mobileOpen)onMobileChange(false);if(restore)mobileTrigger.current?.focus();}
 useEffect(()=>{const handler=(event:KeyboardEvent)=>{if((event.metaKey||event.ctrlKey)&&event.key==='k'){event.preventDefault();setSearchOpen(true);inputRef.current?.focus();}if(event.key==='Escape'){if(searchOpen){setSearchOpen(false);searchTriggerRef.current?.focus();}else if(mobileOpen)closeDrawer(true);}};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);},[mobileOpen,onMobileChange,searchOpen]);
 useEffect(()=>{if(!mobileOpen)return;const old=document.body.style.overflow;document.body.style.overflow='hidden';drawerRef.current?.querySelector<HTMLButtonElement>('button')?.focus();return()=>{document.body.style.overflow=old;mobileTrigger.current?.focus();};},[mobileOpen]);

 function go(page:string){closeDrawer();
  if(page===SALES_SHORTCUT){if(sales.target&&sales.target!==activePage)onNavigate(sales.target);}
  else onNavigate(page);
  setSearch('');setSearchOpen(false);}
 function toggleFavourite(page:string){setFavourites(rows=>rows.includes(page)?rows.filter(value=>value!==page):[...rows,page].slice(-12));}
 function toggleSection(id:string){if(iconOnly){setOpenSections(current=>({...current,[id]:true}));onCollapse();return;}setOpenSections(current=>({...current,[id]:!isOpen(id)}));}
 function trapFocus(event:React.KeyboardEvent<HTMLElement>){if(event.key!=='Tab'||!mobileOpen)return;const nodes=Array.from(drawerRef.current?.querySelectorAll<HTMLElement>('button,a[href]')||[]).filter(node=>node.offsetParent!==null),first=nodes[0],last=nodes.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}

 function row(item:Item,context=false,projects:number|null=null){
  const updating=item.page!==SALES_SHORTCUT&&isUpdating(item.page),saved=favourites.includes(item.page),current=item.page===SALES_SHORTCUT?activePage===sales.target:activePage===item.page&&!(PROJECT_PAGES.includes(item.page)&&(activeCategory||activeDepartment&&activeDepartment!=='Marketing'));
  return <li className={'company-page-row'+(projects!==null?' company-category-row':'')+(current?' selected':'')+(updating?' updating':'')} key={item.page}>
   <button type="button" className="company-page-link" onClick={()=>go(item.page)} aria-current={current?'page':undefined}><item.icon aria-hidden="true"/><span>{item.label}{context&&<small>{item.groupLabel}</small>}</span>{updating?<em>Updating</em>:projects!==null&&count(projects)}</button>
   <button type="button" className={'company-favourite'+(saved?' saved':'')} aria-label={(saved?'Remove ':'Add ')+item.label+(saved?' from favourites':' to favourites')} aria-pressed={saved} onClick={()=>toggleFavourite(item.page)}><Star aria-hidden="true"/></button>
  </li>;
 }
 const count=(n:number)=><em className="company-category-count" aria-label={n+(n===1?' project':' projects')}>{n}</em>;
 // A key category of a department: opens the project popup for that category. Sub-categories open only inside the popup.
 function categoryRow(link:{id:string;name:string;count:number;icon?:string}){
  const current=activePage==='Projects & Campaigns'&&activeCategory===link.id;
  return <li className={'company-page-row company-category-row'+(current?' selected':'')} key={'category-'+link.id}><button type="button" className="company-page-link" aria-current={current?'page':undefined} onClick={()=>{closeDrawer();onCategory?.(link.id);}}><CategoryIcon icon={link.icon}/><span>{link.name}</span>{count(link.count)}</button></li>;
 }
 /** Each department's projects sit together: All projects, then its categories, each with its own icon. Exhibitions and join tours are Marketing categories. */
 function sectionBlocks(section:ReturnType<typeof sidebarSections>[number]){
  const departments=onCategory?CATEGORY_SECTIONS[section.id]||[]:[];
  const lists:ReactNode[]=(section.id==='sales'?sales.blocks:section.blocks).map(block=>{
   const projectBlock=block.items.some(item=>PROJECT_PAGES.includes(item.page));
   if(!projectBlock)return <ul key={block.label||section.id} aria-label={block.label||undefined}>{block.label&&<li className="company-nav-sublabel" aria-hidden="true">{block.label}</li>}{block.items.map(item=>row(item))}</ul>;
   const pages=block.items.filter(item=>PROJECT_PAGES.includes(item.page)),kindPages=block.items.filter(item=>KIND_OF_PAGE[item.page]),other=block.items.filter(item=>!PROJECT_PAGES.includes(item.page)&&!KIND_OF_PAGE[item.page]);
   // A block that also holds other pages (Project Teams) keeps them together, with the categories listed after it.
   if(other.length){const links=departments.flatMap(d=>keyCategories[d]||[]);return <Fragment key={'projects-'+section.id}><ul aria-label={block.label||undefined}>{block.label&&<li className="company-nav-sublabel" aria-hidden="true">{block.label}</li>}{block.items.map(item=>row(item))}</ul>{links.length>0&&<ul aria-label="Project categories"><li className="company-nav-sublabel" aria-hidden="true">Categories</li>{links.map(categoryRow)}</ul>}</Fragment>;}
   return <ul key={'projects-'+section.id} aria-label="Projects">{block.label&&<li className="company-nav-sublabel" aria-hidden="true">{block.label}</li>}{pages.map(item=>row(item))}{departments.flatMap(d=>(keyCategories[d]||[]).map(categoryRow))}{kindPages.map(item=>row(item,false,kinds[KIND_OF_PAGE[item.page]]??null))}</ul>;
  });
  if(section.id==="sales"&&managePartners) lists.splice(1,0,<ul key="partners">{["Partners","Affiliates"].map((name,i)=><li className="company-page-row" key={name}><Link prefetch={false} className="company-page-link" href={"/programs/partners"+(i?"?view=affiliates":"")}><UserRound aria-hidden="true"/><span>{name}</span></Link></li>)}</ul>);
  // A department without a projects page of its own still lists its projects here.
  if(onProjects&&!section.blocks.some(block=>block.items.some(item=>PROJECT_PAGES.includes(item.page))))for(const department of departments){
   // Every department has its own Projects page, with its categories listed when it has some.
   const links=keyCategories[department]||[];
   const current=activePage==='Projects & Campaigns'&&!activeCategory&&activeDepartment===department;
   lists.push(<ul key={'projects-'+department} aria-label={department+' projects'}><li className="company-nav-sublabel" aria-hidden="true">{departments.length>1?department+' projects':'Projects'}</li><li className={'company-page-row'+(current?' selected':'')}><button type="button" className="company-page-link" aria-current={current?'page':undefined} onClick={()=>{closeDrawer();onProjects(department);}}><FolderOpen aria-hidden="true"/><span>All projects</span></button></li>{links.map(categoryRow)}</ul>);
  }
  return lists;
 }
 const favouriteItems=favourites.map(page=>searchable.find(item=>item.page===page)).filter((item):item is Item=>!!item);
 const recentItems=recent.filter(page=>page!==activePage).map(page=>visibleItems.find(item=>item.page===page)).filter((item):item is Item=>!!item);
 const query=search.trim().toLowerCase();
 const results=query?searchable.filter(item=>`${item.label} ${item.groupLabel} ${item.page}`.toLowerCase().includes(query)):recentItems;
 const initials=(userName||'LA').split(/\s|@/).slice(0,2).map(value=>value[0]).join('').toUpperCase();
 const home=canView('My Tasks')?'My Tasks':canView('Overview')?'Overview':'';
 // On a phone the everyday places sit under the thumb, and the assistant takes a place there instead of floating over the work.
 const [assistant,setAssistant]=useState(false);
 const launcher=()=>document.querySelector<HTMLButtonElement>('.ai-command-launcher.is-floating-head');
 useEffect(()=>{const look=()=>setAssistant(!!launcher());look();const later=window.setTimeout(look,1500);return()=>window.clearTimeout(later);},[activePage]);
 const quick=([['My Tasks','Tasks',ListTodo],['Inbox','Inbox',MessagesSquare]] as const).filter(([page])=>canView(page));

 return <>
  <header className="company-topbar">
   <button ref={mobileTrigger} type="button" className="company-mobile-trigger" onClick={()=>onMobileChange(true)} aria-label="Open menu" aria-expanded={mobileOpen} aria-controls="company-sidebar"><Menu aria-hidden="true"/></button>
   <button type="button" className="company-sidebar-toggle" onClick={onCollapse} aria-label={collapsed?'Expand sidebar':'Collapse sidebar'} aria-expanded={!collapsed} aria-controls="company-sidebar" title={collapsed?'Expand sidebar':'Collapse sidebar'}>{collapsed?<PanelLeftOpen aria-hidden="true"/>:<PanelLeftClose aria-hidden="true"/>}</button>
   <nav className="company-breadcrumb" aria-label="Breadcrumb"><span>{activeSection.label}</span><ChevronRight aria-hidden="true"/><strong aria-current="page">{pageTitle}</strong></nav>
   <div className="company-header-actions">
    <button ref={searchTriggerRef} type="button" className="company-search-trigger" aria-label="Search pages" title="Search pages (Ctrl K)" onClick={()=>setSearchOpen(true)}><Search aria-hidden="true"/></button>
    <AppearanceControl/>
    {utilities}
    <details className="company-account" ref={accountRef} onToggle={event=>{if(event.currentTarget.open)announce('account');}}><summary aria-label="Account menu" title={userEmail||'Account'}>{accountAvatar||initials}</summary><div><strong>{userName||'Your account'}</strong><small>{userEmail}</small><button type="button" className="company-account-profile" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');window.dispatchEvent(new Event('people:profile'));}}><UserRound aria-hidden="true"/>My profile</button>{editorProjects.map((id,i)=><a key={id} href={'/studio/project?project='+encodeURIComponent(id)}>Project Studio{editorProjects.length>1?' '+(i+1):''}</a>)}<a href="/signout-with-chatgpt?return_to=%2F" onClick={event=>{event.preventDefault();void signOut({callbackUrl:'/sign-in'}).catch(()=>{location.href='/signout-with-chatgpt?return_to=%2F';});}}><LogOut aria-hidden="true"/>Sign out</a></div></details>
   </div>
  </header>
  {searchOpen&&<><button type="button" className="company-search-dismiss" aria-label="Close page search" onClick={()=>setSearchOpen(false)}/><section className="company-search-results" aria-label="Page search"><header><div className="company-search-field"><Search aria-hidden="true"/><input ref={inputRef} aria-label="Search pages" placeholder="Find a page…" value={search} onChange={event=>setSearch(event.target.value)}/><kbd>Esc</kbd></div></header><div>{!query&&results.length>0&&<h3>Recent</h3>}{results.length?results.map(item=><button type="button" className={isUpdating(item.page)?'updating':''} key={item.page} onClick={()=>go(item.page)}><item.icon aria-hidden="true"/><span>{item.label}<small>{item.groupLabel}</small></span>{isUpdating(item.page)?<em>Updating</em>:<ChevronRight aria-hidden="true"/>}</button>):<p>{query?<>No pages match “{search}”.</>:'Type a page name, such as “pipeline” or “requests”.'}</p>}</div></section></>}
  {mobileOpen&&<button type="button" className="company-mobile-backdrop" aria-label="Close menu" onClick={()=>closeDrawer(true)}/>}
  <aside ref={drawerRef} id="company-sidebar" className={'company-navigation'+(iconOnly?' collapsed':'')+(mobileOpen?' mobile-open':'')} aria-label="Company navigation" onKeyDown={trapFocus}>
   <div className="company-sidebar-head">
    <a className="company-logo" href="/" onClick={event=>{if(home){event.preventDefault();go(home);}}}><img src="/brand/back-office-icon.png" alt=""/><span><strong>Local Alike</strong>Back Office</span></a>
    <button type="button" className="company-drawer-close" onClick={()=>closeDrawer(true)} aria-label="Close menu"><X aria-hidden="true"/></button>
   </div>
   <button type="button" className="company-sidebar-search" onClick={()=>{closeDrawer();setSearchOpen(true);}} aria-label="Search pages" title={iconOnly?'Search pages':undefined}><Search aria-hidden="true"/><span>Search pages</span><kbd>Ctrl K</kbd></button>
   <nav className="company-sidebar-scroll" aria-label="Pages">
    {/* Favourites is a section like the others: one row per page, folded the same way. A department name shows only when two favourites share a label. */}
    {favouriteItems.length>0&&!iconOnly&&<section className="company-nav-section company-nav-favourites"><h3><button type="button" className="company-nav-toggle" aria-expanded={isOpen('favourites')} aria-controls="company-section-favourites" onClick={()=>toggleSection('favourites')}><Star aria-hidden="true"/><span>Favourites</span><ChevronRight aria-hidden="true"/></button></h3>
     <div id="company-section-favourites" className="company-nav-panel" hidden={!isOpen('favourites')}><ul aria-label="Favourites">{favouriteItems.map(item=>row(favouriteItems.filter(other=>other.label===item.label).length>1?{...item,label:item.label+' · '+item.groupLabel}:item))}</ul></div></section>}
    {sections.map((section,index)=>{
     const open=isOpen(section.id)&&!iconOnly,current=section.id===activeSection.id,panel='company-section-'+section.id;
     // Each part of the menu is named once, above its first section.
     const tier=sections[index-1]?.tier!==section.tier?SIDEBAR_TIERS.find(entry=>entry.id===section.tier):undefined;
     return <Fragment key={section.id}>{tier?.label&&<p className="company-nav-tier" aria-hidden={iconOnly||undefined}>{tier.label}</p>}<section className={'company-nav-section'+(current?' current':'')}>
      <h3><button type="button" className="company-nav-toggle" aria-expanded={open} aria-controls={panel} aria-label={iconOnly?section.label:undefined} title={iconOnly?section.label:undefined} onClick={()=>toggleSection(section.id)}><section.icon aria-hidden="true"/><span>{section.label}</span><ChevronRight aria-hidden="true"/></button></h3>
      <div id={panel} className="company-nav-panel" hidden={!open}>{!iconOnly&&sectionBlocks(section)}</div>
     </section></Fragment>;
    })}
   </nav>
   <footer className="company-sidebar-foot">
    <div className="company-sidebar-links"><a href="/privacy"><ShieldCheck aria-hidden="true"/>Privacy</a><a href="mailto:bass@localalike.com?subject=Dashboard%3A%20Issue%20Report"><Mail aria-hidden="true"/>Report issue</a></div>
   </footer>
  </aside>
  <nav className="company-bottom-bar" aria-label="Quick navigation">
   {quick.slice(0,1).map(([page,label,Icon])=><button type="button" key={page} aria-current={activePage===page?'page':undefined} onClick={()=>go(page)}><Icon aria-hidden="true"/><span>{label}</span></button>)}
   {quick.slice(1).map(([page,label,Icon])=><button type="button" key={page} aria-current={activePage===page?'page':undefined} onClick={()=>go(page)}><Icon aria-hidden="true"/><span>{label}</span></button>)}
   {canView('Assign Work')&&<button type="button" className="company-bar-add" aria-label="Assign work" aria-current={activePage==='Assign Work'?'page':undefined} onClick={()=>go('Assign Work')}><Plus aria-hidden="true"/></button>}
   {assistant&&<button type="button" className="company-bar-assistant" onClick={()=>launcher()?.click()}><Bot aria-hidden="true"/><span>Ask Ari</span></button>}
   <button type="button" aria-expanded={mobileOpen} aria-controls="company-sidebar" onClick={()=>onMobileChange(true)}><Menu aria-hidden="true"/><span>Menu</span></button>
  </nav>
 </>;
}
