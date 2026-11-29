import {contentProjectId} from '../studio/project-scope';
import {value,type Dataset} from '../studio/model';
export type IntegrationRow=Record<string,string|number>;
export type CreatorRef={id:string;name:string;platform:string;status:string};
export type ContentRef={id:string;title:string;status:string;date:string;platform:string;projectId:string;creatorIds:string[];deliverableId:string;warnings:string[]};
export type CollaborationRef={id:string;creatorId:string;projectId:string;name:string;status:string};
export type DeliverableRef={id:string;collaborationId:string;creatorId:string;contentId:string;platform:string;type:string;brief:string;quantity:number;dueDate:string;status:string;verification:string;verifiedBy:string;url:string;metrics:Record<string,number|null>};
export type IntegrationIndex={relationshipIssue?:string;creators:CreatorRef[];content:ContentRef[];collaborations:CollaborationRef[];deliverables:DeliverableRef[];projects:Array<{id:string;name:string;type:string;status:string}>;warnings:string[];capabilities:{creatorLinks:boolean;deliverableLinks:boolean;projectLinks:boolean;generation:boolean;publication:boolean;kpiSync:boolean};};
export const creatorIds=(input:unknown)=>Array.from(new Set(String(input||'').split(/[,;\n\s]+/).map(s=>s.trim()).filter(Boolean)));
export const formatCreatorIds=(ids:readonly string[])=>Array.from(new Set(ids)).join(', ');
const text=(r:IntegrationRow,k:string)=>String(r[k]??'').trim();
const metric=(v:unknown)=>v==null||String(v).trim()===''?null:Number.isFinite(Number(String(v).replace(/,/g,'')))?Number(String(v).replace(/,/g,'')):null;
export function uniqueRows(rows:IntegrationRow[],field:string){const counts=new Map<string,number>();for(const row of rows){const id=text(row,field);counts.set(id,(counts.get(id)||0)+1);}return rows.filter(row=>!!text(row,field)&&counts.get(text(row,field))===1);}
export function buildIntegration(data:Dataset,creators:IntegrationRow[],collaborations:IntegrationRow[],deliverables:IntegrationRow[]):IntegrationIndex{
 const warnings:string[]=[];
 for(const [rows,field] of [[creators,'Creator ID'],[collaborations,'Collaboration ID'],[deliverables,'Deliverable ID']] as const)if(uniqueRows(rows,field).length!==rows.length)warnings.push(`Missing or duplicate ${field} records are excluded from linking.`);
 const cs=uniqueRows(creators,'Creator ID').map(r=>({id:text(r,'Creator ID'),name:text(r,'Creator Name'),platform:text(r,'Primary Platform'),status:text(r,'Creator Status')}));
 const collabs=uniqueRows(collaborations,'Collaboration ID').map(r=>({id:text(r,'Collaboration ID'),creatorId:text(r,'Creator ID'),projectId:text(r,'Project ID'),name:text(r,'Experience / Tour'),status:text(r,'Collaboration Status')}));
 const ds=uniqueRows(deliverables,'Deliverable ID').map(r=>({id:text(r,'Deliverable ID'),collaborationId:text(r,'Collaboration ID'),creatorId:text(r,'Creator ID'),contentId:text(r,'Content ID'),platform:text(r,'Platform'),type:text(r,'Content Type'),brief:text(r,'Content Brief'),quantity:metric(r.Quantity)??1,dueDate:text(r,'Due Date'),status:text(r,'Status'),verification:text(r,'Verification Status'),verifiedBy:text(r,'Verified By'),url:text(r,'Content URL'),metrics:Object.fromEntries(['Views','Likes','Comments','Shares','Saves','Total Engagements','Engagement Rate (%)'].map(k=>[k,metric(r[k])]))}));
 const table=data.tables.Planner;
 const content=(table?.rows||[]).filter(row=>!!row.id&&table!.rows.filter(other=>other.id===row.id).length===1).map(row=>{
  const read=(field:string)=>value(table!,row,field),ids=creatorIds(read('Creator IDs')),deliverableId=read('UGC Deliverable ID').trim(),issues:string[]=[];
  if(ids.some(id=>!cs.some(c=>c.id===id)))issues.push('A linked creator is unavailable.');
  if(deliverableId){const d=ds.find(d=>d.id===deliverableId);if(!d)issues.push('The linked deliverable is unavailable.');else{if(d.contentId!==row.id)issues.push('The reciprocal deliverable link needs reconciliation.');if(!ids.includes(d.creatorId))issues.push('The deliverable creator is missing from Creator IDs.');}}
  return {id:row.id,title:read('Topic / Campaign'),status:read('Prior/Status'),date:row.rawDates?.['Publish Date']||read('Publish Date'),platform:read('Platform'),projectId:contentProjectId(data,row),creatorIds:ids,deliverableId,warnings:issues};
 });
 const project=data.tables.Project;
 return {creators:cs,collaborations:collabs,deliverables:ds,content,projects:(project?.rows||[]).filter(row=>!!row.id&&project!.rows.filter(other=>other.id===row.id).length===1).map(row=>({id:row.id,name:value(project!,row,'Project Name'),type:value(project!,row,'Project Type'),status:value(project!,row,'Status')})),warnings,capabilities:{creatorLinks:false,deliverableLinks:false,projectLinks:false,generation:false,publication:false,kpiSync:false}};
}
export function creatorContent(index:IntegrationIndex,creatorId:string){const ds=new Set(index.deliverables.filter(d=>d.creatorId===creatorId).map(d=>d.id));return index.content.filter(c=>c.creatorIds.includes(creatorId)||ds.has(c.deliverableId)||index.deliverables.some(d=>d.creatorId===creatorId&&d.contentId===c.id));}
export function projectCreators(index:IntegrationIndex,projectId:string){const content=index.content.filter(c=>c.projectId===projectId),collabs=index.collaborations.filter(c=>c.projectId===projectId),ids=new Set([...content.flatMap(c=>c.creatorIds),...collabs.map(c=>c.creatorId),...index.deliverables.filter(d=>content.some(c=>c.id===d.contentId||c.deliverableId===d.id)).map(d=>d.creatorId)]);return index.creators.filter(c=>ids.has(c.id));}
export function verifiedSummary(index:IntegrationIndex,contentIds:readonly string[]){const ids=new Set(contentIds),deliverables=index.deliverables.filter(d=>d.verification==='Verified'&&!!d.verifiedBy&&ids.has(d.contentId)&&index.content.some(c=>c.id===d.contentId&&c.deliverableId===d.id&&!c.warnings.length));return {deliverables:deliverables.length,views:deliverables.some(d=>d.metrics.Views!==null)?deliverables.reduce((n,d)=>n+(d.metrics.Views||0),0):null,engagements:deliverables.some(d=>d.metrics['Total Engagements']!==null)?deliverables.reduce((n,d)=>n+(d.metrics['Total Engagements']||0),0):null};}
