import { validateImportantDates, validateKpiHighlight, type ImportantDate, type KpiHighlight } from './important-dates';
import { PROJECT_SECTIONS, projectSections, type CategoryCatalog, type ProjectSection } from './category-catalog';
export const PROJECT_DEPARTMENTS = ['Marketing','Project','Sales','Operations','Finance','Central','Local Aroi','Local Alot','Executive'] as const;
export type ProjectMilestone={id:string;title:string;start:string;due:string;actual:string;status:'Planned'|'In progress'|'Done'|'Cancelled';taskRef:string;ownerEmail:string;evidence:string;deliverable:string};
export type ProjectDocument={id:string;title:string;url:string;kind:string};
export type ProjectSettings = {categoryId:string;subcategoryId?:string;managerEmail:string;department:string;supportingDepartments:string[];clientRef:string;communityRefs:string[];province:string;sections:ProjectSection[];milestones?:ProjectMilestone[];partnerNames?:string[];links?:string[];documents?:ProjectDocument[];importantDates?:ImportantDate[];kpiHighlight?:KpiHighlight|null};
export type ProjectSettingsRecord = {revision:number;settings:ProjectSettings;history:Array<{at:string;actor:string;requestId:string;before:ProjectSettings;after:ProjectSettings}>};
export const defaultProjectSettings = (categoryId=''):ProjectSettings => ({categoryId,managerEmail:'',department:'',supportingDepartments:[],clientRef:'',communityRefs:[],province:'',milestones:[],links:[],documents:[],sections:[...PROJECT_SECTIONS]});
export function validateProjectSettings(raw:unknown,catalog:CategoryCatalog,before:ProjectSettings){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Project details required.');
 const input=raw as Record<string,unknown>;
 const text=(key:string,max=180)=>{const value=input[key];if(typeof value!=='string'||value.length>max)throw Error('Check '+key+'.');return value.trim();};
 const list=(key:string,max=30)=>{const value=input[key];if(!Array.isArray(value)||value.length>max||value.some(v=>typeof v!=='string'||!v||v.length>180)||new Set(value).size!==value.length)throw Error('Check '+key+'.');return value as string[];};
 const categoryId=text('categoryId',80),category=catalog.categories.find(c=>c.id===categoryId);
 if(categoryId&&(!category||category.archived&&categoryId!==before.categoryId))throw Error('Choose an active project category.');
 if(category?.parent&&categoryId!==before.categoryId)throw Error('Choose a key category, then its sub-category.');
 // A sub-category always sits under the project's key category.
 const subcategoryId=input.subcategoryId===undefined?(categoryId===before.categoryId?before.subcategoryId||'':''):text('subcategoryId',80),subcategory=catalog.categories.find(c=>c.id===subcategoryId);
 if(subcategoryId&&(!subcategory||subcategory.parent!==categoryId||subcategory.archived&&subcategoryId!==before.subcategoryId))throw Error('Choose an active sub-category of the project category.');
 const managerEmail=text('managerEmail').toLowerCase(),department=text('department',40),supportingDepartments=list('supportingDepartments',PROJECT_DEPARTMENTS.length);
 if(managerEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(managerEmail))throw Error('Choose a valid project manager email.');
 // A project keeps one lead department once it has one; supporting departments are any number of others.
 if(!department&&before.department)throw Error('Choose the lead department. A project always belongs to one.');
 if(department&&!(PROJECT_DEPARTMENTS as readonly string[]).includes(department)||supportingDepartments.some(d=>!(PROJECT_DEPARTMENTS as readonly string[]).includes(d)||d===department))throw Error('Choose distinct responsible and supporting departments.');
 const milestones=validateMilestones(input.milestones??before.milestones??[]),documents=validateDocuments(input.documents??before.documents??[]);
 const links=input.links===undefined?before.links||[]:list('links',100);
 const importantDates=validateImportantDates(input.importantDates??before.importantDates??[]),kpiHighlight=validateKpiHighlight(input.kpiHighlight===undefined?before.kpiHighlight:input.kpiHighlight);
 const partnerNames=input.partnerNames===undefined?before.partnerNames:list('partnerNames',100);
 return {...(partnerNames?{partnerNames}:{}),...(subcategoryId?{subcategoryId}:{}),importantDates,kpiHighlight,milestones,documents,links,categoryId,managerEmail,department,supportingDepartments,clientRef:text('clientRef'),communityRefs:list('communityRefs'),province:text('province',100),sections:projectSections(list('sections',PROJECT_SECTIONS.length))};
}

function string(value:unknown,max=500){if(typeof value!=='string'||value.length>max)throw Error('Check the project field.');return value.trim();}
function date(value:unknown){const v=string(value,10);if(v&&(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+'T12:00:00Z'))||new Date(v+'T12:00:00Z').toISOString().slice(0,10)!==v))throw Error('Choose a valid date.');return v;}
export function privateDocumentURL(value:unknown){const url=string(value,2000);if(!url)return '';const parsed=new URL(url);if(parsed.protocol!=='https:'||parsed.username||parsed.password)throw Error('Use an HTTPS document link.');return url;}
function records(value:unknown){if(!Array.isArray(value)||value.length>100||value.some(r=>!r||typeof r!=='object'||Array.isArray(r)))throw Error('Check the project records.');const ids=value.map(r=>r.id);if(ids.some(id=>typeof id!=='string'||!/^[-a-zA-Z0-9]{8,100}$/.test(id))||new Set(ids).size!==ids.length)throw Error('Use unique permanent project record IDs.');return value;}
export function validateMilestones(value:unknown):ProjectMilestone[]{return records(value).map(row=>{const start=date(row.start),due=date(row.due),actual=date(row.actual),status=string(row.status,30);if(!['Planned','In progress','Done','Cancelled'].includes(status)||start&&due&&due<start)throw Error('Check milestone dates and status.');const ownerEmail=string(row.ownerEmail,180).toLowerCase();if(ownerEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail))throw Error('Choose a valid milestone owner email.');const title=string(row.title,180);if(!title)throw Error('Name the milestone.');return {id:row.id,title,start,due,actual,status:status as ProjectMilestone['status'],taskRef:string(row.taskRef,180),ownerEmail,evidence:privateDocumentURL(row.evidence),deliverable:string(row.deliverable,2000)};});}
export function validateDocuments(value:unknown):ProjectDocument[]{return records(value).map(row=>{const title=string(row.title,180),url=privateDocumentURL(row.url);if(!title||!url)throw Error('Name the document and add its source link.');return {id:row.id,title,url,kind:string(row.kind,80)};});}
