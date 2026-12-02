import {projectCategory,value,type Dataset} from './studio/model';
export type LinkAssociation={type:'content'|'project';id:string;row:number;title:string;campaign:string;channel:string;destination:string};
export function linkAssociationChoices(data:Dataset):LinkAssociation[]{
 const result:LinkAssociation[]=[];
 for(const source of ['Planner','Project'] as const){const table=data.tables[source];if(!table)continue;
 for(const row of table.rows){if(!row.id||table.rows.filter(r=>r.id===row.id).length!==1)continue;
 const get=(name:string)=>value(table,row,name),content=source==='Planner',status=get(content?'Prior/Status':'Status').trim().toLowerCase();
 if(content?['posted','published'].includes(status):status!=='active'||!projectCategory(get('Project Type')))continue;
 result.push({type:content?'content':'project',id:row.id,row:row.row,title:get(content?'Topic / Campaign':'Project Name')||row.id,campaign:get(content?'Project':'Project Name'),channel:content?get('Platform'):'',destination:content?get('Call to Action'):''});
 }}return result;
}
export function chooseLinkAssociation(body:Record<string,unknown>,choices:LinkAssociation[]):LinkAssociation|null{
 const type=body.associationType,id=body.associationId;
 if(type===undefined&&id===undefined&&!body.plannerRow||type==='none'&&!id&&!body.plannerRow)return null;
 const found=type===undefined&&id===undefined?choices.filter(c=>c.type==='content'&&c.row===Number(body.plannerRow)):choices.filter(c=>c.type===type&&c.id===id);
 if(found.length!==1)throw Error('Choose unposted content, an active project, or No association. The selected record may have changed or is unavailable.');
 if(type!==undefined&&body.plannerRow&&!(found[0].type==='content'&&found[0].row===Number(body.plannerRow)))throw Error('Choose only one association.');
 return found[0];
}
