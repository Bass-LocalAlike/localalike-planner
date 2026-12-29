import {Compass,Wrench,Banknote,BriefcaseBusiness,UserRound,Crown,Megaphone,Handshake,ChartNoAxesCombined,Building2,Wallet,Users,BookOpen,Settings2,LayoutDashboard,ClipboardPlus,CalendarDays,ListTodo,Target,Store,TicketsPlane,Images,Lightbulb,MessagesSquare,MessageSquareText,History,Camera,ContactRound,ScanSearch,Link2,HeartHandshake,ChartColumn,FileChartColumn,Route,Workflow,ClipboardList,PlaneTakeoff,MapPinned,TriangleAlert,Receipt,FileCheck2,NotebookPen,CalendarCheck,ShieldCheck,FolderOpen,KeyRound,Plug,Globe,Bot,Package,Boxes,ShoppingBag,Tags,PackageCheck,Soup,Gift,Star,House,Newspaper,FileText,CreditCard,ScrollText} from 'lucide-react';
import {STRUCTURE_PAGES} from './company-structure';
export const futurePages=[
 ...STRUCTURE_PAGES,
 ['Finance Work Hub','/finance-work','finance.expenses','Finance assignments and original expense records.'],
 ['Local Aroi Work Hub','/local-aroi-work','workspace.tasks','Local Aroi assignments in the shared work system.'],
 ['Local Alot Work Hub','/local-alot-work','workspace.tasks','Local Alot assignments in the shared work system.'],
 ['Project Management','/project-management','workspace.projects','Projects managed by Project Teams.'],
 ['Long-Term Partnerships','/long-term-partnerships','marketing.partnerships','Track partner relationships, commitments and review dates.'],
 ['Personalized Dashboard','/executive-dashboard','executive.dashboard','A personalized view of company performance, priorities and decisions.'],
 ['My Team Tasks','/my-team-tasks','workspace.tasks',"Tasks assigned to your department, within your existing access."],
 ['My Tasks','/my-tasks','workspace.tasks','Your assigned work across company departments.'],
 ['My Approvals','/my-approvals','workspace.approvals','Pending decisions, with links to their original modules.'],
 ['Marketing Direction','/marketing-direction','marketing.overview','Strategy, audiences, content pillars, roadmap and performance reviews for Marketing.'],
 ['Surveys & Insights','/surveys-insights','marketing.performance','Customer surveys, feedback cases, satisfaction analytics and public review approval.'],
 ['Advertisement','/advertisement','marketing.advertisement','Plan and monitor advertising campaigns.'],
 ['Website','/website','marketing.website','Manage the trips, pages and articles shown on the public website.'],
 // The website's parts are menu items of their own on the one Website page.
 ['Website Home','/website?view=settings','marketing.website','The public home page and contact details.'],
 ['Website Trips','/website?view=trip','marketing.website','Trips shown on the public website.'],
 ['Website Attractions','/website?view=attraction','marketing.website','Attractions shown on the public website.'],
 ['Website Articles','/website?view=post','marketing.website','Articles shown on the public website.'],
 ['Website Pages','/website?view=page','marketing.website','Other pages of the public website.'],
 ['Sales Overview','/sales-overview','sales.pipeline','Requests, bookings, payments and product sales at a glance.'],
 ['Customers & Contacts','/customers','sales.crm','Customers, organisations, contacts and their history (CRM).'],
 ['Sales Payments','/payments','website.bookings','Online payments for trip bookings.'],
 ['Customer Chats','/customer-chats','website.bookings','Chats with customers from the website.'],
 ['Bookings & Departures','/bookings-departures','operations.bookings','Coordinate bookings, departures and delivery readiness.'],
 ['Suppliers & Communities','/suppliers-communities','operations.partners','Manage operational partners and community relationships.'],
 ['Issues & Incidents','/issues-incidents','operations.incidents','Track company operational issues and their resolution.'],
 ['Budgets','/budgets','finance.budgets','Review budgets, allocations and spending plans.'],
 ['Expenses & Reimbursements','/expenses-reimbursements','finance.expenses','Submit, review and track business expense claims.'],
 ['Invoices & Payments','/invoices-payments','finance.invoices','Track invoices and payment status alongside your accounting system.'],
 ['Bank Transfers','/bank-transfers','finance.invoices','See what online payments brought in and send the balance to the company bank account.'],
 ['Local Aroi Products','/local-aroi-products','sales.pipeline','Local Aroi food products, prices and channels, with inventory.'],
 ['Local Alot Products','/local-alot-products','sales.pipeline','Local Alot souvenir products, prices and channels, with inventory.'],
 ['Product Orders','/product-orders','sales.pipeline','Product orders from the website, tour add-ons, reorders and marketplaces.'],
 ['Promotions & Bundles','/promotions-bundles','marketing.promotions','Coupons, points, referrals, missions, promotional prices and bundles.'],
 ['Product Preparation','/product-preparation','operations.bookings','Products to pack and hand over for upcoming departures.'],
 ['Products & Pricing','/products-pricing','pricing.products','Products, supplier costs, prices, quotations and project costing.'],
 ['Employee Directory','/employee-directory','people.directory','Find colleagues, departments and contact information.'],
 ['HR Management','/hr-management','people.leave','A centralized workspace for HR services and employee management is being prepared.'],
 ['SOPs & Policies','/sops-policies','resources.policies','Find approved company procedures and policies.'],
 ['Shared Documents','/shared-documents','resources.documents','Find company reference documents and shared resources.'],
 // Admins only, whatever their page rights: ADMIN_PAGES in app/people/page-visible.ts.
 ['Audit Log','/audit-log','settings.roles','Who changed what in the back office, by person, department and category.'],
] as const;
export type FuturePage=(typeof futurePages)[number][0];
export const COMPANY_MENU=[
 {id:'workspace',label:'My Work',icon:UserRound,description:'Your work & decisions',items:[['My Tasks','My tasks',ListTodo],['My Team Tasks',"My team’s tasks",Users],['My Requests','Requests I sent',ClipboardList],['My Approvals','Approvals',FileCheck2]]},
 {id:'assign',label:'Assign Work',icon:ClipboardPlus,description:'Send work to a department',items:[['Assign Work','Assign work',ClipboardPlus]]},
 {id:'inbox',label:'Inbox',icon:MessagesSquare,description:'Notifications & handovers',items:[['Inbox','Inbox',MessagesSquare]]},
 {id:'executive',label:'C-Levels',icon:Crown,description:'Company direction & priorities',items:[['Personalized Dashboard','Company overview',ChartNoAxesCombined],['Executive Work Hub','Work hub',ClipboardList],['Executive Decisions','Executive decisions',FileCheck2]]},
 {id:'marketing',label:'Marketing',icon:Megaphone,description:'Plan, create & coordinate',items:[['Marketing Overview','Overview',LayoutDashboard],['Marketing Direction','Direction',Compass],['Marketing Work Hub','Work hub',ClipboardList],['Studio','Studio',CalendarDays],['Projects & Campaigns','All projects',FolderOpen],['Exhibitions & Booths','Exhibitions & booths',Store],['Long-Term Partnerships','Partnerships',Handshake],['Assets','Assets',Images],['Advertisement','Advertising',Megaphone],['Chats','Chats',MessagesSquare],['Comments','Comments',MessageSquareText],['Operation Log','Operation log',History],['Performance','Performance',ChartColumn],['Surveys & Insights','Surveys & insights',Star],['KPI Performance','KPI performance',Target],['Reports','Reports',FileChartColumn],['UGC Management','Creators & UGC',Camera],['Competition','Competition',ScanSearch],['Website','Overview',Globe],['Website Home','Home & contact',House],['Website Trips','Trips',Route],['Website Attractions','Attractions',MapPinned],['Website Articles','Articles',Newspaper],['Website Pages','Pages',FileText],['Promotions & Bundles','Promotions',Tags],['Engagement','Engagement',HeartHandshake]]},
 {id:'central',label:'Central Team',icon:Users,description:'Company support & shared services',items:[['Central Overview','Overview',LayoutDashboard],['Central Work Hub','Work hub',ClipboardList],['Company Support','Company support',HeartHandshake],['HR Management','HR management',CalendarCheck],['Team Management','Team management ↗',Users],['Employee Directory','Employee directory',ContactRound],['SOPs & Policies','SOPs & policies',ShieldCheck],['Shared Documents','Shared documents',FolderOpen]]},
 {id:'sales',label:'Sales',icon:ChartNoAxesCombined,description:'Customers, opportunities & bookings',items:[['Sales Overview','Overview',LayoutDashboard],['Sales Performance','Performance & targets',ChartColumn],['Sales Work Hub','Work hub',ClipboardList],['Sales Pipeline','New trips & requests',Workflow],['Bookings','Bookings',TicketsPlane],['Sales Payments','Payments',CreditCard],['Customer Chats','Chats',MessagesSquare],['Product Orders','Product orders',ShoppingBag],['Customers & Contacts','Customers & contacts',ContactRound],['Tour Programs','Tour programs',BookOpen],['Join Tour','Join tour departures',CalendarDays],['Proposals & Quotations','Proposals & quotations',FileCheck2],['Itinerary','Itinerary requests',Route],['Operation','Tour operation',PlaneTakeoff],['Local Aroi Products','Local Aroi',Soup],['Local Alot Products','Local Alot',Gift]]},
 {id:'operations',label:'Operations',icon:Building2,description:'Itineraries, tours & delivery',items:[['Operations Overview','Overview',LayoutDashboard],['Operations Work Hub','Work hub',ClipboardList],['Operations Itinerary','Itinerary production',Route],['Tour Calendar','Tour calendar',CalendarDays],['Bookings & Departures','Bookings & departures',PlaneTakeoff],['Product Preparation','Product preparation',PackageCheck],['Suppliers & Communities','Suppliers & communities',MapPinned],['Issues & Incidents','Issues & incidents',TriangleAlert]]},
 {id:'finance',label:'Finance',icon:Wallet,description:'Budgets, expenses & payments',items:[['Finance Work Hub','Work hub',ClipboardList],['Budgets','Budgets',Wallet],['Expenses & Reimbursements','Expenses & reimbursements',Receipt],['Invoices & Payments','Invoices & payments',NotebookPen],['Bank Transfers','Bank transfers',Banknote]]},
 {id:'pricing',label:'Products & Pricing',icon:Tags,description:'Costs, prices & quotations',items:[['Products & Pricing','Products & Pricing',Tags]]},
 {id:'local-aroi',label:'Local Aroi',icon:Store,description:'Product work & coordination',items:[['Local Aroi Work Hub','Work hub',ClipboardList]]},
 {id:'local-alot',label:'Local Alot',icon:Store,description:'Product work & coordination',items:[['Local Alot Work Hub','Work hub',ClipboardList]]},
 {id:'projects',label:'Project Teams',icon:BriefcaseBusiness,description:'Project planning & handovers',items:[['Project Management','Projects',BriefcaseBusiness],['Project Performance','Project portfolio',ChartColumn],['Project Work Hub','Work hub',ClipboardList],['Project Reports','Reports',FileChartColumn],['Marketing Tracks','Marketing tracks',Target]]},
 {id:'tools',label:'Tools',icon:Wrench,description:'Shared utilities for everyone',items:[['Ideation','Ideas',Lightbulb],['Link Tracker','Links & QR',Link2]]},
 {id:'ai',label:'AI Office',icon:Bot,description:'Coordinators & agents',items:[['AI Workforce','AI Office',Bot]]},
 {id:'settings',label:'Company Settings',icon:Settings2,description:'Access & connected sources',items:[['Roles','People & access',KeyRound],['Connections','Connections',Plug],['Audit Log','Audit log',ScrollText]]},
] as const;
export const MENU_ITEMS=COMPANY_MENU.flatMap(group=>group.items.map(([page,label,icon])=>({page,label,icon,groupId:group.id,groupLabel:group.label})));
export function menuGroup(page:string){return COMPANY_MENU.find(group=>group.items.some(item=>item[0]===page))||COMPANY_MENU.find(group=>group.id==='marketing')!;}

