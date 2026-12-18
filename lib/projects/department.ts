import type {ProjectCategory} from './category-catalog';
import type {ProjectSettings} from './settings';

// Legacy records can have a category but no responsible department.
const projectTeamCategories=new Set(['community-development','government-funded','corporate-csr','research-education']);
export function projectTeamCategory(category:Pick<ProjectCategory,'id'>){
 return projectTeamCategories.has(category.id);
}
export function inProjectTeams(settings:Pick<ProjectSettings,'categoryId'|'department'>|undefined){
 if(!settings?.categoryId||['marketing','exhibition-event'].includes(settings.categoryId))return false;
 return settings.department?settings.department==='Project':projectTeamCategory({id:settings.categoryId});
}
