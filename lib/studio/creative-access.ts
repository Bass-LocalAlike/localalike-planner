import 'server-only';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {getRole,pageAccess} from '@/lib/access';
import {callStudio} from './server';
import type {Dataset} from './model';
export class CreativeError extends Error {constructor(message:string,readonly status=400){super(message);}}
export async function studioAssetAccess(id:string,write=false){
 const user=await getChatGPTUser();if(!user)throw new CreativeError('Sign in required.',401);
 return studioAssetAccessFor(id,user.email,write);
}

export async function studioAssetAccessFor(id:string,email:string,write=false){
 if(!/^M[\w-]{1,99}$/.test(id))throw new CreativeError('Choose a saved content record.');
 const user={email};
 const permission=await pageAccess(user.email,'marketing.content_studio');
 if(write?!permission.edit:!permission.view)throw new CreativeError('Content access is not assigned.',403);
 const data=await callStudio({action:'v4.studio',sheets:['Planner'],currentUserEmail:user.email}) as unknown as Dataset;
 const records=data.tables.Planner?.rows.filter(row=>row.id===id)||[];
 if(records.length!==1)throw new CreativeError('Content unavailable or duplicated.',404);
 const role=await getRole(user.email);
 return {data,record:records[0],user,writable:permission.edit,canApprove:permission.edit&&['owner','admin','marketing_head'].includes(role||'')};
}
