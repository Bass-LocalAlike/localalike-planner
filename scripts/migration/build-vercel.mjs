import {spawnSync} from 'node:child_process';
// Local build only. Does not upload or activate a project, storage or schedule.
const result=spawnSync(process.execPath,['node_modules/next/dist/bin/next','build','--webpack'],{stdio:'inherit',env:{...process.env,PLANNER_RUNTIME:'vercel',NEXT_TELEMETRY_DISABLED:'1'}});
if(result.error)throw result.error;process.exit(result.status||0);
