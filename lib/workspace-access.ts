import type {SiteRole} from './access';
import type {PermissionMap} from './page-permissions';

export type WorkspaceAccess={ownedProjects?:string[];editorProjects?:string[];user:{email:string;displayName:string};role:SiteRole;permissions?:PermissionMap};
/** Opening UI must never mistake an error payload for a ready, authorized workspace. */
export async function readWorkspaceAccess(signal?:AbortSignal):Promise<WorkspaceAccess>{
 const response=await fetch('/api/me',{cache:'no-store',signal});
 if(!response.ok)throw new Error('Workspace access could not be loaded.');
 const data=await response.json() as WorkspaceAccess;
 if(!data?.permissions||typeof data.permissions!=="object"||Array.isArray(data.permissions)||!data?.user||typeof data.user.email!=='string'||!data.user.email||typeof data.role!=='string'||!data.role)throw new Error('Workspace access could not be loaded.');
 return data;
}
