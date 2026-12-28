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
assert.equal(await store.rewardInviter(bo,'LA-270120-EEEEEEEE',day),true);assert.equal(await store.rewardInviter(bo,'LA-270121-FFFFFFFF',day),false);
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
role='custom';r=await route.POST(req({action:'save',promotion:{...r.body.promotion,name:'Songkran 2027'}}));
assert.equal(r.body.promotion.approval.state,'none','an approved promotion changed by Marketing needs approval again');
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
sqlite.exec("CREATE TABLE IF NOT EXISTS website_orders(id TEXT PRIMARY KEY,payment TEXT,handling TEXT,travel_date TEXT)");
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
sqlite.prepare("INSERT INTO website_orders VALUES(?,?,?,?)").run('LA-270105-GGGGGGGG','expired','new','2027-01-12');
assert.equal(await store.pointsBalance(ann),600);
assert.equal(await store.releaseStale(ann,day),0,'still payable before its travel date');
assert.equal(await store.releaseStale(ann,'2027-01-13'),1);assert.equal(await store.pointsBalance(ann),1000);
// Earning: after the trip, 100 points per ฿10 paid; trips before earning started pay out once reviewed; missions; inviters.
sqlite.exec("ALTER TABLE website_orders ADD COLUMN amount INTEGER NOT NULL DEFAULT 0;ALTER TABLE website_orders ADD COLUMN trip_title TEXT NOT NULL DEFAULT '';CREATE TABLE website_order_profiles(order_id TEXT,profile TEXT,claimed INTEGER,created INTEGER);CREATE TABLE website_requests(id TEXT,profile TEXT,order_id TEXT);CREATE TABLE website_accounts(sub TEXT PRIMARY KEY,profile TEXT,email TEXT,name TEXT,updated INTEGER);CREATE TABLE website_profiles(profile TEXT PRIMARY KEY);CREATE TABLE survey_responses(participant TEXT,completed INTEGER)");
assert.equal(await store.earnFrom(),'2027-01-01','earning starts with the first live points program');
const earn=load('lib/promotions/earn.ts'),dee='google-sub-dee';
const order=(id,payment,handling,dayOf,amount,profile)=>{sqlite.prepare("INSERT INTO website_orders(id,payment,handling,travel_date,amount,trip_title) VALUES(?,?,?,?,?,?)").run(id,payment,handling,dayOf,amount,'Trip '+id);sqlite.prepare("INSERT INTO website_order_profiles VALUES(?,?,0,0)").run(id,profile);};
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
console.log('promotions: ok');
})().catch(e=>{console.error(e);process.exit(1);});
