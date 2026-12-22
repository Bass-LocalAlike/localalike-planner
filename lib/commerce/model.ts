// Shared commerce model for every product brand. Brands differ only by configuration below;
// there is one product record shape, one pricing engine and one inventory engine for all of them.
export type BrandId='local-aroi'|'local-alot';
export type FieldDef={key:string;label:string;labelTh:string;kind?:'text'|'long'|'number'|'date'|'choice'|'yesno';options?:readonly string[];verifiedOnly?:boolean};
export type Brand={id:BrandId;name:string;short:string;department:BrandId;kind:'food'|'goods';batchTracking:boolean;categories:readonly {id:string;label:string;labelTh:string}[];fields:readonly FieldDef[];publicFilters:readonly string[]};

const c=(id:string,label:string,labelTh:string)=>({id,label,labelTh});
/** Food claims (allergens, certifications, health) are stored only as staff-entered facts and are never generated. */
const FOOD_FIELDS:readonly FieldDef[]=[
 {key:'ingredients',label:'Ingredients',labelTh:'ส่วนประกอบ',kind:'long',verifiedOnly:true},
 {key:'allergens',label:'Allergens',labelTh:'สารก่อภูมิแพ้',kind:'long',verifiedOnly:true},
 {key:'dietary',label:'Dietary information',labelTh:'ข้อมูลโภชนาการ/อาหาร',kind:'choice',options:['Vegetarian','Vegan','Halal','Gluten-free','No added sugar']},
 {key:'netWeight',label:'Net weight',labelTh:'น้ำหนักสุทธิ'},
 {key:'shelfLifeDays',label:'Shelf life (days)',labelTh:'อายุการเก็บรักษา (วัน)',kind:'number'},
 {key:'storage',label:'Storage instructions',labelTh:'วิธีเก็บรักษา',kind:'long'},
 {key:'temperature',label:'Temperature requirement',labelTh:'อุณหภูมิที่ต้องการ',kind:'choice',options:['Ambient','Chilled','Frozen']},
 {key:'serving',label:'Serving suggestions',labelTh:'คำแนะนำการรับประทาน',kind:'long'},
 {key:'packaging',label:'Packaging',labelTh:'บรรจุภัณฑ์'},
 {key:'certifications',label:'Verified certifications',labelTh:'การรับรองที่ตรวจสอบแล้ว',kind:'long',verifiedOnly:true},
 {key:'flavor',label:'Flavor',labelTh:'รสชาติ'},
 {key:'foodType',label:'Food type',labelTh:'ประเภทอาหาร'},
];
const GOODS_FIELDS:readonly FieldDef[]=[
 {key:'material',label:'Material',labelTh:'วัสดุ'},
 {key:'dimensions',label:'Dimensions',labelTh:'ขนาด'},
 {key:'weight',label:'Weight',labelTh:'น้ำหนัก'},
 {key:'color',label:'Color',labelTh:'สี'},
 {key:'size',label:'Size',labelTh:'ไซซ์'},
 {key:'technique',label:'Craft technique',labelTh:'เทคนิคงานฝีมือ'},
 {key:'artisan',label:'Artisan',labelTh:'ช่างฝีมือ'},
 {key:'leadTimeDays',label:'Production lead time (days)',labelTh:'ระยะเวลาผลิต (วัน)',kind:'number'},
 {key:'handmade',label:'Handmade',labelTh:'ทำมือ',kind:'yesno'},
 {key:'variations',label:'Handmade variations',labelTh:'ความแตกต่างจากงานทำมือ',kind:'long'},
 {key:'care',label:'Care instructions',labelTh:'วิธีดูแล',kind:'long'},
 {key:'customizable',label:'Customization available',labelTh:'สั่งทำพิเศษได้',kind:'yesno'},
 {key:'packaging',label:'Packaging',labelTh:'บรรจุภัณฑ์'},
 {key:'minOrder',label:'Minimum order quantity',labelTh:'จำนวนสั่งขั้นต่ำ',kind:'number'},
 {key:'madeToOrder',label:'Made to order',labelTh:'ผลิตตามสั่ง',kind:'yesno'},
];
export const BRANDS:readonly Brand[]=[
 {id:'local-aroi',name:'Local Aroi',short:'Aroi',department:'local-aroi',kind:'food',batchTracking:true,fields:FOOD_FIELDS,publicFilters:['flavor','foodType','dietary','temperature'],categories:[c('snacks','Snacks','ขนม'),c('sweets','Sweets & Desserts','ของหวาน'),c('coffee-tea','Coffee & Tea','กาแฟและชา'),c('beverages','Beverages','เครื่องดื่ม'),c('ingredients','Ingredients','วัตถุดิบ'),c('sauces','Sauces & Seasonings','ซอสและเครื่องปรุง'),c('specialties','Local Specialties','ของดีประจำถิ่น'),c('ready-to-eat','Ready-to-eat','พร้อมทาน'),c('healthy','Healthy & Organic','สุขภาพและออร์แกนิก'),c('gift-sets','Gift Sets','ชุดของขวัญ')]},
 {id:'local-alot',name:'Local Alot',short:'Alot',department:'local-alot',kind:'goods',batchTracking:false,fields:GOODS_FIELDS,publicFilters:['material','size','color','handmade','customizable'],categories:[c('handicrafts','Handicrafts','งานหัตถกรรม'),c('fashion','Fashion & Accessories','แฟชั่นและเครื่องประดับ'),c('textiles','Textiles','ผ้าและสิ่งทอ'),c('home','Home & Living','ของแต่งบ้าน'),c('stationery','Stationery','เครื่องเขียน'),c('art','Art & Decoration','ศิลปะและของตกแต่ง'),c('personal-care','Personal Care','ของใช้ส่วนตัว'),c('travel','Travel Essentials','ของใช้เดินทาง'),c('sustainable','Sustainable Products','สินค้ายั่งยืน'),c('souvenirs','Souvenirs & Gift Sets','ของฝากและชุดของขวัญ')]},
];
export const brand=(id:unknown)=>BRANDS.find(b=>b.id===id);
export const VARIANT_OPTIONS=['size','weight','flavor','color','material','packaging','packQuantity'] as const;
export const PRODUCT_STATES=['draft','active','archived'] as const;
export const WEBSITE_STATES=['hidden','ready','published'] as const;
export const SELLING_MODES=['direct','marketplace','both','enquiry','tour-only','unavailable'] as const;
export const FULFILMENT=['trip','meeting-point','community','office','delivery','supplier'] as const;
export const FULFILMENT_LABEL:Record<typeof FULFILMENT[number],string>={trip:'Receive during the trip','meeting-point':'Collect at the meeting point',community:'Collect from the community',office:'Office pickup',delivery:'Home delivery',supplier:'Supplier delivery'};
export const PLATFORMS=['shopee','lazada','tiktok-shop','facebook-shop','thaimart','other'] as const;
export const PLATFORM_LABEL:Record<typeof PLATFORMS[number],string>={shopee:'Shopee',lazada:'Lazada','tiktok-shop':'TikTok Shop','facebook-shop':'Facebook Shop',thaimart:'ThaiMart',other:'Other'};
export const LOCATIONS=['warehouse','office','community','supplier','event','tour-prep'] as const;
export const LOCATION_LABEL:Record<typeof LOCATIONS[number],string>={warehouse:'Main warehouse',office:'Office',community:'Community',supplier:'Supplier',event:'Event or exhibition','tour-prep':'Tour preparation area'};
export const MOVE_KINDS=['in','out','adjust','transfer','damage','expiry','return','count','receive'] as const;
export type MoveKind=typeof MOVE_KINDS[number];
export const MOVE_LABEL:Record<MoveKind,string>={in:'Stock in',out:'Stock out',adjust:'Adjust',transfer:'Transfer',damage:'Record damage',expiry:'Record expiry',return:'Return (inspected, resaleable)',count:'Physical count',receive:'Supplier delivery'};

