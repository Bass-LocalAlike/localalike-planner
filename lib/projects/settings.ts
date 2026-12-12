import { PROJECT_SECTIONS, projectSections, type CategoryCatalog, type ProjectSection } from './category-catalog';
export const PROJECT_DEPARTMENTS = ['Marketing','Project','Sales','Operations','Finance','Central','Local Aroi','Local Alot','Executive'] as const;
export type ProjectSettings = {categoryId:string;managerEmail:string;department:string;supportingDepartments:string[];clientRef:string;communityRefs:string[];province:string;sections:ProjectSection[]};
export type ProjectSettingsRecord = {revision:number;settings:ProjectSettings;history:Array<{at:string;actor:string;requestId:string;before:ProjectSettings;after:ProjectSettings}>};
export const defaultProjectSettings = (categoryId=''):ProjectSettings => ({categoryId,managerEmail:'',department:'',supportingDepartments:[],clientRef:'',communityRefs:[],province:'',sections:[...PROJECT_SECTIONS]});
export function validateProjectSettings(raw:unknown,catalog:CategoryCatalog,before:ProjectSettings){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Project details required.');
 const input=raw as Record<string,unknown>;
 const text=(key:string,max=180)=>{const value=input[key];if(typeof value!=='string'||value.length>max)throw Error('Check '+key+'.');return value.trim();};
 const list=(key:string,max=30)=>{const value=input[key];if(!Array.isArray(value)||value.length>max||value.some(v=>typeof v!=='string'||!v||v.length>180)||new Set(value).size!==value.length)throw Error('Check '+key+'.');return value as string[];};
 const categoryId=text('categoryId',80),category=catalog.categories.find(c=>c.id===categoryId);
 if(categoryId&&(!category||category.archived&&categoryId!==before.categoryId))throw Error('Choose an active project category.');
 const managerEmail=text('managerEmail').toLowerCase(),department=text('department',40),supportingDepartments=list('supportingDepartments',PROJECT_DEPARTMENTS.length);
 if(managerEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(managerEmail))throw Error('Choose a valid project manager email.');
 if(department&&!(PROJECT_DEPARTMENTS as readonly string[]).includes(department)||supportingDepartments.some(d=>!(PROJECT_DEPARTMENTS as readonly string[]).includes(d)||d===department))throw Error('Choose distinct responsible and supporting departments.');
 return {categoryId,managerEmail,department,supportingDepartments,clientRef:text('clientRef'),communityRefs:list('communityRefs'),province:text('province',100),sections:projectSections(list('sections',PROJECT_SECTIONS.length))};
}
