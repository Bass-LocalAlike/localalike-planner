import type {WorkDepartment} from './model';
const aliases:Record<string,WorkDepartment>={'marketing':'marketing','sales':'sales','operations':'operations','operation':'operations','central':'central','central team':'central','projects':'projects','project':'projects','project teams':'projects','project team':'projects','executive':'executive','c-levels':'executive','finance':'finance','local aroi':'local-aroi','local-aroi':'local-aroi','local alot':'local-alot','local-alot':'local-alot'};
/** A department as written in a profile or directory entry ("Central Team", "operation") → its id. */
export const departmentAlias=(text:string|undefined):WorkDepartment|undefined=>aliases[(text||'').trim().toLowerCase()];
/** Membership comes from saved identity, never the pages someone is allowed to browse. */
export function resolveTeamDepartments(email:string,role:string|null,people:Array<{status:string;fields:Record<string,string>}>):WorkDepartment[]{
 const roleDepartment=role?.startsWith('marketing_')?'marketing':role?.startsWith('sales_')?'sales':role?.startsWith('project_')?'projects':undefined;
 const matches=people.filter(p=>p.fields.email?.trim().toLowerCase()===email.trim().toLowerCase());
 if(matches.length){if(matches.length!==1||!['active','away'].includes(matches[0].status.trim().toLowerCase()))return [];const department=aliases[matches[0].fields.department?.trim().toLowerCase()];return department&&(department===roleDepartment||role==='admin'||role==='owner')?[department]:[];}
 return roleDepartment?[roleDepartment]:[];
}

/** Descriptive directory affiliation alone never grants team-wide viewing. */
export function directoryDepartment(email:string,people:Array<{status:string;fields:Record<string,string>}>):WorkDepartment|undefined{const matches=people.filter(p=>p.fields.email?.trim().toLowerCase()===email.trim().toLowerCase());return matches.length===1&&['active','away'].includes(matches[0].status.trim().toLowerCase())?aliases[matches[0].fields.department?.trim().toLowerCase()]:undefined;}