export type Money=number; // whole satang avoided on purpose: THB prices are stored in baht with two decimals, rounded half-up.
export type Variant={id:string;sku:string;barcode:string;label:string;options:Partial<Record<typeof VARIANT_OPTIONS[number],string>>;price:Money;promoPrice?:Money;promoFrom?:string;promoTo?:string;active:boolean;image?:string;safetyStock:number;lowStock:number};
export type Media={url:string;kind:'cover'|'gallery'|'video'|'packaging'|'producer'|'variant';alt:string;altTh:string;variantId?:string};
export type Listing={id:string;platform:typeof PLATFORMS[number];url:string;externalId:string;externalSku:string;store:string;price?:Money;status:'active'|'paused'|'ended';verifiedAt:string;visible:boolean;note:string;variantId?:string;sync:'link-only'};
export type TourLink={id:string;program:string;departure?:string;variantId?:string;order:number;price?:Money;percentOff?:number;fixedOff?:number;maxPerBooking?:number;maxPerTraveller?:number;complimentary:boolean;featured:boolean;fulfilment:typeof FULFILMENT[number];leadDays:number;cutoffDays:number;from?:string;to?:string;active:boolean};
export type Product={id:string;brand:BrandId;revision:number;slug:string;name:string;nameTh:string;category:string;subcategory:string;summary:string;summaryTh:string;description:string;descriptionTh:string;community:string;province:string;producer:string;supplier:string;owner:string;status:typeof PRODUCT_STATES[number];website:typeof WEBSITE_STATES[number];selling:typeof SELLING_MODES[number];fulfilment:(typeof FULFILMENT[number])[];attributes:Record<string,string>;variants:Variant[];media:Media[];listings:Listing[];tours:TourLink[];bundle?:{items:{variantId:string;quantity:number}[]};notes:string;updatedAt:string;updatedBy:string;createdAt:string;createdBy:string};
/** Restricted per-product figures, readable only with the finance capability. */
export type ProductCost={productId:string;variantCosts:Record<string,Money>;consignment:boolean;commissionPercent?:number;settlementTerms:string};

