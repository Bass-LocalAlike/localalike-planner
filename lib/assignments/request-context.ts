import {listHeadPolicies} from './head-store';
import type {Authority,Department} from './model';
export type RequestContext={actorEmail:string;incomingDepartments:Department[];receivingDepartments:Department[];routingAvailable:boolean};
export async function requestContext(email:string):Promise<RequestContext>{try{const policies=await listHeadPolicies(),active=policies.filter(p=>p.effective);return {actorEmail:email,incomingDepartments:active.find(p=>p.email===email)?.departments||[],receivingDepartments:[...new Set(active.flatMap(p=>p.departments))],routingAvailable:true};}catch{return {actorEmail:email,incomingDepartments:[],receivingDepartments:[],routingAvailable:false};}}
export function requestAuthority(context:RequestContext):Authority{return {actor:{email:context.actorEmail,kind:'human'},acceptDepartments:context.incomingDepartments,visibleDepartments:context.incomingDepartments,coordinateDepartments:[],assignableOwners:[],representations:[]};}
