import {env} from 'cloudflare:workers';
import {NextResponse} from 'next/server';
import {access,board,failure,headers,IdeaError,owners,TEAM} from '@/lib/ideas/server';

// Board images are kept beside the boards and served only to the person who uploaded them, or, on a Marketing team board,
// to people who can view team boards.
// The browser shrinks a picture before sending it, so the limit here is a guard, not the usual path.
const TYPES=['image/png','image/jpeg','image/webp','image/gif'];
const MAX=700*1024,PER_BOARD=60;
const safe={...headers,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; sandbox"};

export async function GET(request:Request){try{
 const who=await access(request),{email}=who,id=new URL(request.url).searchParams.get('id')||'';
 if(!/^[a-f0-9-]{36}$/.test(id))throw new IdeaError('Not found',404);
 const row=await env.DB!.prepare('SELECT f.content_type AS type,f.data FROM idea_files f LEFT JOIN idea_boards b ON b.id=f.board_id WHERE f.id=? AND (f.owner=? OR (?=1 AND lower(trim(b.owner))=?))').bind(id,email,who.team.view?1:0,TEAM).first<{type:string;data:ArrayBuffer|number[]}>();
 if(!row)throw new IdeaError('Not found',404);
 const bytes=row.data instanceof ArrayBuffer?new Uint8Array(row.data):Uint8Array.from(row.data);
 return new Response(bytes,{headers:{...safe,'Content-Type':TYPES.includes(row.type)?row.type:'application/octet-stream','Content-Disposition':'inline','Cache-Control':'private, max-age=3600'}});
}catch(e){const f=failure(e,'Not found');return new Response(f.message,{status:f.status,headers:safe});}}

export async function POST(request:Request){try{
 const who=await access(request,true),{email}=who,url=new URL(request.url),current=await board(url.searchParams.get('board'),owners(who,true));
 const type=(request.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
 if(!TYPES.includes(type))throw new IdeaError('Use a PNG, JPEG, WebP or GIF image.');
 const bytes=new Uint8Array(await request.arrayBuffer());
 if(!bytes.length||bytes.length>MAX)throw new IdeaError('That image is too large after shrinking. Try a smaller one.');
 // The first bytes must match the stated type, so a renamed file is not stored as an image.
 const head=[...bytes.slice(0,12)],starts=(...sig:number[])=>sig.every((value,index)=>head[index]===value);
 const real=starts(0x89,0x50,0x4e,0x47)?'image/png':starts(0xff,0xd8,0xff)?'image/jpeg':starts(0x47,0x49,0x46,0x38)?'image/gif':starts(0x52,0x49,0x46,0x46)&&head[8]===0x57&&head[9]===0x45&&head[10]===0x42&&head[11]===0x50?'image/webp':'';
 if(real!==type)throw new IdeaError('That file is not the image type it claims to be.');
 const count=await env.DB!.prepare('SELECT count(*) AS n FROM idea_files WHERE board_id=?').bind(current.id).first<{n:number}>();
 if((count?.n||0)>=PER_BOARD)throw new IdeaError('This board already holds '+PER_BOARD+' images.');
 const id=crypto.randomUUID();
 await env.DB!.prepare('INSERT INTO idea_files (id,board_id,owner,content_type,size,data,created_at) VALUES (?,?,?,?,?,?,?)').bind(id,current.id,email,type,bytes.length,bytes,new Date().toISOString()).run();
 return NextResponse.json({id,size:bytes.length},{status:201,headers});
}catch(e){const f=failure(e,'The image was not saved.');return NextResponse.json({error:f.message},{status:f.status,headers});}}
