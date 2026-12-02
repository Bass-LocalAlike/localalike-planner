import {ongoing} from './studio/project-scope';
import {projectCategory,value,type Dataset} from './studio/model';
export type LinkAssociation={type:'content'|'project'|'join-tour'|'exhibition';id:string;row:number;title:string;campaign:string;channel:string;destination:string};
export function linkAssociationChoices(data:Dataset):LinkAssociation[]{
 const normalized=(s:string)=>s.normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g,'').trim().toLowerCase();
 const done=new Set(['posted','published','complete','completed','done','finished','closed','cancel','cancelled','canceled','archived','ลงแล้ว','ยกเลิก',...(data.completedStatuses||[]).map(normalized)]);
 const result:LinkAssociation[]=[];
 for(const source of ['Planner','Project','Exhibition'] as const){const table=data.tables[source];if(!table)continue;
 for(const row of table.rows){if(!row.id||table.rows.filter(r=>r.id===row.id).length!==1)continue;
 const get=(name:string)=>value(table,row,name),content=source==='Planner',status=get(content?'Prior/Status':'Status').trim().toLowerCase();
 const lifecycle=normalized(status);
 const publishedLink=content&&['FB Post','IG Post'].some(field=>/^https?:\/\//i.test(get(field).trim()));
 // Use the same project category and ongoing semantics as Studio's project picker.
 const category=content?'Content':source==='Exhibition'?'Exhibitions':projectCategory(get('Project Type'));
 const title=get(content?'Topic / Campaign':source==='Exhibition'?'Event / Exhibition Name':'Project Name')||row.id;
 if(content?(done.has(lifecycle)||publishedLink):!category||!ongoing(lifecycle))continue;
 result.push({type:content?'content':category==='Join-Tour'?'join-tour':category==='Exhibitions'?'exhibition':'project',id:row.id,row:row.row,title,campaign:content?get('Project'):title,channel:content?get('Platform'):'',destination:content?get('Call to Action'):''});
 }}return result;
}
export function chooseLinkAssociation(body:Record<string,unknown>,choices:LinkAssociation[]):LinkAssociation|null{
 const type=body.associationType,id=body.associationId;
 if(type===undefined&&id===undefined&&!body.plannerRow||type==='none'&&!id&&!body.plannerRow)return null;
 const found=type===undefined&&id===undefined?choices.filter(c=>c.type==='content'&&c.row===Number(body.plannerRow)):choices.filter(c=>c.type===type&&c.id===id);
 if(found.length!==1)throw Error('Choose unfinished content, an ongoing project, tour or exhibition, or No association. The selected record may have changed or is unavailable.');
 if(type!==undefined&&body.plannerRow&&!(found[0].type==='content'&&found[0].row===Number(body.plannerRow)))throw Error('Choose only one association.');
 return found[0];
}
