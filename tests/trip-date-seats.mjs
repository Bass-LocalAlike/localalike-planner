// Live seats on join tours that pick their day from a date field (options without a date). With the switch
// on and departures known, the field lists those departures with seats left, and full or closed ones can't be
// picked. With the switch off, or no departures yet, the free date field stays exactly as before. Synthetic data only.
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
assert.ok(page(departures).includes("d.querySelector('input,select').required=need"));
// Every departure full or closed: say so.
assert.ok(form(page(departures.map((d) => ({ ...d, open: false })))).includes("Every date is full or closed"));
console.log(`PASS trip date seats: ${trip.slug} lists its departures with seats left, full and closed dates can't be picked, and the form is unchanged with the switch off or no departures.`);
