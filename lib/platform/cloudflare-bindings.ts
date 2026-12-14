import 'server-only';
import {getCloudflareContext} from '@opennextjs/cloudflare';
import {PrivateFiles} from './private-files';
import {vercelBlobProvider} from './vercel-blob-provider';
import type {RemoteDatabase} from './remote-d1';
/**
 * Webpack alias for `cloudflare:workers` when the Next.js build is hosted on Cloudflare Workers.
 * The database is the Worker's own D1 binding (no bridge hop). Files stay in the existing private
 * Blob store, addressed through the same `portable_files` table, so no object is moved.
 */
function database():D1Database|undefined{
 try{return (getCloudflareContext().env as {DB?:D1Database}).DB;}catch{return undefined;}
}
export const env:{readonly DB?:D1Database;readonly BUCKET?:R2Bucket}={
 get DB(){return database();},
 get BUCKET(){
  const db=database();
  if(!db||!process.env.BLOB_READ_WRITE_TOKEN)return undefined;
  return new PrivateFiles(db as unknown as Pick<RemoteDatabase,'prepare'>,vercelBlobProvider) as unknown as R2Bucket;
 }
};
