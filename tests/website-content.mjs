import assert from 'node:assert/strict';
import {ContentError,DEFAULT_SETTINGS,assembleSite,optionDate,safeUrl,seedDocs,upcomingDepartures,validateDoc,validateTrip} from '../lib/website/model.ts';
import {renderSite} from '../lib/website/render.ts';

// The imported seed must pass the same validation as a save from the editor.
const docs=seedDocs(),site=assembleSite(docs);
assert.equal(docs.filter(doc=>doc.kind==='settings').length,1);
assert.ok(site.trips.length>=10&&site.pages.length>=8&&site.posts.length>=1);
assert.equal(new Set(docs.map(doc=>doc.id)).size,docs.length,'document ids are unique');
for(const doc of docs)assert.deepEqual(validateDoc(doc.kind,doc.data),doc.data,`${doc.id} is stable under validation`);

// Links and images: only https, mailto, tel or a path on this site.
for(const bad of ['javascript:alert(1)','http://example.com','//evil.example','data:text/html,x','https://a.b/"><script>'])assert.throws(()=>safeUrl(bad,'Link','link'),ContentError,bad);
assert.throws(()=>safeUrl('/trips','Photo','image'),ContentError);
assert.equal(safeUrl('/trips?region=Bangkok','Link','link'),'/trips?region=Bangkok');
assert.equal(safeUrl('mailto:booking@localalike.com','Link','link'),'mailto:booking@localalike.com');
assert.throws(()=>validateTrip({slug:'Bad Slug',title:'x'}),ContentError);
assert.throws(()=>validateTrip({slug:'ok',title:''}),ContentError);
assert.equal(validateTrip({slug:'ok',title:'T',options:[{label:'A',price:900},{label:'B',price:500}]}).priceFrom,500);

// Departures come from option labels that carry a date.
assert.equal(optionDate('25 December 2026'),'2026-12-25');assert.equal(optionDate('5-7 January 2027'),'2027-01-05');assert.equal(optionDate('Group of 4'),'');
const trip=validateTrip({slug:'a',title:'A',options:[{label:'1 January 2027',price:1},{label:'3 March 2027',price:1},{label:'Group of 2',price:1}]});
assert.deepEqual(upcomingDepartures([trip],'2027-01-02').map(entry=>entry.date),['2027-03-03']);

// Rendering escapes content and keeps drafts and unknown paths off the site.
const hostile=validateTrip({slug:'x',title:'<img src=x onerror=alert(1)>',description:'**bold** <script>alert(1)</script> [go](https://example.com/a?b=1&c=2)',images:[],options:[]});
const hidden=validateTrip({slug:'hidden',title:'Hidden trip',published:false});
const test=assembleSite([{kind:'settings',data:DEFAULT_SETTINGS},{kind:'trip',data:hostile},{kind:'trip',data:hidden}]);
const ctx=(base,indexable=false)=>({site:test,base,today:'2026-12-17',indexable,origin:'https://www.localalike.com'}),none=new URLSearchParams();
const detail=renderSite(ctx('/site'),['trips','p','x'],none);
assert.equal(detail.status,200);assert.ok(!detail.html.includes('<img src=x'));assert.ok(!detail.html.includes('<script>alert(1)'));
assert.ok(detail.html.includes('<strong>bold</strong>'));assert.ok(detail.html.includes('href="https://example.com/a?b=1&amp;c=2"'));
assert.ok(detail.html.includes('href="/site/trips"'),'links carry the preview base');
assert.equal(renderSite(ctx('/site'),['trips','p','hidden'],none).status,404);
assert.equal(renderSite(ctx(''),['no-such-page'],none).status,404);
const home=renderSite(ctx('',true),[],none);
assert.equal(home.status,200);assert.ok(home.html.includes('href="/trips"'));assert.ok(home.html.includes('rel="canonical" href="https://www.localalike.com/"'));assert.ok(!home.html.includes('Hidden trip'));
assert.ok(renderSite(ctx('/site'),[],none).html.includes('noindex'));

