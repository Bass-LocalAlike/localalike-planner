// Live seats on join tours that pick their day from a date field (options without a date). With the switch
// on and departures known, the field lists those departures with seats left, and full or closed ones can't be
// picked. With the switch off, or no departures yet, the free date field stays exactly as before. Synthetic data only.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { seedSite } from "../lib/website/model.ts";
import { renderSite } from "../lib/website/render.ts";

const site = seedSite();
const TODAY = "2026-12-20";
const base = { site, today: TODAY, base: "/site", origin: "https://example.invalid", indexable: false };
const trip = site.trips.find((t) => t.booking === "online" && t.published && t.options.some((o) => !o.date) && t.options.every((o) => !o.date));
assert.ok(trip, "a seeded trip whose options have no date");
const page = (departures, search = "") => renderSite({ ...base, departures }, ["trips", "p", trip.slug], new URLSearchParams(search)).html;
const form = (html) => html.slice(html.indexOf('<form id="book"'), html.indexOf("</form>"));
const dateField = (html) => (form(html).match(/<label class="field" data-date-field>[\s\S]*?<\/label>/) || [""])[0];

// Switch off, and switch on with no departures yet: the free date field, unchanged.
const before = form(page(undefined));
assert.match(dateField(page(undefined)), /<input type="date" name="date"/);
assert.equal(form(page(null)), before, "switch off: the form is unchanged");
assert.equal(form(page([])), before, "no departures yet: the form is unchanged");

const departures = [
  { date: "2027-02-14", left: 0, open: false },
  { date: "2027-01-10", left: 6, open: true },
  { date: "2027-01-24", left: 1, open: true },
  { date: "2027-01-31", left: 4, open: false },
  { date: "2026-12-20", left: 3, open: false },
];
const field = dateField(page(departures));
assert.match(field, /<select name="date">/, "departures replace the free date field");
assert.doesNotMatch(field, /type="date"/);
assert.deepEqual([...field.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]), ["", "2027-01-10", "2027-01-24", "2027-01-31", "2027-02-14"], "in date order, today's departure left out");
assert.match(field, /<option value="2027-01-10">10 Jan 2027 · 6 seats left<\/option>/);
assert.match(field, /<option value="2027-01-24">24 Jan 2027 · 1 seat left<\/option>/);
assert.match(field, /<option value="2027-01-31" disabled>31 Jan 2027 · Booking closed<\/option>/);
assert.match(field, /<option value="2027-02-14" disabled>14 Feb 2027 · Full<\/option>/);
assert.match(dateField(page(departures, "date=2027-01-24")), /<option value="2027-01-24" selected>/, "the chosen date comes back");
assert.doesNotMatch(dateField(page(departures, "date=2027-02-14")), /selected/, "a full date is never preselected");
assert.ok(!form(page(departures)).includes("Every date is full or closed"));
// Thai: Thai wording and Buddhist-era dates.
const thai = dateField(page(departures, "lang=th"));
assert.ok(thai.includes("เลือกวันเดินทาง") && thai.includes("เหลือ 6 ที่นั่ง") && thai.includes("เต็มแล้ว") && thai.includes("2570"));
// The page script makes whichever date field is shown required.
assert.match(page(departures), /<form id="book"[^>]* data-options="\d+"/);
assert.ok(readFileSync("public/site-assets/page.js", "utf8").includes("d.querySelector('input,select').required=need"));
// Every departure full or closed: say so.
const unavailable = html => {
  assert.match(html, /class="booking-unavailable"/);
  assert.doesNotMatch(html, /<form id="book"|action="\/api\/site\/checkout"|name="option"/);
  assert.match(html, /class="book-ask"|href="[^"]*contact/);
};
unavailable(page(departures.map(d => ({ ...d, open:false }))));
unavailable(page(departures.map(d => ({ ...d, draft:true, open:false }))));
assert.doesNotMatch(dateField(page(departures.map((d,i) => i===0 ? {...d,draft:true} : d))), /2027-02-14/);
const trekking = site.trips.find(t => t.slug === "join-tour-mae-sa-noi-dong-seng-sacred-forest");
const drafts = ["2027-01-08","2027-01-22","2027-02-12","2027-02-26"].map(date=>({date,open:false,left:null,draft:true}));
const dated = (runs, lang) => renderSite({...base,today:"2026-12-27",payments:true,departures:runs},["trips","p",trekking.slug],new URLSearchParams("lang="+lang)).html;
for (const lang of ["th","en"]) {
  const closed=dated(drafts,lang);
  unavailable(closed);
  assert.doesNotMatch(closed,/class="options"/);
  const mixed=dated(drafts.map((d,i)=>i===1?{...d,open:true,draft:false}:d),lang);
  const options=mixed.match(/<select name="option" required>(.*?)<\/select>/s)[1];
  assert.equal((options.match(/<option /g)||[]).length,1);
  assert.match(options, /value="3" data-price="1650"/);
}
// Nothing to book: suggest trips open now, same region first, never this trip or another trip whose dates are all closed.
{
  const others = site.trips.filter(t => t.slug !== trekking.slug && t.booking === "online" && t.published);
  const closedOther = others.find(t => t.options.some(o => o.price > 0));
  const page = (closedTrips, lang = "en") => renderSite({...base,today:"2026-12-27",payments:true,departures:drafts,closedTrips},["trips","p",trekking.slug],new URLSearchParams("lang="+lang)).html;
  const suggested = html => { const s = html.indexOf('id="open-now"'); return s < 0 ? [] : [...html.slice(s, html.indexOf("</section>", s)).matchAll(/href="[^"]*\/trips\/p\/([^"?]+)/g)].map(m => m[1]); };
  const open = page([trekking.slug, closedOther.slug]);
  unavailable(open);
  const list = suggested(open);
  assert.ok(list.length > 0 && list.length <= 4, "suggests up to four trips");
  assert.ok(!list.includes(trekking.slug) && !list.includes(closedOther.slug), "never this trip or a closed one");
  assert.match(open, /class="open-now-link" href="#open-now">See trips open to book now/);
  const region = list.map(s => site.trips.find(t => t.slug === s).region), same = region.filter(r => r === trekking.region).length;
  assert.ok(region.slice(0, same).every(r => r === trekking.region), "same region first");
  assert.match(page([trekking.slug], "th").replace(/<\/?la-[tw]>|<wbr>/g, ""), /เปิดรับจองตอนนี้/); // without the Thai line-break marks
  // Unknown which trips are closed: suggest nothing and keep the usual region section.
  assert.deepEqual(suggested(page(null)), []);
  assert.doesNotMatch(page(null), /open-now/);
  // A trip with dates open shows no suggestions.
  assert.doesNotMatch(renderSite({...base,today:"2026-12-27",payments:true,departures:drafts.map((d,i)=>i===1?{...d,open:true,draft:false}:d),closedTrips:[]},["trips","p",trekking.slug],new URLSearchParams()).html, /open-now/);
}
console.log(`PASS trip date seats: ${trip.slug} lists its departures with seats left, full and closed dates can't be picked, and the form is unchanged with the switch off or no departures.`);
