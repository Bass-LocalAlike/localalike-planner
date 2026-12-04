import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
export function normalize(directory){
 const read=p=>JSON.parse(readFileSync(join(directory,p),'utf8')),metadata=read('metadata.json'),schemas=read('schemas.json'),tables={},archive=[];
 for(const {properties:p} of metadata.sheets){
  const cells={},files=readdirSync(join(directory,'native')).filter(f=>f.startsWith(p.sheetId+'-')).sort((a,b)=>Number(a.split('-')[1].split('.')[0])-Number(b.split('-')[1].split('.')[0]));
  let next=1,last=1;
  for(const file of files){const start=Number(file.split('-')[1].split('.')[0]);if(start!==next)throw Error('Incomplete native coverage');next=Math.min(start+500,p.gridProperties.rowCount+1);const payload=read('native/'+file);if(payload.spreadsheetId!==metadata.spreadsheetId)throw Error('Wrong archive source');for(const s of payload.sheets){if(s.properties.title!==p.title)throw Error('Wrong archive table');for(const grid of s.data||[])for(const [i,row]of(grid.rowData||[]).entries()){const r=(grid.startRow||0)+i+1;for(const [c,cell]of(row.values||[]).entries()){if(Object.keys(cell).length)cells[r+':'+((grid.startColumn||0)+c+1)]=cell;if(cell.userEnteredValue!==undefined||cell.effectiveValue!==undefined)last=Math.max(last,r);}}}
   archive.push({table:p.title,start,payload,sha256:createHash('sha256').update(JSON.stringify(payload)).digest('hex')});
  }
  if(next!==p.gridProperties.rowCount+1)throw Error('Incomplete native coverage');
  const width=schemas[p.title]?.headers.length||Math.max(1,...Object.entries(cells).filter(([,c])=>c.userEnteredValue!==undefined||c.effectiveValue!==undefined).map(([k])=>Number(k.split(':')[1]))),headers=Array.from({length:width},(_,i)=>cells['1:'+(i+1)]?.formattedValue||cells['1:'+(i+1)]?.effectiveValue?.stringValue||''),rows=[],display={},formats={},formulas={},validations={},defaults={};
  for(const [key,cell]of Object.entries(cells)){
   const [r,c]=key.split(':').map(Number);if(cell.userEnteredValue?.formulaValue)formulas[key]=cell.userEnteredValue.formulaValue;
   if(r<=last&&cell.effectiveFormat?.numberFormat)formats[key]=cell.effectiveFormat.numberFormat;
   if(cell.dataValidation){const text=JSON.stringify(cell.dataValidation);defaults[c]??=text;if(text!==defaults[c])validations[key]=cell.dataValidation;}
   if(r<2||r>last)continue;
   rows[r-2]??=Array(width).fill('');const v=cell.effectiveValue||{},nf=cell.effectiveFormat?.numberFormat;
   let value='stringValue'in v?v.stringValue:'numberValue'in v?v.numberValue:'boolValue'in v?v.boolValue:'';
   if('numberValue'in v&&['DATE','DATE_TIME','TIME'].includes(nf?.type))value={$date:new Date(Date.UTC(1899,11,30)+v.numberValue*86400000-7*3600000).toISOString()};
   rows[r-2][c-1]=value;if(cell.formattedValue!==undefined&&String(typeof value==='object'?'':value)!==cell.formattedValue)display[key]=cell.formattedValue;
  }
  for(let i=0;i<last-1;i++)rows[i]??=Array(width).fill('');
  tables[p.title]={headers,rows,display,formulas,formats,validations,columnRules:Object.fromEntries(Object.entries(defaults).map(([c,v])=>[c,JSON.parse(v)])),schema:schemas[p.title]||null,sheetId:p.sheetId,maxRows:p.gridProperties.rowCount,maxColumns:width};
 }
 const properties=read('properties.json');if(Object.keys(properties).some(k=>k!=='UGC_REPORT_BASE_URL'&&/SECRET|TOKEN|PASSWORD|CREDENTIAL|PRIVATE|(?:^|_)KEY(?:$|_)|(?:^|_)URL(?:$|_)/i.test(k)))throw Error('Credential property in migration');
 return {format:'marketing-native-v1',metadata,tables,properties,archive};
}
if(process.argv[1]?.endsWith('/normalize.mjs')){const directory=process.argv[2];const result=normalize(directory);writeFileSync(join(directory,'normalized.json'),JSON.stringify(result));console.log(JSON.stringify({tables:Object.keys(result.tables).length,archiveChunks:result.archive.length,rows:Object.fromEntries(Object.entries(result.tables).map(([n,t])=>[n,t.rows.length])),bytes:Buffer.byteLength(JSON.stringify(result))}));}
