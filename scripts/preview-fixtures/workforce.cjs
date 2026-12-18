// /api/workforce* — minimal valid AI Office payload (same approach as scripts/preview-office-site.cjs:
// the real lib/workforce model is bundled once so standing charters and encoded remarks stay valid).
const os=require('os'),path=require('path');
const {ME,PEOPLE}=require('./people.cjs');
function bundle(name,contents){try{const out=path.join(os.tmpdir(),'localalike-preview-app-'+name+'.cjs');require('esbuild').buildSync({stdin:{contents,resolveDir:process.cwd(),loader:'ts'},bundle:true,platform:'node',format:'cjs',outfile:out,alias:{'@':process.cwd()},logLevel:'silent'});delete require.cache[require.resolve(out)];return require(out);}catch(error){console.error('[preview] workforce '+name+' unavailable:',error.message);return null;}}
let model,layout;
function payload(){
 if(model===undefined)model=bundle('workforce-model',"export * from './lib/workforce/model';");
 const profiles=model?.PROFILES||[],at=new Date(Date.now()-3*36e5).toISOString();
 const tasks=profiles.map((p,i)=>{const assignment={version:1,profile:p.id,state:'queued',events:[{action:'message',at,actor:'Synthetic preview',text:'Synthetic office conversation for checking spacing and readability. No real message was sent.'}]};let raw='';try{raw=model.encode(assignment);}catch{/* raw stays empty */}return {id:'PREVIEW-'+i,title:'Standing charter — '+p.name,raw,brief:'Synthetic visual preview',assignment};});
 return {parents:[{source:'Project',id:'PRJ-PV-001',title:'Preview community project'}],team:PEOPLE.map(p=>p.name),contacts:[],members:[],canConfigure:false,execution:{verified:false,mode:'external-workflow',detail:'Synthetic preview: nothing is executed.'},tasks,canEdit:true,canControl:true,actorEmail:ME.email,controls:Object.fromEntries(profiles.map(p=>[p.id,true])),observedAt:new Date().toISOString()};
}
exports.handle=(pathname,params)=>{
 if(pathname==='/api/workforce'){const data=payload();return params.get('activity')==='1'?{tasks:data.tasks,controls:data.controls,observedAt:data.observedAt}:data;}
 if(pathname==='/api/workforce/questions')return {questions:[]};
 if(pathname==='/api/workforce/layout'){if(layout===undefined)layout=bundle('workforce-layout',"export * from './app/workforce/office-layout-model';export * from './lib/workforce/office-layout';");return layout?.DEFAULT_LAYOUT?{layout:layout.DEFAULT_LAYOUT,revision:0}:{__status:404,body:{error:'Preview: no synthetic data for this page'}};}
 return undefined;
};
