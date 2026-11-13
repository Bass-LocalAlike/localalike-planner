import {dateLabel,entries,value,type Category,type Dataset,type Entry} from '@/lib/studio/model';
import {contentProjectId,contentExhibitionId} from '@/lib/studio/project-scope';
import {CATEGORY_COLORS} from '@/lib/studio/actions';
import {printFields,printMetadata,recordDate,type PrintDetail} from '@/lib/studio/print-model';
// Render with the browser's Thai/English fonts at twice the A4 output resolution.
export type PrintGrouping='Date'|'Project'|'Record type';
export type PlanningPdfOptions={start:string;end:string;types:Category[];dates:string[];items:Entry[];data:Dataset;detail?:PrintDetail;grouping?:PrintGrouping;focusId?:string};
export async function createPlanningPdf({start,end,types,items,data,detail='Compact',grouping='Date',focusId}:PlanningPdfOptions){
 const {jsPDF}=await import('jspdf');await document.fonts.ready;
 const pdf=new jsPDF({unit:'pt',format:'a4',compress:true}),W=1190,H=1684,M=76,bottom=H-96;
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;const ctx=canvas.getContext('2d')!;const family='Arial, Tahoma, sans-serif';let y=0,page=0,activeDate='',section='';
 const teal='#16474b',gold='#e6d58d',ink='#18292b';
 const muted='#485e60',wash='#edf4f1',width=W-2*M;
 const panel=(x:number,top:number,w:number,h:number,color=wash,radius=14)=>{
  ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,top,w,h,radius);ctx.fill();
 };
 const allEntries=entries(data);
 const focus=focusId?allEntries.find(item=>(item.source==='Project'||item.source==='Exhibition')&&item.record.id===focusId):undefined;
 const navigation:{label:string;page:number;y:number}[]=[];
 const annotations:{page:number;x:number;y:number;width:number;url:string}[]=[];
 const wordSegments=new Intl.Segmenter('th',{granularity:'word'});
 const graphemeSegments=new Intl.Segmenter('th',{granularity:'grapheme'});
 const font=(size:number,bold=false)=>{ctx.font=`${bold?'600':'400'} ${size}px ${family}`;};
 const wrap=(text:string,width:number)=>{const out:string[]=[];for(const paragraph of text.replace(/\r\n?/g,'\n').split('\n')){if(!paragraph.trim()){out.push('');continue;}let line='';const tokens=Array.from(wordSegments.segment(paragraph),s=>s.segment);for(const token of tokens){if(ctx.measureText(line+token).width<=width){line+=token;continue;}if(line.trim())out.push(line.trimEnd());line='';if(ctx.measureText(token).width<=width){line=token.trimStart();continue;}for(const part of graphemeSegments.segment(token)){if(ctx.measureText(line+part.segment).width>width){out.push(line);line='';}line+=part.segment;}}if(line.trim())out.push(line.trimEnd());}return out;};
 const footer=(number:number)=>{ctx.fillStyle='#536969';font(17);ctx.fillText('Local Alike · Marketing Operations',M,H-48);ctx.textAlign='right';ctx.fillText(`Page ${number}`,W-M,H-48);ctx.textAlign='left';};
 const flush=()=>{footer(page+1);if(page)pdf.addPage();pdf.addImage(canvas.toDataURL('image/png'),'PNG',0,0,595,842,undefined,'FAST');page++;};
 const begin=()=>{ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.fillStyle=teal;font(17,true);ctx.fillText('LOCAL ALIKE · MARKETING OPERATIONS',M,56);ctx.fillStyle=ink;font(35,true);ctx.fillText(section||'Marketing Studio Planning',M,106);font(19);ctx.fillStyle='#637492';ctx.fillText(`${dateLabel(start)} — ${dateLabel(end)} · ${detail}`,M,143);font(17);ctx.fillText(types.join(' · ')+` · ${items.length} ${items.length===1?'record':'records'}`,M,173);y=214;};
 const ensure=(height:number)=>{if(y+height>bottom){flush();begin();if(activeDate)dateHeader(activeDate,true);}};
 const dateHeader=(date:string,continued=false)=>{activeDate=date;ctx.fillStyle=teal;font(23,true);ctx.fillText(dateLabel(date)+(continued?' · continued':''),M,y+28,width);ctx.strokeStyle='#dce4f0';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(M,y+42);ctx.lineTo(W-M,y+42);ctx.stroke();y+=64;};
 const textRows=(text:string,size:number,bold:boolean,indent:number)=> {
  font(size,bold);
  return text.split(/(https?:\/\/[^\s<>]+)/g).filter(Boolean).flatMap(part=>{
   const url=/^https?:\/\//.test(part)?part.replace(/[),.;]+$/,''):undefined;
   return wrap(part,width-indent-22).map(line=>({line,url}));
  });
 };
 const drawRow=({line,url}:{line:string;url?:string},size:number,color:string,bold:boolean,indent:number,spacing:number)=>{
  font(size,bold);ctx.fillStyle=url?teal:color;
  if(line)ctx.fillText(line,M+indent,y+size);
  if(url&&line)annotations.push({page:page+1,x:M+indent,y,width:ctx.measureText(line).width,url});
  y+=line?spacing:spacing*.45;
 };
 const lines=(text:string,size=20,color=muted,bold=false,indent=0,spacing=30)=>{
  for(const row of textRows(text,size,bold,indent)){
   ensure(spacing);drawRow(row,size,color,bold,indent,spacing);
  }
 };
 const box=(label:string,body:string,indent:number,bodySize=20,tint='#f7f9f8',footer?:()=>void)=>{
  const inset=indent+18;
  const rows=textRows(body,bodySize,false,inset);
  const leading=bodySize+9;
  let offset=0;
  do{
   const footerSpace=footer?52:0;
   ensure(105+footerSpace);
   const capacity=Math.floor((bottom-y-64-footerSpace)/leading);
   const chunk=rows.slice(offset,offset+capacity);
   const last=offset+chunk.length>=rows.length;
   const height=64+(last?footerSpace:0)+chunk.reduce((sum,row)=>sum+(row.line?leading:leading*.45),0);
   panel(M+indent,y,width-indent,height,tint,12);
   ctx.strokeStyle='#d8e3df';ctx.lineWidth=1.5;ctx.stroke();
   y+=10;
   lines(offset?label+' · continued':label,18,teal,true,inset,29);
   for(const row of chunk)drawRow(row,bodySize,ink,false,inset,leading);
   if(last)footer?.();
   y+=25;
   offset+=chunk.length;
  }while(offset<rows.length);
 };
 const heading=(name:string,space=135)=>{
  activeDate='';ensure(space);navigation.push({label:name,page:page+1,y});
  lines(name,32,teal,true,0,47);y+=12;
 };
 // The cover uses a geometric pattern so it can be exported without photo permissions.
 ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);
 ctx.fillStyle=teal;ctx.fillRect(0,0,W,1080);
 ctx.save();ctx.beginPath();ctx.rect(0,0,W,1080);ctx.clip();
 ctx.strokeStyle='#326064';ctx.lineWidth=2;
 for(let i=0;i<24;i++){
  ctx.beginPath();ctx.moveTo(650+i*22,-50);ctx.lineTo(540+i*22,410);
  ctx.lineTo(1260,640+i*16);ctx.stroke();
 }
 ctx.restore();
 font(24,true);ctx.fillStyle='#fff';ctx.fillText('LOCAL ALIKE',M,110);
 font(68,true);ctx.fillText('Marketing Studio',M,580);
 font(68);ctx.fillStyle=gold;ctx.fillText('Planning',M,660);
 if(focus){
  y=705;
  lines(`${focus.category} · ${focus.record.id}`,22,gold,true,0,36);
  lines(focus.title,38,'#fff',true,0,50);
 }
 y=1120;
 if(focus){
  const source=data.tables[focus.source]!;
  lines([value(source,focus.record,'Owner')||value(source,focus.record,'Supporting Team'),focus.status].filter(Boolean).join(' · '),29,ink,true,0,43);
   const projectDates=(focus.milestones||[]).filter(event=>['Start Date','End Date'].includes(event.field));
  if(projectDates.length)lines(`Project dates  ${projectDates.map(event=>dateLabel(event.date)).join(' — ')}`,23,muted,false,0,38);
  const departure=focus.milestones?.find(event=>event.field==='Departure Date');
  if(departure)lines(`Departure  ${dateLabel(departure.date)}`,23,muted,false,0,38);
 }
 lines(`Export range  ${dateLabel(start)} — ${dateLabel(end)}`,23,ink,true,0,38);
 lines(`Generated  ${new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Bangkok'}).format(new Date())} ICT`,21,muted);
 lines(`${detail} edition · ${items.length} selected records`,21,muted);
 flush();
 section='Planning overview';begin();
 const overviewPage=page+1;
 const navigationY=y;
 y+=84;

 const selected=new Map(items.map(item=>[item.key,item]));
 const selectedParents=new Map<string,Entry[]>();
 const parentKey=(source:string,id:string)=>`${source}:${id}`;
 for(const item of items){
  if(item.source==='Tracker')continue;
  const key=parentKey(item.source,item.record.id);
  selectedParents.set(key,[...(selectedParents.get(key)||[]),item]);
 }
 const children=new Map<string,Entry[]>();
 const root:Entry[]=[];
 const tracker=data.tables.Tracker;
 const taskReference=(item:Entry)=>tracker?value(tracker,item.record,'Content Reference / Planner Row').trim():'';
 const taskSource=(item:Entry)=>tracker?({Content:'Planner',Project:'Project',Exhibition:'Exhibition'} as Record<string,string>)[value(tracker,item.record,'Related Record Type').trim()]:'';
 const included=[...items];
 if(types.includes('Tasks'))for(const task of allEntries){
  if(task.source!=='Tracker'||selected.has(task.key))continue;
  const parents=selectedParents.get(parentKey(taskSource(task),taskReference(task)));
  if(parents?.length===1)included.push(task);
 }
 for(const item of included){
  const keys=item.source==='Tracker'?[parentKey(taskSource(item),taskReference(item))]:item.source==='Planner'?
   [parentKey('Project',contentProjectId(data,item.record)),parentKey('Exhibition',contentExhibitionId(data,item.record))]:[];
  const parents=keys.flatMap(key=>selectedParents.get(key)||[]);
  if(parents.length===1){
   const parent=parents[0];
   children.set(parent.key,[...(children.get(parent.key)||[]),item]);
  }else root.push(item);
 }
 const tasks=included.filter(item=>item.source==='Tracker');
 const content=items.filter(item=>item.source==='Planner');
 const isDone=(item:Entry)=>data.completedStatuses.includes(item.status.trim().toLowerCase());
 const published=content.filter(item=>/^(published|posted|ลงแล้ว|เผยแพร่แล้ว)$/i.test(item.status.trim())).length;
 const stats=[['Records selected',items.length.toString()],['Content published',`${published} / ${content.length}`],['Tasks complete',`${tasks.filter(isDone).length} / ${tasks.length}`]];
 const column=(width-28)/3;
 stats.forEach(([label,metric],index)=>{
  const x=M+index*(column+14);
  panel(x,y,column,110);font(19,true);ctx.fillStyle=muted;ctx.fillText(label,x+18,y+34);
  font(38,true);ctx.fillStyle=teal;ctx.fillText(metric,x+18,y+83);
 });
 y+=138;
 if(focus){
  lines(focus.title,27,ink,true,0,40);
  const objective=value(data.tables[focus.source]!,focus.record,focus.source==='Project'?'Objective':'Participation Objective');
  if(objective&&detail==='Detailed')lines(objective);
 }
 const events=included.flatMap(item=>[
  ...(item.start?[{date:item.start,label:item.dateField||'Scheduled',item}]:[]),
  ...(item.milestones||[]).filter(event=>event.date&&event.field!==item.dateField).map(event=>({...event,item})),
 ]).sort((a,b)=>a.date.localeCompare(b.date));
 const destinations=new Map<string,{page:number;y:number}>();
 const timelineLinks:{page:number;y:number;key:string}[]=[];
 if(events.length){
  heading('Production timeline');
  let lastDate='';
  for(const event of events){
   const newDate=event.date!==lastDate;
   const label=`${event.item.record.id} · ${event.item.title}`;
   const indent=220;
   const rows=textRows(label,19,false,indent);
   if(newDate){
    ensure(118);
    if(lastDate)y+=16;
    lines(dateLabel(event.date)+(event.date>end?' · Upcoming milestone':event.date<start?' · Before export range':''),22,teal,true,0,37);
    lastDate=event.date;
   }
   let offset=0;
   while(offset<rows.length){
    ensure(58);
    const capacity=Math.max(1,Math.floor((bottom-y-20)/27));
    const chunk=rows.slice(offset,offset+capacity);
    const height=chunk.length*27+20;
    panel(M,y,width,height,'#eef3f2',10);
    panel(M+13,y+13,5,21,CATEGORY_COLORS[event.item.category],2);
    const linkY=y,linkPage=page+1;
    y+=9;
    const top=y;
    lines(event.label+(offset?' · cont.':''),17,teal,true,29,27);
    y=top;
    for(const row of chunk)drawRow(row,19,ink,false,indent,27);
    y=linkY+height+8;
    timelineLinks.push({page:linkPage,y:linkY,key:event.item.key});
    offset+=chunk.length;
   }
  }
 }
 if(!items.length)lines('No records match the selected dates and filters.');
 const groupLabel=(item:Entry)=>{
  if(grouping==='Record type')return item.category;
  if(grouping==='Project'){
   const project=item.source==='Project'||item.source==='Exhibition'?item.record.id:item.source==='Planner'?contentProjectId(data,item.record)||contentExhibitionId(data,item.record):taskSource(item)==='Project'||taskSource(item)==='Exhibition'?taskReference(item):'';
   return project||'Other records';
  }
  return dateLabel(item.start&&item.start<start?start:item.start);
 };
 const compare=(a:Entry,b:Entry)=>a.start.localeCompare(b.start)||a.title.localeCompare(b.title);
 const groups=new Map<string,Entry[]>();
 for(const item of root.sort(compare)){
  const label=groupLabel(item);
  const group=groups.get(label);
  if(group)group.push(item);else groups.set(label,[item]);
 }
 const renderRecord=(item:Entry,depth:number)=>{
  const indent=depth*32;
  const task=item.source==='Tracker';
  const parent=item.source==='Project'||item.source==='Exhibition';
  const childrenForRecord=(children.get(item.key)||[]).sort((a,b)=>Number(a.source==='Tracker')-Number(b.source==='Tracker')||compare(a,b));
  ensure(145);
  destinations.set(item.key,{page:page+1,y});
  const details=[recordDate(item),item.status,...printMetadata(data,item).filter(field=>field.label!=='Project'&&field.label!=='Project Type').map(field=>field.value)];
  if(task&&depth===0&&taskReference(item))details.push(`Linked to ${taskReference(item)}`);
  const inset=indent+18;
  const titleSize=task?22:26;
  const titleRows=textRows(item.title,titleSize,true,inset);
  const metaRows=textRows(details.filter(Boolean).join(' · '),18,false,inset);
  const linkedTasks=childrenForRecord.filter(child=>child.source==='Tracker');
  const taskProgress=linkedTasks.length?(dark=false)=>{
   const done=linkedTasks.filter(isDone).length;
   y+=6;
   lines(`${done} / ${linkedTasks.length} tasks complete`,18,dark?'#ffffff':teal,true,inset,26);
   panel(M+inset,y,220,7,dark?'#56797b':'#cfdfda',4);
   if(done)panel(M+inset,y,220*done/linkedTasks.length,7,dark?gold:teal,4);
   y+=20;
  }:undefined;
  const headerHeight=60+titleRows.length*(titleSize+8)+metaRows.length*26+(taskProgress?52:0);
  if(headerHeight<=bottom-350){
   ensure(headerHeight+10);
   destinations.set(item.key,{page:page+1,y});
   panel(M+indent,y,width-indent,headerHeight,parent?teal:task?'#f5f2f8':wash,14);
   ctx.strokeStyle=parent?teal:'#d8e3df';ctx.lineWidth=1.5;ctx.stroke();
   if(depth)panel(M+indent-13,y+15,2,headerHeight-30,'#b8ceca',1);
   y+=13;
   lines(`${item.record.id} · ${item.category}`,17,parent?gold:teal,true,inset,25);
   for(const row of titleRows)drawRow(row,titleSize,parent?'#ffffff':ink,true,inset,titleSize+8);
   for(const row of metaRows)drawRow(row,18,parent?'#e1eeee':muted,false,inset,26);
   taskProgress?.(parent);
   y+=32;
  }else box(`${item.record.id} · ${item.category}`,[item.title,...details].join('\n'),indent,20,undefined,taskProgress);
  if(detail==='Detailed')for(const field of printFields(data,item,detail)){
   box(field.label,field.text,indent);
  }
  y+=20;
  for(const child of childrenForRecord)renderRecord(child,depth+1);
 };
 if(groups.size){
  ensure(340);y+=32;
  heading(detail==='Detailed'?'Records and creative briefs':'Records',300);
  for(const [label,records] of groups){
   activeDate='';ensure(225);dateHeader(label);
   for(const record of records)renderRecord(record,0);
  }
 }
 flush();
 pdf.setPage(overviewPage);
 ctx.clearRect(0,0,W,H);
 y=navigationY;
 const navWidth=(width-14)/Math.max(1,navigation.length);
 navigation.forEach((item,index)=>{
  const x=M+index*(navWidth+14);
  panel(x,y,navWidth-7,43,wash);font(19,true);ctx.fillStyle=teal;
  ctx.fillText(item.label,x+12,y+28,navWidth-28);
  pdf.link(x/2,y/2,(navWidth-7)/2,22,{pageNumber:item.page,top:item.y/2});
 });
 if(navigation.length)pdf.addImage(canvas.toDataURL('image/png'),'PNG',0,0,595,842,undefined,'FAST');
 for(const link of timelineLinks){
  const target=destinations.get(link.key);
  if(!target)continue;
  pdf.setPage(link.page);pdf.link(M/2,link.y/2,width/2,17,{pageNumber:target.page,top:target.y/2});
 }
 for(const link of annotations){
  pdf.setPage(link.page);pdf.link(link.x/2,link.y/2,link.width/2,15,{url:link.url});
 }
 return pdf;
}

export async function savePlanningPdf({print,...options}:PlanningPdfOptions&{print:boolean}){
 const pdf=await createPlanningPdf(options);
 const {start,end}=options;
 if(print){pdf.autoPrint();const url=URL.createObjectURL(pdf.output('blob'));const opened=window.open(url,'_blank');if(!opened)throw new Error('Allow the PDF tab to open, then try Print again.');setTimeout(()=>URL.revokeObjectURL(url),60000);}else pdf.save(`Studio Planning ${start} to ${end}.pdf`);
}
