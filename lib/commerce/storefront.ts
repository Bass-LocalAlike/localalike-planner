/**
 * Storefront pages for Local Aroi and Local Alot on the public website and staff preview.
 * One renderer for both brands; it only receives the public view of a product (no cost, supplier,
 * notes or exact stock). Online checkout for products is not switched on: the page offers the
 * approved marketplace links or asks the visitor to contact the team, and never claims otherwise.
 */
import {layout,link,esc,type RenderContext,type Rendered} from '../website/render';
import {BRANDS,brand as brandOf,PLATFORM_LABEL,FULFILMENT_LABEL,type publicProduct,type BrandId} from './model';
export type ShopProduct=ReturnType<typeof publicProduct>;
export type ShopData={products:ShopProduct[]};
const thb=(n:number)=>'฿'+n.toLocaleString('en-US',{maximumFractionDigits:2});
const safe=(u:string)=>/^https:\/\/[^\s"'<>]+$/i.test(u)||/^\/site-assets\/[\w./-]+$/.test(u)?u:'';
const T=(ctx:RenderContext,en:string,th:string)=>ctx.thai?th:en;
const name=(ctx:RenderContext,p:ShopProduct)=>ctx.thai&&p.nameTh?p.nameTh:p.name;
const cover=(p:ShopProduct)=>safe((p.media.find(m=>m.kind==='cover')||p.media[0])?.url||'');
function from(p:ShopProduct){if(p.selling==="enquiry")return null;const v=p.variants.filter(x=>x.availability!=='out');const list=(v.length?v:p.variants).map(x=>x.price);if(!list.length)return null;return list.reduce((a,b)=>a.unit<=b.unit?a:b);}
function badge(ctx:RenderContext,p:ShopProduct){if(p.selling==="enquiry")return "";return p.variants.every(v=>v.availability==='out')?`<span class="tag shop-out">${T(ctx,'Sold out','สินค้าหมด')}</span>`:p.variants.some(v=>v.availability==='few')?`<span class="tag">${T(ctx,'Only a few left','เหลือไม่มาก')}</span>`:'';}
function card(ctx:RenderContext,p:ShopProduct){const c=cover(p),pr=from(p),b=brandOf(p.brand);
 const enquiry=p.selling==='enquiry';
 const productLink=`<a class="panel trip-card shop-card" href="${link(ctx,'/shop/product/'+p.slug)}"><span class="trip-photo">${c?`<img loading="lazy" src="${esc(c)}" alt="">`:''}${badge(ctx,p)}</span><span class="trip-body"><small>${esc(b?.name||'')}${p.community?' · '+esc(p.community):''}</small><strong>${esc(name(ctx,p))}</strong>${enquiry?'':`<span class="trip-price">${pr?(pr.saving>0?`<b>${thb(pr.unit)}</b> <s>${thb(pr.regular)}</s>`:`<b>${thb(pr.unit)}</b>`):T(ctx,'Ask for price','สอบถามราคา')}</span>`}</span></a>`;
 return enquiry?`<article class="shop-enquiry">${productLink}${enquire(ctx,b?.name||'',name(ctx,p))}</article>`:productLink;
}
function page(ctx:RenderContext,title:string,description:string,path:string,body:string,status=200):Rendered{return {status,html:layout({...ctx,indexable:false},{title,description,active:'shop',path,body:`<div class="shop">${body}</div>${SHOP_CSS}`})};}
function grid(ctx:RenderContext,list:ShopProduct[],query:URLSearchParams,path:string,scope?:BrandId){
 const cat=query.get('category')||'',q=(query.get('q')||'').trim().toLowerCase(),b=scope?brandOf(scope):undefined;
 const shown=list.filter(p=>(!cat||p.category===cat)&&(!q||[p.name,p.nameTh,p.community,p.province].some(x=>(x||'').toLowerCase().includes(q))));
 const used=new Set(list.map(p=>p.category)),cats=(b?b.categories:BRANDS.flatMap(x=>x.categories)).filter(c=>used.has(c.id));
 const chips=cats.length>1||cat||q?`<nav class="shop-chips" aria-label="${T(ctx,'Categories','หมวดหมู่')}"><a href="${link(ctx,path)}"${!cat?' aria-current="true"':''}>${T(ctx,'All','ทั้งหมด')}</a>${cats.map(c=>`<a href="${link(ctx,path+'?category='+encodeURIComponent(c.id))}"${cat===c.id?' aria-current="true"':''}>${esc(ctx.thai?c.labelTh:c.label)}</a>`).join('')}</nav>`:'';
 return chips+(shown.length?`<div class="trip-grid">${shown.map(p=>card(ctx,p)).join('')}</div>`:`<div class="panel empty"><h2>${list.length?T(ctx,'Nothing matches','ไม่พบสินค้าที่ตรงกัน'):T(ctx,'Products are coming soon','สินค้าจะมาเร็ว ๆ นี้')}</h2><p>${list.length?T(ctx,'Try another category.','ลองเลือกหมวดหมู่อื่น'):T(ctx,'We are preparing community products for this shop.','เรากำลังเตรียมสินค้าจากชุมชนสำหรับร้านนี้')}</p></div>`);
}
export function shopPage(ctx:RenderContext,segments:string[],query:URLSearchParams,data:ShopData,notFound:(ctx:RenderContext)=>Rendered):Rendered{
 const [,second,third]=segments,list=data.products;
 if(!second){const body=`<header class="page-head"><h1>${T(ctx,'Community shop','ร้านค้าชุมชน')}</h1><p>${T(ctx,'Food and handmade goods from the communities we travel with.','อาหารและงานคราฟต์จากชุมชนที่เราร่วมเดินทางด้วย')}</p></header><div class="shop-brands">${BRANDS.map(b=>`<a class="panel shop-brand" href="${link(ctx,b.kind==='food'?'/food':'/goods')}"><strong>${esc(b.name)}</strong><span>${b.kind==='food'?T(ctx,'Community food and snacks','อาหารและของกินจากชุมชน'):T(ctx,'Handmade souvenirs and gifts','ของที่ระลึกและของขวัญงานทำมือ')}</span><small>${list.filter(p=>p.brand===b.id).length} ${T(ctx,'products','รายการ')}</small></a>`).join('')}</div>`+grid(ctx,list,query,'/shop');
  return page(ctx,T(ctx,'Community shop','ร้านค้าชุมชน'),T(ctx,'Community food and handmade goods.','อาหารและงานทำมือจากชุมชน'),'/shop',body);}
 if(second==='product'&&third&&segments.length===3){const p=list.find(x=>x.slug===third);if(!p)return unavailable(ctx);return detail(ctx,p,list);}
 return notFound(ctx);
}
/** A reorder code printed on old packaging may point at a product that is gone; the visitor still gets a way on. */
function unavailable(ctx:RenderContext):Rendered{return page(ctx,T(ctx,'Product not available','ไม่มีสินค้านี้แล้ว'),'', '/shop',`<div class="panel empty"><h1>${T(ctx,'This product is not available now','สินค้านี้ไม่มีจำหน่ายในขณะนี้')}</h1><p>${T(ctx,'It may be sold out or no longer made. Have a look at what the communities offer now.','สินค้าอาจหมดหรือเลิกผลิตแล้ว ลองดูสินค้าอื่นจากชุมชน')}</p><div class="btn-row"><a class="btn btn-brand" href="${link(ctx,'/shop')}">${T(ctx,'Browse the shop','ดูสินค้าทั้งหมด')}</a></div></div>`,404);}
function detail(ctx:RenderContext,p:ShopProduct,list:ShopProduct[]):Rendered{
 const b=brandOf(p.brand)!,imgs=p.media.map(m=>({...m,url:safe(m.url)})).filter(m=>m.url&&m.kind!=='video'),contact=ctx.site.settings.contact as {line?:string;email?:string;phone?:string}|undefined;
 const variants=p.variants.map(v=>`<li class="shop-variant" data-state="${v.availability}"><span><strong>${esc(v.label)}</strong><small>${v.availability==='out'?T(ctx,'Sold out','หมด'):v.availability==='few'?T(ctx,'Only a few left','เหลือไม่มาก'):T(ctx,'In stock','มีสินค้า')}</small></span><span class="shop-price">${v.price.saving>0?`<s>${thb(v.price.regular)}</s> `:''}<b>${thb(v.price.unit)}</b></span></li>`).join('');
 const facts=b.fields.filter(f=>p.attributes[f.key]).map(f=>`<div><dt>${esc(f.label)}</dt><dd>${esc(p.attributes[f.key])}</dd></div>`).join('');
 const buy=p.listings.length?`<div class="shop-buy"><p>${T(ctx,'Buy this product on','ซื้อสินค้านี้ได้ที่')}</p><div class="btn-row">${p.listings.map(l=>`<a class="btn btn-soft" href="${esc(l.url)}" target="_blank" rel="noopener nofollow">${esc(PLATFORM_LABEL[l.platform as keyof typeof PLATFORM_LABEL]||l.platform)}</a>`).join('')}</div></div>`:'';
 const ask=`<div class="shop-buy">${enquire(ctx,b.name,name(ctx,p))}<p>${T(ctx,'Online ordering for products is being prepared. To order now, contact our team.','ระบบสั่งซื้อออนไลน์กำลังเตรียมการ หากต้องการสั่งซื้อตอนนี้ ติดต่อทีมงานได้เลย')}</p><div class="btn-row">${contact?.line?`<a class="btn btn-brand" href="${esc(contact.line)}" target="_blank" rel="noopener">LINE</a>`:''}${contact?.email?`<a class="btn btn-soft" href="mailto:${esc(contact.email)}?subject=${encodeURIComponent(p.name)}">${T(ctx,'Email us','ส่งอีเมล')}</a>`:''}${contact?.phone?`<a class="btn btn-soft" href="tel:${esc(contact.phone)}">${esc(contact.phone)}</a>`:''}</div></div>`;
 const more=list.filter(x=>x.brand===p.brand&&x.id!==p.id).slice(0,4);
 const body=`<p class="shop-crumbs"><a href="${link(ctx,'/shop')}">${T(ctx,'Shop','ร้านค้า')}</a> / <a href="${link(ctx,b.kind==='food'?'/food':'/goods')}">${esc(b.name)}</a></p>
<article class="shop-detail"><div class="shop-gallery">${imgs.length?imgs.map((m,i)=>`<img ${i?'loading="lazy" ':''}src="${esc(m.url)}" alt="${esc(ctx.thai&&m.altTh?m.altTh:m.alt)}">`).join(''):'<div class="shop-noimg"></div>'}</div>
<div class="shop-info"><small>${esc(b.name)}${p.community?' · '+esc(p.community):''}${p.province?' · '+esc(p.province):''}</small><h1>${esc(name(ctx,p))}</h1>${(ctx.thai?p.summaryTh:p.summary)||p.summary?`<p class="shop-lead">${esc((ctx.thai&&p.summaryTh)||p.summary)}</p>`:''}${p.selling==='enquiry'?'':`<ul class="shop-variants">${variants}</ul>`}${p.variants.every(v=>v.availability==='out')&&['direct','both'].includes(p.selling)?`<p>${T(ctx,'Sold out','สินค้าหมด')}</p>`+buy:p.selling==='tour-only'?`<p>${T(ctx,'Available as an add-on when you book a trip.','สั่งซื้อได้เมื่อจองทริปเท่านั้น')}</p>`:p.selling==='unavailable'?`<p>${T(ctx,'Temporarily unavailable.','งดจำหน่ายชั่วคราว')}</p>`:p.selling==='enquiry'?enquire(ctx,b.name,name(ctx,p)):(buy || ask)+(p.selling==='both'&&buy?ask:'')}
${p.selling!=='enquiry'&&p.fulfilment.length?`<p class="shop-muted">${T(ctx,'How to receive','วิธีรับสินค้า')}: ${p.fulfilment.map(f=>esc(FULFILMENT_LABEL[f as keyof typeof FULFILMENT_LABEL]||f)).join(', ')}</p>`:''}</div></article>
${(ctx.thai?p.descriptionTh:p.description)||p.description?`<section class="shop-section"><h2>${T(ctx,'About this product','รายละเอียดสินค้า')}</h2><p>${esc((ctx.thai&&p.descriptionTh)||p.description).replace(/\n/g,'<br>')}</p></section>`:''}
${facts?`<section class="shop-section"><h2>${b.kind==='food'?T(ctx,'Product information','ข้อมูลสินค้า'):T(ctx,'Details','รายละเอียด')}</h2><dl class="shop-facts">${facts}</dl></section>`:''}
${p.producer?`<section class="shop-section"><h2>${T(ctx,'Made by','ผลิตโดย')}</h2><p>${esc(p.producer)}${p.community?', '+esc(p.community):''}</p></section>`:''}
${more.length?`<section class="shop-section"><h2>${T(ctx,'More from','สินค้าอื่นจาก')} ${esc(b.name)}</h2><div class="trip-grid">${more.map(x=>card(ctx,x)).join('')}</div></section>`:''}`;
 return page(ctx,name(ctx,p),(ctx.thai&&p.summaryTh)||p.summary||p.name,'/shop/product/'+p.slug,body);
}
const SHOP_CSS=`<style>.shop-chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}.shop-chips a{padding:6px 14px;border-radius:999px;border:1px solid var(--line,#ddd);text-decoration:none;color:inherit}.shop-chips a[aria-current]{border-color:currentColor;font-weight:700}.shop-brands{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin:0 0 24px}.shop-brand{display:flex;flex-direction:column;gap:4px;padding:18px 20px;text-decoration:none;color:inherit}.shop-brand strong{font-size:1.2rem}.shop-crumbs{font-size:.9rem;margin:0 0 12px}.shop-crumbs a{color:inherit}.shop-detail{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:32px;align-items:start}.shop-gallery{display:grid;gap:10px}.shop-gallery img{width:100%;border-radius:16px;aspect-ratio:1;object-fit:cover}.shop-noimg{aspect-ratio:4/3;max-height:340px;border-radius:16px;background:rgba(0,0,0,.05)}.shop-info h1{margin:4px 0 10px}.shop-lead{font-size:1.05rem}.shop-variants{list-style:none;padding:0;margin:16px 0;display:grid;gap:8px}.shop-variant{display:flex;justify-content:space-between;gap:12px;padding:12px 14px;border:1px solid var(--line,#ddd);border-radius:12px}.shop-variant small{display:block;opacity:.7}.shop-variant[data-state=out]{opacity:.55}.shop-price s{opacity:.6}.shop-buy{margin:16px 0}.shop-buy .btn-row{flex-wrap:wrap;gap:10px}.shop-section{margin:32px 0 0}.shop-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px 24px}.shop-facts dt{font-size:.85rem;opacity:.7}.shop-facts dd{margin:0}.shop-muted{opacity:.75;font-size:.92rem}.shop-card s{opacity:.6;font-weight:400}@media(max-width:760px){.shop-detail{grid-template-columns:1fr;gap:18px}}</style>`;

function enquire(ctx:RenderContext, brand:string, subject:string) {
 const draft=T(ctx,`Hi, could you share prices and availability for ${brand} — ${subject}?`,`ขอสอบถามราคาและสินค้าที่มีของ ${brand} — ${subject}`);
 return `<a class="btn btn-brand" href="${link(ctx,'/contact')}" data-chat data-chat-draft="${esc(draft)}">${T(ctx,'Ask for a quote','สอบถามราคา')}</a>`;
}

export function brandPage(ctx:RenderContext, slug:'food'|'goods', query:URLSearchParams, data:ShopData, story:string):Rendered {
 const b=BRANDS.find(x=>x.kind===slug)!;
 const products=data.products.filter(p=>p.brand===b.id);
 const path='/'+slug;
 const description=slug==='food'?T(ctx,'Community snacks and food gifts','ขนมและของฝากจากชุมชน'):T(ctx,'Handmade crafts and gifts','งานฝีมือและของขวัญจากชุมชน');
 const body=`<section class="brand-store" id="products">
 <header><div><h1>${b.name}</h1><p>${description}</p></div>
 <nav>${BRANDS.map(x=>`<a href="${link(ctx,'/'+x.kind)}"${x.id===b.id?' aria-current="page"':''}>${x.name}</a>`).join('')}${story?`<a href="#story">${T(ctx,'Our story','เรื่องของเรา')}</a>`:''}</nav></header>
 ${products.length?grid(ctx,products,query,path,b.id):''}
 ${products.length?"":`<section class="brand-quotes"><h2>${T(ctx,'Order by enquiry','สอบถามเพื่อสั่งซื้อ')}</h2>
 ${enquire(ctx,b.name,description)}</section>`}</section>
 ${story?`<div id="story" class="brand-story"><h2>${T(ctx,'Our story','เรื่องของเรา')}</h2>${story}</div>`:''}${SHOP_CSS}`;
 return {status:200,html:layout(ctx,{title:b.name,description,active:slug,path,body,editorial:true})};
}
