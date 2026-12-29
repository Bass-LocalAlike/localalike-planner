import 'server-only';
import {effectiveAuthority} from '@/lib/projects/function-access';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {contentProjectId} from "./project-scope";
import {directProjects,ownedProjects,getRole,pageAccess} from '@/lib/access';
import {callStudio} from './server';
import type {Dataset} from './model';
import {projectGrant} from '@/lib/projects/function-access-store';
export class CreativeError extends Error {constructor(message:string,readonly status=400){super(message);}}
export async function studioAssetAccess(id:string,write=false,interactive=true){
 const user=await getChatGPTUser();if(!user)throw new CreativeError('Sign in required.',401);
 return studioAssetAccessFor(id,user.email,write,interactive);
}

/**
 * Who may read, change, approve and publish one content record's media, destinations and schedule.
 * Department access works as before. A project grant follows that person's Content level for the record's
 * project; approval and publishing come only from authority an owner delegated for that one project.
 * Scheduled workers recheck the project grant under the recorded approver before every step.
 */
export async function studioAssetAccessFor(id:string,email:string,write=false,interactive=false){
 if(!/^M[\w-]{1,99}$/.test(id))throw new CreativeError('Choose a saved content record.');
 const user={email};
 const permission=await pageAccess(user.email,'marketing.content_studio');
 if(!permission.edit){
  const direct=await directProjects(email),owned=await ownedProjects(email);
  if(direct.length||owned.length){
   const data=await callStudio({action:'v4.studio',sheets:['Project','Planner'],currentUserEmail:email}) as unknown as Dataset;
   const matches=data.tables.Planner?.rows.filter(row=>row.id===id)||[];
   const project=matches.length===1?contentProjectId(data,matches[0]):'';
   if(project&&owned.includes(project))return {data,record:matches[0],user,writable:true,canApprove:false,canPublish:false,rights:undefined,projectOnly:true,project};
   if(project&&direct.includes(project)){
    const grant=await projectGrant(email,project);
    if(!grant||grant.expired||grant.levels.content==='hide')throw new CreativeError('Content access is not assigned.',403);
    const writable=grant.levels.content==='edit';
    const rights=effectiveAuthority(grant.authority);
    if(!interactive&&(!writable||!rights.automatic))throw new CreativeError('Publishing authority for this project is not assigned.',403);
    if(write&&!writable)throw new CreativeError('Your access to this content is view only.',403);
    return {data,record:matches[0],user,writable,rights,canApprove:writable&&rights.approve,canPublish:writable&&rights.publish,projectOnly:true,project};
   }
  }
 }
 if(write?!permission.edit:!permission.view)throw new CreativeError('Content access is not assigned.',403);
 const data=await callStudio({action:'v4.studio',sheets:['Planner'],currentUserEmail:user.email}) as unknown as Dataset;
 const records=data.tables.Planner?.rows.filter(row=>row.id===id)||[];
 if(records.length!==1)throw new CreativeError('Content unavailable or duplicated.',404);
 const role=await getRole(user.email);
 const canApprove=permission.edit&&['owner','admin','marketing_head'].includes(role||'');
 return {data,record:records[0],user,rights:undefined,projectOnly:false,writable:permission.edit,canApprove,canPublish:undefined as boolean|undefined,project:''};
}
