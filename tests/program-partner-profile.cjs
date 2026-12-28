const assert=require("node:assert/strict");
const {DatabaseSync}=require("node:sqlite");
const ts=require("typescript");
const fs=require("node:fs");
const db=new DatabaseSync(":memory:");
db.exec(`CREATE TABLE tour_partners(email TEXT,audience TEXT,expires TEXT);
INSERT INTO tour_partners VALUES('sample@example.test','Hotel','2030-01-01');
CREATE TABLE channel_rules(slug TEXT,allowed TEXT);
INSERT INTO channel_rules VALUES('example','[]');`);
function prepare(sql,args=[]){
  const q=db.prepare(sql);
  return {bind:(...values)=>prepare(sql,values),run:()=>q.run(...args),all:()=>({results:q.all(...args)})};
}
let role="owner";
const mocks={
 "cloudflare:workers":{env:{DB:{prepare,batch:stmts=>Promise.all(stmts.map(s=>s.run()))}}},
 "@/lib/once-per-database":{oncePerDatabase:(_,key,fn)=>fn()},
 "@/lib/promotions/affiliates":{listAffiliates:async()=>[]},
 "@/lib/website/programs":{programs:async()=>[],dateTH:()=>"2026-01-01"},
 "@/lib/website/store":{readDocs:async()=>[]},
 "@/app/chatgpt-auth":{getChatGPTUser:async()=>({email:"owner@example.test"})},
 "@/lib/access":{isAdmin:async()=>role==='owner'},
 "next/navigation":{notFound:()=>{throw Error("Denied")}}
};
const api={};
new Function("require","exports",ts.transpileModule(fs.readFileSync("app/programs/partners/access.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(key=>mocks[key]||{},api);
(async()=>{
 const account="sample@example.test",profile=["Sample Hotel","Contact","123","https://localalike.com/logo.png"];
 const read=async()=>(await api.catalog()).people[0];
 assert.equal((await read()).organization,"");
 await api.saveProfile(account,profile);
 const p=await read();
 assert.deepEqual([p.organization,p.contact,p.phone,p.logo],profile);
 await assert.rejects(api.saveProfile("other@example.test",profile));
 await assert.rejects(api.saveProfile(account,["","","","https://badlocalalike.com/image"]));
 role="staff";
 await assert.rejects(api.saveProfile(account,profile),/Denied/);
 await assert.rejects(api.catalog(),/Denied/);
 assert.equal(db.prepare("SELECT allowed FROM channel_rules").get().allowed,"[]");
 console.log("Partner directory persistence, access isolation and logo validation passed");
})().catch(e=>{console.error(e);process.exitCode=1});
