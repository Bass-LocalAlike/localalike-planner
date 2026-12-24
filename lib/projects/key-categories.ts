import type {ProjectCategory} from './category-catalog';

export type KeyCategoryLink={id:string;name:string;count:number;icon?:string};
export type KeyCategoryMenu=Record<string,KeyCategoryLink[]>;

/** A key category is a top-level project category. Sub-categories name a key category as their parent. */
export const isKeyCategory=(category:Pick<ProjectCategory,'parent'>)=>!category.parent;
export function subcategoriesOf(categories:readonly ProjectCategory[],keyId:string,keep=''){
 return categories.filter(c=>c.parent===keyId&&(!c.archived||c.id===keep)).sort((a,b)=>a.order-b.order);
}
/** The key category a project belongs to, whether it was filed under the key category or one of its sub-categories. */
export function keyCategoryId(categories:readonly ProjectCategory[],categoryId:string){
 const category=categories.find(c=>c.id===categoryId);
 return category?.parent||category?.id||'';
}

/**
 * Key categories appear by themselves under each department's projects in the menu:
 * every active key category that belongs to the department, and every shared key category
 * that at least one of the department's projects (as lead department) uses.
 * Counts cover only the projects the person can already see.
 */
export function keyCategoryMenu(categories:readonly ProjectCategory[],projects:ReadonlyArray<{department:string;categoryId:string;subcategoryId?:string}>):KeyCategoryMenu{
 const menu:KeyCategoryMenu={};
 const keys=categories.filter(c=>isKeyCategory(c)&&!c.archived).sort((a,b)=>a.order-b.order);
 const counts=new Map<string,number>();
 for(const project of projects){
  if(!project.department)continue;
  const key=keyCategoryId(categories,project.categoryId);
  if(key)counts.set(project.department+'\u0000'+key,(counts.get(project.department+'\u0000'+key)||0)+1);
 }
 const departments=new Set([...keys.map(c=>c.department||'').filter(Boolean),...projects.map(p=>p.department).filter(Boolean)]);
 for(const department of departments){
  const links=keys.flatMap(c=>{
   const count=counts.get(department+'\u0000'+c.id)||0;
   return c.department===department||!c.department&&count>0?[{id:c.id,name:c.name,count,...(c.icon?{icon:c.icon}:{})}]:[];
  });
  if(links.length)menu[department]=links;
 }
 return menu;
}
