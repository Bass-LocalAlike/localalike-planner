import {dateLabel,progress,type Category,type Dataset,type Entry} from '@/lib/studio/model';
import {CATEGORY_COLORS,todayInBangkok} from '@/lib/studio/actions';
import {groupPrintEntries,printFields,printMetadata,printTasks,recordDate,type PrintDetail} from '@/lib/studio/print-model';
// Render with the browser's Thai/English fonts at twice the A4 output resolution.
export async function savePlanningPdf({start,end,types,dates,items,data,detail='Compact',print}:{start:string;end:string;types:Category[];dates:string[];items:Entry[];data:Dataset;detail?:PrintDetail;print:boolean}){
 const {jsPDF}=await import('jspdf');await document.fonts.ready;
 const pdf=new jsPDF({unit:'pt',format:'a4',compress:true}),W=1190,H=1684,M=76,bottom=H-96;
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;const ctx=canvas.getContext('2d')!;const family=getComputedStyle(document.body).fontFamily||'sans-serif';let y=0,page=0,activeDate='';
 const font=(size:number,bold=false)=>{ctx.font=`${bold?'600':'400'} ${size}px ${family}`;};
 const wrap=(text:string,width:number)=>{const out:string[]=[];for(const paragraph of text.replace(/\r\n?/g,'\n').split('\n')){if(!paragraph.trim()){out.push('');continue;}let line='';const tokens=Array.from(new Intl.Segmenter('th',{granularity:'word'}).segment(paragraph),s=>s.segment);for(const token of tokens){if(ctx.measureText(line+token).width<=width){line+=token;continue;}if(line.trim())out.push(line.trimEnd());line='';if(ctx.measureText(token).width<=width){line=token.trimStart();continue;}for(const part of new Intl.Segmenter('th',{granularity:'grapheme'}).segment(token)){if(ctx.measureText(line+part.segment).width>width){out.push(line);line='';}line+=part.segment;}}if(line.trim())out.push(line.trimEnd());}return out;};
 const flush=()=>{ctx.fillStyle='#8b97ae';font(17);ctx.fillText('Local Alike · Marketing Operations',M,H-48);ctx.textAlign='right';ctx.fillText(`Page ${page+1}`,W-M,H-48);ctx.textAlign='left';if(page)pdf.addPage();pdf.addImage(canvas.toDataURL('image/png'),'PNG',0,0,595,842,undefined,'FAST');page++;};
 const begin=()=>{ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.fillStyle='#7989a6';font(17,true);ctx.fillText('LOCAL ALIKE · MARKETING OPERATIONS',M,56);ctx.fillStyle='#16346c';font(35,true);ctx.fillText('Marketing Studio Planning',M,106);font(19);ctx.fillStyle='#637492';ctx.fillText(`${dateLabel(start)} — ${dateLabel(end)} · ${detail}`,M,143);font(17);ctx.fillText(types.join(' · ')+` · ${items.length} ${items.length===1?'record':'records'}`,M,173);y=214;};
 const ensure=(height:number)=>{if(y+height>bottom){flush();begin();if(activeDate)dateHeader(activeDate,true);}};
 const dateHeader=(date:string,continued=false)=>{activeDate=date;ctx.fillStyle='#16346c';font(23,true);ctx.fillText(dateLabel(date)+(continued?' · continued':''),M,y+28);ctx.strokeStyle='#dce4f0';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(M,y+42);ctx.lineTo(W-M,y+42);ctx.stroke();y+=64;};
 const lines=(text:string,size=21,color='#3e506e',bold=false,indent=0,spacing=31)=>{font(size,bold);const rows=wrap(text,W-2*M-indent);for(const line of rows){ensure(spacing);font(size,bold);ctx.fillStyle=color;if(line)ctx.fillText(line,M+indent,y+size);y+=line?spacing:spacing*.45;}};
 begin();
 for(const date of dates){const rows=groupPrintEntries(items,date,start);if(!rows.length)continue;activeDate='';ensure(130);dateHeader(date);
  for(const entry of rows){font(26,true);const title=wrap(entry.title,W-2*M-20);ensure(Math.min(title.length,4)*35+140);ctx.fillStyle=CATEGORY_COLORS[entry.category];font(17,true);ctx.fillText(`${entry.category.toUpperCase()} · ${entry.record.id}`,M,y+18);y+=29;lines(entry.title,26,'#203961',true,0,35);lines(recordDate(entry),18,'#8793a8',false,0,27);
   const metadata=printMetadata(data,entry).map(f=>`${f.label}: ${f.value}`).join('   ·   ');if(metadata)lines(metadata,18,'#637492',false,0,27);
   if(entry.source==='Planner'){const p=progress(data,entry);ensure(54);font(19);ctx.fillStyle='#4f6488';ctx.fillText(p.total?`${p.completed}/${p.total} linked tasks complete · ${Math.round(p.completed/p.total*100)}%`:'No linked tasks',M,y+21);y+=30;if(p.total){ctx.fillStyle='#e7ecf6';ctx.fillRect(M,y,300,8);ctx.fillStyle='#315bc5';ctx.fillRect(M,y,300*p.completed/p.total,8);y+=22;}}
   else lines('Status: '+(entry.status||'No status'),18,'#637492',false,0,27);
   for(const field of printFields(data,entry,detail)){ensure(65);y+=10;lines(field.label,18,'#72829e',true,0,27);lines(field.text,21,'#3e506e',false,0,32);}
   const tasks=printTasks(data,entry);
   if(tasks.length){const header=()=>{ensure(42);ctx.fillStyle='#f2f5fa';ctx.fillRect(M,y,W-2*M,35);font(17,true);ctx.fillStyle='#6b7c98';ctx.fillText('LINKED TASK',M+10,y+24);ctx.fillText('STATUS',M+620,y+24);ctx.fillText('ASSIGNED TO',M+850,y+24);y+=45;};y+=12;header();
    for(const task of tasks){font(19);const titles=wrap(task.title,585),statuses=wrap(task.status,205),people=wrap(task.assignee,175);const lineCount=Math.max(titles.length,statuses.length,people.length);
     for(let i=0;i<lineCount;i++){if(y+30>bottom){flush();begin();dateHeader(date,true);header();}font(19);ctx.fillStyle='#3e506e';if(titles[i])ctx.fillText(titles[i],M+10,y+20);ctx.fillStyle=/completed|done/i.test(task.status)?'#178365':'#637492';if(statuses[i])ctx.fillText(statuses[i],M+620,y+20);ctx.fillStyle='#637492';if(people[i])ctx.fillText(people[i],M+850,y+20);y+=29;}
     if(task.deadline){lines('Deadline: '+dateLabel(task.deadline),16,'#8290a9',false,10,24);}ctx.strokeStyle='#edf0f5';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(M,y+5);ctx.lineTo(W-M,y+5);ctx.stroke();y+=17;
    }
   }y+=24;ctx.strokeStyle='#e1e7f0';ctx.beginPath();ctx.moveTo(M,y);ctx.lineTo(W-M,y);ctx.stroke();y+=26;
  }
 }
 flush();if(print){pdf.autoPrint();const url=URL.createObjectURL(pdf.output('blob'));const opened=window.open(url,'_blank');if(!opened)throw new Error('Allow the PDF tab to open, then try Print again.');setTimeout(()=>URL.revokeObjectURL(url),60000);}else pdf.save(`Studio Planning ${start} to ${end}.pdf`);
}
