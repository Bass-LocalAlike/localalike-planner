// A dated option's label always means its START day, read the same way by checkout and by the migration review.
// Every real label on the live site (read 26 Dec 2026) is listed, plus single dates and labels that are not dates.
import assert from "node:assert/strict";
import fs from "node:fs";
import { optionStartDay } from "../lib/website/option-dates.ts";
import { optionDate } from "../lib/website/model.ts";

const LIVE = {
  // Chulabhorn Phatthana 12 (3 days 2 nights): bookings on 9 Jan are the start of "9-11 January 2027".
  "12-14 December 2026": "2026-12-12", "9-11 January 2027": "2027-01-09", "13-15 February 2027": "2027-02-13",
  // Chulabhorn Phatthana 9: the pending booking is on 23 Jan, the start of "23-25 January 2027".
  "5-7 December 2026": "2026-12-05", "23-25 January 2027": "2027-01-23", "20-22 February 2027": "2027-02-20",
  // Mae Sa Noi soft trekking: single days.
  "11 December 2026": "2026-12-11", "25 December 2026": "2026-12-25", "8 January 2027": "2027-01-08",
  "22 January 2027": "2027-01-22", "12 February 2027": "2027-02-12", "26 February 2027": "2027-02-26",
};
const FORMS = {
  "9–11 January 2027": "2027-01-09", "9 - 11 January 2027": "2027-01-09", "9—11 Jan 2027": "2027-01-09",
  "30 January - 1 February 2027": "2027-01-30", "30 December - 2 January 2027": "2026-12-30",
  "28 December 2026 - 2 January 2027": "2026-12-28", "3 Feb 2027 morning": "2027-02-03", "2 Sept 2027": "2027-09-02",
  "2027-02-14 sunset": "2027-02-14", "2027-01-09 - 2027-01-11": "2027-01-09", "29 February 2028": "2028-02-29",
};
const INVALID = ["Group of 4", "Individual", "Activities Only", "31 February 2027", "29 February 2027", "31-33 January 2027",
  "11-9 January 2027", "9-9 January 2027", "5 Smarch 2027", "1 Ja 2027", "2027-02-30", "0 January 2027", "", "December 2026"];

for (const [label, day] of Object.entries({ ...LIVE, ...FORMS })) {
  assert.equal(optionStartDay(label), day, label);
  assert.equal(optionDate(label), day, `checkout reads ${label} the same way`);
}
for (const label of INVALID) {
  assert.equal(optionStartDay(label), null, label);
  assert.equal(optionDate(label), "", `checkout refuses ${label}`);
}
// Every dated label in the seed reads to a real start day.
const seed = JSON.parse(fs.readFileSync("lib/website/seed.json", "utf8"));
const labels = JSON.stringify(seed).match(/"label":\s*"[^"]*(?:January|February|March|April|May|June|July|August|September|October|November|December)[^"]*\d{4}[^"]*"/g) || [];
assert.equal(labels.length, 12, "the seed's 12 dated options");
for (const raw of labels) { const label = JSON.parse(raw.replace(/^"label":\s*/, "")); assert.match(String(optionStartDay(label)), /^\d{4}-\d{2}-\d{2}$/, label); }
// The migration review uses the same reader (no second parser).
const mig = fs.readFileSync("lib/projects/trip-migration.ts", "utf8"), model = fs.readFileSync("lib/website/model.ts", "utf8");
assert.match(mig, /return optionStartDay\(label\);/);
assert.match(model, /return optionStartDay\(label\) \|\| "";/);
assert.doesNotMatch(mig + model, /const MONTHS = \[/, "no second month table");
console.log("option-dates: ok");
