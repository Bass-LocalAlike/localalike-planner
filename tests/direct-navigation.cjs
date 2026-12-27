const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript'),React=require('react');
function localRequire(n){if(n==='./company-structure'){const m={exports:{}};vm.runInNewContext(ts.transpile(fs.readFileSync('app/navigation/company-structure.ts','utf8'),{module:ts.ModuleKind.CommonJS}),{exports:m.exports,require});return m.exports;}return require(n)}
const menuModule={exports:{}};vm.runInNewContext(ts.transpile(fs.readFileSync('app/navigation/company-menu.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),{exports:menuModule.exports,require:localRequire});
const hooks={...React,useState:v=>[v,()=>{}],useEffect:()=>{},useLayoutEffect:()=>{},useRef:()=>({current:null})};
let opened=0;
const mod={exports:{}};vm.runInNewContext(ts.transpile(fs.readFileSync('app/navigation/company-navigation.tsx','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}),{exports:mod.exports,require:n=>n==='react'?hooks:n.endsWith('.css')?{}:n==='./company-menu'?menuModule.exports:n.includes('coordinator-chat-provider')?{useCoordinatorChat:()=>({available:true,openChat:()=>{opened++;}})}:n.includes('chevron')?{ChevronRight:()=>null}:n.includes('category-icon')?{CategoryIcon:()=>null}:n.includes('appearance')?{AppearanceControl:()=>null}:require(n),clearTimeout,setTimeout});
function nodes(node,out=[]){if(Array.isArray(node)){node.forEach(c=>nodes(c,out));return out;}if(!node||typeof node!=='object')return out;out.push(node);React.Children.forEach(node.props?.children,c=>nodes(c,out));return out;}
function render(activePage,canView=()=>true,mobileOpen=false,collapsed=false){let navigated,toggled=0;const tree=mod.exports.default({activePage,pageTitle:activePage,userKey:'test',userName:'Test',userEmail:'',collapsed,mobileOpen,onMobileChange(){},onCollapse(){toggled++;},onNavigate:p=>navigated=p,canView,isUpdating:()=>false});return {all:nodes(tree),get navigated(){return navigated},get toggled(){return toggled}};}
const {MENU_ITEMS,SIDEBAR_SECTIONS,sidebarSections,sidebarSectionFor}=menuModule.exports;
const links=r=>r.all.filter(n=>n.type==='button'&&n.props.className==='company-page-link');
// One sidebar: every page the person can see is reachable from it exactly once, and a click navigates.
const full=render('My Tasks');assert.ok(!full.all.some(n=>/company-rail|company-submenu|company-page-switch/.test(String(n.props?.className||''))),'the icon rail, second panel and top-bar page menu are gone');
assert.equal(new Set(sidebarSections(MENU_ITEMS).flatMap(s=>s.blocks.flatMap(b=>b.items.map(i=>i.page)))).size,MENU_ITEMS.length);
assert.deepEqual(Array.from(SIDEBAR_SECTIONS,s=>s.label).slice(0,3),['My Work','Tools','Marketing']);assert.equal(sidebarSectionFor('Link Tracker').label,'Tools');assert.equal(SIDEBAR_SECTIONS.at(-1).label,'Settings');assert.deepEqual(Array.from(new Set(SIDEBAR_SECTIONS.map(s=>s.tier))),['my','tools','departments','management']);assert.deepEqual(Array.from(sidebarSections(MENU_ITEMS)[0].blocks[0].items,i=>i.page),['My Tasks','My Team Tasks','Inbox','My Requests','Assign Work','My Approvals']);for(const page of ['Team Management','Employee Directory','HR Management'])assert.equal(sidebarSectionFor(page).label,'HR');assert.equal(sidebarSectionFor('Roles').label,'Settings');assert.equal(sidebarSectionFor('Personalized Dashboard').label,'Company Overview');assert.equal(sidebarSectionFor('Website').label,'Marketing');assert.equal(sidebarSectionFor('Website Trips').label,'Marketing');assert.equal(sidebarSectionFor('Customer Chats').label,'Sales');assert.equal(sidebarSectionFor('Operation').label,'Sales');assert.equal(sidebarSectionFor('Ideation').label,'Tools');assert.deepEqual(Array.from(MENU_ITEMS.filter(i=>i.groupId==='tools'),i=>i.page),['Ideation','Link Tracker']);
for(const page of ['My Tasks','My Requests','Assign Work','Inbox']){assert.equal(sidebarSectionFor(page).label,'My Work');}
const tasks=links(full).find(n=>n.props['aria-current']==='page');assert.ok(tasks);const requests=full.all.filter(n=>n.type==='button'&&n.props.className==='company-page-link');assert.ok(requests.length>=4);requests[3].props.onClick();assert.equal(full.navigated,'My Requests');
// The current page's section starts open; the others are closed until asked for.
const toggles=full.all.filter(n=>n.type==='button'&&n.props.className==='company-nav-toggle');assert.equal(toggles.length,SIDEBAR_SECTIONS.length);assert.equal(toggles[0].props['aria-expanded'],true);assert.equal(toggles.find(n=>n.props['aria-controls']==='company-section-sales').props['aria-expanded'],false);
assert.equal(render('Sales Pipeline').all.find(n=>n.type==='button'&&n.props['aria-controls']==='company-section-sales').props['aria-expanded'],true);
// The breadcrumb names the section and the page once.
const crumb=full.all.find(n=>n.props?.className==='company-breadcrumb');assert.equal(nodes(crumb).filter(n=>n.type==='strong').length,1);
// Permission-filtered: a section with no visible page is not drawn.
const page='Studio',restricted=render(page,p=>p===page,true);assert.equal(links(restricted).length,1);assert.equal(restricted.all.filter(n=>n.props?.className==='company-nav-toggle').length,1);assert.ok(restricted.all.some(n=>String(n.props?.className||'').includes('mobile-open')));
// Icon-only sidebar: a section icon expands the sidebar instead of navigating.
const icons=render('My Tasks',()=>true,false,true);assert.ok(icons.all.some(n=>String(n.props?.className||'').includes('company-navigation collapsed')));icons.all.find(n=>n.props?.className==='company-nav-toggle').props.onClick();assert.equal(icons.toggled,1);
for(const page of ['Tour Programs','My Tasks']){
 const rail=render(page,()=>true,false,true);
 assert.equal(links(rail).length,0);
 assert.ok(rail.all.filter(n=>n.props?.className==='company-nav-panel').every(n=>n.props.hidden&&!n.props.children));
 assert.ok(links(render(page,()=>true,true,true)).length>0);
}
// The assistant is the floating button alone: no second entry in the sidebar or the phone top bar.
const ask=full.all.filter(n=>n.type==='button'&&['company-ask-ari','company-ai-command'].includes(n.props.className));assert.equal(ask.length,0);
console.log('PASS single sidebar, section defaults, permission-filtered pages, icon-only mode, mobile drawer and assistant entry');
const marketing=menuModule.exports.COMPANY_MENU.find(g=>g.id==='marketing');assert.ok(marketing);
const sections=menuModule.exports.menuSections('marketing',menuModule.exports.MENU_ITEMS),categorized=sections.flatMap(s=>s.items.map(i=>i.page));
assert.deepEqual([...categorized].sort(),Array.from(marketing.items,i=>i[0]).sort());assert.equal(new Set(categorized).size,categorized.length);
const allowed=menuModule.exports.MENU_ITEMS.filter(i=>['Studio','Assets'].includes(i.page)),scoped=menuModule.exports.menuSections('marketing',allowed);
assert.equal(scoped.length,2);assert.ok(scoped.every(s=>s.items.length));assert.deepEqual(Array.from(scoped.flatMap(s=>s.items.map(i=>i.page))),['Studio','Assets']);
assert.equal(menuModule.exports.menuSections('sales',menuModule.exports.MENU_ITEMS)[0].label,'');
console.log('PASS every Marketing page categorized once, denied pages and empty headings excluded, other departments unchanged');

// Planner navigation must not blank the shell or restart the browser.
const source=file=>fs.readFileSync('app/'+file,'utf8');
assert.doesNotMatch(source('page.tsx'),/workspace['"]\)\?\.animate|location\.assign\(PAGE_PATHS/);
assert.doesNotMatch(source('workspace-opening.css'),/workspace-reveal/);
assert.doesNotMatch(source('studio/content-workspace.css'),/content-panel-in/);
assert.doesNotMatch(source('design-system.css'),/page-fade-in/);
