import {createHash,createHmac,randomUUID} from 'node:crypto';
import {MarketingBook,formatDate} from './book.mjs';
import {calculateMarketing} from './calculations.mjs';
import {executeContract} from './contract.mjs';
export function executeMarketingAction(state,body,{properties={},now=new Date(),calculateKpis}={}){
 const props=structuredClone(properties),cache=new Map();
 const book=new MarketingBook(state,b=>calculateMarketing(b,now,calculateKpis));book.dirty=true;
 class ClockDate extends Date{constructor(...args){super(...(args.length?args:[now.getTime()]));}static now(){return now.getTime();}static [Symbol.hasInstance](v){return v instanceof globalThis.Date;}}
 const services={Date:ClockDate,
  Utilities:{getUuid:randomUUID,DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,v)=>[...createHash('sha256').update(String(v)).digest()],computeHmacSha256Signature:(v,k)=>[...createHmac('sha256',String(k)).update(String(v)).digest()],base64EncodeWebSafe:v=>Buffer.from(v).toString('base64url'),formatDate,parseDate:(v,zone,pattern)=>{if(zone!=='Asia/Bangkok'||!['yyyy-MM-dd',"yyyy-MM-dd'T'HH:mm"].includes(pattern))throw Error('Unsupported date format');return new Date(String(v)+(String(v).length===10?'T12:00:00+07:00':':00+07:00'));}},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null,getProperties:()=>structuredClone(props),setProperty:(k,v)=>{props[k]=String(v);},deleteProperty:k=>{delete props[k];}})},
  CacheService:{getScriptCache:()=>({get:k=>cache.get(k)??null,put:(k,v)=>cache.set(k,v),remove:k=>cache.delete(k)})},
  SpreadsheetApp:{openById:id=>{if(id!==book.getId())throw Error('Unexpected marketing data source');return book;},flush:()=>book.recompute(),DataValidationCriteria:{VALUE_IN_LIST:'VALUE_IN_LIST',VALUE_IN_RANGE:'VALUE_IN_RANGE'},newDataValidation:()=>{let rule={condition:{type:'ONE_OF_LIST',values:[]},strict:true};return {requireValueInList(values){rule.condition.values=values.map(userEnteredValue=>({userEnteredValue}));return this;},setAllowInvalid(v){rule.strict=!v;return this;},build(){return rule;}};}},
  Sheets:{Spreadsheets:{batchUpdate:({requests},id)=>{if(id!==book.getId())throw Error('Unexpected marketing data source');for(const request of requests){const u=request.updateCells;if(!u||u.fields!=='userEnteredValue')throw Error('Unsupported database update');const s=book.getSheets().find(s=>s.getSheetId()===u.range.sheetId);if(!s)throw Error('Database table unavailable');for(const [ri,row]of u.rows.entries())for(const [ci,cell]of row.values.entries()){const v=cell.userEnteredValue||{};if('formulaValue'in v)throw Error('Formula input is not allowed');s.getRange(u.range.startRowIndex+1+ri,u.range.startColumnIndex+1+ci).setValue(v.stringValue??v.numberValue??v.boolValue??'');}}}}},
  tableRules:(sheet)=>{const result={};for(const f of sheet.data.schema?.fields||[]){if(!f.options)continue;const rule=sheet.getRange(2,f.column).getDataValidation();const opts=sheet.getName()==='Planner'&&f.name==='Project'?[...new Set([...f.options,...(book.state.Project?.rows||[]).filter(r=>['Idea','Planning','Active','Paused'].includes(String(r[book.state.Project.headers.indexOf('Status')]))).map(r=>String(r[book.state.Project.headers.indexOf('Project Name')])).filter(Boolean)])]:rule?.getCriteriaType()==='VALUE_IN_RANGE'?rule.getCriteriaValues()[0].getDisplayValues().flat().filter(Boolean):rule?.getCriteriaType()==='VALUE_IN_LIST'?rule.getCriteriaValues()[0]:f.options;result[f.column-1]={options:opts,source:'database',allowInvalid:!!f.allowInvalid};}return result;}
 };
 const result=executeContract(book,structuredClone(body),services);
 return {result,state:book.state,properties:props};
}
