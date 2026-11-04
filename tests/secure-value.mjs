import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {webcrypto} from 'node:crypto';
const scope={exports:{},process:{env:{META_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64')}},crypto:webcrypto,Uint8Array,TextEncoder,TextDecoder,atob,btoa};
vm.runInNewContext(ts.transpile(fs.readFileSync('lib/secure-value.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),scope);
for(const original of ['short-token',JSON.stringify({posts:Array.from({length:400},(_,id)=>({id,message:'ข้อความภาษาไทย '.repeat(150)}))})]){
 const encrypted=await scope.exports.encryptValue(original);
 assert.equal(await scope.exports.decryptValue(encrypted),original);
 assert.notEqual(await scope.exports.encryptValue(original),encrypted);
}
console.log('PASS short credentials and large Unicode Page snapshots encrypt/decrypt without argument overflow');
