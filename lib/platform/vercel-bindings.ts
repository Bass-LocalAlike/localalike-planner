import 'server-only';
import {RemoteDatabase,createRemoteTransport} from './remote-d1';
import {PrivateFiles} from './private-files';
import {vercelBlobProvider} from './vercel-blob-provider';
let database:RemoteDatabase|undefined,files:PrivateFiles|undefined;
/** Webpack alias used only by the Vercel candidate. Existing Cloudflare build keeps native bindings. */
export const env:{readonly DB?:D1Database;readonly BUCKET?:R2Bucket}={
 get DB(){
  if(!process.env.PLANNER_DATABASE_BRIDGE_URL||!process.env.PLANNER_DATABASE_BRIDGE_SECRET)return undefined;
  database??=new RemoteDatabase(createRemoteTransport({url:process.env.PLANNER_DATABASE_BRIDGE_URL,secret:process.env.PLANNER_DATABASE_BRIDGE_SECRET}));
  return database as unknown as D1Database;
 },
 get BUCKET(){
  if(!this.DB||!database||!process.env.BLOB_READ_WRITE_TOKEN)return undefined;
  files??=new PrivateFiles(database,vercelBlobProvider);return files as unknown as R2Bucket;
 }
};
