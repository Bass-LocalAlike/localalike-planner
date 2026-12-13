const {buildSync}=require('esbuild'),{chromium}=require('playwright'),assert=require('node:assert/strict');
const r=buildSync({bundle:true,jsx:'automatic',write:false,outdir:'tmp',stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import Meta from './app/studio/meta-publishing';
import {useDestinationDraft} from './app/studio/destination-versions';
import './app/studio/content-workspace.css';
const versions=['Instagram','Facebook'].map((channel,i)=>({id:channel,account:'Local Alike',channel,pageId:'123',format:'Carousel',caption:'Sample',assets:['a','b'],approvedRevision:1,language:'English',copy:''}));
const assets=['a','b'].map(id=>({id,versions:[{id,thumbnail:id,preview:id,original:id,name:id+'.png',width:600,height:600}]}));
const creative={revision:1,writable:true,uploadsEnabled:true,state:{assets,approvals:[],comments:[]}};
const jobs=versions.map((v,i)=>({id:v.id,status:'ready',checkpoint:{},payload:{platform:v.channel.toLowerCase(),account:v.account,destinationId:v.id,graphics:[],pageId:'123',scheduledAt:Date.parse('2099-01-01T'+(i?'12':'11')+':30Z')}}));
window.fetch=async (url,opts)=>{
if(opts?.method==='POST'){
 const {action,id}=JSON.parse(opts.body);
 if(action!=='cancel'||id!=='Facebook')throw Error('Unexpected action');
 return Response.json({job:{...jobs[1],status:'cancelled'}});
}
return Response.json(url.includes('destinations')?{versions,creative,writable:true}:url.includes('publishing')?{canPublish:true,schedulingAvailable:true,jobs,accounts:[{name:'Local Alike',instagramName:'localalike',facebook:true,instagram:true,pageId:'123'},{name:'Partner',facebook:true,pageId:'456'}]}:creative);};
function App(){const draft=useDestinationDraft('sample',true);return <div className="studio-content-editor"><Meta content="sample" publishDate="2099-01-01" draft={draft} canEdit contentDirty={false} onBusyChange={()=>{}}/><div className="content-footer-secondary"/></div>}
createRoot(document.body).render(<App/>);`}});
(async()=>{let b=await chromium.launch({channel:'chrome'});try{let p=await b.newPage();p.on('pageerror',e=>console.log(e.message));await p.setContent('<style>*{box-sizing:border-box}body{font:14px Arial}</style><body/>');for(let f of r.outputFiles)await (f.path.endsWith('css')?p.addStyleTag({content:f.text}):p.addScriptTag({content:f.text}));
await p.getByText('Publish now',{exact:true}).waitFor({timeout:3000});
for(let label of ['Publish now','Change account or posting mode','Manage accounts'])assert.equal(await p.getByText(label,{exact:true}).count(),1);
assert.equal(await p.getByLabel('Time (Bangkok)').inputValue(),'18:30');
await p.getByRole('button',{name:/^Facebook · Local/}).click();assert.equal(await p.getByLabel('Time (Bangkok)').inputValue(),'19:30');
await p.locator('.creative-upload-area').waitFor({timeout:2000});assert.equal(await p.locator('.creative-review-strip').count(),1);
for(let width of [1050,390]){await p.setViewportSize({width,height:850});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)}
await p.getByText('Publish now',{exact:true}).click();
assert.equal(await p.locator('[role=dialog] input[type=checkbox]').count(),2);
assert.ok(await p.getByText('Confirm publish now (0)').isDisabled());
await p.getByText('Back',{exact:true}).click();
assert.equal(await p.getByText('Publish now',{exact:true}).count(),1);
assert.equal(await p.locator('.content-footer-secondary button').count(),1);
assert.equal(await p.locator('.publishing-history').count(),0);
await p.getByRole('button',{name:/Comment \(/}).click();
assert.ok(await p.locator('.creative-review-feedback').isVisible());
assert.ok(await p.getByLabel('Connected account').isDisabled());
await p.getByText('Change account or posting mode').click();
await p.getByText('Cancel schedule and unlock').click();
await p.getByLabel('Connected account').selectOption('456',{timeout:2500});
await p.getByLabel('Posting mode').selectOption('manual');
assert.ok(await p.getByLabel('Account name or link').isVisible());
await p.getByRole('button',{name:/^Instagram ·/}).click();
assert.equal(await p.getByLabel('Time (Bangkok)').inputValue(),'18:30');
console.log('PASS single destination controls, confirmation back, media strip, Bangkok time and mobile width');
}finally{await b.close()}})()
