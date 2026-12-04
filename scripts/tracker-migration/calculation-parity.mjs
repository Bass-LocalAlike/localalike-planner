import {cellText} from './snapshot.mjs';
import {TRACKER_HEADERS} from './contract.mjs';
const norm=s=>String(s??'').toLowerCase();
const number=cell=>typeof cell?.effectiveValue?.numberValue==='number'?cell.effectiveValue.numberValue:cellText(cell)===''?null:Number.isFinite(Number(cellText(cell)))?Number(cellText(cell)):null;
function sheetRows(native,name){const sheet=native?.sheets?.find(s=>s.properties.title===name);if(!sheet)throw Error('Missing calculation source.');return (sheet.data||[]).flatMap(d=>(d.rowData||[]).map((r,i)=>({row:(d.startRow||0)+i+1,cells:r.values||[]})));}
export function incidentDelay({original,revised,resolved,status,today}){if(original===null)return '';if(revised!==null)return Math.max(0,Math.floor(revised)-Math.floor(original));if(norm(status)==='resolved')return resolved===null?'':Math.max(0,Math.floor(resolved)-Math.floor(original));return Math.max(0,Math.floor(today)-Math.floor(original));}
export function teamMetrics(name,tasks,logs){if(!name)return Array(15).fill('');const mine=tasks.filter(t=>norm(t.owner)===norm(name)&&!/^TEST-/i.test(t.id)),issues=logs.filter(l=>norm(l.owner)===norm(name)),count=(rows,field,value)=>rows.filter(r=>norm(r[field])===norm(value)).length;
 const total=mine.filter(t=>!!t.id&&norm(t.status)!=='cancelled').length,done=count(mine,'status','Completed'),inProgress=count(mine,'status','In Progress'),overdue=count(mine,'deadlineStatus','Overdue'),onTime=count(mine,'deadlineStatus','On Time');
 const issueTotal=issues.filter(l=>!!l.id).length,open=count(issues,'status','Open')+count(issues,'status','In Progress'),resolved=count(issues,'status','Resolved'),revisions=count(issues,'type','Rebound / Returned Task')+count(issues,'type','Revision Required'),delays=count(issues,'type','Deadline Delay'),known=issues.map(l=>l.delay).filter(v=>typeof v==='number'),sum=known.reduce((a,b)=>a+b,0),positive=known.filter(v=>v>0),average=positive.length?positive.reduce((a,b)=>a+b,0)/positive.length:0,impact=count(issues,'impact','High')+count(issues,'impact','Critical');
 return [total,done,inProgress,overdue,total?done/total:0,done?onTime/done:0,issueTotal,open,resolved,revisions,delays,sum,average,impact,issueTotal?resolved/issueTotal:0];
}
// Fail closed on changed Team Performance B:P expressions. A's roster formula
// is retained separately and is not claimed as reimplemented by this probe.
const expected=[
 '=IF($A2="","",COUNTIFS(Tracker!H:H,$A2,Tracker!A:A,"<>",Tracker!A:A,"<>TEST-*",Tracker!L:L,"<>Cancelled"))',
 '=IF($A2="","",COUNTIFS(Tracker!H:H,$A2,Tracker!A:A,"<>TEST-*",Tracker!L:L,"Completed"))',
 '=IF($A2="","",COUNTIFS(Tracker!H:H,$A2,Tracker!A:A,"<>TEST-*",Tracker!L:L,"In Progress"))',
 '=IF($A2="","",COUNTIFS(Tracker!H:H,$A2,Tracker!A:A,"<>TEST-*",Tracker!P:P,"Overdue"))',
 '=IFERROR(IF($A2="","",C2/B2),0)',
 '=IFERROR(IF($A2="","",COUNTIFS(Tracker!H:H,$A2,Tracker!A:A,"<>TEST-*",Tracker!P:P,"On Time")/C2),0)',
 '=IF($A2="","",COUNTIFS(\'Operation Log\'!F:F,$A2,\'Operation Log\'!A:A,"<>"))',
 '=IF($A2="","",COUNTIFS(\'Operation Log\'!F:F,$A2,\'Operation Log\'!N:N,"Open")+COUNTIFS(\'Operation Log\'!F:F,$A2,\'Operation Log\'!N:N,"In Progress"))',
 '=IF($A2="","",COUNTIFS(\'Operation Log\'!F:F,$A2,\'Operation Log\'!N:N,"Resolved"))',
 '=IF($A2="","",COUNTIFS(\'Operation Log\'!F:F,$A2,\'Operation Log\'!E:E,"Rebound / Returned Task")+COUNTIFS(\'Operation Log\'!F:F,$A2,\'Operation Log\'!E:E,"Revision Required"))',
 '=IF($A2="","",COUNTIFS(\'Operation Log\'!F:F,$A2,\'Operation Log\'!E:E,"Deadline Delay"))',
 '=IF($A2="","",SUMIF(\'Operation Log\'!F:F,$A2,\'Operation Log\'!J:J))',
 '=IFERROR(IF($A2="","",AVERAGEIFS(\'Operation Log\'!J:J,\'Operation Log\'!F:F,$A2,\'Operation Log\'!J:J,">0")),0)',
 '=IF($A2="","",COUNTIFS(\'Operation Log\'!F:F,$A2,\'Operation Log\'!P:P,"High")+COUNTIFS(\'Operation Log\'!F:F,$A2,\'Operation Log\'!P:P,"Critical"))',
 '=IFERROR(IF($A2="","",J2/H2),0)'];
