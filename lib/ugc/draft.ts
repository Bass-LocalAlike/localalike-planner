export type DraftItem={platform:string;type:string;quantity:string;brief:string;dueDate:string};
export type DeliverableDraft={items:DraftItem[];updatedAt:string;updatedBy:string};
export function draftItems(input:unknown):DraftItem[]{
 if(!Array.isArray(input)||input.length<1||input.length>100)throw Error('Keep between 1 and 100 deliverable items.');
 return input.map(item=>{
  if(!item||typeof item!=='object')throw Error('Invalid deliverable item.');
  const out={} as DraftItem;
  for(const key of ['platform','type','quantity','brief','dueDate'] as const){
   const value=(item as Record<string,unknown>)[key];
   if(typeof value!=='string'||value.length>(key==='brief'?8000:120))throw Error('Invalid '+key+' in draft.');
   out[key]=value;
  }
  if(out.quantity!==''&&(!/^\d+$/.test(out.quantity)||Number(out.quantity)<1||Number(out.quantity)>100))throw Error('Quantity must be between 1 and 100.');
  if(out.dueDate!==''&&!/^\d{4}-\d{2}-\d{2}$/.test(out.dueDate))throw Error('Use a valid deadline.');
  return out;
 });
}
