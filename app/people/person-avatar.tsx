'use client';
import {useEffect,useState} from 'react';
import {initials} from '@/lib/people/model';
import './people.css';

export type Identity={id:string;email:string;name:string;nickname:string;photo:number};
let cache:Promise<Map<string,Identity>>|null=null;
function load(){
 cache??=fetch('/api/people/insight?view=identities',{cache:'no-store'}).then(async response=>{const data=await response.json() as {people?:Identity[]};if(!response.ok)throw Error('unavailable');return new Map((data.people||[]).map(person=>[person.email,person]));}).catch(()=>{cache=null;return new Map<string,Identity>();});
 return cache;
}
/** Tell every mounted avatar and name that a profile changed. */
export function peopleChanged(){cache=null;if(typeof window!=='undefined')window.dispatchEvent(new Event('people:changed'));}
/**
 * The shared identity lookup: one person, one name and one photo wherever Planner shows them.
 * Any screen can call `usePeople()` and ask for a person by work email; unknown emails return undefined.
 */
export function usePeople(){
 const [people,setPeople]=useState<Map<string,Identity>>(new Map());
 useEffect(()=>{let live=true;const sync=()=>void load().then(map=>{if(live)setPeople(map);});sync();window.addEventListener('people:changed',sync);return()=>{live=false;window.removeEventListener('people:changed',sync);};},[]);
 return (email?:string|null)=>people.get(String(email||'').trim().toLowerCase());
}
export const photoUrl=(person:{id?:string;photo?:number})=>person.id&&person.photo?'/api/people/photo?id='+encodeURIComponent(person.id)+'&v='+person.photo:'';
/** Photo when there is one, initials when there is not. Decorative next to a visible name; pass `label` when it stands alone. */
export function PersonAvatar({person,size=32,label}:{person:{id?:string;photo?:number;name?:string;displayName?:string;email?:string};size?:number;label?:string}){
 const src=photoUrl(person),[failed,setFailed]=useState(false),name=person.displayName||person.name||'';
 useEffect(()=>setFailed(false),[src]);
 return <span className="person-avatar" style={{width:size,height:size,fontSize:Math.max(10,Math.round(size*.38))}} role={label?'img':undefined} aria-label={label} aria-hidden={label?undefined:true}>{src&&!failed?<img src={src} alt="" width={size} height={size} loading="lazy" decoding="async" onError={()=>setFailed(true)}/>:initials(name,person.email)}</span>;
}
/** Avatar for a work email, resolved through the shared identity. */
export function AvatarByEmail({email,name,size=24}:{email?:string|null;name?:string;size?:number}){
 const find=usePeople(),person=find(email);
 return <PersonAvatar size={size} person={{id:person?.id,photo:person?.photo,name:person?.name||name,email:email||''}}/>;
}
