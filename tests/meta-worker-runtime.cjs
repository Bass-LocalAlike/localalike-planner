const {Miniflare,convertV4MiniflareOptions}=require('miniflare');
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const files=['lib/meta/connections.ts','lib/studio/publishing/meta.ts','cloudflare/meta-scheduler.ts','cloudflare/studio-publish-scheduler.ts'];
 const modes=files.map(file=>fs.readFileSync(file,'utf8').match(/redirect:\s*'([^']+)'/)?.[1]);
 let hits=0;
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,compatibilityDate:'2026-05-15',script:`
 export default {async fetch(){
  const statuses=[];
  for(const redirect of ${JSON.stringify(modes)}){
   const result=await fetch('https://fixture.invalid/check',{method:'POST',redirect,body:'synthetic'});
   statuses.push(result.status);
  }
  return Response.json(statuses);
 }}`,outboundService:async req=>{
  hits++;
  assert.equal(new URL(req.url).hostname,'fixture.invalid');
  return new Response(null,{status:307,headers:{location:'https://blocked.invalid'}});
 }}));
 try{
  assert.deepEqual(await (await mf.dispatchFetch('https://worker.invalid/')).json(),[307,307,307,307]);
  assert.equal(hits,4);
  console.log('PASS Cloudflare runtime accepts all four Meta request modes and never follows redirects');
 }finally{await mf.dispose();}
})().catch(e=>{console.error(e);process.exitCode=1});