/** Page identities stay unchanged; categories only organize a department's menu. */
export const MARKETING_MENU_CATEGORIES=[
 {label:'Work & planning',pages:['Marketing Overview','Marketing Direction','Marketing Work Hub','Studio']},
 {label:'Projects',pages:['Projects & Campaigns','Exhibitions & Booths']},
 {label:'Content & creative',pages:['Assets','UGC Management']},
 {label:'Website',pages:['Website','Website Home','Website Trips','Website Attractions','Website Articles','Website Pages']},
 {label:'Promotion & engagement',pages:['Advertisement','Promotions & Bundles','Engagement','Long-Term Partnerships']},
 {label:'Insights & performance',pages:['Performance','Surveys & Insights','KPI Performance','Reports','Competition']},
 {label:'Team & activity',pages:['Chats','Comments','Operation Log']},
] as const;
/** Sales: overview and work first, then customers, trips and products. */
export const SALES_MENU_CATEGORIES=[
 {label:'',pages:['Sales Overview','Sales Performance','Sales Work Hub']},
 {label:'Customers',pages:['Sales Pipeline','Bookings','Sales Payments','Customer Chats','Product Orders','Customers & Contacts']},
 {label:'Trip Manager',pages:['Tour Programs','Join Tour','Proposals & Quotations','Itinerary','Operation']},
 {label:'Product Manager',pages:['Local Aroi Products','Local Alot Products']},
] as const;
const MENU_CATEGORIES:Record<string,readonly {label:string;pages:readonly string[]}[]>={marketing:MARKETING_MENU_CATEGORIES,sales:SALES_MENU_CATEGORIES};
export function menuSections(groupId:string,items:typeof MENU_ITEMS){
 const groupItems=items.filter(item=>item.groupId===groupId);
 const categories=MENU_CATEGORIES[groupId];
 if(!categories)return [{label:'',items:groupItems}];
 return categories.map(category=>({label:category.label,items:category.pages.flatMap(page=>groupItems.filter(item=>item.page===page))})).filter(section=>section.items.length>0);
}

