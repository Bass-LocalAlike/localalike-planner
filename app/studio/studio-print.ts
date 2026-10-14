import {dateLabel,onDate,type Category,type Entry} from '@/lib/studio/model';
// Browser fonts preserve Thai. Each card is measured before page placement.
export async function savePlanningPdf({start,end,types,dates,items,print}:{start:string;end:string;types:Category[];dates:string[];items:Entry[];print:boolean}){
 const {jsPDF}=await import('jspdf');await document.fonts.ready;
 const pdf=new jsPDF({unit:'pt',format:'a4',compress:true}),width=1190,height=1684,margin=96;
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d')!;let y=0,page=0;
 const wrap=(text:string,max:number)=>{const lines:string[]=[];let line='';for(const char of text){if(char==='\n'||ctx.measureText(line+char).width>max){lines.push(line);line=char==='\n'?'':char;}else line+=char;}if(line)lines.push(line);return lines;};
 const draw=(lines:string[],x:number,top:number,step=32)=>lines.forEach((line,index)=>ctx.fillText(line,x,top+index*step));
 const flush=()=>{if(page)pdf.addPage();pdf.addImage(canvas.toDataURL('image/png'),'PNG',0,0,595,842,undefined,'FAST');page++;};
 const begin=()=>{ctx.fillStyle='#ffffff';ctx.fillRect(0,0,width,height);ctx.fillStyle='#091849';ctx.font='bold 38px sans-serif';ctx.fillText('Marketing Studio Planning',margin,100);ctx.font='20px sans-serif';draw(wrap(`During: ${dateLabel(start)} to ${dateLabel(end)}    Showing: ${types.join(' / ')}`,width-margin*2),margin,142,28);y=210;};
 begin();
 for(const date of dates){const remaining=items.filter(item=>onDate(item,date)).map(entry=>{ctx.font='bold 27px sans-serif';const title=wrap(entry.category+' · '+entry.title,width-margin*2-100);ctx.font='22px sans-serif';const detail=wrap(entry.record.id+' · '+(entry.status||'—'),width-margin*2-100);return {title,detail,height:56+title.length*34+detail.length*30};});
 while(remaining.length){const first=remaining[0];if(first.height>height-margin-210-106)throw new Error('A record title is too long to fit on one page.');if(y+first.height+106>height-margin){flush();begin();}
 const groupTop=y;let used=68,chunk:typeof remaining=[];
 while(remaining.length&&y+used+remaining[0].height+38<=height-margin){const card=remaining.shift()!;chunk.push(card);used+=card.height+18;}
 ctx.strokeStyle='#4b4cff';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(margin,groupTop,width-margin*2,used+8,20);ctx.stroke();ctx.fillStyle='#091849';ctx.font='bold 25px sans-serif';ctx.fillText('Date: '+dateLabel(date),margin+24,groupTop+36);let cardY=groupTop+58;
 for(const card of chunk){ctx.beginPath();ctx.roundRect(margin+24,cardY,width-margin*2-48,card.height,16);ctx.stroke();ctx.font='bold 27px sans-serif';draw(card.title,margin+46,cardY+40,34);ctx.font='22px sans-serif';draw(card.detail,margin+46,cardY+50+card.title.length*34,30);cardY+=card.height+18;}
 y=groupTop+used+32;
 }
 }
 flush();if(print){pdf.autoPrint();const url=URL.createObjectURL(pdf.output('blob'));const opened=window.open(url,'_blank');if(!opened)throw new Error('Allow the PDF tab to open, then try Print again.');setTimeout(()=>URL.revokeObjectURL(url),60000);}else pdf.save(`Studio Planning ${start} to ${end}.pdf`);
}