// Every seeded page, trip and article renders.
const full=(segments)=>renderSite({site,base:'',today:'2026-12-17',indexable:true,origin:'https://www.localalike.com'},segments,none);
for(const page of site.pages)assert.equal(full([page.slug]).status,200,page.slug);
for(const item of site.trips)assert.equal(full(['trips','p',item.slug]).status,200,item.slug);
for(const post of site.posts)assert.equal(full(['update',post.slug]).status,200,post.slug);
assert.equal(full(['trips']).status,200);assert.equal(full(['update']).status,200);
// Links back to the old site's own pages stay inside the new site.
assert.ok(!full(['contact']).html.includes('href="https://www.localalike.com/service"'));
// ---------- long lists: twenty at a time ----------
const many=Array.from({length:45},(_,i)=>validateTrip({slug:`many-${i}`,title:`Many ${i}`,kind:i%2?'Odd':'Even',region:'North',optionName:'Dates',options:[],description:'x',images:[],published:true}));
const longSite={...site,trips:many,posts:Array.from({length:21},(_,i)=>({slug:`p-${i}`,title:`Post ${i}`,date:'2026-01-01',excerpt:'',image:'',sections:[],published:true,order:0}))};
const listPage=(path,query)=>renderSite({site:longSite,base:'/site',today:'2026-12-17',indexable:true,origin:'https://www.localalike.com'},path,new URLSearchParams(query)).html;
const cards=html=>[...html.matchAll(/class="panel trip-card" href="([^"]+)"/g)].map(m=>m[1]);
const savedTrips=listPage(['trips'],'saved=1');
assert.ok(savedTrips.includes('class="saved-trips"') && savedTrips.includes('noindex'));
assert.equal(cards(savedTrips).length,45,'saved trips can include experiences beyond page one');
assert.equal((savedTrips.match(/data-save="/g)||[]).length,45);
assert.deepEqual([...savedTrips.matchAll(/data-tab-icon="([^"]+)"/g)].map(m=>m[1]),['home','compass','bag','heart','user']);
assert.ok(savedTrips.includes('/site/my-trips?view=details') && savedTrips.includes('/site/my-trips?view=upcoming'));
const explore=listPage(['trips'],'region=North');
assert.ok(explore.includes('aria-controls="trip-finder"') && explore.includes('id="trip-finder"'));
assert.ok(explore.includes('enterkeyhint="search"') && explore.includes('name="budget"'));
const shownTrips=[1,2,3].map(n=>cards(listPage(['trips'],`page=${n}`)));
assert.deepEqual(shownTrips.map(list=>list.length),[20,20,5]);assert.equal(new Set(shownTrips.flat()).size,45,'every trip appears once');
for(const odd of ['','page=0','page=-3','page=x'])assert.deepEqual(cards(listPage(['trips'],odd)),shownTrips[0],odd);
assert.deepEqual(cards(listPage(['trips'],'page=99')),shownTrips[2],'past the end shows the last page');
const filtered=listPage(['trips'],'kind=Odd&lang=th&page=2');
assert.equal(cards(filtered).length,2);assert.ok(filtered.includes('href="/site/trips?kind=Odd&amp;lang=th#list"')&&!filtered.includes('rel="next"'),'filters and language stay in page links');
assert.ok(listPage(['trips'],'page=2').includes('<link rel="canonical" href="https://www.localalike.com/site/trips?page=2">')&&listPage(['trips'],'').includes('<link rel="canonical" href="https://www.localalike.com/site/trips">'));
assert.ok(!listPage(['trips'],'q="><script>x').includes('<script>x'));
assert.deepEqual([1,2].map(n=>cards(listPage(['update'],`page=${n}`)).length),[20,1]);
// ---------- bookings and Stripe ----------
const {MAX_GUESTS,bookableOptions,quoteBooking}=await import('../lib/website/model.ts');
const {checkoutParams,enabledMethods,signPayload,verifyWebhook,paymentSetup}=await import('../lib/website/stripe.ts');
assert.deepEqual(paymentSetup({}),{secretKey:'missing',webhookSecret:'missing',ready:false});
assert.deepEqual(paymentSetup({STRIPE_SECRET_KEY:'sk_test_x',STRIPE_WEBHOOK_SECRET:'whsec_x'}),{secretKey:'test',webhookSecret:'set',ready:true});
assert.deepEqual(paymentSetup({STRIPE_SECRET_KEY:'rk_live_x'}),{secretKey:'live',webhookSecret:'missing',ready:false});
assert.deepEqual(paymentSetup({STRIPE_SECRET_KEY:'pk_live_x',STRIPE_WEBHOOK_SECRET:'x'}),{secretKey:'invalid',webhookSecret:'invalid',ready:false},'a publishable key is not accepted');
const bookTrip=validateTrip({slug:'pay-trip',title:'Pay <Trip>',kind:'Join Tour',optionName:'Dates',options:[{label:'5 January 2026',price:900},{label:'20 March 2027',price:1500.5},{label:'Private group',price:0}],description:'x',images:[],bookingUrl:'https://example.com/old',published:true});
assert.equal(bookTrip.booking,'online');assert.equal(bookTrip.perPerson,true,'dated options default to per-person pricing');
assert.equal(validateTrip({...bookTrip,booking:'nonsense'}).booking,'online');assert.equal(validateTrip({...bookTrip,booking:'enquiry'}).booking,'enquiry');
// Past departures and unpriced options cannot be paid for.
assert.deepEqual(bookableOptions(bookTrip,'2026-12-17').map(o=>o.index),[1]);
const quote=quoteBooking(bookTrip,1,3,'','2026-12-17');
assert.deepEqual(quote,{optionLabel:'20 March 2027',quantity:3,unitAmount:150050,amount:450150,currency:'thb',travelDate:'2027-03-20'});
for(const [option,guests] of [[0,1],[2,1],[9,1],[1,0],[1,MAX_GUESTS+1],[1,1.5],[1,NaN]])assert.throws(()=>quoteBooking(bookTrip,option,guests,'','2026-12-17'),ContentError,`option ${option} guests ${guests}`);
assert.throws(()=>quoteBooking({...bookTrip,booking:'link'},1,1,'','2026-12-17'),ContentError);
assert.throws(()=>quoteBooking({...bookTrip,published:false},1,1,'','2026-12-17'),ContentError);
// Undated options need a future travel date; a flat price ignores the guest count.
const flat=validateTrip({...bookTrip,slug:'flat',optionName:'Package',perPerson:false,options:[{label:'Half day',price:2000}]});
assert.equal(flat.perPerson,false);
assert.equal(quoteBooking(flat,0,7,'2027-01-10','2026-12-17').amount,200000);
for(const date of ['','2026-12-17','2020-01-01','10/01/2027','2027-13-45'])assert.throws(()=>quoteBooking(flat,0,1,date,'2026-12-17'),ContentError,date);
{const {tooFarAhead}=await import('../lib/website/model.ts');assert.equal(tooFarAhead(flat,0,'2099-01-01','2026-12-17'),true,'the website does not sell an open-date option for a day years away');assert.equal(tooFarAhead(flat,0,'2028-06-18','2026-12-17'),false);assert.equal(tooFarAhead(bookTrip,1,'2027-03-20','2026-12-17'),false,'a departure the team listed is never refused for its date');}
assert.equal(quoteBooking(flat,0,1,'2028-06-18','2026-12-17').travelDate,'2028-06-18');
// Prices by traveller type: adults are needed, children give a date of birth and an age, and each trip can set both rules.
{
  const {childDetails,isChildRate,NeedsAdult,NeedsChildDetails}=await import('../lib/website/model.ts');
  const family=validateTrip({...flat,slug:'family',perPerson:true,rates:[{label:'Adult',price:1000},{label:'Child',price:500},{label:'Student',price:700,child:true},{label:'Kids club leader',price:900,child:false}]});
  assert.deepEqual(family.rates.map(isChildRate),[false,true,true,false],'the back office mark wins over the name');
  assert.equal(family.childUnder,undefined);assert.equal(family.minAdults,undefined);
  const day='2027-03-20',book=(counts,trip=family)=>quoteBooking(trip,0,counts.reduce((a,b)=>a+b,0),day,'2026-12-17',counts);
  assert.throws(()=>book([0,2,0,0]),NeedsAdult,'children cannot be booked alone');
  assert.throws(()=>book([0,0,1,0]),NeedsAdult);
  assert.equal(book([1,2,0,0]).amount,200000);assert.equal(book([0,1,0,1]).amount,140000,'any adult type counts');
  const strict=validateTrip({...family,minAdults:2,childUnder:12}),free=validateTrip({...family,minAdults:0});
  assert.equal(strict.minAdults,2);assert.equal(strict.childUnder,12);
  assert.throws(()=>book([1,1,0,0],strict),/At least 2 adults/);assert.equal(book([2,1,0,0],strict).amount,250000);
  assert.equal(book([0,2,0,0],free).amount,100000,'a trip may allow children without an adult');
  for(const bad of [{minAdults:-1},{minAdults:1.5},{minAdults:21},{childUnder:0},{childUnder:26},{childUnder:'x'}])assert.throws(()=>validateTrip({...family,...bad}),ContentError,JSON.stringify(bad));
  assert.deepEqual(childDetails(family,[1,2,1,0],['2018-03-21','2018-03-20','2009-03-21'],['8','9','17'],day),[{type:'Child',born:'2018-03-21',age:8},{type:'Child',born:'2018-03-20',age:9},{type:'Student',born:'2009-03-21',age:17}]);
  assert.deepEqual(childDetails(family,[2,0,0,1],[],[],day),[],'no children, nothing asked');
  for(const [born,ages,why] of [[[],[],'missing'],[['2018-03-21'],['8'],'one short'],[['2018-03-21','20/03/2018'],['8','9'],'not a date'],[['2018-03-21','2027-03-21'],['8','0'],'born after the trip'],[['2018-03-21','2018-03-20'],['8','8'],'age does not match'],[['2018-03-21','2018-03-20'],['8',''],'age missing'],[['2018-03-21','2009-03-20'],['8','18'],'18 on the travel date is an adult']])
    assert.throws(()=>childDetails(family,[1,2,0,0],born,ages,day),NeedsChildDetails,why);
  assert.throws(()=>childDetails(strict,[2,1,0,0],['2015-03-20'],['12'],day),/under 12/);
  assert.deepEqual(childDetails(strict,[2,1,0,0],['2015-03-21'],['11'],day).map(c=>c.age),[11]);
  // The booking form: rows for the children already chosen, the trip's own limits, and nothing in the web address.
  const famPage=(extra,q)=>renderSite({site:{...site,trips:[strict]},base:'',today:'2026-12-17',indexable:true,origin:'https://www.localalike.com',payments:true,...extra},['trips','p','family'],new URLSearchParams(q)).html;
  const page=famPage({},'count=2&count=1&count=1&count=0&booking=children');
  assert.equal(page.split('name="child_year"').length-1,2,'one row for each child chosen');
  assert.match(page,/data-under="12"/);assert.match(page,/data-adults="2"/);assert.match(page,/name="child_age" required min="0" max="11"/);
  assert.match(page,/A child is under 12 on the travel date/);assert.match(page,/data-child="Student"/);assert.match(page,/data-adult/);
  assert.match(famPage({},'booking=adult'),/At least 2 adults must travel on this booking/);
  assert.ok(!famPage({signIn:true},'count=2&count=1&count=1&count=0').includes('data-children'),'asked only once the visitor is signed in');
}
// Checkout request: amount and reference come from the quote, never from the visitor.
const params=checkoutParams({orderId:'LA-261217-0A1B2C3D',name:bookTrip.title,description:'20 March 2027',unitAmount:quote.unitAmount,quantity:quote.quantity,currency:'thb',email:'a@example.com',successUrl:'https://x.test/ok',cancelUrl:'https://x.test/no'});
assert.equal(params.get('customer_email'),'a@example.com');assert.equal(checkoutParams({orderId:'LA-261217-0A1B2C3D',name:'x',description:'',unitAmount:1,quantity:1,currency:'thb',successUrl:'https://x.test/ok',cancelUrl:'https://x.test/no',askPhone:true}).get('phone_number_collection[enabled]'),'true');
assert.equal(params.get('mode'),'payment');assert.equal(params.get('line_items[0][price_data][unit_amount]'),'150050');assert.equal(params.get('line_items[0][quantity]'),'3');
assert.equal(params.get('client_reference_id'),'LA-261217-0A1B2C3D');assert.equal(params.get('metadata[order_id]'),'LA-261217-0A1B2C3D');assert.equal(params.get('line_items[0][price_data][currency]'),'thb');
// Stripe picks the methods (cards, PromptPay, wallets); these settings would hide PromptPay.
assert.ok(![...params.keys()].some(key=>/^payment_method_types|setup_future_usage|capture_method/.test(key)));
const on={available:true,display_preference:{value:'on'}},off={available:true,display_preference:{value:'off'}};
assert.deepEqual(enabledMethods({data:[{id:'a',active:true,is_default:false,alipay:on},{id:'b',name:'Default',active:true,is_default:true,application:null,card:on,promptpay:on,link:off,grabpay:{available:false,display_preference:{value:'on'}}}]}),['card','promptpay']);
for(const bad of [null,{},{data:[]},{data:[null]},{data:[{is_default:true,active:false,card:on}]},{error:{message:'no'}}])assert.equal(enabledMethods(bad),null);
// Webhook signatures: exact body, right secret, recent timestamp.
const payload='{"type":"checkout.session.completed"}',secret='whsec_test_only',at=1800000000,sig=await signPayload(secret,at,payload);
assert.equal(await verifyWebhook(payload,`t=${at},v1=${sig}`,secret,at+10),true);
assert.equal(await verifyWebhook(payload,`t=${at},v1=${'0'.repeat(64)},v1=${sig}`,secret,at),true,'any listed signature may match');
assert.equal(await verifyWebhook(payload+' ',`t=${at},v1=${sig}`,secret,at),false,'changed body');
assert.equal(await verifyWebhook(payload,`t=${at},v1=${sig}`,'whsec_other',at),false,'wrong secret');
assert.equal(await verifyWebhook(payload,`t=${at},v1=${sig}`,secret,at+301),false,'too old');
assert.equal(await verifyWebhook(payload,`t=${at+1},v1=${sig}`,secret,at),false,'timestamp is signed');
for(const header of [null,'','v1='+sig,`t=${at}`,`t=abc,v1=${sig}`])assert.equal(await verifyWebhook(payload,header,secret,at),false);
assert.equal(await verifyWebhook(payload,`t=${at},v1=${sig}`,'',at),false);
// The payment form appears only when payments are ready; otherwise the stored booking link is used.
const paySite={...site,trips:[bookTrip,validateTrip({...bookTrip,slug:'enquiry-trip',booking:'enquiry'})]},payCtx={site:paySite,base:'',today:'2026-12-17',indexable:true,origin:'https://www.localalike.com'};
const withPay=renderSite({...payCtx,payments:true},['trips','p','pay-trip'],new URLSearchParams()).html,withoutPay=renderSite(payCtx,['trips','p','pay-trip'],new URLSearchParams()).html;
const payForm=withPay.split('id="book"')[1].split('</form>')[0];assert.ok(!/name="(name|email|phone|note|extra)"/.test(payForm),'contact details are asked after payment');
assert.ok(!payForm.includes('Sign in with Google')&&renderSite({...payCtx,payments:true,signIn:true},['trips','p','pay-trip'],new URLSearchParams()).html.includes('Sign in with Google'));
const buyPage=(extra,q='')=>renderSite({...payCtx,payments:true,signIn:true,...extra},['trips','p','pay-trip'],new URLSearchParams(q)).html.split('id="book"')[1].split('</form>')[0];
assert.ok(!buyPage({}).includes('btn btn-brand')&&buyPage({}).includes('google-button'),'no buy button before signing in');
assert.ok(buyPage({signedIn:true}).includes('btn btn-brand')&&!buyPage({signedIn:true}).includes('google-button'));
assert.ok(withPay.includes('action="/api/site/checkout"')&&withPay.includes('name="guests"')&&withPay.includes('value="1" data-price="1500.5"'));
assert.ok(!withPay.includes('5 January 2026 ·'),'past departure is not offered');assert.ok(!withPay.includes('https://example.com/old'));
assert.ok(!withoutPay.includes('/api/site/checkout')&&withoutPay.includes('href="https://example.com/old"'));
const enquiry=renderSite({...payCtx,payments:true},['trips','p','enquiry-trip'],new URLSearchParams()).html;
assert.ok(!enquiry.includes('/api/site/checkout')&&!enquiry.includes('https://example.com/old'));
// Booking messages come from a fixed list; the success page shows only a well-formed order number.
assert.ok(!renderSite(payCtx,['trips','p','pay-trip'],new URLSearchParams('booking=<script>x')).html.includes('<script>x'));
assert.ok(renderSite(payCtx,['trips','p','pay-trip'],new URLSearchParams('booking=cancelled')).html.includes('class="book-note"'));
const thanks=renderSite(payCtx,['booking','success'],new URLSearchParams('order=LA-261217-0A1B2C3D'));
assert.equal(thanks.status,200);assert.ok(thanks.html.includes('LA-261217-0A1B2C3D')&&thanks.html.includes('noindex'));
assert.ok(!renderSite(payCtx,['booking','success'],new URLSearchParams('order="><img src=x>')).html.includes('<img src=x>'));
console.log('website content checks passed');

// The home page, and the address it had as a preview, which search engines skip.
{
  const live={site,base:'',today:'2026-12-20',indexable:true,origin:'https://www.localalike.com'},home=renderSite(live,[],none),old=renderSite(live,['home-preview'],none);
  assert.equal(home.status,200);assert.ok(!home.html.includes('noindex'));assert.equal(old.status,200);assert.match(old.html,/noindex/);
  assert.ok(!home.html.includes('home-preview'),'the preview is not linked');
  for(const part of ['data-stage="hero"','id="experiences"','id="places"','id="services"','hp-feel','hp-imp-row','hp-strips','hp-reads','id="contact"','id="hp-search"'])assert.ok(home.html.includes(part),part);
  // Every province that can be pressed on the map can also be picked by name.
  {const ids=re=>[...new Set([...home.html.matchAll(re)].map(m=>m[1]))].sort();assert.deepEqual(ids(/data-pick="(\w+)"/g),ids(/data-list="(\w+)"/g));assert.ok(ids(/data-pick="(\w+)"/g).length>1);}
  const [featured,...regions]=home.html.split('class="hp-rail hp-destination-cards"');
  assert.ok(regions.length>1);
  const catalog=new Set(cards(featured));
  const provinceCards=regions.flatMap(region=>cards(region.split('</ul>')[0]));
  assert.ok(provinceCards.length && provinceCards.every(url=>catalog.has(url)), 'destination cards use the experience catalog');
  // No review is invented: without real ones the page does not say it shows any.
  for(const html of [home.html,old.html])assert.ok(!/hp-says|hp-sample|Emma L\.|Traveller reviews/.test(html));
  for(const id of ['places','plan'])assert.ok(home.html.includes('id="'+id+'"'),'the menu link to '+id);
  assert.match(home.html,/class="mine" href="\/my-trips"/);
  // Awards, partners and reviews are articles with their own list, and stay out of the journal.
  const made=['award','partner','review'].map((topic,i)=>validateDoc('post',{slug:'sample-'+topic,title:'Sample '+topic,topic,date:'2026-01-0'+(i+1),excerpt:'Short text',image:'https://a.example/photo.webp',sections:[]}));
  const more={...live,site:assembleSite([...docs,...made.map(data=>({kind:'post',data}))])},page=path=>renderSite(more,path,none).html;
  const support = page(["community-support"]);
  assert.ok(support.includes('class="community-support"'));
  for(const path of ["/trips","/shop","/trips/plan/csr","/impacts"]) assert.ok(support.split("<main")[1].split("</main>")[0].includes(path));
  assert.ok(page([]).includes('/community-support"') && page([]).includes('/service"'));
  assert.ok(!page(["service"]).includes('class="community-support"'));
  // Developers start from the footer; the guide and tokens are on the partner site. The page is written in English and Thai only.
  const dev = page(["developers"]);
  for (const path of ["/account", "/docs", "/api/v1/openapi.json"]) assert.ok(dev.includes(`href="https://partners.localalike.com${path}"`), path);
  assert.ok(page([]).includes('/developers"') && dev.includes('class="developers"'));
  assert.equal(renderSite(more, ["developers", "x"], none).status, 404);
  // Partners, awards and reviews move by themselves; they are not a scroller to take hold of or tab to.
  assert.ok(!/<ul[^>]*data-way[^>]*tabindex/.test(page([])));
  const tagged=validateDoc('post',{...made[0],topic:'story',slug:'woven',title:'A woven basket',published:true,journalCategories:['crafts','crafts','people','invalid']});
  assert.deepEqual(tagged.journalCategories,['crafts','people']);
  const journal={...live,site:{...live.site,posts:[tagged,{...tagged,slug:'draft',published:false,journalCategories:['tips']},{...tagged,slug:'logo',topic:'partner'}]}};
  for(const id of ['crafts','people']){
    const result=renderSite(journal,['journal',id],none);
    assert.equal(result.status,200);
    assert.ok(result.html.includes('/update/woven')&&!result.html.includes('/update/logo'));
    assert.ok(result.html.includes('/journal/'+id+'" aria-current="page"'));
  }
  assert.equal(renderSite(journal,['journal','tips'],none).status,404);
  assert.ok(!renderSite(journal,['stories'],none).html.includes('/journal/tips'));
  assert.ok(page([]).includes('hp-says'),'a real review is shown');
  assert.equal(validateDoc('post',{...made[2],role:'Family trip',rating:5}).rating,5);assert.equal(validateDoc('post',{...made[2],rating:9}).rating,undefined);
  for(const post of made){
    assert.equal(post.topic,post.slug.slice(7));
    assert.ok(page([]).includes('/update/'+post.slug),post.slug+' on the home page');
    assert.ok(page([post.topic+'s']).includes('/update/'+post.slug),post.slug+' in its list');
    assert.ok(!page(['update']).includes('/update/'+post.slug),post.slug+' not in the journal');
    assert.equal(renderSite(more,['update',post.slug],none).status,200);
  }
  const bad=extra=>()=>validateDoc('settings',{...site.settings,...extra});
  assert.throws(bad({heroPhotos:['javascript:alert(1)']}),ContentError);
  assert.throws(bad({impacts:[{value:'',label:'x',image:'https://a.example/x.jpg'}]}),ContentError);
  assert.throws(bad({services:[{name:'A',image:'https://a.example/x.jpg',options:[{title:'T',text:'',href:'http://a.example'}]}]}),ContentError);
  console.log('home page checks passed');
}

// Attractions: places without a programme of their own, taken as a custom tour.
{
  const {sitemap}=await import('../lib/website/seo.ts'),{searchAttractions}=await import('../lib/website/search.ts');
  const post=site.posts[0],lotus=site.attractions.find(a=>a.province==='udn');
  assert.ok(lotus.categories.length>1,'one place, several categories');
  assert.throws(()=>validateDoc('attraction',{...lotus,province:'zzz'}),ContentError);
  assert.throws(()=>validateDoc('attraction',{...lotus,categories:[]}),ContentError);
  for(const q of ['red lotus','ทะเลบัวแดง','Udon Thani','อุดรธานี'])assert.equal(searchAttractions(site.attractions,q).attractions[0]?.slug,lotus.slug,q);
  const linked=validateDoc('attraction',{...lotus,title:'Lake </script><b>',posts:[post.slug,post.slug,'gone-article']});
  assert.deepEqual(linked.posts,[post.slug,'gone-article']);
  const at=attractions=>({site:{...site,attractions},base:'',today:'2026-12-17',indexable:true,lang:'en',origin:'https://www.localalike.com'});
  const page=(path,query='',list=site.attractions)=>renderSite(at(list),path,new URLSearchParams(query)),own=['attractions',lotus.slug];
  // Featured articles show only when they are linked, on both pages.
  assert.ok(!page(own).html.includes('Featured stories'));
  const read=page(own,'',[linked]).html;
  assert.ok(read.includes('Featured stories')&&read.includes('/update/'+post.slug)&&!read.includes('gone-article'));
  assert.ok(page(['update',post.slug],'',[linked]).html.includes('/attractions/'+lotus.slug));
  assert.ok(!page(['update',post.slug]).html.includes('Places in this story'));
  // Structured data stays valid and cannot close its script.
  const data=[...read.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(m=>JSON.parse(m[1]));
  assert.deepEqual(data.map(d=>d['@type']).sort(),['BreadcrumbList','TouristAttraction']);
  const address='https://www.localalike.com/attractions/'+lotus.slug;
  assert.ok(page(own,'lang=th').html.includes('rel="canonical" href="'+address+'?lang=th"'));
  assert.ok(page(own).html.includes('hreflang="x-default"'));
  // A province with only an attraction is open on the map, by shape and by name.
  const map=page(['map'],'province=udn').html;
  assert.ok(/class="prov is-on"[^>]*province=udn/.test(map)&&map.includes('data-pick="udn"')&&map.includes('/attractions/'+lotus.slug));
  assert.ok(!map.includes('map-names'),'no names printed on the land');
  assert.equal(page(['attractions','none']).status,404);
  assert.ok(sitemap(site,'https://www.localalike.com').includes('<loc>'+address+'</loc>'));
  // Search engines and AI assistants are told they may read, where the sitemap is, and what stays private.
  const {robots,llms,AI_AGENTS}=await import('../lib/website/crawlers.ts'),{isIndexedHost}=await import('../lib/website/hosts.ts');
  const rules=robots('https://www.localalike.com'),groups=rules.trim().split('\n\n');
  assert.ok(isIndexedHost('www.localalike.com')&&!isIndexedHost('www2.localalike.com')&&!isIndexedHost('office.localalike.com')&&!isIndexedHost('planner.localalike.com'));
  assert.equal(groups.length,3); assert.equal(groups[2],'Sitemap: https://www.localalike.com/sitemap.xml');
  for(const name of ['*','GPTBot','ClaudeBot','PerplexityBot','Google-Extended'])assert.ok(rules.includes('User-agent: '+name+'\n'),name);
  for(const group of groups.slice(0,2)){assert.ok(/\nAllow: \/\n/.test(group)&&group.includes('ai-input=yes')&&!/Disallow: \/\s*$/m.test(group));for(const closed of ['/api/','/booking/','/my-trips'])assert.ok(group.includes('Disallow: '+closed));}
  assert.equal(groups[1].split('\n').filter(l=>l.startsWith('User-agent:')).length,AI_AGENTS.length);
  // Addresses of the old website: the closest page here, whatever the letter case, encoding or trailing slash.
  {const {oldAddress}=await import('../lib/website/old-addresses.ts'),at=(path,q='')=>oldAddress(path,new URLSearchParams(q)),{readFileSync}=await import('node:fs');
   const rows=readFileSync('docs/migration/redirects-301.csv','utf8').trim().split(/\r?\n/).slice(1).map(l=>l.split(','));let checked=0;
   for(const [from,to,kind] of rows){if(kind!=='301'&&kind!=='same')continue;const u=new URL(from),found=at(u.pathname.split('/').slice(1),u.search);
    if(kind==='same'){assert.equal(found,null,from);continue}
    checked++;const want=new URL(to,'https://x'),got=new URL(found?.to||'/missing','https://x');assert.equal(got.pathname,want.pathname,from);assert.equal(got.searchParams.get('region'),want.searchParams.get('region'),from)}
   assert.equal(checked,31);
   assert.equal(at(['Update','Category','LOCAL%20story','']).to,'/stories');assert.equal(at(['update'],'category=Local+PR').to,'/news');assert.ok(at(['update'],'category=Local+PR').always);
   for(const none of [['nothing'],['constructor'],['__proto__'],['update','category','toString'],['%E0%A4%A'],[]])assert.equal(at(none),null);assert.equal(at(['update'],'category=other'),null);}
  // Searches and filters are not followed into every language; the menu asks for an activity by its name in that language.
  {const live={site,base:'',today:'2026-12-20',indexable:true,origin:'https://www.localalike.com'},html=(path,query='')=>renderSite(live,path,new URLSearchParams(query)).html,
    spanish=html(['trips'],'q=Culture&lang=en').match(/<a href="([^"]*)"([^>]*)data-lang-choice="es"/);
   assert.equal(new URLSearchParams(spanish[1].slice(1).replaceAll('&amp;','&')).get('q'),'Cultura');assert.ok(spanish[2].includes('rel="nofollow"'));
   assert.ok(html(['trips'],'q=Cultura&lang=es').includes('aria-current="true">Cultura</a>'));
   assert.equal(new URLSearchParams(html(['trips'],'q=mae+mae&lang=en').match(/<a href="([^"]*)"[^>]*data-lang-choice="es"/)[1].slice(1).replaceAll('&amp;','&')).get('q'),'mae mae','other words stay as typed');
   for(const path of [[],['trips'],['map']])for(const [,href,rest] of html(path).matchAll(/<a\b[^>]*?href="((?:\/trips|\/map)\?[^"]*)"([^>]*)/g))if(/[?;](q|kind|region|province|saved)=/.test(href))assert.ok(rest.includes('rel="nofollow"'),href);
   assert.ok(!/href="\/trips"[^>]*nofollow|href="\/trips\/p\/[^"]*"[^>]*nofollow/.test(html(['trips'])),'pages themselves are followed');
   assert.ok(!page(['attractions'],'category=nature').html.includes('amp;amp;'));
   // A trip is offered to search engines only in the languages its programme is written in.
   const plain='Walk through the rice fields with a farmer who has never been described here before.',said='Camina por los arrozales con una persona que cultiva esta tierra desde siempre.',
    own={...site.trips[0],slug:'one-language',title:'One language',description:plain,translations:{es:{title:'Un idioma',description:said}}},ownSite={...site,trips:[own]},
    show=lang=>renderSite({...live,site:ownSite},['trips','p','one-language'],new URLSearchParams('lang='+lang)).html,home='https://www.localalike.com/trips/p/one-language';
   assert.ok(show('es').includes('rel="canonical" href="'+home+'?lang=es"')&&show('es').includes(said));
   assert.ok(show('hu').includes('rel="canonical" href="'+home+'"')&&show('hu').includes('lang="hu"')&&!show('hu').includes('rel="alternate" hreflang="hu"'));
   assert.deepEqual([...sitemap(ownSite,'https://www.localalike.com').matchAll(/<loc>[^<]*one-language([^<]*)<\/loc>/g)].map(m=>m[1]),['?lang=es',''].sort());}
  const guide=llms({...site,attractions:[linked]},'https://www.localalike.com');
  assert.ok(guide.startsWith('# Local Alike\n\n> ')&&guide.includes('](https://www.localalike.com/attractions/'+lotus.slug+')')&&guide.includes('## Trips and experiences'));
  assert.ok(!/\[[^\]]*\[/.test(guide),'a title cannot break a link');
  // Wording that staff set for a language is text: markup is refused when saved and escaped when shown.
  assert.throws(()=>validateDoc('settings',{...DEFAULT_SETTINGS,languages:[{code:'en',enabled:true,overrides:{'My trips':'<img src=x onerror=alert(1)>'}}]}),ContentError);
  const worded=renderSite({...at(site.attractions),site:{...site,settings:{...site.settings,languages:[{code:'en',enabled:true,overrides:{'Trips':'A <b> & "quote"'}}]}}},[],new URLSearchParams()).html;
  assert.ok(!worded.includes('A <b>'),'saved wording never becomes markup');
  // Region, province and category work together, and an address never keeps a region beside its province.
  const far={...lotus,slug:'far-beach',title:'Far beach',province:'kbi',categories:['sea','nature']},two=[lotus,far],slugs=query=>[...page(['attractions'],query,two).html.matchAll(/place-card" href="\/attractions\/([\w-]+)/g)].map(m=>m[1]);
  assert.deepEqual(slugs(''),[lotus.slug,'far-beach']);
  assert.deepEqual(slugs('region=northeast'),[lotus.slug]);assert.deepEqual(slugs('region=south&category=nature'),['far-beach']);
  assert.deepEqual(slugs('province=kbi'),['far-beach']);assert.deepEqual(slugs('region=northeast&category=sea'),[]);assert.deepEqual(slugs('region=nowhere'),[lotus.slug,'far-beach']);
  assert.ok(page(['attractions'],'region=north&province=kbi',two).html.includes('rel="canonical" href="https://www.localalike.com/attractions?province=kbi"'));
  const {REGIONS}=await import('../lib/website/regions.ts'),{PROVINCES}=await import('../lib/website/map.ts');
  assert.deepEqual(REGIONS.flatMap(r=>r.provinces).sort(),PROVINCES.map(p=>p.id).sort(),'every province is in one region');
  console.log('attraction checks passed');
}
