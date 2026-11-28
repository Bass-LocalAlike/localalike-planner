import 'server-only';
import {put,get,del} from '@vercel/blob';
import type {PrivateBlobPort} from './private-files';
export const vercelBlobProvider:PrivateBlobPort={
 async put(key,body,contentType){return put(key,new Blob([new Uint8Array(body)],{type:contentType}),{access:'private',addRandomSuffix:false,allowOverwrite:false,contentType});},
 async get(url){const result=await get(url,{access:'private',useCache:false});return result?.statusCode===200?{body:result.stream,size:result.blob.size}:null;},
 async remove(url){await del(url);},
};
