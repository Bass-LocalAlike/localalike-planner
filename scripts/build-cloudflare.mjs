import {spawnSync} from 'node:child_process';
// Builds the Next.js application as a Cloudflare Worker into .open-next/. Uploads nothing.
const result=spawnSync('npx',['opennextjs-cloudflare','build','-c','cloudflare/wrangler.web.jsonc'],{stdio:'inherit',shell:true,env:{...process.env,PLANNER_HOST:'cloudflare'}});
if(result.error)throw result.error;process.exit(result.status||0);