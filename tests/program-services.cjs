// A tour program's services, group sizes and prices as edited in its popup, partner prices that follow a new name,
// and the costing each service is linked to. Every program, partner and amount here is invented.
const assert = require("node:assert/strict"), fs = require("node:fs"), { world, setup } = require("./pricing.cjs");
const band = (was, band, net, retail) => ({ was, band, net, retail }), clone = structuredClone;
const saved = [
  { label: "Meet on site", bands: ["1", "2-3", "4-6"], prices: [2000, 1500, 1200], retailSatang: [240000, 180000, 144000] },
  { label: "With transfer", bands: ["1", "2-3"], prices: [3000, 2500], retailSatang: [360000, 300000], pricingId: "VAR-1" },
];
const asInput = (v) => v.map((s, i) => ({ was: i, label: s.label, pricingId: s.pricingId, bands: s.bands.map((b, j) => band(j, b, s.prices[j], s.retailSatang?.[j] || 0)) }));

(async () => {
  const w = await world(), { applyServices, partnerPriceStatements, bandRange } = w.load("lib/programs/services.ts"), refuse = (edit, why) => { const x = asInput(clone(saved)); edit(x); assert.throws(() => applyServices(saved, x), why); };
  // ---- What is saved ----
  let r = applyServices(saved, asInput(saved)); assert.deepEqual(r.variants, saved, "saving without a change changes nothing"); assert.deepEqual([r.moves, r.drops], [[], []]);
  assert.deepEqual([bandRange("4-6"), bandRange(" 10 – 14 "), bandRange("6-4"), bandRange("0"), bandRange("2-"), bandRange("x")], [[4, 6], [10, 14], null, null, null, null]);
  let x = asInput(saved); x[0].label = "Meet at the pier"; x[0].bands[1] = band(1, "2-4", 1500, 180000); x[0].bands[2] = band(2, "5-6", 1200, 144000); x[1].bands.pop(); x.push({ was: null, label: "Electric van", bands: [band(null, "4", 900, 100000), band(null, "1-3", 1000, 120050)] });
  r = applyServices(saved, x); assert.deepEqual(r.variants[2], { label: "Electric van", bands: ["1-3", "4"], prices: [1000, 900], retailSatang: [120050, 100000] }, "sizes are kept in order"); assert.equal(r.variants[1].pricingId, "VAR-1");
  assert.deepEqual(r.moves.map((m) => [m.from.band, m.to.service, m.to.band]), [["1", "Meet at the pier", "1"], ["2-3", "Meet at the pier", "2-4"], ["4-6", "Meet at the pier", "5-6"]]); assert.deepEqual(r.drops, [{ service: "With transfer", band: "2-3" }]);
  assert.deepEqual(applyServices(saved, asInput(saved).slice(1)).drops.map((d) => d.service + d.band), ["Meet on site1", "Meet on site2-3", "Meet on site4-6"]);
  refuse((s) => s.reverse(), /order/); refuse((s) => { s[0].bands[1].band = "2-4"; }, /2-4 and 4-6 overlap/); refuse((s) => { s[1].label = "meet ON site"; }, /Two services/); refuse((s) => { s[0].label = " "; }, /Name service 1/); refuse((s) => { s[0].bands = []; }, /at least one/);
  refuse((s) => { s[0].bands[0].net = 0; }, /Meet on site, 1 travellers: enter a whole partner net/); refuse((s) => { s[0].bands[0].net = 10.5; }, /whole/); refuse((s) => { s[0].bands[0].retail = 199999; }, /cover the partner net/); refuse((s) => { s[0].bands[0].band = "four"; }, /like 4 or 4-6/); refuse((s) => { s[0].bands[1].was = 0; }, /reload/); refuse((s) => { s[0].pricingId = "a b"; }, /costing again/);
  const held = [{ label: "Guide", bands: ["1"], prices: [0] }]; assert.deepEqual(applyServices(held, asInput(held)).variants, held, "a draft without rates can still be saved, and stays without rates"); assert.deepEqual(applyServices([], []).variants, []);

  // ---- Agreed partner prices follow the name, once, and only when this save wins ----
  const { sqlite, db } = w; sqlite.exec(fs.readFileSync("db/tour-programs.sql", "utf8") + "CREATE TABLE partner_prices(org TEXT,slug TEXT,service TEXT,band TEXT,net INTEGER NOT NULL,PRIMARY KEY(org,slug,service,band));CREATE TABLE program_partner_net(org TEXT,slug TEXT,service TEXT,band TEXT,net INTEGER NOT NULL,PRIMARY KEY(org,slug,service,band));CREATE TABLE partner_log(org TEXT,actor TEXT,action TEXT,details TEXT,stamp TEXT DEFAULT CURRENT_TIMESTAMP);INSERT INTO tour_programs(slug,record,revision) VALUES('group-a','{}',4);");
  const all = (t) => sqlite.prepare(`SELECT slug,service,band,net FROM ${t} ORDER BY slug,service,band`).all().map((q) => Object.values(q).join("|"));
  for (const t of ["partner_prices", "program_partner_net"]) for (const [slug, s, b, n] of [["group-a", "A", "1", 100], ["group-a", "A", "2", 90], ["group-a", "B", "1", 80], ["group-b", "A", "1", 70]]) sqlite.prepare(`INSERT INTO ${t} VALUES('hotel@example.test',?,?,?,?)`).run(slug, s, b, n);
  const swap = { moves: [["A", "B"], ["B", "A"]].map(([a, b]) => ({ from: { service: a, band: "1" }, to: { service: b, band: "1" } })), drops: [{ service: "A", band: "2" }] }, before = all("partner_prices");
  await db.batch(partnerPriceStatements(db, "group-a", 3, swap, "owner@example.test")); assert.deepEqual(all("partner_prices"), before, "an older page changes nothing"); assert.equal(sqlite.prepare("SELECT count(*) n FROM partner_log").get().n, 0);
  await db.batch(partnerPriceStatements(db, "group-a", 4, swap, "owner@example.test")); for (const t of ["partner_prices", "program_partner_net"]) assert.deepEqual(all(t), ["group-a|A|1|80", "group-a|B|1|100", "group-b|A|1|70"], "two names can swap and other programs are left alone"); assert.equal(sqlite.prepare("SELECT count(*) n FROM partner_log").get().n, 2, "a removed price is written down");

  // ---- The costing behind a service ----
  const L = w.load("lib/pricing/program-link.ts"), W = await w.S.world(), p = await w.again(w.p.id), v = await w.again(w.v.id), tiers = [1, 2, 3].map((n) => ({ id: "p" + n, label: String(n), min: n, max: n }));
  assert.equal(L.bandPrice({ p1: 900, p2: 700, p3: 600 }, tiers, "2-3"), 700, "a range uses its highest price"); assert.equal(L.bandPrice({ p1: 900, p2: 700 }, tiers, "2-3"), null, "never a price for a size that has none"); assert.equal(L.bandPrice({ p1: 900 }, tiers, "1-4"), null); assert.equal(L.bandPrice(null, tiers, "1"), null);
  let books = L.linkedPrices(p, v, [], W, "2026-06-01"); assert.equal(books[0].list, null, "a calculated price is not a price in use before approval"); assert.equal(books[0].moved, 2);
  const sent = await w.run(w.OWNER || require("./pricing.cjs").OWNER, { action: "publish", from: "2026-01-01", reason: "First", items: ["dmc", "fit"].map((book) => ({ variantId: v.id, book })) }); for (const q of sent.filter((s) => s.kind === "request" && s.status === "waiting")) await w.run(require("./pricing.cjs").OWNER, { action: "decide", id: q.id, expectedRevision: q.revision, decision: "approved" });
  const prices = await w.T.list(undefined, ["price"]); books = L.linkedPrices(p, v, prices, W, "2026-06-01"); assert.equal(books[0].moved, 0); assert.equal(books[0].list.p2, 1500); assert.equal(books[1].list.p2, 1650);
  const find = (nets, title) => L.suggestCostings({ bands: ["2", "10-14"], prices: nets }, title, new Map([[p.id, p]]), [v], prices, "dmc", "2026-06-01"), dmc = [1500, L.bandPrice(books[0].list, v.data.tiers, "10-14")];
  assert.deepEqual(find(dmc, "Another title").map((s) => [s.matched, s.total]), [[2, 2]]); assert.deepEqual(find([1, 2], "Test Village Walk"), [], "the same name with other prices is not suggested"); assert.deepEqual(find([0, 0], "Test Village Walk"), []);

  // ---- The link stays inside ----
  const { retail } = setup().load("lib/website/programs.ts"), trip = retail({ slug: "group-a", title: "T", place: "P", region: "R", description: "D", images: [], variants: saved, start: "2026-01-01", end: "2027-01-01" }); assert(!/pricingId|VAR-1|retailSatang/.test(JSON.stringify(trip)), "the website never receives the costing link");
  const page = fs.readFileSync("app/programs/page.tsx", "utf8"); assert.match(page, /batch\(\[\.\.\.partnerPrices, update\]\)/, "partner prices move in the same step as the program"); assert.match(page, /if \(a\.owner\) \{[\s\S]*applyServices\(t\.variants/, "only an Admin or the Owner changes services and prices");
  assert.match(fs.readFileSync("lib/website/slug-moves.ts", "utf8"), /"partner_prices", "program_partner_net"/, "a new web address keeps partner prices");
  console.log("PASS program services: names, group sizes, held rates, partner prices that follow, linked costing, nothing public.");
})().catch((e) => { console.error(e); process.exit(1); });
