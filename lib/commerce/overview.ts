import {missingInfo,bangkokDate,type BrandId} from './model';
import {listProducts,availableMap,balances,listOrders,summary,releaseExpired,type Order} from './store';
/** Overview figures and the items that need attention, for one brand or both. Paid orders only. */
export async function overview(brandId:''|BrandId,fromDate?:string){
 await releaseExpired().catch(()=>0);
 const orders=await listOrders({limit:500}),today=bangkokDate(),from=fromDate&&/^\d{4}-\d{2}-\d{2}$/.test(fromDate)?fromDate:today.slice(0,8)+'01';
 const products=await listProducts({}),available=await availableMap(products),scoped=brandId?products.filter(x=>x.brand===brandId):products;
 const scopedOrders:Order[]=brandId?orders.map(o=>{const items=o.items.filter(i=>i.brand===brandId);return {...o,items,subtotal:items.reduce((s,i)=>s+i.unit*i.quantity,0)};}).filter(o=>o.items.length):orders;
 const rows=await balances(scoped.flatMap(x=>x.variants.map(v=>v.id))),soon=bangkokDate(Date.now()+30*86400000),names=new Map(scoped.flatMap(x=>x.variants.map(v=>[v.id,x.name+' · '+v.label] as const)));
 const attention={
  low:scoped.flatMap(x=>x.status!=='active'||x.bundle?[]:x.variants.filter(v=>v.active&&(available[v.id]||0)>0&&(available[v.id]||0)<=v.lowStock).map(v=>({productId:x.id,variantId:v.id,name:x.name,variant:v.label,available:available[v.id]||0}))),
  out:scoped.flatMap(x=>x.status!=='active'||x.bundle?[]:x.variants.filter(v=>v.active&&!((available[v.id]||0)>0)).map(v=>({productId:x.id,variantId:v.id,name:x.name,variant:v.label}))),
  expiring:rows.filter(b=>b.expiresOn&&b.expiresOn<=soon&&b.onHand>0).map(b=>({variantId:b.variantId,name:names.get(b.variantId)||'',batch:b.batch,expiresOn:b.expiresOn,onHand:b.onHand,expired:b.expiresOn<today})),
  missing:scoped.filter(x=>x.status!=='archived'&&missingInfo(x).length).map(x=>({productId:x.id,name:x.name,missing:missingInfo(x)})),
  awaitingWebsite:scoped.filter(x=>x.website==='ready').map(x=>({productId:x.id,name:x.name})),
 };
 return {summary:summary(scopedOrders,from),attention,recent:scopedOrders.slice(0,8),from,hasProducts:products.length>0};
}
