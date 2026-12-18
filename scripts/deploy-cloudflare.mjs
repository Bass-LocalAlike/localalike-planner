// The one supported way to release to Cloudflare: check, build, then upload with the commit
// recorded in the version message so the next release can be compared with this one.
//
//   npm run deploy:cloudflare                      release to all traffic
//   npm run deploy:cloudflare -- --upload-only     upload a version at 0% to test before switching
//   npm run deploy:cloudflare -- --replace-live=<version id>
//                                                  replace a production version whose commit is not on GitHub
import {spawnSync} from 'node:child_process';
import {rmSync} from 'node:fs';
import {check} from './cloudflare-release-guard.mjs';

const args=process.argv.slice(2),uploadOnly=args.includes('--upload-only');
const replaces=(args.find(arg=>arg.startsWith('--replace-live='))||'').slice('--replace-live='.length);
const unknown=args.filter(arg=>arg!=='--upload-only'&&!arg.startsWith('--replace-live='));
if(unknown.length){console.error('Unknown option: '+unknown.join(' '));process.exit(1);}

const first=check(replaces);
if(!first.ok){
 console.error('\nRelease refused. Cloudflare production only takes code that is on GitHub.\n');
 for(const problem of first.problems)console.error(' - '+problem);
 console.error('');process.exit(1);
}
console.log(`Release check passed for ${first.head.slice(0,7)}: ${first.notes.join('; ')}`);

const step=(command,list,env={})=>{const result=spawnSync(command,list,{stdio:'inherit',shell:true,env:{...process.env,...env}});if(result.status!==0)process.exit(result.status||1);};
// Old output must not leak into the release.
for(const folder of ['.next','.open-next'])rmSync(folder,{recursive:true,force:true});
step('npm',['run','build:cloudflare']);
// The build rewrites this tracked file; put it back so the tree is still exactly the commit.
spawnSync('git',['checkout','--','tsconfig.tsbuildinfo'],{stdio:'ignore'});

const subject=spawnSync('git',['log','-1','--format=%s'],{encoding:'utf8'}).stdout.trim().replace(/["`$\\\r\n]/g,' ').slice(0,80);
const short=first.head.slice(0,7),message=`"${subject} ${short}"`;
// wrangler runs the guard again through the config's build command; pass the same decision on.
const env={PLANNER_REPLACE_LIVE:replaces,WRANGLER_HIDE_BANNER:'true'};
if(uploadOnly){
 step('npx',['wrangler','versions','upload','--config','cloudflare/wrangler.web.jsonc','--tag',short,'--message',message],env);
 console.log('\nUploaded at 0%. Test it with the version override header, then switch traffic with:\n  npx wrangler versions deploy <new version id>@100% --config cloudflare/wrangler.web.jsonc --message '+message+' -y');
}else step('npx',['wrangler','deploy','--config','cloudflare/wrangler.web.jsonc','--tag',short,'--message',message],env);
