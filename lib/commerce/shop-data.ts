import {listProducts,availableMap} from './store';
import {publicProduct} from './model';
import type {ShopData} from './storefront';
/** Only active products whose website status is Published reach the shop, and only their public view. */
export async function shopData():Promise<ShopData>{
 const all=await listProducts({}),shown=all.filter(p=>p.status==='active'&&p.website==='published');
 if(!shown.length)return {products:[]};
 const available=await availableMap(shown);
 return {products:shown.map(p=>publicProduct(p,available))};
}
