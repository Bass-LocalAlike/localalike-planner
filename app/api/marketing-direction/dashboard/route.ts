import {getChatGPTUser} from '@/app/chatgpt-auth';
import {directionCaps} from '@/lib/marketing-direction/access';
import {directionDb} from '@/lib/marketing-direction/store';
import {validBoard} from '@/lib/marketing-direction/dashboard';
import {oncePerDatabase} from '@/lib/once-per-database';

const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers});
async function handle(req:Request,write:boolean){
 const user=await getChatGPTUser();
 if(!user || !(await directionCaps(user.email)).owner)return json({error:'Owner access required.'},403);
 const url=new URL(req.url),year=Number(url.searchParams.get('year'));
 if(!Number.isInteger(year)||year<2000||year>2099)return json({error:'Choose a year.'},400);
 if(write&&(req.headers.get('origin')!==url.origin||req.headers.get('content-type')!=='application/json'))return json({error:'Use Marketing Direction.'},403);
 const db=await directionDb();
 await oncePerDatabase(db,'annual-dashboard-1',()=>db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS md_boards (year INTEGER,rev INTEGER,body TEXT,actor TEXT,updated TEXT,PRIMARY KEY(year,rev))'),
  db.prepare('CREATE TABLE IF NOT EXISTS md_figures (year INTEGER,rev INTEGER,page INTEGER,bytes BLOB,PRIMARY KEY(year,rev,page))')
 ]));
 const revision=Number(url.searchParams.get('rev')),page=Number(url.searchParams.get('page'));
 if(!write&&page){
  const image=await db.prepare('SELECT bytes FROM md_figures WHERE year=? AND rev=? AND page=?').bind(year,revision,page).first<ArrayBuffer|number[]>('bytes');
  return image?new Response(Array.isArray(image)?Uint8Array.from(image):image,{headers:{...headers,'Content-Type':'image/webp'}}):json({error:'Figure unavailable.'},404);
 }
 const prior=await db.prepare('SELECT rev,body,updated FROM md_boards WHERE year=? ORDER BY rev DESC LIMIT 1').bind(year).first<{rev:number;body:string;updated:string}>();
 if(!write)return json({rev:prior?.rev||0,updated:prior?.updated,board:prior?JSON.parse(prior.body):null});
 // Once a year has been moved to the annual workspace this copy is kept as history and no longer changes.
 const moved=await db.prepare('SELECT 1 AS n FROM mdw_plans WHERE id=?').bind('PLAN-'+year).first().catch(()=>null);
 if(moved)return json({error:'This year is now edited in the annual plan. The earlier dashboard is kept as it was.'},409);
 if(revision!==(prior?.rev||0))return json({error:'A newer revision exists. Reload before editing.'},409);
 if(Number(req.headers.get('content-length'))>15000000)return json({error:'Import exceeds 15 MB.'},413);
 const body=validBoard(await req.json().catch(()=>null),year);
 if(!body)return json({error:'Check the year, sections, figures and chart values.'},400);
 const next=revision+1,ops=[];
 for(const [i,p] of body.pages.entries()){
  const oldIndex=p.priorIndex??i+1;delete p.priorIndex;
  if(p.image){
   if(!/^UklGR[A-Za-z0-9+/]+=*$/.test(p.image))return json({error:'Expected WebP image.'},400);
   const raw=atob(p.image);
   if(raw.slice(8,12)!=='WEBP')return json({error:'Unrecognized image.'},400);
   const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
   ops.push(db.prepare('INSERT INTO md_figures VALUES(?,?,?,?)').bind(year,next,i+1,bytes.buffer));
   delete p.image;
  }else{
   if(!prior||!JSON.parse(prior.body).pages[oldIndex-1])return json({error:'Missing figure.'},400);
   ops.push(db.prepare('INSERT INTO md_figures SELECT year,?,page,bytes FROM md_figures WHERE year=? AND rev=? AND page=?').bind(next,year,revision,oldIndex));
  }
 }
 const encoded=JSON.stringify(body);
 if(new TextEncoder().encode(encoded).length>1400000)return json({error:'Too much text.'},400);
 const updated=new Date().toISOString();
 ops.unshift(db.prepare('INSERT INTO md_boards VALUES(?,?,?,?,?)').bind(year,next,encoded,user.email,updated));
 await db.batch(ops);
 return json({rev:next,updated,board:body});
}
async function run(req:Request,write=false){try{return await handle(req,write)}catch{return json({error:'Dashboard request interrupted. Reload to check the last saved revision.'},500)}}
export const GET=(req:Request)=>run(req);
export const POST=(req:Request)=>run(req,true);