/** The sidebar shows one list in three parts: the person's own work, the departments, and running the company. Page identities, routes and permissions are unchanged. */
/** The first part is the one section My Work, which already carries its name. */
/** Tools is a tier of its own with one section carrying the name, so the word appears once. More utilities join the same group later. */
export const SIDEBAR_TIERS=[{id:'my',label:''},{id:'tools',label:''},{id:'departments',label:'Departments'},{id:'management',label:'Management'}] as const;
export const SIDEBAR_SECTIONS=[
 {id:'my-work',tier:'my',label:'My Work',icon:UserRound,groups:['workspace','assign','inbox']},
 {id:'tools',tier:'tools',label:'Tools',icon:Wrench,groups:['tools']},
 {id:'marketing',tier:'departments',label:'Marketing',icon:Megaphone,groups:['marketing']},
 {id:'sales',tier:'departments',label:'Sales',icon:ChartNoAxesCombined,groups:['sales']},
 {id:'operations',tier:'departments',label:'Operations',icon:Building2,groups:['operations']},
 {id:'finance',tier:'departments',label:'Finance',icon:Wallet,groups:['finance']},
 {id:'projects',tier:'departments',label:'Project Teams',icon:BriefcaseBusiness,groups:['projects']},
 {id:'central',tier:'departments',label:'Central Team',icon:Users,groups:['central']},
 {id:'products',tier:'departments',label:'Products',icon:Store,groups:['pricing','local-aroi','local-alot']},
 {id:'executive',tier:'management',label:'Company Overview',icon:Crown,groups:['executive']},
 {id:'people',tier:'management',label:'HR',icon:ContactRound,groups:[]},
 {id:'workspace',tier:'management',label:'Settings',icon:Settings2,groups:['ai','settings']},
] as const;
/** What a person does first comes first: their tasks, what reached them, what they asked for, what waits on their decision. */
const MY_WORK_ORDER=['My Tasks','My Team Tasks','Inbox','My Requests','Assign Work','My Approvals'];
type MenuItem=(typeof MENU_ITEMS)[number];
/** Pages shown under a section other than their department's. */
const SIDEBAR_PAGE_SECTION:Record<string,string>={'Team Management':'people','Employee Directory':'people','HR Management':'people'};
export function sidebarSectionId(item:{page:string;groupId:string}){return SIDEBAR_PAGE_SECTION[item.page]||SIDEBAR_SECTIONS.find(section=>(section.groups as readonly string[]).includes(item.groupId))?.id||'workspace';}
export function sidebarSectionFor(page:string){const item=MENU_ITEMS.find(entry=>entry.page===page);return SIDEBAR_SECTIONS.find(section=>section.id===(item?sidebarSectionId(item):'marketing'))!;}
export function sidebarSections(items:readonly MenuItem[]){
 return SIDEBAR_SECTIONS.map(section=>{
  const own=items.filter(item=>sidebarSectionId(item)===section.id);
  if(section.id==='my-work')own.sort((a,b)=>MY_WORK_ORDER.indexOf(a.page)-MY_WORK_ORDER.indexOf(b.page));
  // A product has one page, so the row carries the product's name.
  const blocks=MENU_CATEGORIES[section.id]?menuSections(section.id,own as typeof MENU_ITEMS):[{label:'',items:own.map(item=>section.id==='products'?{...item,label:item.groupLabel as string}:item)}];
  return {id:section.id as string,tier:section.tier as string,label:section.label as string,icon:section.icon,blocks:blocks.filter(block=>block.items.length)};
 }).filter(section=>section.blocks.length);
}
export const SALES_SHORTCUT='Sales workspace';
export const SALES_TABS:readonly string[]=['Tour Programs','Join Tour','Sales Pipeline','Proposals & Quotations','Bookings'];

// Project only the permission-filtered sidebar. Direct links and saved page IDs stay intact.
export function salesSidebar<T extends {page:string;label:string}>(blocks:readonly {label:string;items:readonly T[]}[],active:string,recent:readonly string[]){
 const items=blocks.flatMap(b=>b.items).filter(i=>SALES_TABS.includes(i.page));
 const target=[active,...recent,...SALES_TABS].map(page=>items.find(i=>i.page===page)).find(Boolean);
 const shortcut=target?{...target,page:SALES_SHORTCUT,label:SALES_SHORTCUT}:undefined;
 const groups=blocks.map(b=>({...b,items:b.items.filter(i=>!SALES_TABS.includes(i.page))}));
 if(shortcut){
  let top=groups.find(b=>!b.label);
  if(!top){top={label:'',items:[]};groups.unshift(top);}
  top.items.splice(top.items.findIndex(i=>i.page==='Sales Overview')+1,0,shortcut);
 }
 return {blocks:groups.filter(b=>b.items.length),shortcut,target:target?.page};
}
