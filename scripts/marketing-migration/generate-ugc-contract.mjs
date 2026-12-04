import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const files=[['UGC.Code.gs','604776a8ebddf404214b378eec64d57155b22e33a8c6e5e3dcee601f4a5c563c'],['UGCRelationshipTickets.gs','127c5df82d028b87bc3f43207dc72add819379c3dd66d844d9dca441fe60e4a8']];
const source=files.map(([name,hash])=>{const text=readFileSync('docs/ugc-integration/coordinated-backend/'+name,'utf8');if(createHash('sha256').update(text).digest('hex')!==hash)throw Error('Verified UGC source changed');return text;}).join('\n');
const out=`// Generated from the verified existing UGC business contract. No external data access.
export function executeUGCContract(book,body,services){
const {Utilities,PropertiesService,SpreadsheetApp,Date}=services;
const Session={getActiveUser:()=>({getEmail:()=>body.userEmail||''})};
const LockService={getScriptLock:()=>({waitLock(){},releaseLock(){}})};
const ScriptApp={getProjectTriggers:()=>[]};
const ContentService={MimeType:{JSON:'json'},createTextOutput:v=>({setMimeType:()=>JSON.parse(v)})};
${source}
// Authentication is established by the website route; preserve original staff/approval checks.
authenticateAPI_=request=>authorize_(request.userEmail,false);
book.recompute();
const result=doPost({postData:{contents:JSON.stringify(body)}});
if(!result.success)throw Error(result.error||'UGC database did not confirm the request');
book.recompute();
return result.data;
}
`;
const file='lib/marketing/ugc-contract.mjs';if(process.argv.includes('--check')){if(readFileSync(file,'utf8')!==out)throw Error('UGC contract drift');}else writeFileSync(file,out);
