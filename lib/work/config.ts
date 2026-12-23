import type {PageKey} from '../page-permissions';
import type {WorkDepartment} from './model';
export const WORK_VIEWS:Record<string,{page:string;title:string;permission:PageKey;department?:WorkDepartment;sources:readonly string[]}>= {
 team:{page:'My Team Tasks',title:'My team’s tasks',permission:'workspace.tasks',sources:['marketing','operations','projects']},
 requests:{page:'My Requests',title:'Requests I sent',permission:'workspace.tasks',sources:[]},
 approvals:{page:'My Approvals',title:'Approvals',permission:'workspace.approvals',sources:[]},
 personal:{page:'My Tasks',title:'My work',permission:'workspace.tasks',sources:['marketing','sales','itineraries','operations','company']},
 marketing:{page:'Marketing Work Hub',title:'Marketing work',permission:'marketing.tasks',department:'marketing',sources:['marketing']},
 sales:{page:'Sales Work Hub',title:'Sales work',permission:'sales.pipeline',department:'sales',sources:['sales']},
 operations:{page:'Operations Work Hub',title:'Operations work',permission:'operations.bookings',department:'operations',sources:['itineraries','operations','company']},
 projects:{page:'Project Work Hub',title:'Project work',permission:'project.operation',department:'projects',sources:['projects']},
 finance:{page:'Finance Work Hub',title:'Finance work',permission:'finance.expenses',department:'finance',sources:['company']},
 'local-aroi':{page:'Local Aroi Work Hub',title:'Local Aroi work',permission:'workspace.tasks',department:'local-aroi',sources:[]},
 'local-alot':{page:'Local Alot Work Hub',title:'Local Alot work',permission:'workspace.tasks',department:'local-alot',sources:[]},
 central:{page:'Central Work Hub',title:'Central Team work',permission:'resources.documents',department:'central',sources:['company']},
 executive:{page:'Executive Work Hub',title:'Company work',permission:'executive.dashboard',department:'executive',sources:['marketing','sales','itineraries','operations','company']},
};
export const workViewForPage=(page:string)=>Object.keys(WORK_VIEWS).find(key=>WORK_VIEWS[key].page===page);
