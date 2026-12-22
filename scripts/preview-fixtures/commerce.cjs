// Synthetic Products & Commerce data for the local preview. The figures come from the real commerce engine
// (lib/commerce) running on an in-memory SQLite stand-in, so the screens show what the code would compute.
// Every product, community, person and order here is invented ("Ban Tua Yang" means "example village").
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
let DatabaseSync;try{({DatabaseSync}=require('node:sqlite'));}catch{DatabaseSync=null;}
const root=process.cwd(),state={ready:false,error:'',responses:new Map()};
const can={view:true,manageProducts:true,editWebsite:true,manageStock:true,fulfil:true,viewCosts:true,editCosts:true,viewPayments:true,viewCustomers:true};
async function build(){
 const sqlite=new DatabaseSync(':memory:');let serial=Promise.resolve();
 const stmt=(query,values=[])=>({bind(...v){return stmt(query,v);},async first(){return sqlite.prepare(query).get(...values)||null;},async all(){return {results:sqlite.prepare(query).all(...values)};},async run(){const r=sqlite.prepare(query);if(/^\s*select/i.test(query)){r.all(...values);return {meta:{changes:0}};}return {meta:{changes:Number(r.run(...values).changes)}};}});
 const db={prepare:q=>stmt(q),batch(list){const job=serial.then(async()=>{sqlite.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}});serial=job.catch(()=>{});return job;}};
 const mocks={'cloudflare:workers':{env:{DB:db}},'server-only':{}},cache=new Map();
 function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);new Function('require','module','exports',ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}))(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n+'.ts')):require(n),m,m.exports);return m.exports;}
 const model=load('lib/commerce/model.ts'),store=load('lib/commerce/store.ts'),{overview}=load('lib/commerce/overview.ts');
 let n=0;const m=()=>'preview-'+(++n),staff='preview.staff@example.test',plus=d=>model.bangkokDate(Date.now()+d*86400000);
 const save=product=>store.saveProduct(staff,{mutationId:m(),expectedRevision:0,product});
 const stock=(variantId,quantity,location='warehouse',batch='',expiresOn)=>store.moveStock(staff,{mutationId:m(),variantId,kind:'in',quantity,location,batch,...(expiresOn?{expiresOn}:{}),reason:'Supplier delivery',reference:'Example delivery note'});
 const coffee=await save({brand:'local-aroi',name:'Example Hill Coffee, medium roast',nameTh:'กาแฟดอยตัวอย่าง คั่วกลาง',category:'coffee-tea',community:'Ban Tua Yang',province:'Chiang Rai',producer:'Example coffee group',owner:staff,status:'active',website:'published',selling:'both',fulfilment:['trip','delivery','office'],summary:'Whole beans roasted in small batches by the village coffee group.',attributes:{netWeight:'250 g',storage:'Keep sealed, away from sunlight',temperature:'Ambient',shelfLifeDays:'180'},variants:[{sku:'EX-AR-COF-250',label:'250 g',price:280,lowStock:5},{sku:'EX-AR-COF-500',label:'500 g',price:520,lowStock:3}],tours:[{program:'example-trip',percentOff:15,maxPerTraveller:2}],listings:[{platform:'shopee',url:'https://example.test/shop/coffee',status:'active',visible:true}]});
 const chili=await save({brand:'local-aroi',name:'Example Roasted Chili Paste',nameTh:'น้ำพริกเผาตัวอย่าง',category:'sauces',community:'Ban Tua Yang',province:'Nan',owner:staff,status:'active',website:'published',selling:'direct',fulfilment:['delivery','office'],attributes:{netWeight:'120 g',temperature:'Ambient'},variants:[{sku:'EX-AR-CHI-120',label:'120 g jar',price:95,promoPrice:79,lowStock:6}]});
 const tea=await save({brand:'local-aroi',name:'Example Mulberry Leaf Tea',category:'coffee-tea',community:'Ban Tua Yang',status:'draft',website:'hidden',selling:'direct',fulfilment:['office'],variants:[{sku:'EX-AR-TEA-30',label:'30 g',price:150}]});
 const bag=await save({brand:'local-alot',name:'Example Handwoven Cotton Tote',nameTh:'กระเป๋าผ้าทอมือตัวอย่าง',category:'textiles',community:'Ban Tua Yang',province:'Sakon Nakhon',producer:'Example weaving group',owner:staff,status:'active',website:'published',selling:'both',fulfilment:['delivery','trip'],summary:'Natural indigo cotton, woven on a hand loom.',attributes:{material:'Cotton, natural indigo',dimensions:'38 × 40 cm',handmade:'Yes',care:'Hand wash cold'},variants:[{sku:'EX-AL-TOTE-IND',label:'Indigo',price:690,lowStock:3},{sku:'EX-AL-TOTE-NAT',label:'Natural',price:650,lowStock:3}],listings:[{platform:'lazada',url:'https://example.test/lazada/tote',status:'active',visible:true},{platform:'tiktok-shop',url:'https://example.test/tiktok/tote',status:'active',visible:true}]});
 const keyring=await save({brand:'local-alot',name:'Example Wooden Elephant Key Ring',category:'souvenirs',community:'Ban Tua Yang',status:'active',website:'ready',selling:'direct',fulfilment:['office'],attributes:{material:'Reclaimed teak'},variants:[{sku:'EX-AL-KEY-01',label:'Standard',price:120,lowStock:10}]});
 const gift=await save({brand:'local-aroi',name:'Example Breakfast Gift Set',category:'gift-sets',status:'active',website:'published',selling:'direct',fulfilment:['delivery'],bundle:{items:[{productId:coffee.id,variantId:coffee.variants[0].id,quantity:1},{productId:chili.id,variantId:chili.variants[0].id,quantity:2}]},variants:[{sku:'EX-AR-SET-01',label:'Set',price:399}]});
 await stock(coffee.variants[0].id,18,'warehouse','LOT-A',plus(120));await stock(coffee.variants[0].id,6,'office','LOT-B',plus(20));await stock(coffee.variants[1].id,2,'warehouse','LOT-A',plus(120));
 await stock(chili.variants[0].id,24,'warehouse','JAR-1',plus(75));await stock(bag.variants[0].id,7);await stock(bag.variants[1].id,1);await stock(keyring.variants[0].id,40,'office');
 const guest={name:'Example Guest',email:'guest@example.test',phone:'000-000-0000'};
 const pay=async o=>store.applyPayment({orderId:o.id,outcome:'paid',amount:o.total,reference:'example-'+o.id});
 const o1=await store.createOrder('guest',{mutationId:m(),channel:'tour-addon',lines:[{productId:coffee.id,variantId:coffee.variants[0].id,quantity:2}],customer:guest,context:{program:'example-trip',departure:plus(6),travellers:2},websiteOrder:'LA-EXAMPLE-0001'});await pay(o1);
 const o2=await store.createOrder('guest',{mutationId:m(),channel:'website',lines:[{productId:chili.id,variantId:chili.variants[0].id,quantity:3},{productId:bag.id,variantId:bag.variants[0].id,quantity:1}],customer:{...guest,address:'Example address'}});await pay(o2);
 const o3=await store.createOrder('guest',{mutationId:m(),channel:'qr-reorder',lines:[{productId:coffee.id,variantId:coffee.variants[1].id,quantity:1}],customer:guest,attribution:{utm_source:'packaging',utm_medium:'qr',utm_campaign:'reorder'}});await pay(o3);
 await store.createOrder('guest',{mutationId:m(),channel:'website',lines:[{productId:keyring.id,variantId:keyring.variants[0].id,quantity:4}],customer:guest});
 await store.recordExternalSale(staff,{mutationId:m(),platform:'shopee',ref:'EXAMPLE-SHP-1001',date:plus(-1),location:'warehouse',fees:21,lines:[{productId:bag.id,variantId:bag.variants[0].id,quantity:1,price:690}]});
 const products=await store.listProducts({}),available=await store.availableMap(products),rows=await store.balances(products.flatMap(p=>p.variants.map(v=>v.id)));
 const r=state.responses;
 r.set('products',{products:products.map(p=>({...p,missing:model.missingInfo(p)})),available,balances:rows,can,brands:model.BRANDS,today:model.bangkokDate(),actor:staff});
 for(const b of ['','local-aroi','local-alot']){const o=await overview(b);r.set('overview:'+b,{...o,can});}
 const orders=await store.listOrders({limit:500});r.set('orders',{orders,can});r.set('preparation',{groups:store.preparation(orders),can});
 for(const p of products)for(const v of p.variants)r.set('moves:'+v.id,{moves:await store.moveHistory(v.id)});
 r.set('programs',{programs:[{slug:'example-trip',title:'Example two-day village trip',place:'Chiang Rai'}]});
 state.ready=true;void tea;void gift;
}
if(DatabaseSync)build().catch(e=>{state.error=e&&e.stack||String(e);console.error('[preview] commerce fixture failed',state.error);});else state.error='node:sqlite is not available in this Node version.';
exports.handle=(pathname,params)=>{
 if(pathname!=='/api/commerce')return undefined;
 if(!state.ready)return {__status:503,body:{error:state.error?'Preview data failed: '+state.error.split('\n')[0]:'Preview data is loading. Try again.'}};
 const view=params.get('view')||'products',key=view==='overview'?'overview:'+(params.get('brand')||''):view==='moves'?'moves:'+params.get('variant'):view;
 return state.responses.get(key)||{moves:[]};
};
