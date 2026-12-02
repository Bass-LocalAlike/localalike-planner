import {pageAccess} from './access';
import {callStudio} from './studio/server';
import {projectCategory,value,type Dataset,type Source} from './studio/model';
import {linkAssociationChoices} from './link-associations';
export async function availableLinkAssociations(email:string){
 const [content,project]=await Promise.all(['marketing.content_studio','marketing.projects'].map(key=>pageAccess(email,key as Parameters<typeof pageAccess>[1])));
 const sheets:Source[]=[];if(content.view)sheets.push('Planner');if(project.view)sheets.push('Project');if(!sheets.length)return [];
 const data=await callStudio({action:'v4.studio',sheets}) as unknown as Dataset;
 if(data.tables.Project){const table=data.tables.Project;table.rows=table.rows.filter(row=>projectCategory(value(table,row,'Project Type'))==='Projects');}
 return linkAssociationChoices(data);
}
