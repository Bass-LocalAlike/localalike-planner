export const STRUCTURE_PAGES=[
 ['Assign Work','/assign-work','overview','Choose the receiving department and prepare a work request.'],
 ['My Requests','/my-requests','overview','Track the requests you submit across departments.'],
 ['Inbox','/inbox','overview','Notifications and decisions from the work you can access.'],
 ['Executive Work Hub','/executive-work','executive.dashboard','Incoming executive work and decisions.'],
 ['Executive Decisions','/executive-decisions','workspace.approvals','Executive review and acceptance.'],
 ['Marketing Work Hub','/marketing-work','marketing.tasks','Marketing intake, clarification and accepted work.'],
 ['Central Overview','/central-overview','resources.documents','Company support and shared services.'],
 ['Central Work Hub','/central-work','resources.documents','Receive and coordinate company support requests.'],
 ['Company Support','/company-support','resources.documents','Company-wide support requests and handovers.'],
 ['Sales Work Hub','/sales-work','sales.pipeline','Receive enquiries and coordinate sales work.'],
 ['Customers & Contacts','/customers','sales.pipeline','Customer and contact workspace.'],
 ['Proposals & Quotations','/quotations','sales.pipeline','Prepare and review customer proposals.'],
 ['Bookings','/bookings','sales.pipeline','Confirmed booking workspace and downstream handovers.'],
 ['Operations Overview','/operations-overview','operations.bookings','Tour preparation and delivery overview.'],
 ['Operations Work Hub','/operations-work','operations.bookings','Receive confirmed work and prepare delivery.'],
 ['Tour Calendar','/tour-calendar','operations.bookings','Tour dates and delivery readiness.'],
 ['Project Work Hub','/project-work','project.operation','Project requests, milestones and handovers.'],
] as const;
export const DEPARTMENTS=[
 {id:'executive',name:'C-Levels',hub:'Executive Work Hub',description:'Company direction, oversight and executive decisions.',tools:['Personalized Dashboard','My Approvals']},
 {id:'marketing',name:'Marketing',hub:'Marketing Work Hub',description:'Marketing requests, content and creative production.',tools:['Studio','Task Management','Ideation','KPI Performance']},
 {id:'central',name:'Central Team',hub:'Central Work Hub',description:'Company support, shared services and coordination.',tools:['Team Management','Shared Documents','SOPs & Policies','Invoices & Payments']},
 {id:'sales',name:'Sales',hub:'Sales Work Hub',description:'Leads, customers, proposals and bookings.',tools:['Sales Pipeline','Bookings','Proposals & Quotations','Itinerary','Sales Performance','Leads']},
 {id:'operations',name:'Operations',hub:'Operations Work Hub',description:'Itinerary preparation, tour readiness and delivery.',tools:['Itinerary','Operations Itinerary','Operation','Bookings & Departures','Suppliers & Communities']},
 {id:'projects',name:'Project Teams',hub:'Project Work Hub',description:'Project planning, execution, milestones and handovers.',tools:['Project Performance','Project Reports','Marketing Tracks']},
] as const;
export const isStructurePage=(page:string)=>STRUCTURE_PAGES.some(([name])=>name===page);
