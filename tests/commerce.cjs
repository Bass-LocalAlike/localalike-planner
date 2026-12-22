// Shared commerce: products, pricing, inventory reliability and orders, on an in-memory SQLite D1 stand-in.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sqlite=new DatabaseSync(':memory:');let serial=Promise.resolve();
const stmt=(query,values=[])=>({bind(...v){return stmt(query,v);},async first(){return sqlite.prepare(query).get(...values)||null;},async all(){return {results:sqlite.prepare(query).all(...values)};},async run(){const r=sqlite.prepare(query);if(/^\s*select/i.test(query)){r.all(...values);return {meta:{changes:0}};}return {meta:{changes:Number(r.run(...values).changes)}};}});
const db={prepare:q=>stmt(q),batch(list){const job=serial.then(async()=>{sqlite.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}});serial=job.catch(()=>{});return job;}};
const mocks={'cloudflare:workers':{env:{DB:db}}};const cache=new Map();
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);new Function('require','module','exports',ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}))(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n+'.ts')):require(n),m,m.exports);return m.exports;}
(async()=>{const model=load('lib/commerce/model.ts'),store=load('lib/commerce/store.ts');let n=0;const m=()=>'test-mutation-'+String(++n).padStart(4,'0');const staff='staff@example.test';
const today=model.bangkokDate(),plus=d=>model.bangkokDate(Date.now()+d*86400000);

// A. Local Aroi food product with variants, batches and expiry dates.
assert.throws(()=>model.cleanProduct({brand:'local-aroi',name:'X',variants:[{sku:'A1',price:100}],attributes:{organic:'yes'}}),/Unknown product detail/);
assert.throws(()=>model.cleanProduct({brand:'local-aroi',name:'X',variants:[{sku:'A1',price:100,promoPrice:120}]}),/must be lower/);
const coffee=await store.saveProduct(staff,{mutationId:m(),expectedRevision:0,product:{brand:'local-aroi',name:'Synthetic Community Coffee',category:'coffee-tea',community:'Synthetic village',status:'active',website:'ready',selling:'both',fulfilment:['trip','delivery'],attributes:{netWeight:'250 g',temperature:'Ambient'},variants:[{sku:'TEST-AR-250',label:'250 g',price:250,lowStock:3},{sku:'TEST-AR-500',label:'500 g',price:450}],tours:[{program:'synthetic-trip',percentOff:20,maxPerTraveller:2}]}});
const [v250,v500]=coffee.variants;assert.equal(coffee.revision,1);
await assert.rejects(store.saveProduct(staff,{mutationId:m(),expectedRevision:0,product:{brand:'local-aroi',name:'Copy',variants:[{sku:'TEST-AR-250',price:1}]}}),/already used/);
await assert.rejects(store.moveStock(staff,{mutationId:m(),variantId:v250.id,kind:'in',quantity:5,location:'warehouse',batch:'B1',reason:'Supplier delivery'}),/expiry date/);
await store.moveStock(staff,{mutationId:m(),variantId:v250.id,kind:'in',quantity:4,location:'warehouse',batch:'LATE',expiresOn:plus(60),reason:'Supplier delivery'});
await store.moveStock(staff,{mutationId:m(),variantId:v250.id,kind:'in',quantity:3,location:'warehouse',batch:'EARLY',expiresOn:plus(10),reason:'Supplier delivery'});
await store.moveStock(staff,{mutationId:m(),variantId:v250.id,kind:'in',quantity:9,location:'warehouse',batch:'OLD',expiresOn:plus(-1),reason:'Supplier delivery'});
let avail=await store.availableMap([coffee]);assert.equal(avail[v250.id],7,'expired batch is never sellable');
const replay={mutationId:m(),variantId:v500.id,kind:'in',quantity:10,location:'office',batch:'X',expiresOn:plus(30),reason:'Supplier delivery'};await store.moveStock(staff,replay);await store.moveStock(staff,replay);avail=await store.availableMap([coffee]);assert.equal(avail[v500.id],10,'a retried stock movement counts once');
await assert.rejects(store.moveStock(staff,{mutationId:m(),variantId:v500.id,kind:'out',quantity:11,location:'office',batch:'X',reason:'Sample'}),/Not enough stock/);
const hist=await store.moveHistory(v500.id);assert.equal(hist.length,1);assert.equal(hist[0].beforeOnHand,0);assert.equal(hist[0].afterOnHand,10);assert.equal(hist[0].actor,staff);

// B. Local Alot souvenir with marketplace links (links only, never claimed as synchronised).
const bag=await store.saveProduct(staff,{mutationId:m(),expectedRevision:0,product:{brand:'local-alot',name:'Synthetic Handwoven Bag',category:'textiles',status:'active',selling:'both',fulfilment:['delivery'],attributes:{material:'Cotton',handmade:'Yes'},variants:[{sku:'TEST-AL-BAG',price:400}],listings:[{platform:'shopee',url:'https://example.test/shopee/item',status:'active'},{platform:'lazada',url:'https://example.test/lazada/item',status:'paused'}]}});
assert.throws(()=>model.cleanProduct({brand:'local-alot',name:'X',variants:[{sku:'Z1',price:1}],listings:[{platform:'shopee',url:'http://insecure'}]}),/https/);
assert.equal(bag.listings[0].sync,'link-only');await store.moveStock(staff,{mutationId:m(),variantId:bag.variants[0].id,kind:'in',quantity:5,location:'warehouse',reason:'Supplier delivery'});
const pub=model.publicProduct(bag,{[bag.variants[0].id]:5});assert.deepEqual(pub.listings.map(l=>l.platform),['shopee'],'paused listings stay hidden');assert.equal(pub.notes,undefined);assert.equal(JSON.stringify(pub).includes('supplier'),false);assert.equal(pub.variants[0].availability,'few','5 left with the default low-stock level of 5');assert.equal('available' in pub.variants[0],false,'exact private stock is not public');

// C. Tour add-on price: 20% off with the trip, capped per traveller, never stacked with a promotion.
let price=model.priceFor(coffee,v250,{program:'synthetic-trip',travellers:2});assert.equal(price.unit,200);assert.equal(price.percentOff,20);assert.equal(price.saving,50);assert.equal(price.maxQuantity,4);
assert.equal(model.priceFor(coffee,v250,{}).unit,250,'removing the tour restores the regular price');
const promo={...coffee,variants:[{...v250,promoPrice:180}]};assert.equal(model.priceFor(promo,promo.variants[0],{program:'synthetic-trip'}).unit,180,'lowest single price wins; discounts do not stack');
await assert.rejects(store.createOrder('guest',{mutationId:m(),channel:'tour-addon',lines:[{productId:coffee.id,variantId:v250.id,quantity:5}],customer:{name:'Guest',email:'g@example.test',phone:''},context:{program:'synthetic-trip',travellers:2}}),/up to 4/);
const addon=await store.createOrder('guest',{mutationId:m(),channel:'tour-addon',lines:[{productId:coffee.id,variantId:v250.id,quantity:4}],customer:{name:'Guest',email:'g@example.test',phone:''},context:{program:'synthetic-trip',departure:plus(5),travellers:2},websiteOrder:'LA-261222-TESTTEST'});
assert.equal(addon.total,800);assert.equal(addon.saving,200);assert.equal(addon.items[0].fulfilment,'trip');
avail=await store.availableMap([coffee]);assert.equal(avail[v250.id],3,'held while paying');
const res=sqlite.prepare("SELECT batch,quantity FROM commerce_reservations WHERE order_id=? ORDER BY batch").all(addon.id);assert.deepEqual(res.map(r=>[r.batch,r.quantity]),[['EARLY',3],['LATE',1]],'first-expiring batch is allocated first');
assert.equal(await store.applyPayment({orderId:addon.id,outcome:'paid',amount:800,reference:'sim-1'}),'paid');assert.equal(await store.applyPayment({orderId:addon.id,outcome:'paid',amount:800,reference:'sim-1'}),'paid');
const onHand=sqlite.prepare("SELECT sum(on_hand) h,sum(reserved) r FROM commerce_stock WHERE variant_id=? AND batch<>'OLD'").get(v250.id);assert.deepEqual([onHand.h,onHand.r],[3,0],'deducted exactly once despite the repeated callback');
assert.equal(sqlite.prepare("SELECT count(*) n FROM commerce_moves WHERE reference=? AND kind='out'").get(addon.id).n,2);
const prep=store.preparation(await store.listOrders());assert.equal(prep.length,1);assert.equal(prep[0].total,4);assert.equal(prep[0].items[0].fulfilment,'trip');

// F. Stock reliability: simultaneous buyers of the last units, failed and lapsed payments, amount mismatch.
const lastBag=bag.variants[0].id;const buy=k=>store.createOrder('guest',{mutationId:'race-'+k+'-000000',channel:'website',lines:[{productId:bag.id,variantId:lastBag,quantity:3}],customer:{name:'G',email:'',phone:''}});
const race=await Promise.allSettled([buy(1),buy(2)]);assert.deepEqual(race.map(r=>r.status).sort(),['fulfilled','rejected'],'only one of two buyers can hold 3 of 5');
const won=race.find(r=>r.status==='fulfilled').value;assert.equal(await store.applyPayment({orderId:won.id,outcome:'failed',amount:0,reference:'sim-2'}),'failed');assert.equal((await store.availableMap([bag]))[lastBag],5,'failed payment releases the hold');
const lapse=await buy(3);sqlite.prepare("UPDATE commerce_reservations SET expires_at='2000-01-01' WHERE order_id=?").run(lapse.id);assert.equal(await store.releaseExpired(),1);assert.equal((await store.availableMap([bag]))[lastBag],5);assert.equal(await store.applyPayment({orderId:lapse.id,outcome:'paid',amount:1200,reference:'sim-3'}),'review','late payment goes to review, never oversells');
const wrong=await buy(4);assert.equal(await store.applyPayment({orderId:wrong.id,outcome:'paid',amount:1,reference:'sim-4'}),'review');assert.equal((await store.availableMap([bag]))[lastBag],2,'a mismatched amount keeps the hold for staff');
const cancel=await store.createOrder('guest',{mutationId:m(),channel:'website',lines:[{productId:bag.id,variantId:lastBag,quantity:1}],customer:{name:'G',email:'',phone:''}});await store.cancelOrder(staff,cancel.id);assert.equal((await store.availableMap([bag]))[lastBag],2);
await assert.rejects(store.cancelOrder(staff,addon.id),/paid/);await assert.rejects(store.recordRefund(staff,addon.id,''),/refund reference/);assert.equal((await store.recordRefund(staff,addon.id,'sim-refund-1')).payment,'refunded');
assert.equal(sqlite.prepare("SELECT sum(on_hand) h FROM commerce_stock WHERE variant_id=? AND batch<>'OLD'").get(v250.id).h,3,'a refund never returns stock without an inspected return');

// G. Marketplace: manual sale deducts once; the same platform order cannot be recorded twice.
const sale={mutationId:m(),platform:'shopee',ref:'SHP-TEST-1',date:today,location:'warehouse',lines:[{productId:bag.id,variantId:lastBag,quantity:1,price:390}]};const rec=await store.recordExternalSale(staff,sale);assert.equal(rec.channel,'marketplace');assert.equal((await store.recordExternalSale(staff,sale)).id,rec.id,'exact retry returns the same order');
await assert.rejects(store.recordExternalSale(staff,{...sale,mutationId:m()}),/already recorded/);assert.equal(sqlite.prepare("SELECT on_hand FROM commerce_stock WHERE variant_id=? AND location='warehouse'").get(lastBag).on_hand,4);
await assert.rejects(store.recordExternalSale(staff,{...sale,mutationId:m(),ref:'SHP-TEST-2',lines:[{productId:bag.id,variantId:lastBag,quantity:4,price:1}]}),/Not enough/,'reserved units are protected from marketplace sales');

// Bundles: availability from components; components reserved and deducted.
const box=await store.saveProduct(staff,{mutationId:m(),expectedRevision:0,product:{brand:'local-aroi',name:'Synthetic Discovery Box',category:'gift-sets',status:'active',selling:'direct',variants:[{sku:'TEST-BOX',price:600}],bundle:{items:[{variantId:v500.id,quantity:2},{variantId:lastBag,quantity:1}]}}});
assert.equal((await store.availableMap([box,coffee,bag]))[box.variants[0].id],1,'limited by the one unreserved bag');const boxOrder=await store.createOrder('guest',{mutationId:m(),channel:'website',lines:[{productId:box.id,variantId:box.variants[0].id,quantity:1}],customer:{name:'G',email:'',phone:''}});await store.applyPayment({orderId:boxOrder.id,outcome:'paid',amount:600,reference:'sim-5'});assert.equal(sqlite.prepare("SELECT on_hand FROM commerce_stock WHERE variant_id=?").get(v500.id).on_hand,8);
await assert.rejects(store.moveStock(staff,{mutationId:m(),variantId:box.variants[0].id,kind:'in',quantity:1,location:'warehouse',reason:'x'}),/Bundles have no stock/);

// Summary: paid orders only; marketplace and tour add-on revenue separated; refunded order excluded.
const s=store.summary(await store.listOrders(),'2000-01-01');assert.equal(s.tourAddonRevenue,0,'refunded add-on is not revenue');assert.equal(s.marketplaceRevenue,390);assert.equal(s.review,2);
console.log('PASS commerce: brand-scoped validation, unknown details refused, batch expiry and FEFO, idempotent stock moves with audit balances, oversell guard under concurrency, tour pricing without stacking and per-traveller caps, exactly-once deduction on repeated callbacks, failed/lapsed/mismatched payments, cancellations, recorded refunds, marketplace duplicate prevention, bundle components and paid-only reporting.');})().catch(e=>{console.error(e);process.exitCode=1;});
