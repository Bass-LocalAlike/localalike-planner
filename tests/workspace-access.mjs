import assert from 'node:assert/strict';
import {readWorkspaceAccess} from '../lib/workspace-access.ts';
const original=globalThis.fetch,calls=[];
try{
 const signal=new AbortController().signal;
 globalThis.fetch=async(url,options)=>{calls.push([url,options]);return {ok:true,json:async()=>({user:{email:'member@example.test',displayName:'Member'},role:'custom',permissions:{}})};};
 assert.equal((await readWorkspaceAccess(signal)).user.email,'member@example.test');
 assert.equal(calls[0][0],'/api/me');assert.equal(calls[0][1].cache,'no-store');assert.equal(calls[0][1].signal,signal);
 for(const status of [401,403,500]){globalThis.fetch=async()=>({ok:false,status,json:async()=>{throw new Error('Error body must not be parsed or displayed');}});await assert.rejects(readWorkspaceAccess(),/could not be loaded/);}
 for(const payload of [{},{user:null,role:'custom'},{user:{email:''},role:'custom'},{user:{email:'member@example.test'}}]){globalThis.fetch=async()=>({ok:true,json:async()=>payload});await assert.rejects(readWorkspaceAccess(),/could not be loaded/);}
 globalThis.fetch=async()=>{throw new Error('Network unavailable');};await assert.rejects(readWorkspaceAccess(),/Network unavailable/);
}finally{globalThis.fetch=original;}
console.log('PASS startup readiness requires a successful authenticated payload and preserves cancellation/no-store');
