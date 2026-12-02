import {pageAccess} from './access';
import {callStudio} from './studio/server';
import {projectCategory,value,type Dataset,type Source} from './studio/model';
import {linkAssociationChoices} from './link-associations';
export async function availableLinkAssociations(email:string){
 const [content,project,tour,exhibition]=await Promise.all(['marketing.content_studio','marketing.projects','marketing.join_tour','marketing.exhibitions'].map(key=>pageAccess(email,key as Parameters<typeof pageAccess>[1])));
 const sheets:Source[]=[];if(content.view)sheets.push('Planner');if(project.view||tour.view||exhibition.view)sheets.push('Project');if(exhibition.view)sheets.push('Exhibition');if(!sheets.length)return [];
 const data=await callStudio({action:'v4.studio',sheets}) as unknown as Dataset;
 if(data.tables.Project){const table=data.tables.Project;data.tables.Project={...table,rows:table.rows.filter(row=>{const category=projectCategory(value(table,row,'Project Type'));return category==='Projects'?project.view:category==='Join-Tour'?tour.view:category==='Exhibitions'?exhibition.view:false;})};}
 return linkAssociationChoices(data);
}
