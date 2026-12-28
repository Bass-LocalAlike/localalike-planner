// Who sees money on the website's payment pages and on product orders. The routes are the real code; Stripe, storage and
// the sign-in are stand-ins. Every figure and name here is invented.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const root=path.join(__dirname,'..');
let actor='someone@example.test',role='custom',pages={};
class Coded extends Error{constructor(message,status=400){super(message);this.status=status;}}
const paid={method:'card',amount:10000,fee:365,net:9635,currency:'thb',refunded:2500,status:'succeeded',paid:'2026-12-01T03:00:00Z',available:'2026-12-08T00:00:00Z',receipt:'https://receipt.example.test/1'};
const order={id:'CO-1',channel:'website',payment:'paid',fulfilment:'new',revision:1,total:1500,subtotal:1400,saving:100,delivery:100,items:[{productId:'p1',variantId:'v1',sku:'S',name:'Tea',variant:'50 g',brand:'local-aroi',quantity:2,regular:750,unit:700,rule:'promo',percentOff:7,fulfilment:'delivery'}],customer:{name:'Mali Example',email:'mali@example.test',phone:'000',address:'1 Example Road'},external:{platform:'shop',ref:'X1',fees:50,date:'2026-12-01'},notes:'call before delivery',history:[{at:'2026-12-01T00:00:00Z',actor:'a@example.test',action:'Refund recorded',note:'ref 123, 700 back'}],createdAt:'2026-12-01T00:00:00Z',updatedAt:'2026-12-01T00:00:00Z'};
const summary={revenue:5000,orders:2,units:3,average:2500,byChannel:[{key:'website',revenue:5000}],byBrand:[{key:'local-aroi',revenue:5000}],top:[{id:'p1',name:'Tea',units:3,revenue:5000}],qrRevenue:10,tourAddonRevenue:20,marketplaceRevenue:30,toFulfil:1,review:0};
const mocks={'server-only':{},
 'next/server':{NextResponse:{json:(body,init)=>({status:init?.status||200,body})}},
 '@/app/chatgpt-auth':{getChatGPTUser:async()=>actor?{email:actor}:null},
 '@/lib/access':{canManageRoles:r=>r==='owner'||r==='admin',getRole:async()=>role,isAdmin:async()=>role==='owner'||role==='admin',pageAccess:async(_email,key)=>role==='owner'||role==='admin'?{view:true,edit:true}:{view:!!pages[key],edit:pages[key]==='edit'}},
 '@/lib/website/model':{ContentError:Coded},'@/lib/website/stripe':{StripeError:class extends Coded{}},
 '@/lib/website/orders':{listOrders:async()=>[{stripeSession:'cs_test_1',stripePaymentIntent:'pi_1'}],ordersByIntent:async()=>({}),validOrderId:id=>!!id},
 '@/lib/website/payment-keys':{bankTransfersOrdered:async()=>({}),clearPaymentKeys:async()=>({}),enabledPaymentMethods:async()=>['card'],keyForSession:async()=>'k',paymentOffTrips:async()=>[],paymentStatus:async()=>({mode:'test',sets:{}}),recordBankTransfer:async()=>{},savePaymentKeys:async()=>({}),secretKeyOf:async()=>'k',setPaymentMode:async()=>({}),setTripPayment:async()=>[]},
 '@/lib/website/store':{publicSite:async()=>({site:{trips:[]}})},
 '@/lib/website/stripe-money':{readMoney:async()=>({balance:{available:[{amount:5000,currency:'thb'}],pending:[]},payouts:[{id:'po_1',amount:4000}],moves:[{id:'txn_1',paymentIntent:'pi_1',amount:10000,fee:365,net:9635}],more:false}),readMoves:async()=>({moves:[{id:'txn_2',paymentIntent:''}],more:false}),readPayout:async()=>({payout:{id:'po_1',amount:4000},moves:[],more:false}),readPayment:async()=>({...paid}),sendToBank:async()=>{throw new Error('must not be reached');}},
 '@/lib/commerce/model':{CommerceError:Coded,BRANDS:[{id:'local-aroi',name:'Local Aroi'}],missingInfo:()=>[],bangkokDate:()=>'2026-12-29'},
 '@/lib/commerce/overview':{overview:async()=>({summary:{...summary},attention:{low:[],out:[],expiring:[],missing:[],awaitingWebsite:[]},recent:[structuredClone(order)],from:'2026-12-01',hasProducts:true})},
 '@/lib/commerce/store':{listProducts:async()=>[{id:'p1',name:'Tea',variants:[{id:'v1',price:700}]}],readProduct:async()=>null,saveProduct:async()=>null,availableMap:async()=>({v1:4}),balances:async()=>[],moveStock:async()=>null,moveHistory:async()=>[],listOrders:async()=>[structuredClone(order)],setFulfilment:async()=>null,cancelOrder:async()=>null,recordRefund:async()=>null,recordExternalSale:async()=>null,readCost:async()=>null,saveCost:async()=>null,preparation:()=>[],releaseExpired:async()=>0},
};
const cache=new Map();
function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);new Function('require','module','exports',ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}))(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n+'.ts')):require(n),m,m.exports);return m.exports;}
const as=(who,r,p)=>{actor=who;role=r;pages=p;};
(async()=>{
// ---- Website payments: the Stripe account's money is for Finance (Invoices & Payments) and Admins.
const pay=load('app/api/website/payments/route.ts'),get=q=>pay.GET(new Request('https://x.test/api/website/payments'+q));
const SALES={'website.bookings':'edit'},FINANCE={'finance.invoices':'view'};
as(null,'custom',{});assert.equal((await get('?view=money')).status,401);
as('nobody@example.test','custom',{'marketing.website':'edit'});assert.equal((await get('?view=money')).status,403);assert.equal((await get('?view=settings')).status,403);assert.equal((await get('')).status,403);
// Sales, who can see and change website bookings: no balance, no transfers, no movements.
as('sales@example.test','sales_head',SALES);
for(const view of ['money','moves','payout']){const r=await get('?view='+view+'&id=po_1');assert.equal(r.status,403,view);assert.match(r.body.error,/Only Finance and Admins/);assert.equal(JSON.stringify(r.body).includes('5000'),false);}
let r=await get('?view=settings');assert.equal(r.status,200);assert.equal(r.body.money,false);assert.equal(r.body.manage,false);
assert.deepEqual((await get('')).body,{methods:['card']},'the payment methods for the bookings list still load');
// They keep one booking's payment: what the customer paid, how, when and what was refunded; not Stripe's fee or what the company received.
r=await get('?view=payment&order=LA-1');assert.equal(r.status,200);assert.equal(r.body.money,false);
assert.deepEqual(r.body.payment,{...paid,fee:0,net:0,available:''});
assert.equal((await get('?view=nothing')).status,400);
// Finance, without any booking permission: everything.
as('finance@example.test','finance',FINANCE);
r=await get('?view=money');assert.equal(r.status,200);assert.equal(r.body.balance.available[0].amount,5000);assert.equal(r.body.payouts[0].id,'po_1');assert.equal(r.body.manage,false);
assert.equal((await get('?view=moves')).status,200);assert.equal((await get('?view=payout&id=po_1')).body.payout.id,'po_1');
r=await get('?view=payment&order=LA-1');assert.equal(r.body.money,true);assert.equal(r.body.payment.fee,365);assert.equal(r.body.payment.net,9635);
assert.equal((await get('?view=settings')).body.money,true);
// Sending money and changing keys stay with administrators.
const post=body=>pay.POST(new Request('https://x.test/api/website/payments',{method:'POST',headers:{origin:'https://x.test','content-type':'application/json'},body:JSON.stringify(body)}));
assert.equal((await post({action:'payout',set:'test',amount:100,currency:'thb',request:'r1'})).status,403);
as('sales@example.test','sales_head',SALES);assert.equal((await post({action:'payout',set:'test',amount:100,currency:'thb',request:'r1'})).status,403);
// An Admin has it whatever pages are ticked.
as('admin@example.test','admin',{});r=await get('?view=money');assert.equal(r.status,200);assert.equal(r.body.manage,true);assert.equal((await get('?view=payment&order=LA-1')).body.payment.fee,365);
// The Bank Transfers page opens with Finance's permission, so the menu offers it to the people who can use it.
assert.match(fs.readFileSync(path.join(root,'app/navigation/company-menu.ts'),'utf8'),/\['Bank Transfers','\/bank-transfers','finance\.invoices',/);

// ---- Products & Commerce: products for everyone who has the page; order money for bookings viewers, Finance and Sales product managers.
const shop=load('app/api/commerce/route.ts'),see=q=>shop.GET(new Request('https://x.test/api/commerce'+q)),access=load('lib/commerce/access.ts');
const hidden=async()=>{let x=await see('?view=products');assert.equal(x.status,200);assert.equal(x.body.products.length,1,'the product list stays');assert.equal(x.body.can.viewMoney,false);
 x=await see('?view=orders');assert.equal(x.status,200);const o=x.body.orders[0];
 assert.deepEqual([o.total,o.subtotal,o.saving,o.delivery,o.notes],[0,0,0,0,'']);assert.deepEqual([o.items[0].unit,o.items[0].regular,o.items[0].percentOff,o.items[0].rule],[0,0,0,'']);
 assert.equal(o.items[0].name,'Tea');assert.equal(o.items[0].quantity,2);assert.equal(o.payment,'paid');assert.equal(o.fulfilment,'new');assert.equal('note' in o.history[0],false);assert.equal(o.external.fees,undefined);
 assert.equal(/1500|1400|700|call before|ref 123/.test(JSON.stringify(x.body)),false,'no amount or note leaves the server');
 x=await see('?view=overview');const s=x.body.summary;assert.deepEqual([s.revenue,s.average,s.qrRevenue,s.tourAddonRevenue,s.marketplaceRevenue],[0,0,0,0,0]);assert.deepEqual([s.byChannel,s.byBrand,s.top],[[],[],[]]);
 assert.deepEqual([s.orders,s.units,s.toFulfil],[2,3,1],'counts stay');assert.equal(x.body.recent[0].total,0);assert.equal(/5000|2500|1500/.test(JSON.stringify(x.body)),false);};
const shown=async()=>{let x=await see('?view=orders');assert.equal(x.status,200);assert.equal(x.body.can.viewMoney,true);const o=x.body.orders[0];assert.equal(o.total,1500);assert.equal(o.notes,'call before delivery');assert.equal(o.items[0].unit,700);assert.equal(o.history[0].note,'ref 123, 700 back');
 x=await see('?view=overview');assert.equal(x.body.summary.revenue,5000);assert.equal(x.body.summary.byChannel.length,1);assert.equal(x.body.recent[0].total,1500);};
as('web@example.test','marketing_internal',{'marketing.website':'view'});await hidden();
as('web@example.test','marketing_internal',{'marketing.website':'edit'});await hidden();
as('ops@example.test','operations',{'operations.bookings':'edit'});await hidden();
as('seller@example.test','sales',{'sales.pipeline':'view'});await hidden();
as('web@example.test','marketing_internal',{'marketing.website':'view','website.bookings':'view'});await shown();
as('finance@example.test','finance',FINANCE);await shown();
as('seller@example.test','sales_head',{'sales.pipeline':'edit'});await shown();
as('admin@example.test','admin',{});await shown();
as('nobody@example.test','custom',{'website.bookings':'view'});assert.equal((await see('?view=products')).status,403,'bookings alone does not open Products & Commerce');
as('x@example.test','custom',{'operations.bookings':'view','marketing.website':'edit'});assert.equal((await access.capabilities('x@example.test')).viewMoney,false);
console.log('access-decisions: ok');
})().catch(e=>{console.error(e);process.exit(1);});
