import type {Member} from './access';
import {PAGE_KEYS,type PermissionMap} from './page-permissions';
export type TeamIdentity={id:string;row:number;name:string;email:string;status:string};
export type DirectoryMember=Member&{name:string;teamId:string|null;teamStatus:string;accessGranted:boolean};
export function matchTeamAccess(people:TeamIdentity[],members:Member[]):DirectoryMember[]{
 const email=(s:string)=>s.trim().toLowerCase(),seen=new Set<string>();
 for(const p of people){if(!p.email)continue;const key=email(p.email);if(seen.has(key))throw Error('Duplicate team email. Resolve the directory before managing access.');seen.add(key);}
 const none=Object.fromEntries(PAGE_KEYS.map(k=>[k,'none'])) as PermissionMap;
 const result:DirectoryMember[]=people.map(p=>{const m=members.find(m=>email(m.email)===email(p.email));return {...(m||{id:null,email:email(p.email),role:'custom' as const,permissions:{...none},addedBy:'',createdAt:''}),name:p.name,teamId:p.id,teamStatus:p.status,accessGranted:!!m};});
 for(const m of members)if(!seen.has(email(m.email)))result.push({...m,name:m.email,teamId:null,teamStatus:'Profile needed',accessGranted:true});
 return result.sort((a,b)=>a.name.localeCompare(b.name));
}
