export const PAGE_KEYS = [
  "workspace.projects","workspace.sharing",
  "marketing.partnerships","executive.dashboard","workspace.tasks","workspace.approvals","marketing.advertisement","operations.bookings","operations.partners","operations.incidents","finance.budgets","finance.expenses","finance.invoices","people.directory","people.leave","resources.policies","resources.documents",
  "overview","marketing.ugc","ugc.approve","ugc.finance",
  "marketing.overview","marketing.chats","marketing.campaign","marketing.content_studio",
  "marketing.outsource","marketing.calendar","marketing.join_tour","marketing.leads",
  "marketing.ideation","marketing.competition","marketing.reports","marketing.projects",
  "marketing.exhibitions","marketing.tasks","marketing.team","marketing.operation_log","marketing.engagement",
  "marketing.assign","marketing.post_today","marketing.link_tracker","marketing.comments",
  "marketing.performance","marketing.assets","marketing.website","marketing.promotions","website.bookings",
  "sales.performance","sales.pipeline","sales.itinerary","sales.crm",
  "project.performance","project.operation","project.reports","project.marketing_tracks",
  "pricing.products","pricing.costs","pricing.prices","pricing.quotes","pricing.projects","pricing.profit","pricing.approve","pricing.settings",
  "settings.roles","settings.connections",
] as const;

export type PageKey=(typeof PAGE_KEYS)[number];
export type PagePermission="none"|"read"|"edit";
export type PermissionMap=Record<PageKey,PagePermission>;
export const ROLE_PRESETS=[
  "admin","marketing_head","marketing_chat_admin","marketing_outsource","marketing_internal",
  "sales_head","sales_staff","project_head","project_staff","custom",
] as const;
export type RolePreset=(typeof ROLE_PRESETS)[number];

const all=(value:PagePermission)=>Object.fromEntries(PAGE_KEYS.map(key=>[key,value])) as PermissionMap;
const preset=(entries:Partial<PermissionMap>):PermissionMap=>({...all("none"),overview:"read" as PagePermission,...entries});
const grant=(keys:PageKey[],level:PagePermission="read")=>Object.fromEntries(keys.map(key=>[key,level])) as Partial<PermissionMap>;
const marketingAll=PAGE_KEYS.filter(key=>key.startsWith("marketing.")) as PageKey[];
/** Supplier costs and margins stay with the Owner until granted by name in People & Access. No role receives them automatically, Admin included. */
const pricingAll=PAGE_KEYS.filter(key=>key.startsWith("pricing.")) as PageKey[];
const projectAll=PAGE_KEYS.filter(key=>key.startsWith("project.")) as PageKey[];

export const ROLE_LABELS:Record<RolePreset,string>={
  admin:"Admin",marketing_head:"Marketing › Head",marketing_chat_admin:"Marketing › Chat Admin",
  marketing_outsource:"Marketing › Outsource",marketing_internal:"Marketing › Internal Team",
  sales_head:"Sales › Head",sales_staff:"Sales › Staff",project_head:"Project Team › Head",
  project_staff:"Project Team › Staff",custom:"Custom",
};

export const PERMISSION_GROUPS=[
 {label:"External collaboration",pages:[["workspace.sharing","Issue and manage external shares"]]},
 {label:"Company workspaces",pages:[["workspace.projects","Project Management"],["marketing.partnerships","Long-Term Partnerships"],["executive.dashboard", "Personalized Dashboard"], ["workspace.tasks", "My tasks & team tasks"], ["workspace.approvals", "My Approvals"], ["marketing.advertisement", "Advertisement"], ["operations.bookings", "Bookings & Departures"], ["operations.partners", "Suppliers & Communities"], ["operations.incidents", "Issues & Incidents"], ["finance.budgets", "Budgets"], ["finance.expenses", "Expenses & Reimbursements"], ["finance.invoices", "Invoices & Payments"], ["people.directory", "Employee Directory"], ["people.leave", "HR Management"], ["resources.policies", "SOPs & Policies"], ["resources.documents", "Shared Documents"]]},
 {label:"General",pages:[["overview","Overview"]]},
 {label:"Marketing",pages:[
  ["marketing.assign","Assign to Marketing"],["marketing.overview","Overview"],["marketing.projects","Projects & Campaigns"],
  ["marketing.exhibitions","Exhibitions & Booths"],["marketing.join_tour","Join Tours"],["marketing.content_studio","Content Studio"],
  ["marketing.calendar","Calendar"],["marketing.assets","Assets"],["marketing.ideation","Ideation"],["marketing.tasks","Task Management"],
  ["marketing.team","Team directory"],["marketing.chats","Chats"],["marketing.comments","Comments"],["marketing.operation_log","Operation Log"],
  ["marketing.competition","Competition"],["marketing.link_tracker","Link Tracker"],["marketing.engagement","Engagement"],
  ["marketing.performance","Performance"],["marketing.reports","Reports"],["marketing.campaign","Legacy Campaign"],["marketing.outsource","Legacy Outsource Team"],
  ["marketing.post_today","Post Today"],["marketing.website","Website"],["marketing.promotions","Promotions, points & referrals"],
 ]},
 {label:"Website",pages:[["website.bookings","Website bookings, customer details and payments"]]},
 {label:"UGC",pages:[["marketing.ugc","UGC Management"],["ugc.approve","UGC approvals"],["ugc.finance","UGC financial details"]]},
 {label:"Sales",pages:[["sales.performance","Sales Performance"],["sales.pipeline","Pipeline"],["sales.itinerary","Itinerary"],["sales.crm","Customers & organisations (CRM)"]]},
 {label:"Project",pages:[["project.performance","Project Performance"],["project.operation","Operation"],["project.reports","Reports"],["project.marketing_tracks","Marketing Tracks"]]},
 {label:"Products & Pricing",pages:[["pricing.products","Products and experiences"],["pricing.costs","Cost library, supplier rates and cost breakdowns"],["pricing.prices","Price books and publishing prices"],["pricing.quotes","Simulator and quotations"],["pricing.projects","Project costing and budgets"],["pricing.profit","Margins, markup and profit"],["pricing.approve","Pricing approvals"],["pricing.settings","Pricing settings"]]},
 {label:"Settings",pages:[["settings.roles","People & access (manage access)"],["settings.connections","Connection & Sources"]]},
] as const satisfies ReadonlyArray<{label:string;pages:ReadonlyArray<readonly [PageKey,string]>}>;

