import {createHash,randomUUID} from 'node:crypto';
import {DatabaseBook} from './database-book.mjs';
import {calculateDatabase} from './database-calculations.mjs';
import {legacyDigest,rowVersion} from './database-versions.mjs';
import {saveDirectory,validateBookingRelations} from './database-directory.mjs';
import {saveTarget} from './database-targets.mjs';
import {executeContract} from './database-contract.mjs';
export function executeDatabaseAction(state,body,{properties={},now=new Date()}={}){
 const props=structuredClone(properties);
 const book=new DatabaseBook(state,st=>calculateDatabase(st,new Intl.DateTimeFormat('en-CA',{timeZone:'Etc/GMT',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)));
 // Reads get current date-dependent calculations too; no source edits are necessary.
 book.dirty=true;book.recompute();
 class ClockDate extends Date {constructor(...args){super(...(args.length?args:[now.getTime()]));}static now(){return now.getTime();}}
 const services={Date:ClockDate,rowVersion:(name,row,index)=>rowVersion(name,row,index,state),
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null,setProperty:(k,v)=>{props[k]=String(v);},deleteProperty:k=>{delete props[k];}})},
  Utilities:{getUuid:()=>randomUUID(),DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(_,text)=>[...Buffer.from(legacyDigest(text),'base64url')],base64EncodeWebSafe:bytes=>Buffer.from(bytes).toString('base64url'),formatDate:(date,zone,format)=>format==='HH:mm'?new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hour12:false}).format(date):new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(date)}
 };
 validateBookingRelations(state,body);
 const result=['customer.save','contact.save'].includes(body.action)?saveDirectory(book,structuredClone(body),state,now,randomUUID):body.action==='target.save'?saveTarget(book,structuredClone(body),state,now,randomUUID):executeContract(book,structuredClone(body),services);book.recompute();
 if(body.action==='read')for(const [name,table] of Object.entries(result.tables||{}))table.fieldOptions=Object.fromEntries(Object.entries(state[name]?.columnValidations||{}).map(([column,values])=>[state[name].headers[Number(column)-1],values]).filter(([field])=>table.headers.includes(field)));
 return {result,state:book.state,properties:props};
}
