import {House,BriefcaseBusiness,UserRound,Crown,Megaphone,Handshake,ChartNoAxesCombined,Building2,Wallet,Users,BookOpen,Settings2,LayoutDashboard,ClipboardPlus,CalendarDays,ListTodo,Target,Store,TicketsPlane,Images,Lightbulb,MessagesSquare,MessageSquareText,History,Camera,ContactRound,ScanSearch,Link2,HeartHandshake,ChartColumn,FileChartColumn,Route,Workflow,ClipboardList,PlaneTakeoff,MapPinned,TriangleAlert,Receipt,FileCheck2,NotebookPen,CalendarCheck,ShieldCheck,FolderOpen,KeyRound,Plug} from 'lucide-react';
import AIOrb from '../workforce/ai-orb';
export const futurePages=[
 ['Long-Term Partnerships','/long-term-partnerships','marketing.partnerships','Partnership management is being updated.'],
 ['Personalized Dashboard','/executive-dashboard','executive.dashboard','A personalized view of company performance, priorities and decisions.'],
 ['My Tasks','/my-tasks','workspace.tasks','Your assigned work across company departments.'],
 ['My Approvals','/my-approvals','workspace.approvals','Pending decisions, with links to their original modules.'],
 ['Advertisement','/advertisement','marketing.advertisement','Plan and monitor advertising campaigns.'],
 ['Bookings & Departures','/bookings-departures','operations.bookings','Coordinate bookings, departures and delivery readiness.'],
 ['Suppliers & Communities','/suppliers-communities','operations.partners','Manage operational partners and community relationships.'],
 ['Issues & Incidents','/issues-incidents','operations.incidents','Track company operational issues and their resolution.'],
 ['Budgets','/budgets','finance.budgets','Review budgets, allocations and spending plans.'],
 ['Expenses & Reimbursements','/expenses-reimbursements','finance.expenses','Submit, review and track business expense claims.'],
 ['Invoices & Payments','/invoices-payments','finance.invoices','Track invoices and payment status alongside your accounting system.'],
 ['Employee Directory','/employee-directory','people.directory','Find colleagues, departments and contact information.'],
 ['Leave Requests','/leave-requests','people.leave','Manage leave requests and team availability.'],
 ['SOPs & Policies','/sops-policies','resources.policies','Find approved company procedures and policies.'],
 ['Shared Documents','/shared-documents','resources.documents','Find company reference documents and shared resources.'],
] as const;
export type FuturePage=(typeof futurePages)[number][0];
export const COMPANY_MENU=[
 {id:'home',label:'Home',icon:House,description:'Your starting point',items:[['Overview','Overview',LayoutDashboard]]},
 {id:'executive',label:'C-Levels',icon:Crown,description:'Company direction & priorities',items:[['Personalized Dashboard','Personalized Dashboard',ChartNoAxesCombined]]},
 {id:'workspace',label:'My Workspace',icon:UserRound,description:'Your work & decisions',items:[['My Tasks','My Tasks',ListTodo],['My Approvals','My Approvals',FileCheck2]]},
 {id:'ai',label:'AI',icon:AIOrb,description:'Your AI workspace',items:[['AI Workforce','AI Workspace',AIOrb]]},
 {id:'marketing',label:'Marketing',icon:Megaphone,description:'Plan, create & coordinate',items:[['Marketing Overview','Marketing Overview',LayoutDashboard],['Assign to Marketing','Assign to Marketing',ClipboardPlus],['Studio','Studio',CalendarDays],['Task Management','Task Management',ListTodo],['Projects & Campaigns','Projects & Campaigns',Target],['Exhibitions & Booths','Exhibitions & Booths',Store],['Join Tour','Join Tours',TicketsPlane],['Long-Term Partnerships','Long-Term Partnerships',Handshake],['Assets','Assets',Images],['Ideation','Ideation',Lightbulb],['Advertisement','Advertisement',Megaphone],['Chats','Chats',MessagesSquare],['Comments','Comments',MessageSquareText],['Operation Log','Operation Log',History],['Performance','Performance',ChartColumn],['KPI Performance','KPI Performance',Target],['Reports','Reports',FileChartColumn]]},
 {id:'engagement',label:'Engagement',icon:Handshake,description:'Creators, audiences & leads',items:[['UGC Management','UGC Management',Camera],['Leads','Leads',ContactRound],['Competition','Competition',ScanSearch],['Link Tracker','Link Tracker',Link2],['Engagement','Engagement',HeartHandshake]]},
 {id:'sales',label:'Sales',icon:ChartNoAxesCombined,description:'Revenue & sales planning',items:[['Sales Performance','Sales Performance',ChartColumn],['Sales Pipeline','Pipeline',Workflow],['Itinerary','Itinerary Management',Route]]},
 {id:'projects',label:'Project Operations',icon:BriefcaseBusiness,description:'Project delivery & reporting',items:[['Project Performance','Project Performance',ChartColumn],['Operation','Operation',ClipboardList],['Operations Itinerary','Itinerary Management',Route],['Project Reports','Reports',FileChartColumn],['Marketing Tracks','Marketing Tracks',Target]]},
 {id:'operations',label:'Operations',icon:Building2,description:'Bookings, partners & delivery',items:[['Bookings & Departures','Bookings & Departures',PlaneTakeoff],['Suppliers & Communities','Suppliers & Communities',MapPinned],['Issues & Incidents','Issues & Incidents',TriangleAlert]]},
 {id:'finance',label:'Finance',icon:Wallet,description:'Budgets, expenses & payments',items:[['Budgets','Budgets',Wallet],['Expenses & Reimbursements','Expenses & Reimbursements',Receipt],['Invoices & Payments','Invoices & Payments',NotebookPen]]},
 {id:'people',label:'People',icon:Users,description:'Colleagues & availability',items:[['Team Management','Team Management',Users],['Employee Directory','Employee Directory',ContactRound],['Leave Requests','Leave Requests',CalendarCheck]]},
 {id:'resources',label:'Company Resources',icon:BookOpen,description:'Company knowledge & files',items:[['SOPs & Policies','SOPs & Policies',ShieldCheck],['Shared Documents','Shared Documents',FolderOpen]]},
 {id:'settings',label:'Settings',icon:Settings2,description:'Access & connected sources',items:[['Roles','Access & Roles',KeyRound],['Connections','Connections',Plug]]},
] as const;
export const MENU_ITEMS=COMPANY_MENU.flatMap(group=>group.items.map(([page,label,icon])=>({page,label,icon,groupId:group.id,groupLabel:group.label})));
export function menuGroup(page:string){return COMPANY_MENU.find(group=>group.items.some(item=>item[0]===page))||COMPANY_MENU.find(group=>group.id==='marketing')!;}