export const round2=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
export const bangkokDate=(at:number|Date=Date.now())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(at instanceof Date?at:new Date(at));
const inWindow=(day:string,from?:string,to?:string)=>(!from||day>=from)&&(!to||day<=to);

export type PriceContext={day?:string;program?:string;departure?:string;travellers?:number;quantityInCart?:number};
export type PriceResult={regular:Money;unit:Money;rule:'regular'|'promotion'|'tour'|'complimentary';percentOff:number;saving:Money;maxQuantity?:number;linkId?:string};
/**
 * One price per line, never stacked: the lowest eligible price among the regular price, an active
 * promotion and the most specific matching tour price (departure over program). The saving is always
 * measured against the regular price that applies today, so it can never overstate the discount.
 */
export function priceFor(product:Product,variant:Variant,ctx:PriceContext={}):PriceResult{
 const day=ctx.day||bangkokDate(),regular=round2(variant.price);
 const options:PriceResult[]=[{regular,unit:regular,rule:'regular',percentOff:0,saving:0}];
 if(variant.promoPrice!==undefined&&variant.promoPrice<regular&&inWindow(day,variant.promoFrom,variant.promoTo))options.push(result(regular,variant.promoPrice,'promotion'));
 if(ctx.program){
  const eligible=product.tours.filter(t=>t.active&&t.program===ctx.program&&(!t.variantId||t.variantId===variant.id)&&(!t.departure||t.departure===ctx.departure)&&inWindow(day,t.from,t.to));
  const best=eligible.sort((a,b)=>Number(!!b.departure)-Number(!!a.departure)||Number(!!b.variantId)-Number(!!a.variantId))[0];
  if(best){
   const unit=best.complimentary?0:best.price!==undefined?best.price:best.percentOff?regular*(1-best.percentOff/100):best.fixedOff?regular-best.fixedOff:regular;
   const cap=[best.maxPerBooking,best.maxPerTraveller&&ctx.travellers?best.maxPerTraveller*ctx.travellers:undefined].filter((n):n is number=>!!n);
   if(unit<regular)options.push({...result(regular,Math.max(0,unit),best.complimentary?'complimentary':'tour'),...(cap.length?{maxQuantity:Math.min(...cap)}:{}),linkId:best.id});
  }
 }
 return options.sort((a,b)=>a.unit-b.unit)[0];
}
function result(regular:Money,unit:Money,rule:PriceResult['rule']):PriceResult{const u=round2(unit);return {regular,unit:u,rule,percentOff:regular>0?Math.round((1-u/regular)*100):0,saving:round2(regular-u)};}

