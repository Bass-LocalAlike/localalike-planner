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

// The new home page: out of search until it replaces the current one, and fed by the same content.
{
  const live={site,base:'',today:'2026-12-20',indexable:true,origin:'https://www.localalike.com'},home=renderSite(live,['home-preview'],none);
  assert.equal(home.status,200);assert.match(home.html,/noindex/);
  assert.ok(!renderSite(live,[],none).html.includes('home-preview'),'the preview is not linked');
  for(const part of ['data-stage="hero"','id="experiences"','id="places"','id="services"','hp-feel','hp-imp-row','hp-strips','hp-reads','id="contact"','id="hp-search"'])assert.ok(home.html.includes(part),part);
  // Every province that can be pressed on the map can also be picked by name.
  {const ids=re=>[...new Set([...home.html.matchAll(re)].map(m=>m[1]))].sort();assert.deepEqual(ids(/data-pick="(\w+)"/g),ids(/data-list="(\w+)"/g));assert.ok(ids(/data-pick="(\w+)"/g).length>1);}
  // Made-up reviews are labelled, and step aside for the first real one.
  assert.ok(home.html.includes('Sample reviews')||home.html.includes('รีวิวตัวอย่าง'));
  assert.match(home.html,/class="mine" href="\/api\/site\/requests"/);
  // Awards, partners and reviews are articles with their own list, and stay out of the journal.
  const made=['award','partner','review'].map((topic,i)=>validateDoc('post',{slug:'sample-'+topic,title:'Sample '+topic,topic,date:'2026-01-0'+(i+1),excerpt:'Short text',image:'https://a.example/photo.webp',sections:[]}));
  const more={...live,site:assembleSite([...docs,...made.map(data=>({kind:'post',data}))])},page=path=>renderSite(more,path,none).html;
  assert.ok(!/hp-sample|Emma L\./.test(page(['home-preview'])),'no sample beside a real review');
  assert.equal(validateDoc('post',{...made[2],role:'Family trip',rating:5}).rating,5);assert.equal(validateDoc('post',{...made[2],rating:9}).rating,undefined);
  for(const post of made){
    assert.equal(post.topic,post.slug.slice(7));
    assert.ok(page(['home-preview']).includes('/update/'+post.slug),post.slug+' on the home page');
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
