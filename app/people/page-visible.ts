// The one rule for "does this person see this page in the menu". The live sidebar and the access preview both call it.
import {futurePages} from '../navigation/company-menu';
import {canView,type PageKey,type PermissionMap} from '@/lib/page-permissions';
import {mayUseLinks} from '@/lib/links/model';

export const PAGE_KEY_BY_PAGE:Record<string,PageKey>={"AI Workforce":"marketing.tasks","KPI Performance":"marketing.performance",...Object.fromEntries(futurePages.map(([page,,key])=>[page,key])) as Record<string,PageKey>,"UGC Management":"marketing.ugc",Studio:"marketing.calendar",Overview:"overview","Marketing Overview":"marketing.overview","Projects & Campaigns":"marketing.projects","Exhibitions & Booths":"marketing.exhibitions","Task Management":"marketing.tasks","Team Management":"marketing.team","Operation Log":"marketing.operation_log",Engagement:"marketing.engagement",Reports:"marketing.reports",Chats:"marketing.chats",Campaign:"marketing.campaign",Planner:"marketing.content_studio","Outsource Team":"marketing.outsource","Marketing Calendar":"marketing.calendar","Tour Programs":"sales.pipeline","Join Tour":"sales.pipeline",Ideation:"marketing.ideation",Competition:"marketing.competition","Get Reports":"marketing.reports","Assign to Marketing":"marketing.assign","Post Today":"marketing.post_today","Link Tracker":"marketing.link_tracker",Comments:"marketing.comments",Performance:"marketing.performance",Assets:"marketing.assets","Sales Performance":"sales.performance","Sales Pipeline":"sales.pipeline",Itinerary:"sales.itinerary","Project Performance":"project.performance",Operation:"project.operation","Operations Itinerary":"project.operation","Project Reports":"project.reports","Marketing Tracks":"project.marketing_tracks",Roles:"settings.roles",Connections:"settings.connections"};
const STUDIO:PageKey[]=["marketing.content_studio","marketing.tasks","marketing.projects","marketing.exhibitions","marketing.join_tour","marketing.calendar"];
/** Each part of Products & Pricing has its own right, and any one of them opens the page. */
const PRICING:PageKey[]=['pricing.products','pricing.costs','pricing.prices','pricing.quotes','pricing.projects','pricing.profit','pricing.approve','pricing.settings'];
/** People & Access holds the directory and the access list, so any one of its three rights opens it. */
const PEOPLE:PageKey[]=["marketing.team","people.directory","settings.roles"];
/** For site Admins (Owner and Admin) alone. No page right opens these, so they are never a page someone can be given. */
export const ADMIN_PAGES:readonly string[]=['Audit Log'];
export const adminPageVisible=(role:string|null|undefined,page:string)=>(role==='owner'||role==='admin')&&ADMIN_PAGES.includes(page);
export function pageVisible(permissions:Partial<PermissionMap>|null|undefined,page:string){
 if(ADMIN_PAGES.includes(page))return false;
 if(page==="Tour Programs")return (['marketing.website','operations.bookings','project.operation','sales.itinerary','sales.pipeline','finance.invoices','finance.budgets'] as PageKey[]).some(key=>canView(permissions,key));
 if(page==="My Team Tasks" &&permissions&&"__personalOnly" in permissions && !("__salesProgramTeam" in permissions && permissions.__salesProgramTeam===true))return false;
 /** Links & QR and Ideas are personal tools: every staff account with any page right may use them. */
 if(page==="Link Tracker"||page==="Ideation")return mayUseLinks(permissions);
 if(page==="Products & Pricing")return PRICING.some(key=>canView(permissions,key));
 if(page==="Studio")return STUDIO.some(key=>canView(permissions,key));
 if(page==="Team Management")return PEOPLE.some(key=>canView(permissions,key));
 return canView(permissions,PAGE_KEY_BY_PAGE[page]);
}
