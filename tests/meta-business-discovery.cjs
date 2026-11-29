const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const moduleUnderTest={exports:{}},calls=[];
const responses={
 'me/accounts':{data:[{id:'572501476612707',name:'Local Aroi',access_token:'page-specific'},{id:'unwanted',name:'Other'}]},
 '977019441021429/owned_pages':{data:[{id:'1044549515417567',name:'บ้านแม่สา'}],paging:{next:'unused',cursors:{after:'next-page'}}},
 '977019441021429/client_pages':{error:{code:10}}
};
const mockFetch=async url=>{
 const parsed=new URL(url),path=parsed.pathname.replace('/v26.0/','');calls.push(path);
 const body=path.endsWith('/owned_pages')&&parsed.searchParams.has('after')?{data:[{id:'local-alike',name:'Local Alike'}]}:responses[path];
 return {ok:!body.error,status:body.error?403:200,json:async()=>body};
};
const code=ts.transpile(fs.readFileSync('lib/meta/connections.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022});
new Function('require','exports','module','process','fetch',code)(name=>{
 if(name==='./page-selection')return {candidatePageAllowed:p=>p.id!=='unwanted',selectedInstagram:p=>p};
 if(name==='cloudflare:workers')return {env:{}};
 if(name==='@/lib/secure-value')return {};
 throw Error(name);
},moduleUnderTest.exports,moduleUnderTest,{env:{PLANNER_RUNTIME:'vercel'}},mockFetch);
(async()=>{
 const pages=await moduleUnderTest.exports.listPages('fixture');
 assert.deepEqual(pages.map(p=>p.id),['572501476612707','1044549515417567','local-alike']);
 assert.equal(pages[0].access_token,'page-specific');
 assert.equal(calls.filter(p=>p.endsWith('/owned_pages')).length,2);
 console.log('PASS business discovery pagination, partial permission failure, selected Pages, and Page-token preference');
})().catch(e=>{console.error(e);process.exitCode=1});
