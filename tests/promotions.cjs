// Promotions, points and referrals: the rules and the D1 store, on an in-memory SQLite stand-in.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const sqlite=new DatabaseSync(':memory:');let serial=Promise.resolve();
const stmt=(query,values=[])=>({bind(...v){return stmt(query,v);},async first(col){const row=sqlite.prepare(query).get(...values)||null;return col&&row?row[col]:row;},async all(){return {results:sqlite.prepare(query).all(...values)};},async run(){const r=sqlite.prepare(query);if(/^\s*select/i.test(query)){r.all(...values);return {meta:{changes:0}};}return {meta:{changes:Number(r.run(...values).changes)}};}});
const db={prepare:q=>stmt(q),batch(list){const job=serial.then(async()=>{sqlite.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}});serial=job.catch(()=>{});return job;}};
let actor='marketing@example.test',role='custom',view=true,edit=true;
const mocks={'cloudflare:workers':{env:{DB:db}},'next/server':{NextResponse:{json:(body,init)=>({status:init?.status||200,body})}},'@/app/chatgpt-auth':{getChatGPTUser:async()=>actor?{email:actor}:null},'@/lib/access':{isAdmin:async()=>role==='owner'||role==='admin',getRole:async()=>role,pageAccess:async()=>({view,edit})}};const cache=new Map();
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);new Function('require','module','exports',ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}))(n=>n in mocks?mocks[n]:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n+'.ts')):require(n),m,m.exports);return m.exports;}
(async()=>{
const model=load('lib/promotions/model.ts'),store=load('lib/promotions/store.ts'),staff='marketing@example.test',day='2027-01-10';
const base={status:'active',starts:'2027-01-01',ends:'2027-01-31'};
// The website's own tables, as far as promotions read them: bookings, which device profile shows them, and Google accounts.
sqlite.exec("CREATE TABLE website_orders(id TEXT PRIMARY KEY,payment TEXT,handling TEXT,travel_date TEXT,amount INTEGER NOT NULL DEFAULT 0,trip_title TEXT NOT NULL DEFAULT '',currency TEXT NOT NULL DEFAULT 'thb',customer_email TEXT NOT NULL DEFAULT '');CREATE TABLE website_order_profiles(order_id TEXT NOT NULL,profile TEXT NOT NULL,claimed INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL,PRIMARY KEY(order_id,profile));CREATE TABLE website_requests(id TEXT,profile TEXT,order_id TEXT);CREATE TABLE website_accounts(sub TEXT PRIMARY KEY,profile TEXT,email TEXT,name TEXT,updated INTEGER);CREATE TABLE website_profiles(profile TEXT PRIMARY KEY);CREATE TABLE survey_responses(participant TEXT,completed INTEGER)");

// Earning: ฿10 = 100 points, whole baht only.
assert.equal(model.pointsEarned(1000),100);assert.equal(model.pointsEarned(1099),100);assert.equal(model.pointsEarned(250000),25000);assert.equal(model.pointsEarned(-5),0);

// Validation speaks to the person editing.
assert.throws(()=>model.cleanPromotion({kind:'coupon',name:'X',code:'AB'},staff),/at least 4/);
assert.throws(()=>model.cleanPromotion({kind:'coupon',name:'X',code:'NEWYEAR',discount:{type:'percent',value:120}},staff),/from 0 to 100/);
assert.throws(()=>model.cleanPromotion({kind:'points',name:'X'},staff),/points take ฿1 off/);
assert.throws(()=>model.cleanPromotion({kind:'coupon',name:'X',code:'NEWYEAR',discount:{type:'amount',value:100},starts:'2027-02-01',ends:'2027-01-01'},staff),/before the start/);
assert.throws(()=>model.cleanPromotion({kind:'nope',name:'X'},staff),/valid promotion type/);
const coupon=model.cleanPromotion({...base,id:'new-year',kind:'coupon',name:'New year',code:' new-year 27 ',discount:{type:'percent',value:10},scope:{on:'trips'},limits:{maxDiscount:50000,perCustomer:1}},staff);
assert.equal(coupon.code,'NEW-YEAR27');assert.equal(coupon.approval.state,'none');

// Scope: trips vs products, travel types, brands.
const trip={kind:'trip',amount:300000,travelType:'standard',trip:'chiang-mai-tea'},join={kind:'trip',amount:200000,travelType:'join',trip:'nan-weave'},snack={kind:'product',amount:50000,brand:'local-aroi',category:'snacks',product:'banana'};
const scope=(s)=>({on:'all',travelTypes:[],trips:[],brands:[],categories:[],products:[],...s});
assert.ok(model.covers(scope({}),trip)&&model.covers(scope({}),snack));
assert.ok(!model.covers(scope({on:'trips'}),snack)&&!model.covers(scope({on:'products'}),trip));
assert.ok(model.covers(scope({travelTypes:['join']}),join)&&!model.covers(scope({travelTypes:['join']}),trip));
assert.ok(!model.covers(scope({travelTypes:['join']}),snack),'a trip-only filter does not cover products');
assert.ok(!model.covers(scope({brands:['local-aroi']}),trip)&&model.covers(scope({brands:['local-aroi']}),snack));

// Quote: coupon then points; each capped; never below the minimum payable.
let q=model.quote([trip,snack],day,{promotion:coupon});
assert.equal(q.subtotal,350000);assert.equal(q.couponDiscount,30000,'10% of the covered trip only');assert.equal(q.total,320000);
const program=model.cleanPromotion({...base,id:'points-jan',kind:'points',name:'Points in January',pointsPerBaht:100,limits:{maxShare:20}},staff);
q=model.quote([trip],day,{promotion:coupon},{promotion:program,balance:100000,use:100000});
assert.equal(q.couponDiscount,30000);assert.equal(q.pointsDiscount,60000,'points capped at 20% of the trip');assert.equal(q.pointsUsed,60000);assert.equal(q.total,210000);
q=model.quote([trip],day,undefined,{promotion:program,balance:12345,use:12345});
assert.equal(q.pointsDiscount,12300);assert.equal(q.pointsUsed,12300,'only whole baht are spent');
q=model.quote([trip],day,undefined,{promotion:program,balance:50,use:50});
assert.equal(q.pointsDiscount,0);assert.match(q.notes[0],/at least 100 points/);
q=model.quote([trip],day,undefined,{promotion:program,balance:10,use:99999});
assert.equal(q.pointsUsed,0,'cannot use more than the balance');
const big=model.cleanPromotion({...base,id:'free',kind:'coupon',name:'Free',code:'FREEALL',discount:{type:'percent',value:100}},staff);
q=model.quote([{kind:'trip',amount:5000,travelType:'standard'}],day,{promotion:big});
assert.equal(q.total,model.MIN_PAYABLE,'a booking never drops below the payable minimum');
// Limits, dates and approval.
assert.match(model.blocked(coupon,[trip],day,{mine:1,total:1,spent:0}),/already used/);
assert.match(model.blocked(coupon,[trip],'2027-02-02'),/isn't available/);
assert.match(model.blocked({...coupon,limits:{...coupon.limits,minSpend:400000}},[trip],day),/at least ฿4,000/);
assert.match(model.blocked({...coupon,limits:{...coupon.limits,budget:1000}},[trip],day,{mine:0,total:3,spent:1000}),/fully used/);
assert.match(model.blocked({...coupon,approval:{state:'requested'}},[trip],day),/isn't available/,'waiting for approval is not live');
assert.match(model.blocked(coupon,[snack],day),/doesn't cover/);
q=model.quote([trip],day,{promotion:{...coupon,limits:{...coupon.limits,budget:40000}},usage:{mine:0,total:5,spent:25000}});
assert.equal(q.couponDiscount,15000,'only what is left of the budget');

// Store: promotions and coupon codes.
await store.savePromotion(coupon,staff);await store.savePromotion(program,staff);
await assert.rejects(store.savePromotion({...big,code:'NEW-YEAR27'},staff),/already used/);
assert.equal((await store.findCoupon('new-year27',day)).id,'new-year');assert.equal(await store.findCoupon('NEW-YEAR27','2027-03-01'),null);
assert.equal((await store.livePromotions('points',day))[0].id,'points-jan');
assert.equal((await store.listPromotions()).length,2);

// Ledger: credits once per reason and ref.
const ann='google-sub-ann',bo='google-sub-bo';
assert.equal(await store.creditPoints(ann,1000,'trip','LA-270101-AAAAAAAA','Trip to Nan'),true);
assert.equal(await store.creditPoints(ann,1000,'trip','LA-270101-AAAAAAAA','Trip to Nan'),false);
assert.equal(await store.pointsBalance(ann),1000);
await assert.rejects(store.creditPoints(ann,-5,'x','y','z'),/Invalid/);

// Holding points for a booking; two bookings cannot spend the same points.
await store.holdBooking(ann,'LA-270110-BBBBBBBB',[{promotion:'points-jan',discount:800,points:800},{promotion:'new-year',discount:30000,points:0}]);
assert.equal(await store.pointsBalance(ann),200);
await assert.rejects(store.holdBooking(ann,'LA-270110-CCCCCCCC',[{promotion:'points-jan',discount:800,points:800}]),/enough points/);
assert.deepEqual(await store.usageOf('new-year',ann),{mine:1,total:1,spent:30000});
// Not paid: everything comes back, once.
await store.releaseBooking('LA-270110-BBBBBBBB');await store.releaseBooking('LA-270110-BBBBBBBB');
assert.equal(await store.pointsBalance(ann),1000);assert.deepEqual(await store.usageOf('new-year',ann),{mine:0,total:0,spent:0});
// Paid: the use stays, and a late "release" gives nothing back.
await store.holdBooking(ann,'LA-270110-DDDDDDDD',[{promotion:'points-jan',discount:500,points:500}]);
await store.confirmBooking('LA-270110-DDDDDDDD');await store.releaseBooking('LA-270110-DDDDDDDD');
assert.equal(await store.pointsBalance(ann),500);
assert.equal((await store.pointsHistory(ann))[0].reason,'redeem');

// The offer's own limits hold when two bookings were priced before either was made, and a refused one keeps nothing.
{const race=async(id,limits)=>{await store.savePromotion(model.cleanPromotion({...base,id,kind:'coupon',name:id,code:id.toUpperCase(),discount:{type:'amount',value:20000},limits},staff),staff);
  return (await Promise.allSettled([1,2,3].map(n=>store.holdBooking('racer-'+(limits.perCustomer?'one':n),'LA-RACE-'+id+n,[{promotion:id,discount:20000,points:0}])))).map(x=>x.status==='fulfilled'?'held':x.reason.constructor.name);};
 assert.deepEqual((await race('race-total',{totalUses:2})).sort(),['OfferUsedUp','held','held']);
 assert.deepEqual((await race('race-mine',{perCustomer:1})).sort(),['OfferUsedUp','OfferUsedUp','held']);
 assert.deepEqual((await race('race-budget',{budget:50000})).sort(),['OfferUsedUp','held','held'],'a budget of 500 baht pays for two discounts of 200');
 const before=await store.pointsBalance(ann);
 await assert.rejects(store.holdBooking(ann,'LA-RACE-BOTH',[{promotion:'points-jan',discount:100,points:100},{promotion:'race-total',discount:20000,points:0}]),/fully used/);
 assert.equal(await store.pointsBalance(ann),before,'the points come back when the coupon ran out');
 assert.equal(sqlite.prepare("SELECT count(*) n FROM promo_uses WHERE order_id='LA-RACE-BOTH' AND state<>'released'").get().n,0);
 sqlite.exec("DELETE FROM promo_promotions WHERE id LIKE 'race-%'");}

// Referrals: points only; the friend's are usable now, the inviter's after the friend travels.
assert.equal((await store.acceptInvite(bo,'NOPE123',false,day)).ok,false);
const code=await store.referralCode(ann);assert.equal(await store.referralCode(ann),code);assert.match(code,/^[A-Z2-9]{7}$/);
assert.match((await store.acceptInvite(bo,code,false,day)).why,/aren't running/);
await store.savePromotion(model.cleanPromotion({...base,id:'invite',kind:'referral',name:'Invite friends',friendPoints:300,inviterPoints:500},staff),staff);
assert.match((await store.acceptInvite(ann,code,false,day)).why,/own invite/);
assert.match((await store.acceptInvite(bo,code,true,day)).why,/first time/);
assert.deepEqual(await store.acceptInvite(bo,code.toLowerCase(),false,day),{ok:true,points:300});
assert.match((await store.acceptInvite(bo,code,false,day)).why,/already used/);
assert.equal(await store.pointsBalance(bo),300);
// Only for a booking that is the friend's own, paid and travelled.
sqlite.prepare("INSERT INTO website_orders(id,payment,handling,travel_date,amount) VALUES(?,?,?,?,?)").run('LA-270105-EEEEEEEE','paid','new','2027-01-05',100000);
assert.equal(await store.rewardInviter(bo,'LA-270105-NOSUCH00',day),false,'no such booking');assert.equal(await store.rewardInviter(bo,'LA-270105-EEEEEEEE',day),false,'not a booking of the account of the friend');
assert.deepEqual([...await store.ownOrders(bo,[{id:'LA-270105-EEEEEEEE'}])],['LA-270105-EEEEEEEE']);assert.equal(await store.rewardInviter(bo,'LA-270105-EEEEEEEE','2027-01-05'),false,'not before the trip');
assert.equal(await store.rewardInviter(bo,'LA-270105-EEEEEEEE',day),true);assert.equal(await store.rewardInviter(bo,'LA-270121-FFFFFFFF',day),false);
assert.equal(await store.pointsBalance(ann),1000);assert.deepEqual(await store.invitesOf(ann),{joined:1,travelled:1});
// Back office: Marketing edits; only an Admin decides on promotions sent for approval.
const route=load('app/api/promotions/route.ts'),req=(body)=>({headers:{get:()=>'100'},json:async()=>body});
assert.equal((await route.GET()).body.promotions.length,3);
view=false;assert.equal((await route.GET()).status,403);view=true;
edit=false;assert.equal((await route.POST(req({action:'save',promotion:{kind:'coupon',name:'Read only',code:'READONLY',discount:{type:'amount',value:100}}}))).status,403);edit=true;
let r=await route.POST(req({action:'save',promotion:{kind:'coupon',name:'Songkran',code:'SONGKRAN',discount:{type:'amount',value:20000},approval:{state:'approved'}}}));
assert.equal(r.status,200);assert.equal(r.body.promotion.approval.state,'none','approval cannot be set by saving');const id=r.body.promotion.id;
assert.equal((await route.POST(req({action:'approve',id}))).status,403);
r=await route.POST(req({action:'request',id}));assert.equal(r.body.promotion.approval.state,'requested');
assert.equal((await store.findCoupon('SONGKRAN',day)),null,'a draft waiting for approval is not live');
assert.equal((await route.POST(req({action:'approve',id}))).status,403,'Marketing cannot approve its own request');
role='owner';r=await route.POST(req({action:'approve',id}));assert.equal(r.body.promotion.approval.state,'approved');assert.equal(r.body.promotion.approval.by,actor);
assert.equal((await route.POST(req({action:'approve',id}))).status,409);
role='custom';r=await route.POST(req({action:'save',promotion:{...r.body.promotion,name:'Songkran 2027',note:'renamed'}}));
assert.equal(r.body.promotion.approval.state,'approved','a new name or note keeps the approval');
r=await route.POST(req({action:'save',promotion:{...r.body.promotion,discount:{type:'amount',value:30000}}}));
assert.equal(r.body.promotion.approval.state,'none','an approved coupon whose discount Marketing changes needs approval again');assert.equal(r.body.promotion.approval.required,true);
// A request is withdrawn only while it waits, by the person who sent it or an Admin; a decline is never withdrawn away.
{const state=async()=>(await store.getPromotion(id)).approval,act=action=>route.POST(req({action,id}));
 assert.equal((await act('withdraw')).status,409,'nothing to withdraw');
 assert.equal((await act('request')).status,200);assert.equal((await act('request')).status,409,'already waiting');
 actor='colleague@example.test';assert.equal((await act('withdraw')).status,403,'someone else\'s request');assert.equal((await state()).by,'marketing@example.test');
 actor='marketing@example.test';assert.equal((await act('withdraw')).status,200);assert.equal((await state()).state,'none');
 await act('request');role='owner';actor='admin@example.test';assert.equal((await act('withdraw')).status,200,'an Admin can withdraw any request');
 role='custom';actor='marketing@example.test';await act('request');role='owner';assert.equal((await act('decline')).status,200);role='custom';
 assert.equal((await act('withdraw')).status,409,'a declined promotion is not withdrawn back to no approval');assert.equal((await state()).state,'declined');
 assert.equal((await route.POST(req({action:'save',promotion:{...(await store.getPromotion(id)),name:'Songkran again'}}))).body.promotion.approval.state,'declined','editing keeps the decline');
 assert.equal((await act('request')).status,200);assert.equal((await state()).afterDecline,true);
 assert.equal((await act('withdraw')).status,403,'asking again after a decline cannot be withdrawn by Marketing');
 assert.equal((await route.POST(req({action:'save',promotion:{...(await store.getPromotion(id)),name:'Songkran 2027'}}))).body.promotion.approval.afterDecline,true,'editing keeps it waiting for the Admin');
 assert.equal(await store.findCoupon('SONGKRAN',day),null,'still not live');
 role='owner';assert.equal((await act('approve')).status,200);assert.equal((await state()).afterDecline,undefined);
 role='custom';r=await route.POST(req({action:'save',promotion:{...(await store.getPromotion(id)),name:'Songkran 2027'}}));}
assert.equal((await route.POST(req({action:'save',promotion:{kind:'coupon',name:'Clash',code:'songkran',discount:{type:'amount',value:100}}}))).status,400);
actor='';assert.equal((await route.GET()).status,401);
// Checkout pricing: the coupon and points the customer asks for, checked against their own ledger.
const checkout=load('lib/promotions/checkout.ts');
assert.equal(checkout.travelTypeOf({}),'standard');assert.equal(checkout.travelTypeOf({minimum:6}),'join');assert.equal(checkout.travelTypeOf({kind:'Group Tour'}),'standard');assert.equal(checkout.travelTypeOf({group:{}}),'standard');assert.equal(checkout.travelTypeOf({kind:'Join Tour'}),'join');
const line=[{kind:'trip',amount:300000,trip:'chiang-mai-tea',travelType:'standard'}];
let p=await checkout.priceBooking(ann,line,{coupon:'',points:'max'},day);
assert.equal(p.balance,1000);assert.equal(p.pointsUsed,1000);assert.equal(p.pointsDiscount,1000);assert.equal(p.total,299000);assert.equal(p.pointsProblem,'');
p=await checkout.priceBooking('',line,{coupon:'',points:'max'},day);assert.match(p.pointsProblem,/Sign in/);
p=await checkout.priceBooking(ann,line,{coupon:'NOPE',points:''},day);assert.match(p.couponProblem,/isn't valid/);
p=await checkout.priceBooking('google-sub-cy',line,{coupon:'NEW-YEAR27',points:''},day);assert.equal(p.couponDiscount,30000);assert.equal(p.couponProblem,'');
assert.deepEqual(checkout.usesOf(p),[{promotion:'new-year',discount:30000,points:0}]);
await store.holdBooking(ann,'LA-270110-HHHHHHHH',[{promotion:'new-year',discount:30000,points:0}]);await store.confirmBooking('LA-270110-HHHHHHHH');
p=await checkout.priceBooking(ann,line,{coupon:'NEW-YEAR27',points:''},day);assert.match(p.couponProblem,/already used/,'one use per customer');
// A held booking that can no longer be paid gives its points back before the balance is used.
await store.holdBooking(ann,'LA-270105-GGGGGGGG',[{promotion:'points-jan',discount:400,points:400}]);
sqlite.prepare("INSERT INTO website_orders(id,payment,handling,travel_date) VALUES(?,?,?,?)").run('LA-270105-GGGGGGGG','expired','new','2027-01-12');
assert.equal(await store.pointsBalance(ann),600);
assert.equal(await store.releaseStale(ann,day),0,'still payable before its travel date');
assert.equal(await store.releaseStale(ann,'2027-01-13'),1);assert.equal(await store.pointsBalance(ann),1000);
// Earning: after the trip, 100 points per ฿10 paid; trips before earning started pay out once reviewed; missions; inviters.
assert.equal(await store.earnFrom(),'2027-01-01','earning starts with the first live points program');
const earn=load('lib/promotions/earn.ts'),dee='google-sub-dee';
const order=(id,payment,handling,dayOf,amount,profile,email='')=>{sqlite.prepare("INSERT INTO website_orders(id,payment,handling,travel_date,amount,trip_title,customer_email) VALUES(?,?,?,?,?,?,?)").run(id,payment,handling,dayOf,amount,'Trip '+id,email);sqlite.prepare("INSERT INTO website_order_profiles VALUES(?,?,0,0)").run(id,profile);};
sqlite.prepare("INSERT INTO website_accounts VALUES(?,?,?,?,0)").run(dee,'profile-dee','dee@example.test','Dee');
order('LA-261201-AAAAAAA1','paid','new','2026-12-01',150000,'profile-dee');
order('LA-270105-AAAAAAA2','paid','confirmed','2027-01-05',200000,'profile-dee');
order('LA-270120-AAAAAAA3','paid','new','2027-01-20',90000,'profile-dee');
order('LA-270106-AAAAAAA4','paid','cancelled','2027-01-06',90000,'profile-dee');
order('LA-270107-AAAAAAA5','review','new','2027-01-07',90000,'profile-dee');
await store.savePromotion(model.cleanPromotion({...base,id:'review-mission',kind:'mission',name:'Review',mission:{trigger:'review',points:500,times:1,description:'Review a trip'}},staff),staff);
await earn.earnFor(dee,day);
assert.equal(await store.pointsBalance(dee),20000,'only the travelled, paid trip since earning began');
await earn.earnFor(dee,day);assert.equal(await store.pointsBalance(dee),20000,'nothing twice');
sqlite.prepare("INSERT INTO survey_responses VALUES(?,1)").run('order:LA-261201-AAAAAAA1');
await earn.earnFor(dee,day);
assert.equal(await store.pointsBalance(dee),20000+15000+500,'a past trip pays once reviewed, and the review mission once');
sqlite.prepare("INSERT INTO survey_responses VALUES(?,1)").run('order:LA-270105-AAAAAAA2');
await earn.earnFor(dee,day);assert.equal(await store.pointsBalance(dee),35500,'the review mission pays only as many times as allowed');
assert.deepEqual(await store.missionProgress(dee),{'review-mission':1});
assert.equal((await earn.travelledTrips('profile-dee',day)).length,2);
// The inviter is rewarded when the friend travels, from either side's account page.
const cy='google-sub-cy',eve='google-sub-eve';const cyCode=await store.referralCode(cy);
sqlite.prepare("INSERT INTO website_accounts VALUES(?,?,?,?,0)").run(eve,'profile-eve','eve@example.test','Eve');
assert.equal((await store.acceptInvite(eve,cyCode,false,day)).ok,true);assert.equal(await store.pointsBalance(eve),300);
await earn.earnFor(cy,day);assert.equal(await store.pointsBalance(cy),0,'not before the friend travels');
order('LA-270108-AAAAAAA6','paid','new','2027-01-08',100000,'profile-eve');
await earn.earnFor(cy,day);assert.equal(await store.pointsBalance(cy),500);
await earn.earnFor(eve,day);assert.equal(await store.pointsBalance(cy),500,'once');assert.equal(await store.pointsBalance(eve),300+10000);
// Rewards list only coupons marked to show that the customer can still use.
await store.savePromotion(model.cleanPromotion({...base,id:'show-me',kind:'coupon',name:'For members',code:'MEMBERS',discount:{type:'percent',value:5},showInRewards:true,limits:{perCustomer:1}},staff),staff);
assert.deepEqual((await store.rewardsFor(dee,day)).map(p=>p.id),['show-me']);
await store.holdBooking(dee,'LA-270110-JJJJJJJJ',[{promotion:'show-me',discount:100,points:0}]);
assert.deepEqual(await store.rewardsFor(dee,day),[]);assert.equal(await store.heldPoints(dee),0);
// Affiliates: apply, Marketing approves with a commission, links count, commission is earned after the trip, payout lists.
const aff=load('lib/promotions/affiliates.ts'),fay='google-sub-fay';
await assert.rejects(aff.applyAffiliate(fay,{name:'Fay',channel:'https://fay.example.test'},'fay@example.test'),/Agree/);
const applied=await aff.applyAffiliate(fay,{name:'Fay Travels',channel:'https://fay.example.test',terms:'yes'},'fay@example.test');
assert.equal(applied.status,'applied');assert.match(applied.code,/^[A-Z2-9]{6}$/);
assert.equal(await aff.trackVisit(applied.code,day),'','no clicks count before approval');
assert.equal(await aff.attributeOrder(applied.code,'LA-X',100000,''),false);
await assert.rejects(aff.decideAffiliate(fay,'suspend',staff,undefined,''),/changed/);
const approved=await aff.decideAffiliate(fay,'approve',staff,1000,'');assert.equal(approved.rate,1000);assert.equal(approved.decidedBy,staff);
assert.equal((await aff.applyAffiliate(fay,{name:'Changed',channel:'x',terms:'yes'},'')).name,'Fay Travels','an approved affiliate is not reset by applying again');
assert.match(await aff.trackVisit(applied.code.toLowerCase(),day),/^__Host-la-aff=[A-Z2-9]{6}; Path=\/; Max-Age=2592000;/);
await aff.trackVisit(applied.code,day);
assert.equal(aff.affiliateFromCookie({headers:{get:()=>`a=1; __Host-la-aff=${applied.code}`}}),applied.code);
order('LA-270201-AFF00001','paid','new','2027-02-01',250000,'profile-gus');
order('LA-270105-AFF00002','paid','new','2027-01-05',120000,'profile-gus');
order('LA-270106-AFF00003','paid','cancelled','2027-01-06',90000,'profile-gus');
order('LA-270107-AFF00004','pending','new','2027-01-07',90000,'profile-gus');
for(const [id,amount] of [['LA-270201-AFF00001',250000],['LA-270105-AFF00002',120000],['LA-270106-AFF00003',90000],['LA-270107-AFF00004',90000]])assert.equal(await aff.attributeOrder(applied.code,id,amount,'google-sub-gus'),true);
assert.equal(await aff.attributeOrder(applied.code,'LA-270105-AFF00002',120000,'google-sub-gus'),false,'once per booking');
assert.equal(await aff.attributeOrder(applied.code,'LA-OWN',120000,fay),false,'never on their own bookings');
assert.equal(await aff.attributeOrder(applied.code,'LA-OWN',120000,'google-sub-fay-two',' Fay@Example.test '),false,'nor with their own email on another account');
order('LA-270109-AFF00005','paid','new','2027-01-09',80000,'profile-fay-two','FAY@example.test');assert.equal(await aff.attributeOrder(applied.code,'LA-270109-AFF00005',80000,'google-sub-fay-two'),false,'nor a booking made with their email');
sqlite.prepare("INSERT INTO website_accounts VALUES(?,?,?,?,0),(?,?,?,?,0)").run(fay,'profile-fay','fay@example.test','Fay','google-sub-fay-three','profile-fay','fay3@example.test','Fay');assert.equal(await aff.attributeOrder(applied.code,'LA-OWN3',120000,'google-sub-fay-three','fay3@example.test'),false,'nor from an account on their device profile');
await aff.settleCommissions(day);
const states=Object.fromEntries((await aff.commissionsOf(fay)).map(c=>[c.orderId,[c.state,c.commission]]));
assert.deepEqual(states,{'LA-270201-AFF00001':['pending',25000],'LA-270105-AFF00002':['earned',12000],'LA-270106-AFF00003':['cancelled',9000],'LA-270107-AFF00004':['pending',9000]});
assert.deepEqual(await aff.affiliateTotals(fay,applied.code,day),{clicks:2,bookings:3,pending:34000,earned:12000,paid:0});
// Payouts wait for the minimum, take earned commission only, and are marked paid by a person.
assert.equal(await aff.preparePayout(staff,day),null,'฿120 is below the ฿500 minimum');
await assert.rejects(aff.saveAffiliateSettings({rate:6000,days:30,minimum:0}),/between 0% and 50%/);
await aff.saveAffiliateSettings({rate:500,days:30,minimum:10000});
const po=await aff.preparePayout(staff,day);assert.equal(po.total,12000);assert.equal(po.lines,1);assert.equal(po.state,'prepared');
assert.equal(await aff.preparePayout(staff,day),null,'nothing twice');
const csvOut=aff.payoutCsv(await aff.payoutLines(po.id));assert.match(csvOut,/^Code,Name,Email,Phone,Bookings,Amount \(THB\)\n[A-Z2-9]{6},Fay Travels,fay@example\.test,,1,120\.00\n$/);
assert.match(aff.payoutCsv([{code:'X',name:'=HYPERLINK(1)',email:'',phone:'',bookings:1,total:100}]),/"'=HYPERLINK\(1\)"/,'spreadsheet formulas are neutralised');
sqlite.prepare("UPDATE website_orders SET handling='cancelled' WHERE id='LA-270105-AFF00002'").run();await aff.settleCommissions(day);
assert.equal((await aff.commissionsOf(fay)).find(c=>c.orderId==='LA-270105-AFF00002').state,'earned','commission in a payout list never changes');
await assert.rejects(aff.markPayoutPaid(po.id,staff,'Blocked'),/Review/);
sqlite.prepare("UPDATE website_orders SET handling='new' WHERE id='LA-270105-AFF00002'").run();
await aff.markPayoutPaid(po.id,staff,'Transfer batch 12');
await assert.rejects(aff.markPayoutPaid(po.id,staff,'again'),/already/);
assert.equal((await aff.affiliateTotals(fay,applied.code,day)).paid,12000);
await aff.decideAffiliate(fay,'suspend',staff,undefined,'');assert.equal(await aff.trackVisit(applied.code,day),'','a paused link stops counting');
// The back-office route: Marketing's page permission, and edit rights to change anything.
const affRoute=load('app/api/promotions/affiliates/route.ts');actor=staff;view=true;edit=true;
actor=null;assert.equal((await affRoute.GET(new Request('https://x.test/api/promotions/affiliates'))).status,401);actor=staff;
const got=await affRoute.GET(new Request('https://x.test/api/promotions/affiliates'));assert.equal(got.status,200);assert.equal(got.body.affiliates.length,1);assert.equal(got.body.payouts[0].state,'paid');
edit=false;assert.equal((await affRoute.POST(new Request('https://x.test',{method:'POST',body:JSON.stringify({action:'prepare'})}))).status,403);edit=true;
view=false;assert.equal((await affRoute.GET(new Request('https://x.test/api/promotions/affiliates'))).status,403);view=true;
assert.equal((await affRoute.POST(new Request('https://x.test',{method:'POST',body:JSON.stringify({action:'paid',id:po.id,reference:''})}))).status,400);
// One account per booking. A booking added to other accounts by its number and email earns for the account whose device made it, and only for that one.
const acct=(sub,profile,email)=>sqlite.prepare("INSERT INTO website_accounts VALUES(?,?,?,?,0)").run(sub,profile,email,sub),claim=(id,profile)=>sqlite.prepare("INSERT INTO website_order_profiles VALUES(?,?,1,0)").run(id,profile);
const bal=store.pointsBalance,ledger=(reason,ref)=>sqlite.prepare("SELECT count(*) n FROM promo_ledger WHERE reason=? AND ref=?").get(reason,ref).n;
const kit='google-sub-kit',lee='google-sub-lee',moe='google-sub-moe';
acct(kit,'profile-kit','kit@example.test');acct(lee,'profile-lee','lee@example.test');acct(moe,'profile-moe','moe@example.test');
order('LA-270104-OWN00001','paid','new','2027-01-04',70000,'profile-kit','kit@example.test');claim('LA-270104-OWN00001','profile-lee');claim('LA-270104-OWN00001','profile-moe');
await earn.earnFor(lee,day);assert.equal(await bal(lee),0,'adding a booking does not take its points from the account that made it');
await Promise.all([earn.earnFor(kit,day),earn.earnFor(moe,day),earn.earnFor(lee,day)]);
assert.deepEqual([await bal(kit),await bal(lee),await bal(moe)],[7000,0,0]);
// A booking no account made goes to the first account to ask, also when two ask at once.
sqlite.prepare("INSERT INTO website_orders(id,payment,handling,travel_date,amount,trip_title,customer_email) VALUES(?,?,?,?,?,?,?)").run('LA-270104-CLM00002','paid','new','2027-01-04',30000,'Trip','guest@example.test');
claim('LA-270104-CLM00002','profile-lee');claim('LA-270104-CLM00002','profile-moe');
await Promise.all([earn.earnFor(lee,day),earn.earnFor(moe,day)]);await earn.earnFor(lee,day);await earn.earnFor(moe,day);
assert.equal(await bal(lee)+await bal(moe),3000,'two accounts asking at once: one wins');assert.equal(ledger('trip','LA-270104-CLM00002'),1);
// Two accounts on one device profile (after a transfer code) both show the trip and still earn once; mission progress follows the booking.
await store.savePromotion(model.cleanPromotion({...base,id:'trip-mission',kind:'mission',name:'Travel',mission:{trigger:'trip',points:200,times:5,description:'Take a trip'}},staff),staff);
const nan='google-sub-nan',oat='google-sub-oat';acct(nan,'profile-shared','nan@example.test');acct(oat,'profile-shared','oat@example.test');
order('LA-270103-SHR00003','paid','new','2027-01-03',40000,'profile-shared','nan@example.test');
await Promise.all([earn.earnFor(nan,day),earn.earnFor(oat,day)]);await earn.earnFor(oat,day);await earn.earnFor(nan,day);
assert.equal(await bal(nan)+await bal(oat),4000+200);assert.equal(ledger('mission','trip-mission:LA-270103-SHR00003'),1);
// A booking that earned before this rule stays with the account that has its points.
order('LA-270102-OLD00004','paid','new','2027-01-02',50000,'profile-kit','kit@example.test');claim('LA-270102-OLD00004','profile-lee');
await store.creditPoints(lee,5000,'trip','LA-270102-OLD00004','Trip');
{const was=await bal(kit);await earn.earnFor(kit,day);await earn.earnFor(lee,day);
 assert.equal(await bal(kit),was+200,'only the mission for the booking that is theirs');assert.equal(ledger('trip','LA-270102-OLD00004'),1);assert.equal(ledger('mission','trip-mission:LA-270102-OLD00004'),1);}
// A mission never pays more than its times, also when runs race.
{const racer='google-sub-racer',paid=await Promise.all(['a','b','c','d'].map(ref=>store.creditMission(racer,'trip-mission',ref,200,2,'Take a trip')));
 assert.equal(paid.filter(Boolean).length,2);assert.equal(await bal(racer),400);assert.equal(await store.creditMission(racer,'trip-mission','a',200,5,'Take a trip'),false,'never twice for one reference');}
// Refunds: a booking refunded in full earns nothing; points already given for it are taken back, once.
sqlite.exec("CREATE TABLE booking_refunds (refund_id TEXT PRIMARY KEY, order_id TEXT NOT NULL, amount INTEGER NOT NULL, currency TEXT NOT NULL, status TEXT NOT NULL, created TEXT NOT NULL, checked_at TEXT NOT NULL, checked_by TEXT NOT NULL)");
const refund=(id,orderId,amount,status='succeeded')=>sqlite.prepare("INSERT OR REPLACE INTO booking_refunds VALUES(?,?,?,'thb',?,'','','test')").run(id,orderId,amount,status);
const pat='google-sub-pat';acct(pat,'profile-pat','pat@example.test');
order('LA-270103-RFD00005','paid','new','2027-01-03',60000,'profile-pat','pat@example.test');order('LA-270104-RFD00006','paid','new','2027-01-04',20000,'profile-pat','pat@example.test');
refund('re_before001','LA-270104-RFD00006',20000);
await earn.earnFor(pat,day);assert.equal(await bal(pat),6000+200,'a booking refunded in full earns no points and no mission');
refund('re_part00001','LA-270103-RFD00005',25000);refund('re_rest00001','LA-270103-RFD00005',35000,'pending');
await earn.earnFor(pat,day);assert.equal(await bal(pat),6200-2500,'a part refund takes back its share (25,000 of 60,000 paid = 2,500 of 6,000 points); one Stripe has not finished takes nothing');
refund('re_rest00001','LA-270103-RFD00005',35000);
p=await checkout.priceBooking(pat,line,{coupon:'',points:'max'},day);assert.equal(p.balance,200,'taken back before the balance is used at checkout');
await earn.earnFor(pat,day);await earn.earnFor(pat,day);assert.equal(await bal(pat),200,'taken back once');
assert.deepEqual((await store.pointsHistory(pat)).filter(r=>r.reason==='trip-refund').map(r=>[r.points,r.ref]).sort((a,b)=>a[0]-b[0]),[[-3500,'LA-270103-RFD00005@60000'],[-2500,'LA-270103-RFD00005@25000']],'the full refund takes the rest, never more than was earned');
// Points spent before the refund leave the balance below zero, and nothing more can be spent.
{const quin='google-sub-quin';acct(quin,'profile-quin','quin@example.test');order('LA-270103-RFD00007','paid','new','2027-01-03',10000,'profile-quin','quin@example.test');
 await earn.earnFor(quin,day);await store.holdBooking(quin,'LA-270110-SPENT001',[{promotion:'points-jan',discount:1200,points:1200}]);await store.confirmBooking('LA-270110-SPENT001');
 refund('re_spent0001','LA-270103-RFD00007',10000);await earn.earnFor(quin,day);assert.equal(await bal(quin),-1000);
 p=await checkout.priceBooking(quin,line,{coupon:'',points:'max'},day);assert.equal(p.pointsUsed,0);assert.equal(p.total,300000);
 await assert.rejects(store.holdBooking(quin,'LA-270110-SPENT002',[{promotion:'points-jan',discount:100,points:100}]),/enough points/);}
// "Once per customer" follows the customer: another Google account with the same email, an account on the same device profile, or a booking made with that email.
await store.savePromotion(model.cleanPromotion({...base,id:'first-time',kind:'coupon',name:'First booking',code:'FIRSTTIME',discount:{type:'amount',value:10000},limits:{perCustomer:1}},staff),staff);
const ray='google-sub-ray',ray2='google-sub-ray-two',ray3='google-sub-ray-three',sam='google-sub-sam',first=[{promotion:'first-time',discount:10000,points:0}];
acct(ray,'profile-ray','ray@example.test');acct(ray2,'profile-ray-two',' Ray@Example.TEST ');acct(ray3,'profile-ray','ray.other@example.test');acct(sam,'profile-sam','sam@example.test');
await store.holdBooking(ray,'LA-270110-FST00001',first);await store.confirmBooking('LA-270110-FST00001');
for(const who of [ray,ray2,ray3]){assert.equal((await store.usageOf('first-time',who)).mine,1,who);
 p=await checkout.priceBooking(who,line,{coupon:'FIRSTTIME',points:''},day);assert.match(p.couponProblem,/already used/,who);assert.equal(p.couponDiscount,0);
 await assert.rejects(store.holdBooking(who,'LA-270110-FST-'+who,first),/fully used/,who);}
assert.deepEqual(await store.usageOf('first-time',sam),{mine:0,total:1,spent:10000},'someone else is not affected');
p=await checkout.priceBooking(sam,line,{coupon:'FIRSTTIME',points:''},day);assert.equal(p.couponDiscount,10000);
order('LA-270110-FST00002','pending','new','2027-02-01',90000,'profile-gone','SAM@example.test');await store.holdBooking('google-sub-gone','LA-270110-FST00002',first);
assert.equal((await store.usageOf('first-time',sam)).mine,1,'a booking made with this email used it');await assert.rejects(store.holdBooking(sam,'LA-270110-FST00003',first),/fully used/);
{await store.savePromotion(model.cleanPromotion({...base,id:'first-race',kind:'coupon',name:'Race',code:'FIRSTRACE',discount:{type:'amount',value:10000},limits:{perCustomer:1}},staff),staff);
 const raced=(await Promise.allSettled([ray,ray2,ray3].map((who,n)=>store.holdBooking(who,'LA-270110-RACE000'+n,[{promotion:'first-race',discount:10000,points:0}])))).map(x=>x.status);
 assert.deepEqual(raced.sort(),['fulfilled','rejected','rejected'],'three accounts of one customer racing: one use');}
// Invites: never your own code from another account of yours, one welcome per customer, and only for someone who has not booked.
const ivy='google-sub-ivy',ivy2='google-sub-ivy-two',ivy3='google-sub-ivy-three',tom='google-sub-tom',tom2='google-sub-tom-two',una='google-sub-una';
acct(ivy,'profile-ivy','ivy@example.test');acct(ivy2,'profile-ivy-two','IVY@example.test');acct(ivy3,'profile-ivy','ivy3@example.test');acct(tom,'profile-tom','tom@example.test');acct(tom2,'profile-tom-two','Tom@Example.test');acct(una,'profile-una','una@example.test');
const ivyCode=await store.referralCode(ivy),rewards=()=>sqlite.prepare("SELECT count(*) n FROM promo_ledger WHERE sub=? AND reason='referral-inviter'").get(ivy).n;
assert.match((await store.acceptInvite(ivy2,ivyCode,false,day)).why,/own invite/,'same email');assert.match((await store.acceptInvite(ivy3,ivyCode,false,day)).why,/own invite/,'same device profile');
assert.equal((await store.acceptInvite(tom,ivyCode,false,day)).ok,true);assert.match((await store.acceptInvite(tom2,cyCode,false,day)).why,/already used/);assert.equal(await bal(tom2),0,'no second welcome for the same email');
order('LA-270301-UNA00001','paid','new','2027-03-01',50000,'profile-elsewhere','Una@example.test');assert.match((await store.acceptInvite(una,ivyCode,false,day)).why,/first time/,'a booking with this email counts as having booked');
// The inviter earns nothing from their own booking: one made with their email, or from their device and then added to the friend's account.
order('LA-270105-TOM00001','paid','new','2027-01-05',50000,'profile-tom','ivy@example.test');
await earn.earnFor(tom,day);await earn.earnFor(ivy,day);assert.equal(rewards(),0,'booked with the email of the inviter');assert.deepEqual(await store.invitesOf(ivy),{joined:1,travelled:0});
const vic='google-sub-vic';acct(vic,'profile-vic','vic@example.test');assert.equal((await store.acceptInvite(vic,ivyCode,false,day)).ok,true);
order('LA-270105-VIC00001','paid','new','2027-01-05',50000,'profile-ivy','vic@example.test');claim('LA-270105-VIC00001','profile-vic');
await earn.earnFor(vic,day);await earn.earnFor(ivy,day);await earn.earnFor(vic,day);assert.equal(rewards(),0,'booked from the device of the inviter');assert.equal(await bal(vic),300,'the friend keeps only the welcome points');
// A friend's booking refunded in full does not count; their next real trip does, once.
const xan='google-sub-xan';acct(xan,'profile-xan','xan@example.test');assert.equal((await store.acceptInvite(xan,ivyCode,false,day)).ok,true);
order('LA-270105-XAN00001','paid','new','2027-01-05',50000,'profile-xan','xan@example.test');refund('re_xan000001','LA-270105-XAN00001',50000);
await earn.earnFor(ivy,day);await earn.earnFor(xan,day);assert.equal(rewards(),0,'a refunded booking rewards nobody');
order('LA-270106-XAN00002','paid','new','2027-01-06',50000,'profile-xan','xan@example.test');order('LA-270106-TOM00002','paid','new','2027-01-06',30000,'profile-tom','tom@example.test');
await Promise.all([earn.earnFor(ivy,day),earn.earnFor(xan,day),earn.earnFor(tom,day)]);await earn.earnFor(ivy,day);
assert.equal(rewards(),2,'one reward for each friend who really travelled');assert.deepEqual(await store.invitesOf(ivy),{joined:3,travelled:2});
// One booking added to two invited accounts rewards the inviter once.
const yan='google-sub-yan',zed='google-sub-zed';acct(yan,'profile-yan','yan@example.test');acct(zed,'profile-zed','zed@example.test');
assert.equal((await store.acceptInvite(yan,ivyCode,false,day)).ok,true);assert.equal((await store.acceptInvite(zed,ivyCode,false,day)).ok,true);
sqlite.prepare("INSERT INTO website_orders(id,payment,handling,travel_date,amount,trip_title,customer_email) VALUES(?,?,?,?,?,?,?)").run('LA-270107-TWO00001','paid','new','2027-01-07',20000,'Trip','other@example.test');
claim('LA-270107-TWO00001','profile-yan');claim('LA-270107-TWO00001','profile-zed');
await Promise.all([earn.earnFor(yan,day),earn.earnFor(zed,day),earn.earnFor(ivy,day)]);await earn.earnFor(ivy,day);await earn.earnFor(yan,day);await earn.earnFor(zed,day);
assert.equal(rewards(),3,'one booking, one reward');assert.equal(await bal(yan)+await bal(zed),300+300+2000+200);
// Part refunds: points come back in proportion (refunded / paid x earned, rounded down), added up over every refund of the booking.
{const rae='google-sub-rae',A='LA-270103-PRT00001',B='LA-270104-PRT00002',C='LA-270105-PRT00003';acct(rae,'profile-rae','rae@example.test');
 const took=(id)=>sqlite.prepare("SELECT coalesce(-sum(points),0) n,count(*) c FROM promo_ledger WHERE sub=? AND reason='trip-refund' AND (ref=? OR ref LIKE ?)").get(rae,id,id+'@%');
 order(A,'paid','new','2027-01-03',100000,'profile-rae','rae@example.test');order(C,'paid','new','2027-01-05',30000,'profile-rae','rae@example.test');
 await earn.earnFor(rae,day);assert.equal(ledger('trip',A),1);assert.deepEqual({...took(A)},{n:0,c:0},'no refund, nothing taken (10,000 points earned)');
 refund('re_prt_a1',A,25000);refund('re_prt_a0',A,40000,'pending');refund('re_prt_c1',C,1);
 await Promise.all([earn.earnFor(rae,day),store.reclaimRefunded(rae),checkout.priceBooking(rae,line,{coupon:'',points:''},day)]);await earn.earnFor(rae,day);
 assert.deepEqual({...took(A)},{n:2500,c:1},'25,000 of 100,000 refunded takes 2,500 of 10,000, once however often it runs');
 assert.deepEqual({...took(C)},{n:0,c:0},'a share under one point rounds down to nothing');
 refund('re_prt_a2',A,33333);await earn.earnFor(rae,day);await earn.earnFor(rae,day);
 assert.deepEqual({...took(A)},{n:5833,c:2},'58,333 refunded in all: 5,833 points in all, so 3,333 more');
 refund('re_prt_a0',A,40000,'failed');await earn.earnFor(rae,day);assert.equal(took(A).n,5833,'a refund that did not succeed counts for nothing');
 refund('re_prt_a3',A,41667);await earn.earnFor(rae,day);assert.deepEqual({...took(A)},{n:10000,c:3},'the full refund takes what is left');
 refund('re_prt_a4',A,5000);await earn.earnFor(rae,day);assert.deepEqual({...took(A)},{n:10000,c:3},'never more than the booking earned');
 // A booking part refunded before its points were given: the share comes off in the same visit.
 order(B,'paid','new','2027-01-04',50000,'profile-rae','rae@example.test');refund('re_prt_b1',B,10000);const before=await bal(rae);
 await earn.earnFor(rae,day);assert.equal(ledger('trip',B),1);assert.deepEqual({...took(B)},{n:1000,c:1});assert.equal((await bal(rae))-before>=4000,true);
 // A row written before part refunds were followed (its reference is the booking alone) counts as already taken.
 const old='google-sub-old',D='LA-270103-PRT00004';acct(old,'profile-old','old@example.test');order(D,'paid','new','2027-01-03',40000,'profile-old','old@example.test');await earn.earnFor(old,day);
 sqlite.prepare("INSERT INTO promo_ledger(sub,points,reason,ref,note,created) VALUES(?,?,'trip-refund',?,'',0)").run(old,-4000,D);refund('re_prt_d1',D,40000);await earn.earnFor(old,day);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM promo_ledger WHERE sub=? AND reason='trip-refund'").get(old).n,1,'nothing is taken twice for a booking already taken back in full');}
// Affiliates: someone who can only view the page sees names and amounts, never email or phone, in the list and in the CSV.
{sqlite.prepare("UPDATE promo_affiliates SET data=json_set(data,'$.phone','0810000000') WHERE sub=?").run(fay);
 const list=async()=>(await affRoute.GET(new Request('https://x.test/api/promotions/affiliates'))).body,file=async()=>(await affRoute.GET(new Request('https://x.test/api/promotions/affiliates?payout='+po.id))).text();
 actor=staff;role='custom';view=true;edit=false;let seen=await list();
 assert.deepEqual([seen.affiliates[0].name,seen.affiliates[0].email,seen.affiliates[0].phone,seen.contacts,seen.canEdit],['Fay Travels','','',false,false]);assert.equal(seen.affiliates[0].totals.paid,12000,'amounts stay');
 assert.equal(/fay@example\.test|0810000000/.test(JSON.stringify(seen)),false);assert.match(await file(),/^Code,Name,Email,Phone,Bookings,Amount \(THB\)\n[A-Z2-9]{6},Fay Travels,,,1,120\.00\n$/);
 edit=true;seen=await list();assert.deepEqual([seen.affiliates[0].email,seen.affiliates[0].phone,seen.contacts],['fay@example.test','0810000000',true],'editors are unchanged');assert.match(await file(),/,Fay Travels,fay@example\.test,0810000000,1,120\.00\n$/);
 edit=false;role='admin';assert.equal((await list()).affiliates[0].email,'fay@example.test','an Admin is unchanged');role='custom';edit=true;}
// Coupons need approval: one that someone who is not an Admin creates or materially changes cannot be used until an Admin approves it.
{actor=staff;role='custom';view=true;edit=true;const send=b=>route.POST(req(b)),live=async c=>!!(await store.findCoupon(c,day)),state=async i=>(await store.getPromotion(i)).approval;
 const flash={...base,kind:'coupon',name:'Flash',code:'FLASH27',discount:{type:'percent',value:15}};
 let s=await send({action:'save',promotion:{...flash,approval:{state:'approved'}}});const fid=s.body.promotion.id;
 assert.equal(s.status,200);assert.deepEqual([s.body.promotion.status,s.body.promotion.approval.state,s.body.promotion.approval.by,s.body.promotion.approval.required],['active','requested',staff,true],'saved as active, it waits for approval');
 assert.equal(await live('FLASH27'),false);
 let c=await checkout.priceBooking('',line,{coupon:'FLASH27',points:''},day);assert.equal(c.couponProblem,"That coupon code isn't valid now.",'the checkout answers as for an unknown code');assert.equal(c.couponDiscount,0);assert.equal(c.total,300000);
 assert.equal((await send({action:'approve',id:fid})).status,403,'the author cannot approve it');
 assert.equal((await send({action:'withdraw',id:fid})).status,200);assert.deepEqual(await state(fid),{state:'none',required:true});assert.equal(await live('FLASH27'),false,'withdrawing the request does not make it usable');
 s=await send({action:'save',promotion:{...flash,name:'Flash again',code:'FLASH28'}});assert.equal(s.body.promotion.approval.state,'requested');assert.equal(await live('FLASH28'),false,'a second code is no way round');
 s=await send({action:'save',promotion:{...(await store.getPromotion(fid)),note:'ready'}});assert.equal(s.body.promotion.approval.state,'requested','saving it again while it is active sends it for approval');
 role='admin';actor='admin@example.test';assert.equal((await send({action:'approve',id:fid})).status,200);assert.equal(await live('FLASH27'),true,'approved: usable');
 c=await checkout.priceBooking('',line,{coupon:'FLASH27',points:''},day);assert.equal(c.couponProblem,'');assert.equal(c.couponDiscount,45000);
 role='custom';actor=staff;s=await send({action:'save',promotion:{...(await store.getPromotion(fid)),name:'Flash sale',note:'new wording',status:'paused'}});assert.equal(s.body.promotion.approval.state,'approved');
 s=await send({action:'save',promotion:{...s.body.promotion,status:'active'}});assert.equal(s.body.promotion.approval.state,'approved');assert.equal(await live('FLASH27'),true,'name, note and pausing keep the approval');
 for(const change of [{discount:{type:'percent',value:50}},{limits:{maxDiscount:99900}},{ends:'2027-03-31'},{code:'FLASH99'},{scope:{on:'trips'}},{showInRewards:true}]){
  sqlite.prepare("UPDATE promo_promotions SET data=json_set(data,'$.approval',json('{\"state\":\"approved\",\"required\":true}')) WHERE id=?").run(fid);const now=await store.getPromotion(fid);
  s=await send({action:'save',promotion:{...now,...change}});assert.equal(s.body.promotion.approval.state,'requested',Object.keys(change)[0]+' is a material change');assert.equal(await live(s.body.promotion.code),false);
  sqlite.prepare("UPDATE promo_promotions SET code=?,data=? WHERE id=?").run(now.code,JSON.stringify(now),fid);}
 // A draft does not ask anyone yet; making it active does.
 s=await send({action:'save',promotion:{...flash,name:'Later',code:'LATER27',status:'draft'}});assert.deepEqual(s.body.promotion.approval,{state:'none',required:true});
 s=await send({action:'save',promotion:{...s.body.promotion,status:'active'}});assert.equal(s.body.promotion.approval.state,'requested');assert.equal(await live('LATER27'),false);
 // An Admin's own coupon is usable at once.
 role='admin';actor='admin@example.test';s=await send({action:'save',promotion:{...flash,name:'From the Admin',code:'ADMIN27'}});assert.deepEqual([s.body.promotion.approval.state,s.body.promotion.approval.by],['approved','admin@example.test']);assert.equal(await live('ADMIN27'),true);
 // An Admin saving one that waits or was declined does not decide it by accident.
 s=await send({action:'save',promotion:{...(await store.getPromotion(s.body.promotion.id)),name:'From the Admin 2'}});assert.equal(s.body.promotion.approval.state,'approved');
 const later=(await store.listPromotions()).find(x=>x.code==='LATER27');s=await send({action:'save',promotion:{...later,name:'Later, seen'}});assert.equal(s.body.promotion.approval.state,'requested');
 // Coupons stored before the rule carry no mark and keep working, until their terms change.
 role='custom';actor=staff;await store.savePromotion(model.cleanPromotion({...base,id:'legacy-live',kind:'coupon',name:'Old code',code:'OLDCODE',discount:{type:'amount',value:5000}},staff),staff);
 await store.savePromotion(model.cleanPromotion({...base,id:'legacy-draft',kind:'coupon',name:'Old draft',code:'OLDDRAFT',status:'draft',discount:{type:'amount',value:5000}},staff),staff);
 assert.equal(await live('OLDCODE'),true,'no retroactive shutdown');
 s=await send({action:'save',promotion:{...(await store.getPromotion('legacy-live')),name:'Old code, renamed',status:'paused'}});assert.deepEqual(s.body.promotion.approval,{state:'none'});
 s=await send({action:'save',promotion:{...s.body.promotion,status:'active'}});assert.equal(await live('OLDCODE'),true,'renaming or pausing an old coupon keeps it usable');
 s=await send({action:'request',id:'legacy-live'});s=await send({action:'withdraw',id:'legacy-live'});assert.equal(await live('OLDCODE'),true,'as before, asking and withdrawing leaves it as it was');
 s=await send({action:'save',promotion:{...(await store.getPromotion('legacy-live')),discount:{type:'amount',value:500000}}});assert.equal(s.body.promotion.approval.state,'requested');assert.equal(await live('OLDCODE'),false,'changing its discount needs approval');
 s=await send({action:'save',promotion:{...(await store.getPromotion('legacy-draft')),status:'active'}});assert.equal(s.body.promotion.approval.state,'requested');assert.equal(await live('OLDDRAFT'),false,'an old draft was never live, so going live needs approval');
 // The other kinds keep optional approval.
 s=await send({action:'save',promotion:{...base,kind:'mission',name:'Sign up',mission:{trigger:'signup',points:50,times:1,description:'Join'}}});assert.deepEqual(s.body.promotion.approval,{state:'none'});
 assert.equal((await store.livePromotions('mission',day)).some(m=>m.id===s.body.promotion.id),true);
 assert.equal(model.needsApproval({kind:'coupon',approval:{state:'none',required:true}}),true);assert.equal(model.needsApproval({kind:'coupon',approval:{state:'none'}}),false);assert.equal(model.needsApproval({kind:'coupon',approval:{state:'approved',required:true}}),false);}
console.log('promotions: ok');
})().catch(e=>{console.error(e);process.exit(1);});
