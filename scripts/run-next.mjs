import {spawnSync} from 'node:child_process';
const [command,...args]=process.argv.slice(2);
if(!['dev','build','start'].includes(command))throw Error('Expected dev, build or start.');
const result=spawnSync(process.execPath,['node_modules/next/dist/bin/next',command,...args],{stdio:'inherit',env:{...process.env,PLANNER_RUNTIME:'vercel'}});
if(result.error)throw result.error;process.exit(result.status??1);
