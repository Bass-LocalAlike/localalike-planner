import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),ts=require('typescript');
// Loaded the way tests/direct-navigation.cjs loads it: transpiled, with its one local import resolved by hand.
const load=(file,req)=>{const m={exports:{}};vm.runInNewContext(ts.transpile(readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),{exports:m.exports,require:req});return m.exports;};
const structure=load('app/navigation/company-structure.ts',require);
const {salesSidebar,SALES_TABS,MENU_ITEMS,menuSections,sidebarSectionFor,futurePages}=load('app/navigation/company-menu.ts',n=>n==='./company-structure'?structure:require(n));

// Sales is grouped as the team works: overview, customers, trips, products.
const plain=v=>JSON.parse(JSON.stringify(v)); // values from another VM context
const sales=plain(menuSections('sales',MENU_ITEMS).map(b=>[b.label,b.items.map(i=>i.page)]));
assert.deepEqual(sales,[
 ['',['Sales Overview','Sales Performance','Sales Work Hub']],
 ['Customers',['Sales Pipeline','Bookings','Sales Payments','Customer Chats','Product Orders','Customers & Contacts']],
 ['Trip Manager',['Tour Programs','Join Tour','Proposals & Quotations','Itinerary','Operation']],
 ['Product Manager',['Local Aroi Products','Local Alot Products']],
]);
assert.equal(MENU_ITEMS.find(i=>i.page==='Sales Pipeline').label,'New trips & requests');
// Leads is gone; product overview and inventory are folded into other pages.
for(const page of ['Leads','Product Overview','Product Inventory'])assert(!MENU_ITEMS.some(i=>i.page===page),page);
assert(!futurePages.some(([page])=>page==='Product Overview'||page==='Product Inventory'));

// The website is a Marketing category; each part is its own menu item on the one Website page.
const website=menuSections('marketing',MENU_ITEMS).find(b=>b.label==='Website');
assert.deepEqual(plain(website.items.map(i=>i.page)),['Website','Website Home','Website Trips','Website Attractions','Website Articles','Website Pages']);
for(const page of website.items.map(i=>i.page))assert.equal(sidebarSectionFor(page).label,'Marketing');
const paths=Object.fromEntries(futurePages.map(([page,path])=>[page,path]));
assert.equal(paths['Website Trips'],'/website?view=trip');
for(const page of ['Sales Payments','Customer Chats','Sales Overview'])assert.equal(sidebarSectionFor(page).label,'Sales');

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
// One shared page for requests, bookings and proposals; bookings open in a popup over the list.
const desk=read('app/sales/sales-desk.tsx');
assert.match(desk,/'Sales Pipeline'.*'Bookings'.*'Proposals & Quotations'/s);
assert.match(desk,/<WebsiteBookings sales popupOnly/);
// The old booking workspace (read the retired Sales store) is gone; a ?booking= link to a website booking opens its popup.
for(const f of ['app/sales-master/booking-workspace.tsx','app/sales-master/customer-panel.tsx','app/pipeline/unified-sales-pipeline.tsx'])assert(!(()=>{try{read(f);return true}catch{return false}})(),f+' should be removed');
const orderOf=new Function('location','URLSearchParams','window','return ('+desk.match(/const orderOf=(\(\)=>\{[\s\S]*?\});/)[1]+')();');
assert.equal(orderOf({search:'?booking=LA-251225-0A1B2C3D'},URLSearchParams,{}),'LA-251225-0A1B2C3D');
assert.equal(orderOf({search:'?order=LA-251225-0A1B2C3D&booking=x'},URLSearchParams,{}),'LA-251225-0A1B2C3D');
assert.equal(orderOf({search:'?booking=BOOK-OLD-1'},URLSearchParams,{}),'');
const bookings=read('app/website/website-bookings.tsx');
assert.match(bookings,/<RecordPopup onClose=\{closeBooking\}/);
// The website page no longer carries bookings, chats or payments.
const manager=read('app/website/website-manager.tsx');
assert(!/WebsitePayments|WebsiteChats|<WebsiteRequests/.test(manager));
// Old addresses still land somewhere useful.
const section=read('app/[section]/page.tsx');
assert.match(section,/section==="leads"\)redirect\("\/pipeline"\)/);
assert.match(section,/section==="product-inventory"\)redirect\("\/local-aroi-products\?view=inventory"\)/);
// Favourites folds like any other section.
assert.match(read('app/navigation/company-navigation.tsx'),/toggleSection\('favourites'\)/);
console.log('PASS sales menu: categories, website sub-menus, shared Sales page with booking popup, Leads removed, redirects, favourites section');

// Both deep links must stay inside Planner and use its shared expandable editor.
for (const [path,page] of [['app/programs/page.tsx','Tour Programs'],['app/programs/departures/page.tsx','Join Tour']]) {
  const src=readFileSync(path,'utf8');
  assert.ok(src.includes('<Home initialPage="'+page+'">'));
  assert.doesNotMatch(src,/<main\b/);
}
const tripWorkspace=readFileSync('app/programs/workspace.tsx','utf8');
assert.match(tripWorkspace,/import RecordPopup.*studio\/record-popup/);
assert.match(tripWorkspace,/<ProgramWork /);
const panels=readFileSync("app/programs/program-panels.tsx","utf8");
assert.match(panels,/openAssignWork.*Tour program/);
assert.match(tripWorkspace,/<WebsiteBookings sales popupOnly/);
assert.match(panels,/contentProjectId/);
assert.doesNotMatch(tripWorkspace,/href="\/(studio|my-tasks|my-approvals)/);
assert.match(tripWorkspace,/TripOperations sales/);

const tabs=[...readFileSync('app/sales/workspace-nav.tsx','utf8').matchAll(/^  \["([^"]+)", "/gm)].map(m=>m[1]);
assert.deepEqual(plain(SALES_TABS),tabs);
for(let mask=0;mask<32;mask++){
 const allowed=tabs.filter((_,i)=>mask&(1<<i));
 const input=MENU_ITEMS.filter(i=>!tabs.includes(i.page)||allowed.includes(i.page));
 const blocks=plain(menuSections('sales',input));
 const view=salesSidebar(blocks,'My Tasks',[]);
 const pages=plain(view.blocks.flatMap(b=>b.items.map(i=>i.page)));
 assert.equal(view.target,allowed[0]);
 assert.equal(pages.filter(p=>p==='Sales workspace').length,mask?1:0);
 assert.deepEqual(pages.filter(p=>p!=='Sales workspace'),blocks.flatMap(b=>b.items.map(i=>i.page)).filter(p=>!tabs.includes(p)));
 assert.ok(view.blocks.every(b=>b.items.length));
 assert.equal(salesSidebar(blocks,'Bookings',[...tabs].reverse()).target,allowed.at(-1));
 for(const p of allowed)assert.equal(salesSidebar(blocks,p,tabs).target,p);
}
