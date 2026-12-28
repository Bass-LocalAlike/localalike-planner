import {z} from 'zod';
const title=z.string().trim().min(1).max(180);
const row=z.array(z.string().max(1800)).min(1).max(12);
export const section=z.object({
 name:title, intro:z.string().max(1200), pages:z.array(z.number().int().positive()).max(70),
 blocks:z.array(z.object({title,mode:z.enum(['bars','grid','table','palette','path','line','donut']),rows:z.array(row).min(1).max(80),note:z.string().max(1500).optional()})).max(20)
});
export const board=z.object({
 figures:z.record(z.string(),z.object({actual:z.number().nonnegative().optional(),target:z.number().nonnegative().optional()})).optional(), year:z.number().int().min(2000).max(2099),title,subtitle:z.string().max(600),status:title,
 source:z.string().regex(/^https:\/\/(docs|drive)\.google\.com\//).max(1500).optional(),
 metrics:z.array(z.tuple([title,title])).max(8),
 sections:z.array(section).min(1).max(32),
 pages:z.array(z.object({priorIndex:z.number().int().min(1).max(70).optional(),title,text:z.string().max(15000),image:z.string().max(1100000).optional()})).max(70)
});
export type Board=z.infer<typeof board>;
export function validBoard(raw:unknown,year:number){
 const parsed=board.safeParse(raw);
 if(!parsed.success || parsed.data.year!==year)return null;
 const b=parsed.data;
 const refs=new Set(b.sections.flatMap(s=>s.pages));
 if(refs.size!==b.pages.length||b.pages.some((_,i)=>!refs.has(i+1)))return null;
 for(const s of b.sections)for(const block of s.blocks){
   if(block.mode==='palette'&&block.rows.some(r=>!/^#[0-9a-f]{6}$/i.test(r[1]||'')))return null;
   if(['bars','line','donut'].includes(block.mode)&&block.rows.some(r=>r.length<2||!r[1].trim()||!Number.isFinite(+r[1])||+r[1]<0))return null;
 }
 return b;
}

export const topics=['Growth','Accounts','Positioning','Audiences','Business model','Marketing','Brand system','Photography','Composition','Instagram','Facebook','Motion','Review'];
export const indicators=['Revenue (THB)','Government programmes (THB)','Tours (THB)','Direct bookings (THB)','Marketing spend (THB)','Bookings','Travellers','Communities','Community income (THB)','Local jobs','Website visits','Instagram reach','Facebook reach'];
export function yearView(year:number,input?:Board|null):Board{
 const base=input??{year,title:'Marketing direction',status:'Draft',subtitle:'',metrics:[],sections:[],pages:[]};
 return {...base,sections:[...topics.map(name=>base.sections.find(s=>s.name===name)??{name,intro:'',blocks:[],pages:[]}),...base.sections.filter(s=>!topics.includes(s.name))]};
}
export function delta(previous?:number,current?:number){
 if(previous==null||current==null)return ['–','–'];
 const change=current-previous;
 const format=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:2,signDisplay:'exceptZero'});
 return [format(change),previous===0?'–':format(change/previous*100)+'%'];
}

export function withFigure(plan:Board,key:string,basis:'actual'|'target',raw:string):Board{
 const text=raw.trim();
 const money=key.endsWith('(THB)');
 if(!indicators.includes(key)||text&&(!/^([0-9]+|[0-9]{1,3}(,[0-9]{3})+)(\.[0-9]{1,2})?$/.test(text)||!money&&text.includes('.')))
  throw Error(money?'Enter a nonnegative THB amount with up to two decimals.':'Enter a nonnegative whole number.');
 const value=text?Number(text.replaceAll(',','')):undefined;
 if(value!==undefined&&value>Number.MAX_SAFE_INTEGER/(money?100:1))throw Error('This value is too large.');
 return {...plan,figures:{...plan.figures,[key]:{...plan.figures?.[key],[basis]:value}}};
}
