// Refuses a Cloudflare release unless the code being released is on GitHub and already contains
// what production is running. Runs from `npm run deploy:cloudflare` and, through the `build`
// setting in cloudflare/wrangler.web.jsonc, from a direct `wrangler deploy` or
// `wrangler versions upload` as well.
//
// Three checks, all of which must pass:
//   1. Nothing uncommitted: the release is exactly one commit.
//   2. That commit is on GitHub (some branch of `origin` contains it) and is not missing anything
//      from origin/main.
//   3. The commit production was built from is an ancestor of this one, so this release cannot
//      drop work that someone else already released.
//
// When production's commit cannot be identified, the only way forward is to name the live
// version id on purpose: `npm run deploy:cloudflare -- --replace-live=<version id>`.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const CONFIG='cloudflare/wrangler.web.jsonc';
const run=(command,args,options={})=>spawnSync(command,args,{encoding:'utf8',shell:command==='npx',...options});
const git=(...args)=>{const result=run('git',args);return {ok:result.status===0,out:(result.stdout||'').trim()};};

/** The commit named in a deployment message ("Scoped KPI authentication 084420a"). Pure, tested. */
export function commitIn(message){
 const found=String(message||'').match(/\b[0-9a-f]{7,40}\b/g);
 return found?found[found.length-1]:'';
}
/** Pure decision for check 3. `live` is what Cloudflare reports; `ancestor` says whether git has that commit under HEAD. */
export function liveVerdict({versionId,message},ancestor,replaces){
 const commit=commitIn(message);
 if(replaces)return replaces===versionId?{ok:true,note:`replacing live version ${versionId} on purpose`}:{ok:false,reason:`--replace-live names ${replaces}, but production is running ${versionId||'an unknown version'}. Check again before replacing it.`};
 if(!commit)return {ok:false,reason:`Production (version ${versionId||'unknown'}) was released without a commit in its message, so it cannot be compared with yours.`};
 if(ancestor===null)return {ok:false,reason:`Production was built from commit ${commit}, which is not on GitHub. Ask whoever released it to push that work, pull it, then release again.`};
 if(!ancestor)return {ok:false,reason:`Production was built from commit ${commit}, which your commit does not contain. Pull or merge it first, then release again.`};
 return {ok:true,note:`production commit ${commit} is included`};
}

function liveDeployment(){
 const result=run('npx',['wrangler','deployments','status','--config',CONFIG,'--json'],{env:{...process.env,WRANGLER_HIDE_BANNER:'true'}});
 if(result.status!==0)return null;
 try{
  const text=result.stdout,data=JSON.parse(text.slice(text.indexOf('{')));
  const versions=[...(data.versions||[])].sort((a,b)=>b.percentage-a.percentage);
  const versionId=versions[0]?.version_id||'';let message=data.annotations?.['workers/message']||'';
  // A release made with `wrangler deploy --message` records the commit on the version instead.
  if(!commitIn(message)&&versionId){
   const view=run('npx',['wrangler','versions','view',versionId,'--config',CONFIG,'--json'],{env:{...process.env,WRANGLER_HIDE_BANNER:'true'}});
   try{const notes=JSON.parse(view.stdout.slice(view.stdout.indexOf('{'))).annotations||{};message=[message,notes['workers/message'],notes['workers/tag']].filter(Boolean).join(' ');}catch{}
  }
  return {versionId,message};
 }catch{return null;}
}

export function check(replaces=process.env.PLANNER_REPLACE_LIVE||''){
 const problems=[],notes=[];
 process.chdir(fileURLToPath(new URL('..',import.meta.url)));
 const head=git('rev-parse','HEAD').out;
 if(!head)return {ok:false,problems:['This is not a git checkout, so the release cannot be traced to a commit.'],notes,head:''};
 const dirty=git('status','--porcelain').out;
 if(dirty)problems.push(`There are uncommitted changes (${dirty.split('\n').length} file(s)). Commit and push them first.`);
 if(!git('fetch','--quiet','origin').ok)problems.push('GitHub could not be reached, so the release cannot be checked. Fix the connection or sign-in and try again.');
 else{
  if(!git('branch','-r','--contains',head).out)problems.push(`Commit ${head.slice(0,7)} is not on GitHub. Push it first.`);
  const behind=Number(git('rev-list','--count',`${head}..origin/main`).out||0);
  if(behind)problems.push(`Your commit is missing ${behind} commit(s) from origin/main. Merge origin/main first.`);
  const live=liveDeployment();
  if(!live)problems.push('The running production version could not be read from Cloudflare. Sign in with `npx wrangler login` and try again.');
  else{
   const commit=commitIn(live.message),known=commit&&git('cat-file','-e',`${commit}^{commit}`).ok;
   const verdict=liveVerdict(live,commit?(known?git('merge-base','--is-ancestor',commit,head).ok:null):false,replaces);
   if(verdict.ok)notes.push(verdict.note);else problems.push(verdict.reason+(replaces?'':`\n   If that work is meant to be replaced: npm run deploy:cloudflare -- --replace-live=${live.versionId}`));
  }
 }
 return {ok:!problems.length,problems,notes,head};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const result=check();
 if(!result.ok){
  console.error('\nRelease refused. Cloudflare production only takes code that is on GitHub.\n');
  for(const problem of result.problems)console.error(' - '+problem);
  console.error('');
  process.exit(1);
 }
 console.log(`Release check passed for ${result.head.slice(0,7)}: ${result.notes.join('; ')}`);
}
