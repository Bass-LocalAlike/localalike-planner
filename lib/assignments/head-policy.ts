import type {Department} from './model';
export const ACCEPTANCE_DEPARTMENTS:ReadonlyArray<{id:Department;label:string}>=[{id:'executive',label:'C-Levels'},{id:'marketing',label:'Marketing'},{id:'central',label:'Central Team'},{id:'sales',label:'Sales'},{id:'operations',label:'Operations'},{id:'projects',label:'Project Teams'}];
export function parseAcceptanceDepartments(value:unknown):Department[]{if(!Array.isArray(value)||value.length>6||value.some(id=>!ACCEPTANCE_DEPARTMENTS.some(d=>d.id===id)))throw Error('Choose valid departments.');return ACCEPTANCE_DEPARTMENTS.map(d=>d.id).filter(id=>value.includes(id));}
export function suggestedHeadDepartments(role:string):Department[]{return role==='marketing_head'?['marketing']:role==='sales_head'?['sales']:role==='project_head'?['projects']:[];}
export type HeadPolicyView={email:string;name:string;revision:number;departments:Department[];effective:boolean;eligible:boolean;reason:string;role:string};
