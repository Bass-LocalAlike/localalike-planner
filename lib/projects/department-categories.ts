import type {ProjectCategory} from './category-catalog';

type Categorized=Pick<ProjectCategory,'id'|'order'|'department'|'parent'>&{archived?:boolean};

/** One shared Projects page serves every department; only its title and categories change. */
export const projectsPageTitle=(department:string)=>'Projects of '+(department||'Marketing')+' Department';

/** A department's own key categories: top-level, active, and filed under that department. */
export function departmentCategories<T extends Categorized>(categories:readonly T[],department:string):T[]{
 return categories.filter(c=>!c.parent&&!c.archived&&c.department===department).sort((a,b)=>a.order-b.order);
}

/**
 * Categories offered when a department adds a project: its own key categories, else the shared ones
 * (no department), else every active key category. The folder the person is in always stays offered.
 */
export function newProjectCategories<T extends Categorized>(categories:readonly T[],department:string,current=''):T[]{
 const keys=categories.filter(c=>!c.parent&&!c.archived).sort((a,b)=>a.order-b.order);
 const own=keys.filter(c=>c.department===department),shared=keys.filter(c=>!c.department);
 const list=own.length?own:shared.length?shared:keys;
 const chosen=current&&!list.some(c=>c.id===current)?keys.find(c=>c.id===current):undefined;
 return chosen?[chosen,...list]:list;
}

/** Moves one project to another key category through the same project-settings save the editor uses. */
export async function saveProjectCategory(projectId:string,kind:string,categoryId:string){
 const url='/api/studio/project-settings?'+new URLSearchParams({project:projectId,kind});
 const loaded=await fetch(url,{cache:'no-store'}).then(async r=>{const json=await r.json().catch(()=>({})) as {record?:{revision:number;settings:Record<string,unknown>};error?:string};if(!r.ok||!json.record)throw Error(json.error||'Project details unavailable.');return json.record;});
 const {subcategoryId:_sub,...settings}=loaded.settings;void _sub;
 const response=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'save',requestId:crypto.randomUUID(),revision:loaded.revision,settings:{...settings,categoryId}})});
 const json=await response.json().catch(()=>({})) as {error?:string};
 if(!response.ok)throw Error(json.error||'Category could not be changed.');
}
