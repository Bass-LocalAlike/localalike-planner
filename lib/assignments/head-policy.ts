import type {Department} from './model';
export const ACCEPTANCE_DEPARTMENTS:ReadonlyArray<{id:Department;label:string}>=[{id:'executive',label:'C-Levels'},{id:'marketing',label:'Marketing'},{id:'central',label:'Central Team'},{id:'sales',label:'Sales'},{id:'operations',label:'Operations'},{id:'projects',label:'Project Teams'},{id:'finance',label:'Finance'},{id:'local-aroi',label:'Local Aroi'},{id:'local-alot',label:'Local Alot'}];
export function parseAcceptanceDepartments(value:unknown):Department[]{if(!Array.isArray(value)||value.length>ACCEPTANCE_DEPARTMENTS.length||value.some(id=>!ACCEPTANCE_DEPARTMENTS.some(d=>d.id===id)))throw Error('Choose valid departments.');return ACCEPTANCE_DEPARTMENTS.map(d=>d.id).filter(id=>value.includes(id));}
export function suggestedHeadDepartments(role:string):Department[]{return role==='marketing_head'?['marketing']:role==='sales_head'?['sales']:role==='project_head'?['projects']:[];}
/** A department has at most this many leads (heads). */
export const MAX_DEPARTMENT_LEADS=2;
/** The first department this save would push past the lead limit, or ''. Departments the person already leads never count against them. */
export function leadLimitReached(next:readonly Department[],before:readonly Department[],others:ReadonlyArray<readonly Department[]>):string{
 for(const id of next){if(before.includes(id))continue;if(others.filter(list=>list.includes(id)).length>=MAX_DEPARTMENT_LEADS)return ACCEPTANCE_DEPARTMENTS.find(d=>d.id===id)?.label||id;}
 return '';
}
export type HeadPolicyView={email:string;name:string;revision:number;departments:Department[];effective:boolean;eligible:boolean;reason:string;role:string};