/** Stock figures for one variant, summed over locations; expired and damaged stock is never available. */
export type Balance={variantId:string;location:string;onHand:number;reserved:number;damaged:number;expired:number;incoming:number};
export function availability(balances:Balance[],safety=0){const t=balances.reduce((s,b)=>({onHand:s.onHand+b.onHand,reserved:s.reserved+b.reserved,damaged:s.damaged+b.damaged,expired:s.expired+b.expired,incoming:s.incoming+b.incoming}),{onHand:0,reserved:0,damaged:0,expired:0,incoming:0});return {...t,available:Math.max(0,t.onHand-t.reserved-safety)};}
/** A bundle can be sold as many times as its scarcest component allows. */
export function bundleAvailable(items:{variantId:string;quantity:number}[],available:Record<string,number>){return items.length?Math.min(...items.map(i=>Math.floor((available[i.variantId]||0)/Math.max(1,i.quantity)))):0;}
export function stockState(available:number,low:number){return available<=0?'out':available<=low?'low':'ok';}

export class CommerceError extends Error{constructor(message:string,public status=400){super(message);}}
const text=(v:unknown,max=200)=>typeof v==='string'?v.trim().slice(0,max):'';
const money=(v:unknown,label:string)=>{const n=Number(v);if(v===''||v===undefined||v===null)return undefined;if(!Number.isFinite(n)||n<0||n>10000000)throw new CommerceError(label+' must be a price in baht.');return round2(n);};
const day=(v:unknown)=>{const s=text(v,10);if(s&&!/^\d{4}-\d{2}-\d{2}$/.test(s))throw new CommerceError('Use a valid date.');return s||undefined;};
export const slugify=(s:string)=>s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
const id=(v:unknown,prefix:string)=>{const s=text(v,80);return /^[A-Za-z0-9-]{4,80}$/.test(s)?s:prefix+crypto.randomUUID().slice(0,12);};
/** Validates an editor payload. Unknown attributes are refused; nothing is inferred or generated. */
export function cleanProduct(input:Record<string,unknown>,existing?:Product):Omit<Product,'revision'|'updatedAt'|'updatedBy'|'createdAt'|'createdBy'>{
 const b=brand(existing?.brand||input.brand);if(!b)throw new CommerceError('Choose a brand.');
 const name=text(input.name);if(!name)throw new CommerceError('Add the product name in English.');
 const category=text(input.category,60);if(category&&!b.categories.some(x=>x.id===category))throw new CommerceError('Choose a listed category.');
 const attributes:Record<string,string>={};for(const [k,v] of Object.entries((input.attributes||{}) as Record<string,unknown>)){const f=b.fields.find(x=>x.key===k);if(!f)throw new CommerceError('Unknown product detail: '+k+'.');const s=text(v,2000);if(!s)continue;if(f.kind==='number'&&!(Number(s)>=0))throw new CommerceError(f.label+' must be a number.');if(f.kind==='choice'&&f.options&&!s.split(',').every(o=>f.options!.includes(o.trim())))throw new CommerceError('Choose a listed '+f.label.toLowerCase()+'.');attributes[k]=s;}
 const variantsIn=Array.isArray(input.variants)?input.variants as Record<string,unknown>[]:[];if(!variantsIn.length)throw new CommerceError('Add at least one variant with its price.');if(variantsIn.length>50)throw new CommerceError('Use at most 50 variants.');
 const skus=new Set<string>();const variants:Variant[]=variantsIn.map((v,i)=>{const sku=text(v.sku,40).toUpperCase();if(!/^[A-Z0-9-]{2,40}$/.test(sku))throw new CommerceError('Variant '+(i+1)+' needs a SKU (letters, numbers, dashes).');if(skus.has(sku))throw new CommerceError('SKU '+sku+' is used twice.');skus.add(sku);const price=money(v.price,'Price');if(price===undefined)throw new CommerceError('Variant '+sku+' needs a price.');const promo=money(v.promoPrice,'Promotional price');if(promo!==undefined&&promo>=price)throw new CommerceError('The promotional price of '+sku+' must be lower than its price.');const options=Object.fromEntries(VARIANT_OPTIONS.map(k=>[k,text((v.options as Record<string,unknown>|undefined)?.[k],60)]).filter(([,x])=>x));return {id:id(v.id,'VAR-'),sku,barcode:text(v.barcode,40),label:text(v.label,80)||Object.values(options).join(' · ')||'Standard',options,price,...(promo!==undefined?{promoPrice:promo,promoFrom:day(v.promoFrom),promoTo:day(v.promoTo)}:{}),active:v.active!==false,...(text(v.image,500)?{image:text(v.image,500)}:{}),safetyStock:Math.max(0,Math.floor(Number(v.safetyStock)||0)),lowStock:Math.max(0,Math.floor(Number(v.lowStock??5)))};});
 const pick=<T extends string>(v:unknown,list:readonly T[],fallback:T)=>list.includes(v as T)?v as T:fallback;
 const media=(Array.isArray(input.media)?input.media as Record<string,unknown>[]:[]).slice(0,40).map(m=>({url:text(m.url,500),kind:pick(m.kind,['cover','gallery','video','packaging','producer','variant'] as const,'gallery'),alt:text(m.alt,200),altTh:text(m.altTh,200),...(text(m.variantId,80)?{variantId:text(m.variantId,80)}:{})})).filter(m=>/^(https:\/\/|\/site-assets\/)/.test(m.url));
 const listings=(Array.isArray(input.listings)?input.listings as Record<string,unknown>[]:[]).slice(0,30).map(l=>{const url=text(l.url,500);if(!/^https:\/\//.test(url))throw new CommerceError('Marketplace links must start with https://.');return {id:id(l.id,'LST-'),platform:pick(l.platform,PLATFORMS,'other'),url,externalId:text(l.externalId,80),externalSku:text(l.externalSku,80),store:text(l.store,120),...(money(l.price,'Listed price')!==undefined?{price:money(l.price,'Listed price')}:{}),status:pick(l.status,['active','paused','ended'] as const,'active'),verifiedAt:day(l.verifiedAt)||'',visible:l.visible!==false,note:text(l.note,500),...(text(l.variantId,80)?{variantId:text(l.variantId,80)}:{}),sync:'link-only' as const};});
 const tours=(Array.isArray(input.tours)?input.tours as Record<string,unknown>[]:[]).slice(0,100).map((t,i)=>{const program=text(t.program,120);if(!program)throw new CommerceError('Choose the tour for each connection.');const pct=Number(t.percentOff);if(t.percentOff!==undefined&&t.percentOff!==''&&!(pct>0&&pct<=100))throw new CommerceError('Tour discount must be between 1% and 100%.');const num=(x:unknown)=>x===undefined||x===''?undefined:Math.max(0,Math.floor(Number(x)));return {id:id(t.id,'TL-'),program,...(text(t.departure,40)?{departure:text(t.departure,40)}:{}),...(text(t.variantId,80)?{variantId:text(t.variantId,80)}:{}),order:Number(t.order)||i,...(money(t.price,'Tour price')!==undefined?{price:money(t.price,'Tour price')}:{}),...(pct?{percentOff:pct}:{}),...(money(t.fixedOff,'Fixed discount')!==undefined?{fixedOff:money(t.fixedOff,'Fixed discount')}:{}),...(num(t.maxPerBooking)?{maxPerBooking:num(t.maxPerBooking)}:{}),...(num(t.maxPerTraveller)?{maxPerTraveller:num(t.maxPerTraveller)}:{}),complimentary:t.complimentary===true,featured:t.featured===true,fulfilment:pick(t.fulfilment,FULFILMENT,'trip'),leadDays:num(t.leadDays)||0,cutoffDays:num(t.cutoffDays)||0,from:day(t.from),to:day(t.to),active:t.active!==false};});
 const bundleItems=Array.isArray((input.bundle as {items?:unknown})?.items)?((input.bundle as {items:Record<string,unknown>[]}).items).slice(0,30).map(x=>({variantId:text(x.variantId,80),quantity:Math.max(1,Math.floor(Number(x.quantity)||1))})).filter(x=>x.variantId):[];
 const fulfil=(Array.isArray(input.fulfilment)?input.fulfilment:[]).filter((f):f is typeof FULFILMENT[number]=>FULFILMENT.includes(f as never));
 const slug=existing?.slug||slugify(text(input.slug)||name)||('product-'+crypto.randomUUID().slice(0,6));
 return {id:existing?.id||id(input.id,'PRD-'),brand:b.id,slug,name,nameTh:text(input.nameTh),category,subcategory:text(input.subcategory,60),summary:text(input.summary,300),summaryTh:text(input.summaryTh,300),description:text(input.description,8000),descriptionTh:text(input.descriptionTh,8000),community:text(input.community,120),province:text(input.province,80),producer:text(input.producer,120),supplier:text(input.supplier,120),owner:text(input.owner,120).toLowerCase(),status:pick(input.status,PRODUCT_STATES,'draft'),website:pick(input.website,WEBSITE_STATES,'hidden'),selling:pick(input.selling,SELLING_MODES,'direct'),fulfilment:fulfil.length?fulfil:['office'],attributes,variants,media,listings,tours,...(bundleItems.length?{bundle:{items:bundleItems}}:{}),notes:text(input.notes,4000)};
}
/** What needs fixing before a product can be published. Shown in the editor and on the overview. */
export function missingInfo(p:Product){const out:string[]=[];if(!p.nameTh)out.push('Thai name');if(!p.summary)out.push('Short description');if(!p.media.some(m=>m.kind==='cover'))out.push('Cover image');if(!p.category)out.push('Category');if(!p.community&&!p.producer)out.push('Community or producer');return out;}
/** The public view of a product: no cost, supplier terms, internal notes, owner or exact private stock. */
export function publicProduct(p:Product,available:Record<string,number>,ctx:PriceContext={}){return {id:p.id,slug:p.slug,brand:p.brand,name:p.name,nameTh:p.nameTh,category:p.category,summary:p.summary,summaryTh:p.summaryTh,description:p.description,descriptionTh:p.descriptionTh,community:p.community,province:p.province,producer:p.producer,attributes:p.attributes,selling:p.selling,fulfilment:p.fulfilment,media:p.media,listings:p.listings.filter(l=>l.visible&&l.status==='active').map(({id,platform,url})=>({id,platform,url})),variants:p.variants.filter(v=>v.active).map(v=>{const a=available[v.id]||0;return {id:v.id,label:v.label,options:v.options,image:v.image,price:priceFor(p,v,ctx),availability:a<=0?'out':a<=v.lowStock?'few':'in'};})};}
