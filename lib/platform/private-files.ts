import type {RemoteDatabase} from './remote-d1';
export type FileMetadata={key:string;blob_url:string;size:number;content_type:string;metadata_json:string};
export type PrivateBlobPort={
 put:(key:string,body:Uint8Array,contentType:string)=>Promise<{url:string}>;
 get:(url:string)=>Promise<{body:ReadableStream<Uint8Array>;size:number}|null>;
 remove:(url:string)=>Promise<void>;
};
function checkKey(key:string){if(!/^(ugc-evidence|sales-itinerary|studio-assets|external-review|kpi-proof|work-request|survey-media|marketing-direction)\/[A-Za-z0-9%_./-]+$/.test(key)||key.split('/').includes('..'))throw Error('Invalid private object key.');}
function privateUrl(value:string){const u=new URL(value);if(u.protocol!=='https:'||!u.hostname.endsWith('.private.blob.vercel-storage.com')||u.username||u.password)throw Error('A private Blob store is required.');return u.href;}
/** Preserves application object keys and authorization metadata; never returns a Blob URL to a browser. */
export class PrivateFiles {
 constructor(private db:Pick<RemoteDatabase,'prepare'>,private provider:PrivateBlobPort){}
 async put(key:string,input:ArrayBuffer|Uint8Array,options:{httpMetadata?:{contentType?:string};customMetadata?:Record<string,string>}={}){
  checkKey(key);const bytes=input instanceof Uint8Array?input:new Uint8Array(input),contentType=options.httpMetadata?.contentType||'application/octet-stream';
  if(!bytes.length||bytes.length>20*1024*1024)throw Error('File size exceeds the supported limit.');
  if(await this.db.prepare('SELECT key FROM portable_files WHERE key=?').bind(key).first())throw Error('The object key already exists.');
  const object=await this.provider.put(key,bytes,contentType),url=privateUrl(object.url);
  // Do not delete an uploaded blob on an uncertain DB response: the insert may have committed.
  // Retain that key and reconcile it rather than risk deleting a referenced object.
  try{await this.db.prepare('INSERT INTO portable_files (key,blob_url,size,content_type,metadata_json) VALUES (?,?,?,?,?)').bind(key,url,bytes.length,contentType,JSON.stringify(options.customMetadata||{})).run();}
  catch{throw Error('File metadata not confirmed. Retain the object key for recovery; do not repeat this upload blindly.');}
  return {key,size:bytes.length};
 }
 async get(key:string){checkKey(key);const row=await this.db.prepare('SELECT key,blob_url,size,content_type,metadata_json FROM portable_files WHERE key=?').bind(key).first<FileMetadata>();if(!row)return null;
  const object=await this.provider.get(privateUrl(row.blob_url));if(!object||object.size!==row.size)throw Error('Private object integrity check failed.');
  return {key:row.key,size:row.size,body:object.body,httpMetadata:{contentType:row.content_type},customMetadata:JSON.parse(row.metadata_json) as Record<string,string>};
 }
 async head(key:string){checkKey(key);const row=await this.db.prepare('SELECT key,blob_url,size,content_type,metadata_json FROM portable_files WHERE key=?').bind(key).first<FileMetadata>();if(!row)return null;
  privateUrl(row.blob_url);return {key:row.key,size:row.size,httpMetadata:{contentType:row.content_type},customMetadata:JSON.parse(row.metadata_json) as Record<string,string>};
 }
 async delete(key:string){
  checkKey(key);
  const row=await this.db.prepare('SELECT blob_url FROM portable_files WHERE key=?').bind(key).first<{blob_url:string}>();
  if(!row)return;
  await this.provider.remove(privateUrl(row.blob_url));
  await this.db.prepare('DELETE FROM portable_files WHERE key=? AND blob_url=?').bind(key,row.blob_url).run();
 }
 async list(options:{prefix:string;limit:number}){
  if(!options.prefix||!Number.isInteger(options.limit)||options.limit<1||options.limit>1000)throw Error('A bounded object prefix is required.');
  const rows=await this.db.prepare('SELECT key,size FROM portable_files WHERE substr(key,1,?)=? ORDER BY key LIMIT ?').bind(options.prefix.length,options.prefix,options.limit+1).all<{key:string;size:number}>();
  return {objects:rows.results.slice(0,options.limit),truncated:rows.results.length>options.limit};
 }
}
