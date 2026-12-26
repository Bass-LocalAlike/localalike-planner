import assert from "node:assert/strict";
import { attributionFromParams, attributionFromReferer, attributionParams, cleanLabel, ensureAttributionColumn, readAttribution, storeAttribution } from "../lib/performance/attribution.ts";

const site = "https://www.localalike.com";

// A short link or QR code opens a trip page with utm labels; the booking form is sent from that page.
const fromQr = attributionFromReferer(`${site}/trips/p/chiang-mai?utm_source=Facebook&utm_medium=paid%20social&utm_campaign=Songkran%202027&utm_content=reel-1`, site);
assert.deepEqual(fromQr, { source: "facebook", medium: "paid_social", campaign: "songkran_2027", content: "reel-1" }, "labels are grouped the same way however they were typed");

// Nothing measured is "", never "direct".
assert.equal(attributionFromReferer(`${site}/trips/p/chiang-mai`, site), null);
assert.equal(attributionFromReferer(null, site), null);
assert.equal(attributionFromReferer("not a url", site), null);
assert.equal(storeAttribution(null), "");
assert.equal(readAttribution(""), null);

// Only a page on the same site counts: another site cannot write labels into a booking.
assert.equal(attributionFromReferer("https://evil.example/?utm_source=spam", site), null);
assert.equal(attributionFromReferer("https://localalike.com.evil.example/?utm_source=spam", site), null);

// A label without a source cannot be grouped, so it is not kept.
assert.equal(attributionFromParams(new URLSearchParams("utm_campaign=x")), null);

// Labels are kept short and plain: no markup, no addresses, at most 80 characters.
assert.equal(cleanLabel("<script>alert(1)</script>"), "scriptalert1script");
assert.equal(cleanLabel("https://x.example/a?b=c"), "httpsx.exampleabc");
assert.equal(cleanLabel("a".repeat(200)).length, 80);
assert.equal(cleanLabel("   "), undefined);
assert.equal(cleanLabel(42), undefined);

// Stored and read back unchanged; damaged text reads as nothing.
assert.deepEqual(readAttribution(storeAttribution(fromQr)), fromQr);
assert.equal(readAttribution("{broken"), null);
assert.equal(readAttribution(JSON.stringify({ medium: "email" })), null);

// The labels survive the redirect through Google sign-in.
const carried = new URLSearchParams(attributionParams(fromQr));
assert.deepEqual(attributionFromParams(carried), fromQr);
assert.deepEqual(attributionParams(null), []);

// The column is added once to an existing table, and a second worker adding it at the same moment is harmless.
const calls = [];
let columns = [{ name: "id" }];
const fake = { prepare: (sql) => ({ all: async () => { calls.push(sql); return { results: columns }; }, run: async () => { calls.push(sql); if (columns.some((c) => c.name === "attribution")) throw new Error("duplicate column name: attribution"); columns = [...columns, { name: "attribution" }]; } }) };
await ensureAttributionColumn(fake, "website_orders");
assert.ok(calls.some((sql) => sql.startsWith("ALTER TABLE website_orders ADD COLUMN attribution")));
const before = calls.length;
await ensureAttributionColumn(fake, "website_orders");
assert.equal(calls.length, before + 1, "an existing column is only looked at");
const racing = { prepare: (sql) => ({ all: async () => ({ results: [{ name: "id" }] }), run: async () => { throw new Error("duplicate column name: attribution"); } }) };
await ensureAttributionColumn(racing, "website_requests");
const broken = { prepare: () => ({ all: async () => ({ results: [] }), run: async () => { throw new Error("disk I/O error"); } }) };
await assert.rejects(ensureAttributionColumn(broken, "website_requests"), /disk I\/O/);

console.log("attribution: ok");
