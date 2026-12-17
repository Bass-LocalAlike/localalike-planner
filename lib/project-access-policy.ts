import {PAGE_KEYS,type PermissionMap} from './page-permissions';
export type ProjectScope=string[]|null;
// Absence means legacy page access; malformed restrictions fail closed.
export function projectScope(raw:Record<string,unknown>|null):ProjectScope{
 if(!raw||!Object.prototype.hasOwnProperty.call(raw,'__projectIds'))return null;
 const ids=raw.__projectIds;
 return Array.isArray(ids)&&ids.every(id=>typeof id==='string'&&/^PRJ[\w-]+$/.test(id))?[...new Set(ids)]:[];
}
export function scopedPermissions(permissions:PermissionMap,scope:ProjectScope):PermissionMap{
 if(scope===null)return permissions;
 return Object.fromEntries(PAGE_KEYS.map(key=>[key,key==='marketing.projects'?permissions[key]:'none'])) as PermissionMap;
}
export function allowsProject(scope:ProjectScope,id:string){return scope===null||scope.includes(id);}

export function editorSections(ids:string[],project:string){
 const edit=ids.includes(project);
 return {edit,kpis:!edit,budget:!edit};
}
export function conflictingEditorRights(map:Partial<PermissionMap>){
 return (['marketing.projects','workspace.projects','finance.budgets','finance.expenses','finance.invoices','settings.roles'] as const)
  .some(key=>map[key]==='read'||map[key]==='edit');
}
