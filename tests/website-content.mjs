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
console.log('website content checks passed');