export const ROLE_PERMISSIONS:Record<RolePreset,PermissionMap>={
  admin:{...all("edit"),...grant(pricingAll,"none")},
  marketing_head:preset({...grant(marketingAll,"edit"),"project.marketing_tracks":"read","sales.crm":"read"}),
  marketing_chat_admin:preset({...grant(["marketing.overview","marketing.chats","marketing.content_studio","marketing.calendar","marketing.leads","marketing.comments","marketing.engagement","marketing.reports"],"edit")}),
  marketing_outsource:preset({...grant(["marketing.content_studio","marketing.calendar","marketing.assets","marketing.tasks"],"edit"),"marketing.projects":"read","marketing.team":"read"}),
  marketing_internal:preset({"marketing.ugc":"edit",...grant(["marketing.overview","marketing.projects","marketing.exhibitions","marketing.content_studio","marketing.calendar","marketing.join_tour","marketing.ideation","marketing.tasks","marketing.team","marketing.operation_log","marketing.leads","marketing.competition","marketing.assets"],"edit"),"project.marketing_tracks":"read"}),
  sales_head:preset({"website.bookings":"edit","marketing.ugc":"edit",...grant(["sales.performance","sales.pipeline","sales.itinerary","sales.crm","marketing.leads","marketing.join_tour"],"edit")}),
  sales_staff:preset({"website.bookings":"edit","marketing.ugc":"edit","sales.performance":"read","sales.pipeline":"edit","sales.itinerary":"edit","sales.crm":"edit","marketing.leads":"read","marketing.join_tour":"read"}),
  project_head:preset({...grant(projectAll,"edit"),"marketing.calendar":"read","marketing.join_tour":"read","sales.crm":"read"}),
  project_staff:preset({"project.performance":"read","project.operation":"edit","project.reports":"read","project.marketing_tracks":"edit","marketing.calendar":"read"}),
  custom:preset({}),
};

export function normalizeRole(value:string):RolePreset{
  if((ROLE_PRESETS as readonly string[]).includes(value))return value as RolePreset;
  if(value==="owner"||value==="admin")return "admin";
  if(value==="editor")return "marketing_internal";
  return "custom";
}
export function permissionsFor(role:string,overrides?:Partial<PermissionMap>|null):PermissionMap{
  if(role==="owner")return all("edit");
  const preset=normalizeRole(role), result={...ROLE_PERMISSIONS[preset],...(overrides||{})};
  // An Admin opens and edits every page, whatever was stored on the account earlier. Supplier costs and margins are
  // the one exception: they follow what the Owner granted by name.
  if(preset==="admin")for(const key of PAGE_KEYS)if(!pricingAll.includes(key))result[key]="edit";
  if(preset==="sales_head"||preset==="sales_staff"){
    const pipeline=result["sales.pipeline"];
    if(!overrides || !Object.hasOwn(overrides,"website.bookings")) result["website.bookings"]=pipeline;
    if(pipeline==="none" || (pipeline==="read" && result["website.bookings"]==="edit")) result["website.bookings"]=pipeline;
  }
  return result;
}
export function canView(permissions:Partial<PermissionMap>|null|undefined,key:PageKey){return permissions?.[key]==="read"||permissions?.[key]==="edit";}
export function canEdit(permissions:Partial<PermissionMap>|null|undefined,key:PageKey){return permissions?.[key]==="edit";}

// Keep the personal fallback separate from stored team grants.
export function personalWorkAccess(role:string, permissions:PermissionMap, scope:unknown){
 const pages:Record<string,string[]> = {
  marketing_internal:['marketing.tasks','marketing.content_studio'], marketing_head:['marketing.tasks','marketing.content_studio'],
  sales_staff:['sales.pipeline','sales.itinerary','marketing.tasks'], sales_head:['sales.pipeline','sales.itinerary','marketing.tasks'],
  project_head:['project.operation','project.marketing_tracks'], project_staff:['project.operation','project.marketing_tracks']
 };
 if(scope!==null || !Object.hasOwn(pages,role) || !['read','edit'].includes(permissions.overview) || permissions['workspace.tasks']!=='none')return permissions;
 const levels=pages[role].map(key=>permissions[key as keyof PermissionMap]);
 const level=levels.includes('edit')?'edit':levels.includes('read')?'read':null;
 if(!level)return permissions;
 return {...permissions,'workspace.tasks':level,__personalOnly:true} as PermissionMap;
}
