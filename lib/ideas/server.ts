import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {callStudio} from '@/lib/studio/server';
import {type Board,type Group,type IdeaData,get} from './model';
export const headers={'Cache-Control':'no-store, private'};
export async function access(request:Request,write=false){const user=await getChatGPTUser();if(!user)throw Error('Sign in required.');const permission=await pageAccess(user.email,'marketing.ideation');if(write?!permission.edit:!permission.view)throw Error('Ideation access is not assigned.');if(write&&request.headers.get('origin')!==new URL(request.url).origin)throw Error('Open this action from Planner.');if(!env.DB)throw Error('Board storage is unavailable.');return {user,permission};}
export const ideaCall=async<T>(body:Record<string,unknown>)=>await callStudio(body,1) as unknown as T;
export async function allIdeas(){const first=await ideaCall<IdeaData>({action:'ideas.read',archiveMode:'all',limit:200,offset:0});if(!first.schema||!Array.isArray(first.rows)||!['Board ID','Idea Group','Updated At','Archived At'].every(h=>first.headers?.includes(h)))throw Error('The Ideation database structure is unavailable. Ask the owner to check this board.');let offset=first.nextOffset;while(offset!==null&&offset!==undefined){if(first.rows.length>=10000)throw Error('Too many ideas to open together. Contact the owner to partition the workspace.');const next=await ideaCall<IdeaData>({action:'ideas.read',archiveMode:'all',limit:200,offset});first.rows.push(...next.rows);if(next.nextOffset!==null&&next.nextOffset<=offset)throw Error('The Ideas API returned invalid pagination.');offset=next.nextOffset;}return first;}
export async function boards(){const rows=await env.DB!.prepare('SELECT id,name,description,owner,groups_json,version FROM idea_boards ORDER BY created_at DESC').all<{id:string;name:string;description:string;owner:string;groups_json:string;version:number}>();return rows.results.map(r=>({id:r.id,name:r.name,description:r.description,owner:r.owner,groups:JSON.parse(r.groups_json) as Group[],version:r.version}));}
export async function board(id:string){const found=(await boards()).find(b=>b.id===id);if(!found)throw Error('This board is unavailable.');return found;}
export function validateMembership(b:Board,group:string){if(group&&!b.groups.some(g=>g.name===group))throw Error('Select an existing group from this board.');}
export async function currentIdea(id:string){const data=await allIdeas(),rows=data.rows.filter(r=>r.id===id);if(rows.length!==1)throw Error('Select a unique existing idea.');return{data,idea:rows[0]};}
export const field=get;
