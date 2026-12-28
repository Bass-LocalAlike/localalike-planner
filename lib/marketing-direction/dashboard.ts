import {z} from 'zod';
const title=z.string().trim().min(1).max(180);
const row=z.array(z.string().max(1800)).min(1).max(12);
export const section=z.object({
 name:title, intro:z.string().max(1200), pages:z.array(z.number().int().positive()).max(70),
 blocks:z.array(z.object({title,mode:z.enum(['bars','grid','table','palette','path']),rows:z.array(row).min(1).max(80),note:z.string().max(1500).optional()})).max(20)
});
export const board=z.object({
 year:z.number().int().min(2000).max(2099),title,subtitle:z.string().max(600),status:title,
 source:z.string().regex(/^https:\/\/(docs|drive)\.google\.com\//).max(1500).optional(),
 metrics:z.array(z.tuple([title,title])).max(8),
 sections:z.array(section).min(1).max(32),
 pages:z.array(z.object({title,text:z.string().max(15000),image:z.string().max(1100000).optional()})).max(70)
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
   if(block.mode==='bars'&&block.rows.some(r=>r.length<2||!r[1].trim()||!Number.isFinite(+r[1])||+r[1]<0))return null;
 }
 return b;
}