export const formulaSignature=f=>String(f||'').split(/("(?:[^"]|"")*"|'(?:[^']|'')*')/).map((part,i)=>i%2?part:part.replace(/\s+/g,'').replace(/(\$?[ABCHJ])\d+/g,'$1#')).join('');
export function calculationParity(snapshot,context,performance,today){const day=Date.parse(today+'T00:00:00Z');if(!Number.isFinite(day))throw Error('A fixed capture date is required.');const serial=(day-Date.UTC(1899,11,30))/86400000,field=(r,name)=>r.values[TRACKER_HEADERS.indexOf(name)];
 const tasks=snapshot.archive.map(r=>({id:r.taskId,owner:field(r,'Assigned To'),status:field(r,'Status'),deadlineStatus:field(r,'Deadline Status')})),logs=[],issues=[];let checked=0;
 const compare=(wanted,cell,row,column,table)=>{checked++;const actual=typeof cell?.effectiveValue?.numberValue==='number'?cell.effectiveValue.numberValue:cellText(cell);if(cell?.effectiveValue?.errorValue||!(typeof wanted==='number'&&typeof actual==='number'?Math.abs(wanted-actual)<1e-12:wanted===actual))issues.push({table,row,column,code:'calculation_mismatch'});};
 const incidentFormula={5:'=ARRAYFORMULA(IF(D2:D="","",IFNA(XLOOKUP(D2:D,Tracker!A2:A,Tracker!H2:H),"")))',9:'=ARRAYFORMULA(IF(H2:H="","",IF(I2:I<>"",IF(INT(I2:I)>INT(H2:H),INT(I2:I)-INT(H2:H),0),IF(N2:N="Resolved",IF(O2:O<>"",IF(INT(O2:O)>INT(H2:H),INT(O2:O)-INT(H2:H),0),""),IF(TODAY()>INT(H2:H),TODAY()-INT(H2:H),0)))))'};
 for(const r of sheetRows(context,'Operation Log').filter(r=>r.row>1)){const c=r.cells;for(const key of [5,9]){const f=c[key]?.userEnteredValue?.formulaValue;if(r.row===2?formulaSignature(f)!==formulaSignature(incidentFormula[key]):!!f)issues.push({table:'Operation Log',row:r.row,column:key+1,code:'unsupported_formula'});}const id=cellText(c[3]),task=snapshot.archive.find(t=>norm(t.taskId)===norm(id)),owner=id?task?field(task,'Assigned To'):'':'',delay=incidentDelay({original:number(c[7]),revised:number(c[8]),resolved:number(c[14]),status:cellText(c[13]),today:serial});compare(owner,c[5],r.row,6,'Operation Log');compare(delay,c[9],r.row,10,'Operation Log');logs.push({id:cellText(c[0]),owner,status:cellText(c[13]),type:cellText(c[4]),delay,impact:cellText(c[15])});}
 for(const r of sheetRows(performance,'Team Performance').filter(r=>r.row>1)){const name=cellText(r.cells[0]),metrics=teamMetrics(name,tasks,logs);for(let i=0;i<15;i++){if(formulaSignature(r.cells[i+1]?.userEnteredValue?.formulaValue)!==formulaSignature(expected[i]))issues.push({table:'Team Performance',row:r.row,column:i+2,code:'unsupported_formula'});compare(metrics[i],r.cells[i+1],r.row,i+2,'Team Performance');}}
 return {passed:issues.length===0,checkedCells:checked,issues,scope:'Team Performance B:P and Operation Log F/J; snapshot values only, not transition or roster parity'};
}
