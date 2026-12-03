import {legacyDigest} from '../../lib/sales-master/database-versions.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const aliases={'Brief Needed':'Assigned',Briefing:'Assigned',Drafting:'In Progress','Internal Review':'Draft Ready','Client Review':'Sent to Sales',Revision:'Revision Requested',Approved:'Finalized','Sent / Final':'Finalized'};
export function cellText(cell={}) {
 const v=cell.effectiveValue||{};
 if(v.errorValue) return '#'+v.errorValue.type+'!';
 if(v.stringValue!==undefined)return v.stringValue;
 if(v.boolValue!==undefined)return String(v.boolValue);
 if(v.numberValue!==undefined){
  if(['DATE','DATE_TIME','TIME'].includes(cell.effectiveFormat?.numberFormat?.type)) {
   const date=new Date(Date.UTC(1899,11,30)+Math.round(v.numberValue*86400000));
   if(!Number.isFinite(date.getTime()))throw Error('Invalid serial date');
   return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
  }
  return String(v.numberValue);
 }
 return '';
}
const content=cell=>cell?.userEnteredValue!==undefined||cell?.effectiveValue!==undefined;
export function normalizeNative(snapshot){
 if(snapshot.kind!=='sales-native-cells-v1')throw Error('Unsupported snapshot');
 const tables={},issues=[];
 for(const resource of snapshot.sheets){
  const sheet=resource.sheets[0],raw=sheet.data[0].rowData||[],name=sheet.properties.title;
  // getLastColumn counts content, not preformatted/validated blank grid cells.
  const width=Math.max(0,...raw.map(r=>(r.values||[]).reduce((n,c,i)=>content(c)?i+1:n,0)));
  const headers=Array.from({length:width},(_,i)=>cellText(raw[0]?.values?.[i]).trim());
  const rows=[];
  for(let i=1;i<raw.length;i++){
   const cells=raw[i].values||[],texts=Array.from({length:width},(_,c)=>cellText(cells[c]));
   if(!texts[0]){
    if(cells.some(c=>c.userEnteredValue&&!c.userEnteredValue.formulaValue))issues.push({table:name,row:i+1,code:'content_without_id'});
    continue;
   }
   const values=Object.fromEntries(headers.flatMap((h,c)=>h?[[h,texts[c]]]:[]));
   if(values['Current Stage'])values['Current Stage']=aliases[values['Current Stage']]||values['Current Stage'];
   const confidence=values['Confidence %'];if(confidence!==undefined&&confidence!==''&&Math.abs(Number(confidence))<=1)values['Confidence %']=String(Number(confidence)*100);
   rows.push({id:texts[0],row:i+1,version:legacyDigest(JSON.stringify(texts)).slice(0,32),values});
  }
  tables[name]={sheet:name,headers,rows};
 }
 return {tables,issues,capturedAt:snapshot.capturedAt,source:'native-cells',atomicSourceCapture:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const input=process.argv[2],output=process.argv[3];if(!input?.includes('migration-private/')||!output?.includes('migration-private/'))throw Error('Use private snapshot paths');
 const result=normalizeNative(JSON.parse(readFileSync(input,'utf8')));writeFileSync(output,JSON.stringify(result),{mode:0o600});console.log(JSON.stringify({tables:Object.keys(result.tables).length,unkeyedContent:result.issues.length}));
}
