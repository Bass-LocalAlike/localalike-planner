import 'server-only';
import {createHash} from 'node:crypto';
import {mayShare,shareDb} from '@/lib/studio/project-shares';
import type {ShareReference} from './presentation';
const kinds:Record<string,'Projects'|'Exhibitions'|'Join-Tour'>={'marketing.Project':'Projects','marketing.Project.Exhibitions':'Exhibitions','marketing.Project.Join-Tour':'Join-Tour'};
const identity=(token:string)=>createHash('sha256').update(token).digest('hex');
export async function legacyLinks(actor:string,refs:ShareReference[]){const result=[];for(const ref of refs){const kind=kinds[ref.type];if(!kind||!await mayShare(actor,kind))continue;const rows=await shareDb().prepare('SELECT token,created_at FROM project_shares WHERE project_id=? AND kind=? AND active=1 ORDER BY created_at DESC LIMIT 100').bind(ref.id,kind).all<{token:string;created_at:string}>();for(const row of rows.results||[])result.push({id:identity(row.token),record:ref,createdAt:row.created_at});}return result;}
export async function manageLegacy(actor:string,ref:ShareReference,id:string,action:'copy'|'revoke'){
 const kind=kinds[ref?.type];if(!kind||!ref.id||!await mayShare(actor,kind))throw Error('Earlier sharing access is unavailable.');const rows=await shareDb().prepare('SELECT token FROM project_shares WHERE project_id=? AND kind=? AND active=1 LIMIT 100').bind(ref.id,kind).all<{token:string}>(),found=rows.results?.find(row=>identity(row.token)===id);if(!found)throw Error('Earlier link is unavailable.');if(action==='revoke'){await shareDb().prepare('UPDATE project_shares SET active=0,updated_at=? WHERE token=? AND active=1').bind(new Date().toISOString(),found.token).run();return {revoked:true};}return {path:'/shared/'+found.token};
}
