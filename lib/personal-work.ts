import type {PermissionMap} from './page-permissions';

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
