import {dateLabel,progress,value,type Category,type Dataset,type Entry} from '@/lib/studio/model';
import {CATEGORY_COLORS} from '@/lib/studio/actions';
import {printFields,printMetadata,printTasks,recordDate,type PrintDetail} from '@/lib/studio/print-model';
// Render with the browser's Thai/English fonts at twice the A4 output resolution.
export type PrintGrouping='Date'|'Project'|'Record type';
export type PlanningPdfOptions={start:string;end:string;types:Category[];dates:string[];items:Entry[];data:Dataset;detail?:PrintDetail;grouping?:PrintGrouping};
export async function createPlanningPdf({start,end,types,items,data,detail='Compact',grouping='Date'}:PlanningPdfOptions){
 const {jsPDF}=await import('jspdf');await document.fonts.ready;
 const pdf=new jsPDF({unit:'pt',format:'a4',compress:true}),W=1190,H=1684,M=76,bottom=H-96;
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;const ctx=canvas.getContext('2d')!;const family='Arial, Tahoma, sans-serif';let y=0,page=0,activeDate='',section='';
 const teal='#16474b',gold='#e6d58d',ink='#18292b';
 const navigation:{label:string;page:number}[]=[];
 const annotations:{page:number;x:number;y:number;width:number;url:string}[]=[];
 const wordSegments=new Intl.Segmenter('th',{granularity:'word'});
 const graphemeSegments=new Intl.Segmenter('th',{granularity:'grapheme'});
 const font=(size:number,bold=false)=>{ctx.font=`${bold?'600':'400'} ${size}px ${family}`;};
 const wrap=(text:string,width:number)=>{const out:string[]=[];for(const paragraph of text.replace(/\r\n?/g,'\n').split('\n')){if(!paragraph.trim()){out.push('');continue;}let line='';const tokens=Array.from(wordSegments.segment(paragraph),s=>s.segment);for(const token of tokens){if(ctx.measureText(line+token).width<=width){line+=token;continue;}if(line.trim())out.push(line.trimEnd());line='';if(ctx.measureText(token).width<=width){line=token.trimStart();continue;}for(const part of graphemeSegments.segment(token)){if(ctx.measureText(line+part.segment).width>width){out.push(line);line='';}line+=part.segment;}}if(line.trim())out.push(line.trimEnd());}return out;};
 const footer=(number:number)=>{ctx.fillStyle='#536969';font(17);ctx.fillText('Local Alike · Marketing Operations',M,H-48);ctx.textAlign='right';ctx.fillText(`Page ${number}`,W-M,H-48);ctx.textAlign='left';};
 const flush=()=>{footer(page+1);if(page)pdf.addPage();pdf.addImage(canvas.toDataURL('image/png'),'PNG',0,0,595,842,undefined,'FAST');page++;};
 const begin=()=>{ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.fillStyle=teal;font(17,true);ctx.fillText('LOCAL ALIKE · MARKETING OPERATIONS',M,56);ctx.fillStyle=ink;font(35,true);ctx.fillText(section||'Marketing Studio Planning',M,106);font(19);ctx.fillStyle='#637492';ctx.fillText(`${dateLabel(start)} — ${dateLabel(end)} · ${detail}`,M,143);font(17);ctx.fillText(types.join(' · ')+` · ${items.length} ${items.length===1?'record':'records'}`,M,173);y=214;};
 const ensure=(height:number)=>{if(y+height>bottom){flush();begin();if(activeDate)dateHeader(activeDate,true);}};
 const dateHeader=(date:string,continued=false)=>{activeDate=date;ctx.fillStyle=teal;font(23,true);ctx.fillText(dateLabel(date)+(continued?' · continued':''),M,y+28);ctx.strokeStyle='#dce4f0';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(M,y+42);ctx.lineTo(W-M,y+42);ctx.stroke();y+=64;};
 const lines=(text:string,size=21,color='#334c4e',bold=false,indent=0,spacing=31)=>{
  font(size,bold);
  for(const paragraph of text.split(/(https?:\/\/[^\s<>]+)/g)){
   if(!paragraph)continue;
   const url=/^https?:\/\//.test(paragraph)?paragraph.replace(/[),.;]+$/,''):undefined;
   const rows=wrap(paragraph,W-2*M-indent);
   for(const line of rows){
    ensure(spacing);font(size,bold);ctx.fillStyle=url?teal:color;
    if(line)ctx.fillText(line,M+indent,y+size);
    if(url&&line)annotations.push({page:page+1,x:M+indent,y,width:ctx.measureText(line).width,url});
    y+=line?spacing:spacing*.45;
   }
  }
 };
 const startSection=(name:string)=>{
  flush();activeDate='';section=name;navigation.push({label:name,page:page+1});begin();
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
 font(79,true);ctx.fillText('Marketing Studio',M,760);
 font(79);ctx.fillStyle=gold;ctx.fillText('Planning',M,858);
 font(30,true);ctx.fillStyle=ink;ctx.fillText(`${dateLabel(start)} — ${dateLabel(end)}`,M,1205);
 font(22);ctx.fillText(`${detail} edition · ${items.length} records`,M,1260);
 flush();
 section='Contents';begin();
 const contentsPage=page+1;
 const contentsY=y;
 // Draw the contents once section page numbers are known.
 footer(contentsPage);
 const contentsImage=ctx.getImageData(0,0,W,H);
 startSection('Executive overview');
 lines(`${items.length} selected records`,44,teal,true,0,65);
 for(const type of types){
  const count=items.filter(item=>item.category===type).length;
  ensure(74);
  ctx.fillStyle='#e8f1ee';ctx.fillRect(M,y,W-2*M,55);
  ctx.fillStyle=CATEGORY_COLORS[type];ctx.fillRect(M,y,5,55);
  lines(`${type} · ${count}`,24,ink,true,18,69);
 }
 const tracker=data.tables.Tracker;
 const trackerById=new Map(tracker?.rows.map(row=>[row.id,row]));
 const taskRows=new Map(items.filter(item=>item.source==='Tracker').map(item=>[item.record.id,item.record]));
 for(const item of items)for(const task of printTasks(data,item)){
  const row=trackerById.get(task.id);
  if(row)taskRows.set(row.id,row);
 }
 const completed=tracker?[...taskRows.values()].filter(row=>data.completedStatuses.includes(value(tracker,row,'Status').toLowerCase())).length:0;
 if(taskRows.size)lines(`Tasks complete · ${completed} / ${taskRows.size}`,24,teal,true);
 if(!items.length)lines('No records match the selected dates and filters.');
 if(items.length){
  startSection('Production timeline');
  const events=items.flatMap(item=>[
   ...(item.start?[{date:item.start,label:item.dateField||recordDate(item),item}]:[]),
   ...(item.milestones||[]).filter(event=>event.date&&event.field!==item.dateField).map(event=>({...event,item})),
  ]).sort((a,b)=>a.date.localeCompare(b.date));
  for(const event of events){
   ensure(85);
   ctx.fillStyle='#e8f1ee';ctx.fillRect(M,y,W-2*M,31);
   ctx.fillStyle=CATEGORY_COLORS[event.item.category];ctx.fillRect(M,y,5,31);
   lines(`${dateLabel(event.date)} · ${event.label}`,19,teal,true,14);
   lines(`${event.item.record.id} · ${event.item.title}`,21,ink,false,14);
   y+=10;
  }
  startSection(detail==='Detailed'?'Records and creative briefs':'Records overview');
 }
 const groups=new Map<string,Entry[]>();
 const ordered=[...items].sort((a,b)=>a.start.localeCompare(b.start)||a.title.localeCompare(b.title));
 for(const entry of ordered){
  const source=data.tables[entry.source];
  const project=entry.source==='Project'?entry.record.id:source?value(source,entry.record,'Project')||value(source,entry.record,'Related Project ID'):'';
  const label=grouping==='Record type'?entry.category:grouping==='Project'?project||'Project unspecified':dateLabel(entry.start&&entry.start<start?start:entry.start);
  const group=groups.get(label);
  if(group)group.push(entry);else groups.set(label,[entry]);
 }
 for(const [label,rows] of groups){
  activeDate='';ensure(210);dateHeader(label);
  for(const entry of rows){font(26,true);const title=wrap(entry.title,W-2*M-20);ensure(Math.min(title.length,4)*35+140);ctx.fillStyle=CATEGORY_COLORS[entry.category];font(17,true);ctx.fillText(`${entry.category.toUpperCase()} · ${entry.record.id}`,M,y+18);y+=29;lines(entry.title,26,ink,true,0,35);lines(`${recordDate(entry)} · ${entry.status||'No status'}`,18,'#8793a8',false,0,27);
   const metadata=printMetadata(data,entry).map(f=>`${f.label}: ${f.value}`).join('   ·   ');if(metadata)lines(metadata,18,'#637492',false,0,27);
   if(entry.source==='Planner'){const p=progress(data,entry);ensure(54);font(19);ctx.fillStyle='#4f6488';ctx.fillText(p.total?`${p.completed}/${p.total} linked tasks complete · ${Math.round(p.completed/p.total*100)}%`:'No linked tasks',M,y+21);y+=30;if(p.total){ctx.fillStyle='#e7ecf6';ctx.fillRect(M,y,300,8);ctx.fillStyle=teal;ctx.fillRect(M,y,300*p.completed/p.total,8);y+=22;}}
   for(const field of printFields(data,entry,detail)){ensure(65);y+=10;lines(field.label,18,'#72829e',true,0,27);lines(field.text,21,'#3e506e',false,0,32);}
   const tasks=printTasks(data,entry);
   if(tasks.length){const header=()=>{ensure(42);ctx.fillStyle='#e8f1ee';ctx.fillRect(M,y,W-2*M,35);font(17,true);ctx.fillStyle='#6b7c98';ctx.fillText('LINKED TASK',M+10,y+24);ctx.fillText('STATUS',M+620,y+24);ctx.fillText('ASSIGNED TO',M+850,y+24);y+=45;};y+=12;header();
    for(const task of tasks){font(19);const titles=wrap(task.title,585),statuses=wrap(task.status,205),people=wrap(task.assignee,175);const lineCount=Math.max(titles.length,statuses.length,people.length);
     for(let i=0;i<lineCount;i++){if(y+30>bottom){flush();begin();dateHeader(label,true);header();}font(19);ctx.fillStyle='#3e506e';if(titles[i])ctx.fillText(titles[i],M+10,y+20);ctx.fillStyle=/completed|done/i.test(task.status)?'#178365':'#637492';if(statuses[i])ctx.fillText(statuses[i],M+620,y+20);ctx.fillStyle='#637492';if(people[i])ctx.fillText(people[i],M+850,y+20);y+=29;}
     if(task.deadline){lines('Deadline: '+dateLabel(task.deadline),16,'#8290a9',false,10,24);}ctx.strokeStyle='#edf0f5';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(M,y+5);ctx.lineTo(W-M,y+5);ctx.stroke();y+=17;
    }
   }y+=24;ctx.strokeStyle='#e1e7f0';ctx.beginPath();ctx.moveTo(M,y);ctx.lineTo(W-M,y);ctx.stroke();y+=26;
  }
 }
 if(taskRows.size&&tracker){
  startSection('Task tracker');
  for(const row of taskRows.values()){
   ensure(95);
   lines(`${row.id} · ${value(tracker,row,'Task Description')}`,24,ink,true,0,35);
   lines(['Assigned To','Priority','Status','Deadline','Content Reference / Planner Row'].map(field=>value(tracker,row,field)).filter(Boolean).join(' · '));
   if(detail==='Detailed')lines(value(tracker,row,'Task Brief'));
   y+=15;
  }
 }
 flush();
 pdf.setPage(contentsPage);ctx.putImageData(contentsImage,0,0);y=contentsY;
 for(const item of navigation){
  ctx.fillStyle='#e8f1ee';ctx.fillRect(M,y,W-2*M,58);
  font(23,true);ctx.fillStyle=teal;ctx.fillText(item.label,M+18,y+37);
  ctx.textAlign='right';ctx.fillText(String(item.page),W-M-18,y+37);ctx.textAlign='left';
  pdf.link(M/2,y/2,(W-2*M)/2,29,{pageNumber:item.page});y+=72;
 }
 pdf.addImage(canvas.toDataURL('image/png'),'PNG',0,0,595,842,undefined,'FAST');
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
