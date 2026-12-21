import 'server-only';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {contentProjectId} from "./project-scope";
import {directProjects,ownedProjects,getRole,pageAccess} from '@/lib/access';
import {callStudio} from './server';
import type {Dataset} from './model';
export class CreativeError extends Error {constructor(message:string,readonly status=400){super(message);}}
export async function studioAssetAccess(id:string,write=false,interactive=true){
 const user=await getChatGPTUser();if(!user)throw new CreativeError('Sign in required.',401);
 return studioAssetAccessFor(id,user.email,write,interactive);
}

export async function studioAssetAccessFor(id:string,email:string,write=false,interactive=false){
 if(!/^M[\w-]{1,99}$/.test(id))throw new CreativeError('Choose a saved content record.');
 const user={email};
 const permission=await pageAccess(user.email,'marketing.content_studio');
 // Only interactive asset and draft operations may fall back to a project grant.
 // Background publishing actors must still have their original department permissions.
 if(interactive && !permission.edit){
  const grants=[...await directProjects(email),...await ownedProjects(email)];
  if(grants.length){
   const data=await callStudio({action:'v4.studio',sheets:['Project','Planner'],currentUserEmail:email}) as unknown as Dataset;
   const matches=data.tables.Planner?.rows.filter(row=>row.id===id)||[];
   if(matches.length===1 && grants.includes(contentProjectId(data,matches[0])))
    return {data,record:matches[0],user,writable:true,canApprove:false,projectOnly:true};
  }
 }
 if(write?!permission.edit:!permission.view)throw new CreativeError('Content access is not assigned.',403);
 const data=await callStudio({action:'v4.studio',sheets:['Planner'],currentUserEmail:user.email}) as unknown as Dataset;
 const records=data.tables.Planner?.rows.filter(row=>row.id===id)||[];
 if(records.length!==1)throw new CreativeError('Content unavailable or duplicated.',404);
 const role=await getRole(user.email);
 return {data,record:records[0],user,projectOnly:false,writable:permission.edit,canApprove:permission.edit&&['owner','admin','marketing_head'].includes(role||'')};
}
