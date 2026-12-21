import {COMPANY_MODULES,COMPANY_PATHS} from '../company/modules';
import {canView,type PageKey,type PermissionMap} from '../page-permissions';
import {entries,type Dataset} from '../studio/model';
export type HelpGuide={title:string;description:string;href:string;permission:PageKey;terms:string};
export const HELP_GUIDES:HelpGuide[]=[
 ...Object.entries(COMPANY_MODULES).filter(([key])=>key!=='overview').map(([module,m])=>({title:m.title,description:m.description,href:COMPANY_PATHS[module],permission:m.key,terms:m.title+' '+m.description})),
 {title:'Content & publishing',description:'Open a content record to review its assets, approval and publishing controls. Check saved publishing results before retrying.',href:'/studio?types=Content',permission:'marketing.content_studio',terms:'content post publish facebook instagram graphic asset caption review'},
 {title:'Projects & campaigns',description:'Open the project to coordinate its team, linked creators, tasks and saved progress.',href:'/studio?types=Projects',permission:'marketing.projects',terms:'project campaign team creator'},
 {title:'Join tours',description:'Open a tour project to review its planning records and linked work.',href:'/studio?types=Join-Tour',permission:'marketing.join_tour',terms:'join tour trip departure booking'},
 {title:'Exhibitions',description:'Find exhibition projects and their linked coordination records.',href:'/studio?types=Exhibitions',permission:'marketing.exhibitions',terms:'exhibition booth event'},
 {title:'Tasks',description:'Find assignments, owners, deadlines and saved status. AI task messages remain asynchronous.',href:'/studio?types=Tasks',permission:'marketing.tasks',terms:'task assign deadline status blocked waiting agent'},
 {title:'Ideas whiteboard',description:'Your private brainstorming boards: sticky notes, images, links and templates.',href:'/ideation',permission:'overview',terms:'ideas ideation brainstorm whiteboard board sticky notes mind map moodboard'},
 {title:'Tracking links & QR codes',description:'Create or review tracking links, their association, QR export and recorded visits.',href:'/tools/links',permission:'overview',terms:'link tracker qr utm clicks url'},
 {title:'Team directory',description:'Manage people and responsibilities. Sign-in rights remain controlled by People & Access.',href:'/people',permission:'marketing.team',terms:'team member person contact email'},
 {title:'People & access',description:'Review who may enter the site and which pages they can view or edit.',href:'/people?tab=access',permission:'settings.roles',terms:'role access permission invite login rights'},
 {title:'Connections & sources',description:'Inspect existing connected sources and their configuration. A saved connection is not proof that every integration has completed.',href:'/connections',permission:'settings.connections',terms:'connection source sync database integration'},
 {title:'Sales pipeline',description:'Open the sales pipeline to inspect its saved opportunities and workflow.',href:'/pipeline',permission:'sales.pipeline',terms:'sales pipeline opportunity lead deal'},
 {title:'UGC & creators',description:'Review creator-related UGC records and their existing approval controls.',href:'/ugc',permission:'marketing.ugc',terms:'ugc creator influencer outsource'},
];
const stop=new Set(['how','what','where','when','why','can','could','do','does','i','we','you','the','a','an','is','are','to','of','for','in','on','my','our','please','find','show','me','about','with','and']);
export function helpTokens(query:string){return (query.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(t=>!stop.has(t));}
export function helpMatch(text:string,tokens:string[]){const value=text.toLocaleLowerCase();return tokens.length>0&&tokens.every(t=>value.includes(t));}
export function permittedGuides(permissions:PermissionMap,query:string){const tokens=helpTokens(query);return HELP_GUIDES.filter(g=>canView(permissions,g.permission)&&(!tokens.length||tokens.some(t=>(g.title+' '+g.terms).toLocaleLowerCase().includes(t)))).map(g=>({title:g.title,description:g.description,href:g.href}));}
const categoryKey:Record<string,PageKey>={Content:'marketing.content_studio',Tasks:'marketing.tasks',Projects:'marketing.projects',Exhibitions:'marketing.exhibitions','Join-Tour':'marketing.join_tour'};
export function helpSheets(permissions:PermissionMap){return [...(canView(permissions,'marketing.content_studio')?['Planner']:[]),...(canView(permissions,'marketing.tasks')?['Tracker']:[]),...(['marketing.projects','marketing.exhibitions','marketing.join_tour'].some(key=>canView(permissions,key as PageKey))?['Project']:[])];}
export function helpRecords(data:Dataset,permissions:PermissionMap,query:string){const tokens=helpTokens(query);return entries(data).filter(e=>canView(permissions,categoryKey[e.category])&&helpMatch(e.record.id+' '+e.title,tokens)).slice(0,20).map(e=>({id:e.record.id,title:e.title,kind:e.category,status:e.status||'Not set',href:'/studio?types='+encodeURIComponent(e.category)+'&item='+encodeURIComponent(e.source+':'+e.record.id)+(e.source==='Project'?'&project='+encodeURIComponent(e.record.id):'')}));}
