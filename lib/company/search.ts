import type {PermissionMap} from '../page-permissions';
import {canView} from '../page-permissions';
import {COMPANY_MODULES,COMPANY_PATHS} from './modules';
import {companyRecords} from './store';
export async function searchCompany(permissions:PermissionMap,query:string,email:string){const terms=query.toLocaleLowerCase().split(/\s+/).filter(Boolean);if(query.length<2)return {records:[],available:true};let available=true;const groups=await Promise.all(Object.entries(COMPANY_MODULES).filter(([,m])=>!m.readOnly&&canView(permissions,m.key)).map(async([key,m])=>{try{return (await companyRecords(key,email)).filter(row=>terms.every(term=>JSON.stringify([row.id,row.title,row.status,row.fields,row.notes]).toLocaleLowerCase().includes(term))).slice(0,20).map(row=>({id:row.id,title:row.title,kind:m.title,status:row.status,href:COMPANY_PATHS[key]+'?record='+encodeURIComponent(row.id)}));}catch{available=false;return [];}}));return {records:groups.flat().slice(0,20),available};}
