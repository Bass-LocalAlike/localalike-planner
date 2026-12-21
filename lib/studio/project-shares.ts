import {env} from 'cloudflare:workers';
import {pageAccess} from '@/lib/access';
import {callStudio} from './server';
import {entries,type Dataset} from './model';
import {type ProjectKind} from './project-scope';
export type ProjectShare={token:string;project_id:string;kind:ProjectKind;active:number;created_by:string};
export const tokenValid=(token:string)=>/^[a-f0-9]{64}$/.test(token);
/** These earlier links cannot be made any more. One works for 90 days from the day it was made, like the newer links. */
export const SHARE_DAYS=90;
export const shareNotBefore=()=>new Date(Date.now()-SHARE_DAYS*86400000).toISOString();
export function shareDb(){if(!env.DB)throw new Error('Project sharing is unavailable.');return env.DB;}
export async function mayShare(email:string,kind:ProjectKind){const [parent,content,tasks]=await Promise.all([pageAccess(email,kind==='Exhibitions'?'marketing.exhibitions':kind==='Join-Tour'?'marketing.join_tour':'marketing.projects'),pageAccess(email,'marketing.content_studio'),pageAccess(email,'marketing.tasks')]);return parent.edit&&content.view&&tasks.view;}
export async function readProject(id:string,kind:ProjectKind,viewerEmail?:string){const data=await callStudio({action:'v4.studio',sheets:['Project','Planner','Tracker']},2,viewerEmail) as unknown as Dataset;const matches=entries(data).filter(e=>e.source===('Project')&&e.record.id===id);if(matches.length!==1||matches[0].category!==kind)throw new Error('Project or tour not found.');return {data,parent:matches[0]};}
export const shareHeaders={'Cache-Control':'no-store, private','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff'};
