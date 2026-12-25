// Read-only audit of scheduled Facebook and Instagram destinations, from JSON exports of the production tables
// (wrangler d1 execute --json: studio_destinations, studio_publish_approvals, studio_plan_state, studio_publishing,
// studio_creative, studio_schedule_checks). It uses the repository's own approval rules and writes nothing anywhere.
// Usage: node scripts/audit-publishing.cjs <folder with dest.json appr.json state.json jobs.json creative.json checks.json> [now-ms]
const ts=require('typescript'),fs=require('node:fs'),path=require('node:path');
const cache=new Map();
function load(file){
 if(cache.has(file))return cache.get(file);
 const out={};cache.set(file,out);
 new Function('exports','require',ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}))(out,name=>{
  if(name==='server-only')return {};
  const target=name.startsWith('@/')?path.resolve(name.slice(2)):name.startsWith('.')?path.resolve(path.dirname(file),name):null;
  if(!target)return require(name);
  for(const f of [target+'.ts',target+'.tsx',path.join(target,'index.ts')])if(fs.existsSync(f))return load(f);
  return require(target);
 });
 return out;
}
const dir=process.argv[2],now=Number(process.argv[3]||Date.now());
const read=name=>{const raw=fs.readFileSync(path.join(dir,name+'.json'),'utf8').replace(/^\uFEFF/,'');return JSON.parse(raw)[0].results;};
const {finalApprovals}=load(path.resolve('lib/studio/publishing/final-approval.ts'));
const {creativeApproved,creativeManifest}=load(path.resolve('lib/studio/creative-model.ts'));
const {autoPublishFormats}=load(path.resolve('lib/studio/destinations.ts'));
const approvals=read('appr').map(r=>({id:r.id,contentId:r.content_id,destinationId:r.destination_id,state:r.state,snapshot:r.snapshot,approvedBy:r.approved_by,approvedAt:r.approved_at,fingerprint:r.fingerprint}));
const jobs=read('jobs').map(r=>({...r,payload:JSON.parse(r.payload_json),checkpoint:JSON.parse(r.checkpoint_json)}));
const states=read('state'),checks=read('checks'),creatives=new Map(read('creative').map(r=>[r.content_id,r.state_json?JSON.parse(r.state_json):null]));
const bangkok=at=>new Date(at+25200000).toISOString().slice(0,16).replace('T',' ');
const rows=[];
for(const r of read('dest')){
 const versions=JSON.parse(r.versions),creative=creatives.get(r.content_id)||{assets:[],comments:[],approvals:[]};
 const covered=finalApprovals(approvals.filter(a=>a.contentId===r.content_id),versions,creative);
 for(const d of versions){
  const platform=String(d.channel||'').toLowerCase();
  const mine=jobs.filter(j=>j.content_id===r.content_id&&j.platform===platform&&(j.payload.destinationId?j.payload.destinationId===d.id:j.page_id===d.pageId));
  const active=mine.filter(j=>!['cancelled','published'].includes(j.status)),published=mine.filter(j=>j.status==='published');
  const live=!!(d.liveUrl||d.manualPosted)||published.length>0;
  if(live&&!active.length)continue;                                   // Delivered: outside the scheduled set.
  if(!d.plannedAt&&!active.length)continue;                           // Not scheduled.
  if(d.planCancelled&&!active.length)continue;
  if(!active.length&&!d.autoPublish)continue;                         // Manual post with a time: not an Auto-publish destination.
  if(d.plannedAt&&d.plannedAt<now-86400000&&!active.length)continue;  // Long past, nothing executable: history.
  const state=states.find(s=>s.content_id===r.content_id&&s.destination_id===d.id);
  const approval=approvals.find(a=>a.contentId===r.content_id&&a.destinationId===d.id&&a.state==='valid');
  const job=active[0],findings=[],notes=[];
  // Exactly one executable job, and never one beside a published receipt.
  if(active.length>1)findings.push(['Duplicate job',active.length+' active jobs']);
  if(published.length&&active.length)findings.push(['Duplicate job','active job beside a published receipt']);
  // Approval of the exact package.
  const plan=!!job?.payload.planApproval;
  if(plan){
   if(!approval)findings.push(['Invalidated creative approval','job approval '+job.payload.planApproval.slice(0,8)+' no longer valid']);
   else if(approval.id!==job.payload.planApproval)findings.push(['Approval synchronization issue','job carries an older approval']);
   else if(!covered[d.id])findings.push(['Invalidated creative approval','package changed since approval']);
  }else if(job){
   if(!creativeApproved(creative))findings.push(['Invalidated creative approval','media approval missing or invalidated']);
   else if(creativeManifest(creative)!==job.payload.creativeManifest)findings.push(['Invalidated creative approval','media changed since the job was made']);
  }
  // Media, time, format, language and account.
  const missingMedia=(d.assets||[]).filter(id=>!creative.assets.some(a=>a.id===id));
  if(!(d.assets||[]).length&&!d.mediaUrl)findings.push(['Genuine publishing blocker','no media selected']);
  if(missingMedia.length)findings.push(['Genuine publishing blocker',missingMedia.length+' media missing']);
  if(job&&job.payload.scheduledAt!==d.plannedAt)findings.push(['Genuine publishing blocker','job time '+bangkok(job.payload.scheduledAt||0)+' ≠ planned '+bangkok(d.plannedAt||0)]);
  if(job&&JSON.stringify(job.payload.assets)!==JSON.stringify(d.assets))findings.push([plan?'Invalidated creative approval':'Approval synchronization issue','job media order differs from destination']);
  if(job&&job.payload.caption!==(d.caption||'').trim())findings.push([plan?'Invalidated creative approval':'Approval synchronization issue','job caption differs from destination']);
  if(d.autoPublish&&!autoPublishFormats(d.channel).includes(d.format))findings.push(['Genuine publishing blocker','format '+d.format+' not publishable']);
  // Thai letters only: the baht sign (U+0E3F) is in the Thai block but appears in English captions.
  const thai=/[\u0e01-\u0e3a\u0e40-\u0e5b]/.test(d.caption||'');
  if(d.language==='English'&&thai||d.language==='Thai'&&!thai)notes.push('language '+d.language+(thai?' but Thai text':' but no Thai text'));
  if(!d.pageId)findings.push(['Genuine publishing blocker','no connected account']);
  const check=job&&checks.filter(c=>c.job===job.id).sort((a,b)=>b.checked-a.checked)[0];
  if(check&&check.code!==200&&check.code!==202)findings.push(['Genuine publishing blocker','last pre-check '+check.phase+' '+check.code]);
  // Executable job present for an approved, eligible plan.
  if(!job&&d.autoPublish&&!live){
   if(approval&&covered[d.id])findings.push(['Missing executable job','approved, no job ('+(state?.status||'no saved state')+')']);
   else if(d.plannedAt>now)notes.push('not yet approved ('+(state?.status||'no saved state')+')');
  }
  if(d.plannedAt&&d.plannedAt<=now&&!live&&!(job&&job.status!=='ready'))findings.push(['Genuine publishing blocker','planned time passed without delivery']);
  // What screens showed before this fix: an approved, scheduled plan post read as "Production tasks incomplete"
  // within 24 hours, and its media as not approved.
  const display=[];
  if(plan&&state&&['scheduled','publishing'].includes(state.status))display.push('orange warning within 24h');
  if(plan&&covered[d.id]&&!creativeApproved(creative))display.push('Approve media button shown');
  if(display.length&&!findings.length)findings.push(['Display inconsistency only',display.join('; ')]);
  rows.push({content:r.content_id,channel:d.channel,at:d.plannedAt?bangkok(d.plannedAt):'',job:job?job.id.slice(0,8)+' '+job.status+(plan?' plan':' legacy'):'none',
   class:findings.length?findings[0][0]:'Healthy',detail:[...findings.map(f=>f[1]),...notes].join('; '),display,mediaApprovalFixed:display.includes('Approve media button shown'),orangeFixed:display.includes('orange warning within 24h')});
 }
}
rows.sort((a,b)=>a.at.localeCompare(b.at));
const summary={};for(const r of rows)summary[r.class]=(summary[r.class]||0)+1;
console.log(JSON.stringify({audited:rows.length,summary,orangeFixed:rows.filter(r=>r.orangeFixed).length,mediaApprovalFixed:rows.filter(r=>r.mediaApprovalFixed).length,
 jobs:{active:jobs.filter(j=>!['cancelled','published'].includes(j.status)).length,byStatus:jobs.reduce((m,j)=>(m[j.status]=(m[j.status]||0)+1,m),{})},rows},null,1));
