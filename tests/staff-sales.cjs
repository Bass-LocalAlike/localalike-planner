// Payment links by Sales on qt.localalike.com, the customer record they make, each trip's own questions and the saved
// Stripe sales report. No network: the database is in memory and Stripe is a stand-in.
const ts = require("typescript"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), assert = require("node:assert/strict");
const db = new (require("node:sqlite").DatabaseSync)(":memory:");
function prepare(sql, args = []) {
  const query = () => db.prepare(sql);
  return { bind: (...values) => prepare(sql, values), run: async () => ({ meta: query().run(...args) }), all: async () => ({ results: query().all(...args) }), first: async (column) => { const row = query().get(...args); return column && row ? row[column] : row || null; } };
}
const TRIP = { region: "", place: "", kind: "", description: "", slug: "river-day", title: "River day", booking: "online", published: true, perPerson: true, images: ["https://res.cloudinary.com/x/river1.jpg", "https://res.cloudinary.com/x/river2.jpg", "https://res.cloudinary.com/x/river3.jpg"], options: [{ label: "Any day", price: 1500 }], rates: [] };
const HILL = { ...TRIP, slug: "hill-walk", title: "Hill walk", options: [{ label: "Any day", price: 2000 }] };
const CONTACT = { contact: { email: "hello@localalike.com", phone: "+6620000000", line: "", facebook: "", instagram: "", address: "" } };
const stubs = {
  "server-only": {},
  "cloudflare:workers": { env: { DB: { prepare, batch: async (list) => { const out = []; for (const item of list) out.push(await item.run()); return out; } } } },
  [path.resolve("lib/secure-value.ts")]: { encryptValue: async (value) => "sealed:" + value, decryptValue: async (value) => value.slice(7) },
  [path.resolve("lib/website/store.ts")]: { publicSite: async () => ({ site: { trips: [TRIP, HILL], settings: {} }, live: true }) },
};
const cache = new Map();
const transpile = (file) => ts.transpile(fs.readFileSync(file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true });
function load(file) {
  if (stubs[file]) return stubs[file];
  if (cache.has(file)) return cache.get(file);
  const out = {};
  cache.set(file, out);
  new Function("exports", "require", transpile(file))(out, (name) => stubs[name] || (name.startsWith("@/") ? resolve(path.resolve(name.slice(2))) : name.startsWith(".") ? resolve(path.resolve(path.dirname(file), name)) : require(name)));
  return out;
}
function resolve(target) {
  if (target.endsWith(".json")) return require(target);
  if (fs.existsSync(target + ".ts")) return load(target + ".ts");
  if (fs.existsSync(target + ".tsx")) return load(target + ".tsx");
  return load(path.join(target, "index.ts"));
}
process.env.STRIPE_SECRET_KEY = "sk_test_" + "a".repeat(24);
process.env.STRIPE_WEBHOOK_SECRET = "whsec_" + "b".repeat(24);
const stripe = { created: [], expired: [], ledger: [], asked: [], pageSize: 100 };
global.fetch = async (url, init = {}) => {
  const address = String(url);
  if (address.endsWith("/v1/checkout/sessions") && init.method === "POST") { const body = new URLSearchParams(String(init.body)), id = "cs_test_finish" + (stripe.created.length + 1); stripe.created.push({ id, body }); return new Response(JSON.stringify({ id, url: "https://checkout.stripe.com/c/" + id })); }
  const closed = /\/v1\/checkout\/sessions\/(cs_test_\w+)\/expire$/.exec(address);
  if (closed) { stripe.expired.push(closed[1]); return new Response(JSON.stringify({ status: "expired" })); }
  if (address.includes("/v1/balance_transactions?")) {
    const query = new URL(address).searchParams, since = Number(query.get("created[gte]") || 0), after = query.get("starting_after");
    stripe.asked.push({ since, after });
    let lines = stripe.ledger.filter((line) => line.created >= since).sort((a, b) => b.created - a.created);
    if (after) lines = lines.slice(lines.findIndex((line) => line.id === after) + 1);
    return new Response(JSON.stringify({ data: lines.slice(0, stripe.pageSize), has_more: lines.length > stripe.pageSize }));
  }
  throw new Error("Unexpected request: " + address);
};
const form = (fields) => { const out = new FormData(); for (const [name, value] of fields) out.append(name, value); return out; };

(async () => {
  const links = load(path.resolve("lib/website/pay-links.ts")), orders = load(path.resolve("lib/website/orders.ts")), sales = load(path.resolve("lib/website/staff-sales.ts"));
  const payPage = load(path.resolve("lib/website/pay-page.ts")), hosts = load(path.resolve("lib/website/hosts.ts"));
  await orders.orderTable();
  const person = { name: "Pim Secretname", email: "pim@example.com", phone: "0812345678" }, seller = "nok@localalike.com";

  // 1. A trip Sales put together: their own name, date, size and total. The date may have passed: companies often pay afterwards.
  const own = { custom: true, title: "Outing for Acme", programme: "2 days 1 night", date: "2020-05-01", guests: 40, total: "120000.50", company: "Acme Co.", details: "Day 1\r\n<b>Boat</b>\n\n\n\nDay 2", ...person };
  for (const [change, message] of [[{ title: " " }, /trip name/], [{ date: "2020-02-31" }, /travel date/], [{ guests: 0 }, /travellers/], [{ total: "5" }, /total in baht/], [{ total: "abc" }, /total in baht/], [{ details: "x".repeat(4001) }, /too long/]])
    await assert.rejects(links.recordOrder(seller, { ...own, ...change }), message);
  assert.equal(db.prepare("SELECT count(*) AS n FROM website_orders").get().n, 0, "nothing is kept of a refused one");
  const order = await links.recordOrder(seller, own, "Nok P.");
  assert.equal(order.amount, 12000050); assert.equal(order.tripSlug, "private"); assert.equal(order.quantity, 40);
  const sale = await sales.staffSale(order.id);
  assert.deepEqual([sale.seller, sale.sellerName, sale.kind, sale.company, sale.trips[0].details], [seller, "Nok P.", "custom", "Acme Co.", "Day 1\n<b>Boat</b>\n\nDay 2"]);
  assert.equal(await sales.sellerName("x@localalike.com", "x@localalike.com"), "", "an email address is never shown as the name");

  // 2. The link is on qt.localalike.com and stays payable; every press after the page closed makes a new page.
  const link = await links.payLink(seller, order.id);
  assert.equal(links.payAddress(link.token), "https://qt.localalike.com/" + link.token);
  const device = "d".repeat(32), press = () => links.payWithLink(link.token, "", () => device, hosts.QUOTE_ORIGIN, "");
  for (let n = 1; n <= 7; n++) assert.equal((await press()).url, "https://checkout.stripe.com/c/cs_test_finish" + n);
  assert.equal(stripe.expired.length, 6, "the page before is closed each time, so two are never open");
  const asked = stripe.created[0].body;
  assert.equal(asked.get("success_url"), "https://www.localalike.com/pay/done?s={CHECKOUT_SESSION_ID}");
  assert.equal(asked.get("cancel_url"), "https://qt.localalike.com/" + link.token);
  assert.equal(asked.get("line_items[0][price_data][unit_amount]"), "12000050");
  assert.equal(await links.anyDayOrder(order.id), true);

  // 3. Back on the website after paying: the page id opens the booking to the browser that brings it, for an hour.
  const owners = () => db.prepare("SELECT profile FROM website_order_profiles WHERE order_id=? ORDER BY profile").all(order.id).map((row) => row.profile), here = "e".repeat(32);
  assert.equal(await links.welcomePayer("cs_test_unknownpage", here), null); assert.equal(await links.welcomePayer("cs_test_finish7", ""), null);
  assert.equal(await links.welcomePayer("cs_test_finish7", here), order.id, "Stripe's notice may still be on its way");
  assert.deepEqual(owners(), [], "nothing opens before Stripe says it is paid");
  await orders.applyPaymentEvent({ orderId: order.id, session: "cs_test_finish7", outcome: "paid", amount: 12000050, currency: "thb", paymentIntent: "pi_salesown1" });
  assert.deepEqual(owners(), [here]);
  assert.equal(await links.welcomePayer("cs_test_finish7", "f".repeat(32)), order.id);
  db.prepare("UPDATE website_orders SET paid_at=? WHERE id=?").run(new Date(Date.now() - 2 * 3600_000).toISOString(), order.id);
  assert.equal(await links.welcomePayer("cs_test_finish7", "a".repeat(32)), null, "an old page id opens nothing");
  assert.equal(await press(), "pay-paid");

  // 4. The customer's page: seller, company and trip details, and none of the customer's own details.
  const page = (lang, extra = {}) => payPage.renderPayPage({ base: "", origin: hosts.QUOTE_ORIGIN, lang, thai: lang === "th", today: "2026-12-31", settings: CONTACT, site: { ...load(path.resolve("lib/website/model.ts")).seedSite(), trips: [TRIP] } }, { token: link.token, order: { ...order, payment: "pending" }, notice: "", payable: true, sale, trips: [TRIP, HILL], ...extra });
  for (const lang of ["en", "th"]) {
    const html = page(lang);
    for (const text of ["Outing for Acme", "Acme Co.", "Nok P.", order.id, "120,000.50"]) assert.ok(html.includes(text), lang + " shows " + text);
    assert.ok(html.includes("&lt;b&gt;Boat") && !html.includes("<b>Boat"), "typed text is never markup");
    for (const text of ["Secretname", person.email, person.phone, seller]) assert.ok(!html.includes(text), lang + " keeps private: " + text);
    assert.ok(!/<script(?![^>]*src=)|\son\w+=|\sstyle=/.test(html), "nothing inline");
  }
  assert.ok(!page("en", { payable: false }).includes('action="/api/site/pay"'), "no Pay button when it cannot be paid");
  const thai = page("th").replace(/<\/?la-[tw]>|<wbr>/g, "");
  assert.ok(page("en").includes("Local Alike Co.,Ltd. (Head Office)") && thai.includes("บริษัท โลเคิล อไลค์ จำกัด") && thai.includes("ต้องชำระเงินภายใน 35 นาที หากเกินต้องทำรายการใหม่"));
  assert.ok(!page("en").includes("qt-photos") && !page("en").includes("qt-sums"), "an own trip without photos or a discount shows neither");

  // 4b. Several trips in one booking, each with its own discount off the website's price.
  const several = { ...person, company: "Acme Co.", trips: [{ trip: "river-day", option: 0, date: "2031-03-05", guests: 3, discount: "10", discountIn: "percent", reason: "repeat customer" }, { trip: "hill-walk", option: 0, date: "2031-03-02", guests: 2, discount: "500" }, { custom: true, title: "Dinner <b>", date: "2031-03-06", guests: 5, total: "1000.50", photos: "river-day", details: "Set menu" }] };
  for (const [change, message] of [[{ discount: "101" }, /at most 100%/], [{ discount: "-1" }, /discount in percent/], [{ discount: "4501", discountIn: "baht" }, /more than the price/], [{ trip: "nope" }, /Trip 1: Choose a trip/]])
    await assert.rejects(links.recordOrder(seller, { ...several, trips: [{ ...several.trips[0], ...change }, several.trips[1]] }), message);
  await assert.rejects(links.recordOrder(seller, { ...person, trips: [{ ...several.trips[0], discount: "100" }] }), /at least/); await assert.rejects(links.recordOrder(seller, { ...person, trips: [] }), /between 1 and 10/);
  const both = await links.recordOrder(seller, several, "Nok P."), bothSale = await sales.staffSale(both.id);
  assert.deepEqual(bothSale.trips.map((trip) => [trip.slug, trip.list, trip.discount, trip.amount]), [["river-day", 450000, 45000, 405000], ["hill-walk", 400000, 50000, 350000], ["private", 100050, 0, 100050]]);
  assert.deepEqual([both.tripSlug, both.amount, both.travelDate, both.quantity, bothSale.kind], ["private", 855050, "2031-03-02", 5, "trip"]);
  assert.match(both.staffNote, /Discount by nok@localalike\.com: ฿450 off River day \(repeat customer\)/);
  const bothLink = await links.payLink(seller, both.id); await links.payWithLink(bothLink.token, "", () => device, hosts.QUOTE_ORIGIN, "");
  assert.equal(stripe.created.at(-1).body.get("line_items[0][price_data][unit_amount]"), "855050");
  const shownAll = page("en", { order: both, sale: bothSale });
  for (const text of ["River day", "Hill walk", "Dinner &lt;b&gt;", "river1.jpg", "/trips/p/river-day", "/trips/p/hill-walk", "฿8,550.50", "−฿950", "Set menu"]) assert.ok(shownAll.includes(text), "shows " + text);
  assert.ok(!shownAll.includes("repeat customer"), "the reason is the team's own");

  // 4c. Seats: every trip inside the booking counts. Sales may sell more than there are, with a warning, or leave the website's seats alone.
  const departures = load(path.resolve("lib/projects/trip-links-store.ts")), left = async () => (await departures.departuresForTrip("river-day"))[0], pay = load(path.resolve("lib/website/pay-seats.ts"));
  await departures.addDeparture({ projectId: "PRJ-OVER", tripSlug: "river-day", date: "2031-03-05", seatsMax: 4, seatsMin: 1 }, seller);
  assert.equal((await left()).left, 1); assert.equal(await orders.seatsTaken("river-day", "2031-03-05"), 3);
  assert.equal(await orders.fitsDay("river-day", "2031-03-05", 2, 4), false, "a customer on the website is still refused");
  assert.equal(await pay.seatWarning("river-day", "2031-03-05", 1), null);
  assert.deepEqual(await links.overSeats([{ slug: "river-day", title: "River day", travelDate: "2031-03-05", guests: 2, holds: true }, { slug: "river-day", title: "River day", travelDate: "2031-03-05", guests: 1, holds: true }]), [{ title: "River day", date: "2031-03-05", left: 1, over: 2 }]);
  const one = { ...person, trips: [{ trip: "river-day", option: 0, date: "2031-03-05", guests: 2, holds: false }] }, aside = await links.recordOrder(seller, one);
  assert.equal(aside.tripSlug, "river-day"); assert.match(aside.staffNote, /Seats not taken off the website/); assert.ok(!/over the seats/.test(aside.staffNote));
  assert.deepEqual([(await left()).left, (await left()).held, await orders.seatsTaken("river-day", "2031-03-05")], [1, 5, 3], "they travel, but the website keeps its seats");
  const extra = await links.recordOrder(seller, { ...one, trips: [{ ...one.trips[0], holds: true }] });
  assert.match(extra.staffNote, /Sold 1 over the seats: River day, 2031-03-05/); assert.deepEqual([(await left()).left, await orders.seatsTaken("river-day", "2031-03-05")], [0, 5]);
  await orders.applyPaymentEvent({ orderId: extra.id, session: "", outcome: "expired", amount: 0, currency: "thb", paymentIntent: "" });
  assert.equal(typeof await links.payWithLink((await links.payLink(seller, extra.id)).token, "", () => device, hosts.QUOTE_ORIGIN, ""), "object", "the customer can always pay it");
  db.exec("DELETE FROM website_orders WHERE id<>'" + order.id + "'");

  // 5. qt.localalike.com answers only for the link page, its form and our own files.
  class NextResponse { constructor(body, o = {}) { this.body = body; this.status = o.status || 200; this.headers = new Headers(o.headers); this.cookies = { set() {} }; }
    static next() { const r = new NextResponse(null); r.passed = true; return r; } static rewrite(url) { const r = new NextResponse(null); r.rewrite = String(url); return r; }
    static redirect(url, status) { const r = new NextResponse(null, { status }); r.location = String(url); return r; } static json(body, o) { return new NextResponse(body, o); } }
  const csp = { exports: {} }; vm.runInNewContext(transpile("lib/website/csp.ts"), csp);
  const box = { exports: {}, require: (name) => (name.endsWith("/csp") ? csp.exports : { NextResponse }), Date, URL, Headers, Uint8Array, crypto: globalThis.crypto, process: { env: {} } };
  vm.runInNewContext(transpile("proxy.ts"), box);
  const ask = (target, { method = "GET", headers = {}, host = "qt.localalike.com" } = {}) => { const url = new URL(target, "https://" + host); url.clone = () => new URL(url); return box.exports.proxy({ method, headers: new Headers({ host, ...headers }), nextUrl: url, cookies: { get: () => undefined } }); };
  const shown = new URL(ask(`/${link.token}?s=cs_test_finish7&t=other`).rewrite);
  assert.equal(shown.pathname, "/api/site/pay"); assert.equal(shown.searchParams.get("t"), link.token); assert.equal(shown.searchParams.get("s"), null);
  assert.ok(ask("/site-assets/quote.css").passed); assert.match(ask("/robots.txt").body, /Disallow: \//);
  const own1 = { origin: "https://qt.localalike.com", "content-type": "application/x-www-form-urlencoded" };
  assert.ok(ask("/api/site/pay", { method: "POST", headers: own1 }).passed);
  assert.equal(ask("/api/site/pay", { method: "POST", headers: { ...own1, origin: "https://evil.example" } }).status, 403);
  for (const target of ["/api/me", "/api/site/requests", "/api/finance/stripe-sales", "/mcp"]) for (const method of ["GET", "POST"]) assert.equal(ask(target, { method, headers: own1 }).status, 404, method + " " + target);
  for (const target of ["/", "/studio", "/my-trips"]) { const r = ask(target); assert.ok(!r.passed && !r.rewrite && r.status >= 300, target); }
  assert.equal(new URL(ask("/pay/done?s=cs_test_finish7", { host: "www.localalike.com" }).rewrite).pathname, "/api/site/pay");
  assert.ok(fs.readFileSync("cloudflare/gateway/public/_worker.js", "utf8").includes('"qt.localalike.com"'));

  // 6. The customer and their company go into Customers straight away, once each.
  const crm = load(path.resolve("lib/crm/store.ts")), count = (table, where = "1=1") => db.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${where}`).get().n;
  const placed = await crm.placeSale(order.id, seller, { name: person.name, email: person.email, phone: person.phone, company: "Acme Co." });
  assert.ok(placed.person && placed.organization);
  assert.deepEqual(await crm.placeSale(order.id, seller, { ...person, company: "ACME co." }), placed, "again changes nothing");
  assert.equal(count("crm_parties", "kind='person'"), 1); assert.equal(count("crm_parties", "kind='organization'"), 1); assert.equal(count("crm_relations"), 1);
  const second = await links.recordOrder(seller, { trip: "river-day", option: 0, date: "2030-01-15", guests: 2, ...person, company: "Acme Co." }, "Nok P.");
  assert.equal(await links.anyDayOrder(second.id), false, "a website trip still closes with its travel date");
  assert.equal((await crm.placeSale(second.id, seller, { party: placed.person, name: "Pim", email: "pim.work@example.com", phone: "", company: "" })).person, placed.person, "the customer Sales picked");
  assert.equal(count("crm_parties", "kind='person'"), 1);

  // 7. Each trip's questions: checked when saved, the default for trips without their own, and one editor at a time.
  const q = load(path.resolve("lib/website/trip-questions.ts")), store = load(path.resolve("lib/website/trip-questions-store.ts"));
  const choice = [{ id: "opta1", en: "Red", th: "แดง" }, { id: "optb2", en: "Blue", th: "" }];
  const set = { hide: ["health", "bogus"], questions: [
    { id: "size", type: "single", label: { en: "Shirt size", th: "ขนาดเสื้อ" }, required: true, per: "person", options: choice },
    { id: "tags", type: "multi", label: { en: "Interests", th: "" }, per: "booking", options: choice },
    { id: "when", type: "date", label: { en: "", th: "วันเกิด" }, per: "person" },
    { id: "pick", type: "long", label: { en: "Pick-up <point>", th: "" }, required: true, per: "booking" },
    { id: "many", type: "number", label: { en: "Rooms", th: "" }, per: "booking" }, { id: "sure", type: "yesno", label: { en: "First visit?", th: "" }, per: "booking" }] };
  for (const [bad, message] of [[{ questions: [{ id: "x1x1", type: "file", label: { en: "a" } }] }, /kind of answer/], [{ questions: [{ id: "x1x1", type: "short", label: {} }] }, /write the question/], [{ questions: [{ id: "x1x1", type: "single", label: { en: "a" }, options: choice.slice(1) }] }, /two choices/], [{ questions: [{ id: '"><i', type: "short", label: { en: "a" } }] }, /could not be read/], [{ questions: Array.from({ length: 31 }, (_, n) => ({ id: "id" + (100 + n), type: "short", label: { en: "a" } })) }, /up to 30/]])
    await assert.rejects(store.saveSet(seller, "river-day", bad, 0), message);
  assert.deepEqual(await store.questionsFor("river-day"), { questions: [], hide: [] });
  await store.saveSet(seller, "*", { questions: [set.questions[4]], hide: [] }, 0);
  assert.equal((await store.questionsFor("river-day")).questions[0].id, "many", "the default until the trip has its own");
  const kept = await store.saveSet(seller, "river-day", set, 0);
  assert.equal(kept.revision, 1); assert.deepEqual(kept.hide, ["health"]); assert.equal((await store.questionsFor("private")).questions.length, 1);
  await assert.rejects(store.saveSet(seller, "river-day", set, 0), /Someone else/);
  assert.equal((await store.saveSet(seller, "river-day", set, 1)).revision, 2); await assert.rejects(store.saveSet(seller, "river-day", set, 1), /Someone else/);
  await assert.rejects(store.saveSet(seller, "../x", set, 0), /Choose a trip/);

  // 8. The answers: checked on the server, tied to the right traveller, kept with the question as it was asked.
  const travellers = load(path.resolve("lib/website/travellers.ts")), mine = await store.questionsFor("river-day");
  const good = [["row", "0"], ["first", "Ann"], ["last", "A"], ["row", "4"], ["first", ""], ["last", ""], ["row", "7"], ["first", "Bob"], ["last", "B"], ["email", "ann@example.com"], ["phone", "0812345678"], ["agree", "yes"], ["consent", "yes"], ["terms", "yes"],
    ["qp_0_size", "opta1"], ["qp_7_size", "optb2"], ["qp_7_when", "1990-02-03"], ["qb_tags", "opta1"], ["qb_tags", "optb2"], ["qb_pick", "Hotel\r\nLobby"], ["qb_sure", "yes"]];
  const saved = travellers.validateTravellers(form(good), mine);
  assert.deepEqual(saved.people.map((p) => [p.first, p.answers.map((a) => a.value).join("|")]), [["Ann", "Red"], ["Bob", "Blue|1990-02-03"]], "an empty row between them moves nobody's answers");
  assert.ok(!JSON.stringify(saved.people).includes('"row"'));
  assert.deepEqual(saved.answers.map((a) => [a.label, a.value]), [["Interests", "Red, Blue"], ["Pick-up <point>", "Hotel\nLobby"], ["First visit?", "Yes"]]);
  const swap = (name, value) => form([...good.filter(([key]) => key !== name), ...(value === null ? [] : [[name, value]])]);
  for (const [name, value, message] of [["qb_pick", null, /Please answer/], ["qp_7_size", null, /Please answer/], ["qp_0_size", "optzz", /from the list/], ["qp_7_when", "1990-02-31", /Enter a date/], ["qb_many", "two", /Enter a number/], ["qb_pick", "x".repeat(1001), /too long/]])
    assert.throws(() => travellers.validateTravellers(swap(name, value), mine), (error) => error instanceof q.AnswerError && message.test(error.message), name);
  assert.ok(travellers.validateTravellers(form(good.filter(([key]) => !key.startsWith("q")))).people.length === 2, "a trip without questions is as before");
  const rendered = load(path.resolve("lib/website/traveller-form.ts")).renderTravellerForm({ base: "", origin: "https://www.localalike.com", lang: "en", thai: false, today: "2026-12-31", settings: CONTACT, site: { ...load(path.resolve("lib/website/model.ts")).seedSite(), trips: [TRIP] } }, { id: second.id, slug: "river-day", title: "River day", day: "2030-01-15", quantity: 2, option: "", payment: "paid", handling: "new", email: "", phone: "" }, { form: saved, stored: true, notice: "", ask: mine });
  assert.ok(rendered.includes('name="qp_0_size"') && rendered.includes('name="qp_1_size"') && rendered.includes("Pick-up &lt;point&gt;"));
  assert.ok(!rendered.includes('name="health"') && rendered.includes('name="diet"'), "a built-in question left out is not shown");

  // 9. Going back to the default removes the trip's own questions (renaming a trip: tests/slug-move.cjs).
  await assert.rejects(store.resetSet("river-day", 1), /Someone else/);
  assert.equal((await store.resetSet("river-day", 2)).own, false); assert.equal((await store.questionsFor("river-day")).questions[0].id, "many");

  // 10. The report: Stripe is copied once, then only asked for what is new.
  const report = load(path.resolve("lib/finance/stripe-sales.ts")), DAY = 86400, T = Date.parse("2026-11-30T16:30:00Z") / 1000, key = "sk_test_" + "a".repeat(24);
  let n = 0;
  const line = (at, type, amount, intent, who = {}) => ({ id: "txn_" + String(++n).padStart(8, "0"), type, amount, fee: type === "charge" ? 100 : 0, net: amount - (type === "charge" ? 100 : 0), currency: "thb", created: at, available_on: at, description: who.about || "", source: intent ? { payment_intent: intent, billing_details: { name: who.name, email: who.email }, payment_method_details: { type: "card" } } : "po_x" });
  stripe.ledger = [line(T, "charge", 5000, "pi_outside1", { name: '=HYPERLINK("x")', email: "walkin@example.com", about: "Terminal" }), line(T + 7200, "charge", 12000050, "pi_salesown1"), line(T + 9000, "refund", -2000, "pi_outside1"), line(T + 9100, "payout", -1000, "")];
  for (let i = 0; i < 9; i++) stripe.ledger.push(line(T - DAY * (i + 5), "charge", 100, "pi_oldpayment" + i));
  stripe.pageSize = 2;
  const first = await report.syncSales("test", key);
  assert.equal(first.more, true, "a long history comes in parts"); assert.equal((await report.lastSync("test")).unfinished, true);
  let more = true, added = first.added; while (more) { const part = await report.syncSales("test", key); more = part.more; added += part.added; }
  assert.equal(added, 12, "every sale and refund once; bank transfers are not sales");
  assert.equal(new Set(stripe.asked.map((item) => item.after)).size, stripe.asked.length, "no page is read twice");
  stripe.pageSize = 100; stripe.asked.length = 0;
  stripe.ledger.push(line(T + DAY * 3, "charge", 700, "pi_newpayment1"));
  assert.deepEqual(await report.syncSales("test", key), { added: 1, more: false });
  assert.equal(stripe.asked.length, 1); assert.equal(stripe.asked[0].since, T + 9100 - DAY, "only from the day before the last line");
  assert.equal((await report.syncSales("test", key)).added, 0);

  const filter = (query) => report.readFilter(new URLSearchParams(query), "test"), asked0 = stripe.asked.length;
  const all = await report.salesReport(filter(""), 0), outside = await report.salesReport(filter("source=outside&from=2026-11-30&to=2026-12-01"), 0);
  assert.equal(all.total, 13); assert.equal(stripe.asked.length, asked0, "opening the report never asks Stripe");
  const bySale = all.rows.find((row) => row.intent === "pi_salesown1");
  assert.deepEqual([bySale.source, bySale.seller, bySale.trip, bySale.customer, bySale.company], ["sales", "Nok P.", "Outing for Acme", person.name, "Acme Co."]);
  assert.deepEqual([outside.totals[0].paid, outside.totals[0].refunded, outside.totals[0].sales, outside.total], [5000, -2000, 1, 2], "a refund stays with its payment");
  assert.deepEqual(all.months.filter((row) => row.month >= "2026-11").map((row) => row.month), ["2026-12", "2026-11"]);
  assert.equal((await report.salesReport(filter("from=2026-11-30&to=2026-11-30"), 0)).total, 1, "days are Bangkok days");
  assert.equal((await report.salesReport(filter("q=terminal"), 0)).total, 1); assert.equal((await report.salesReport(report.readFilter(new URLSearchParams(), "live"), 0)).total, 0, "test and live never mix");
  await report.noteSale(seller, "test", { intent: "pi_outside1", trip: "Booth sale", seller: "Mai", customer: "", note: "" });
  assert.deepEqual((await report.salesReport(filter("q=booth"), 0)).rows.map((row) => row.seller), ["Mai", "Mai"]);
  await assert.rejects(report.noteSale(seller, "test", { intent: "pi_salesown1", trip: "x" }), /belongs to a booking/); await assert.rejects(report.noteSale(seller, "test", { intent: "pi_missing1" }), /not found/);
  const csv = await report.salesCsv(filter("source=outside"));
  assert.ok(csv.startsWith("\uFEFF")); assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`), "a name cannot run as a formula"); assert.ok(csv.includes('"-20"'), "a refund stays a number");

  // 11. Test money never becomes a customer; real payments outside the website do, once, without amounts.
  assert.equal(await crm.placePayers(), 0);
  db.prepare("UPDATE stripe_sales SET mode='live' WHERE intent='pi_outside1'").run();
  assert.equal(await crm.placePayers(), 1); assert.equal(await crm.placePayers(), 0);
  assert.equal(count("crm_contact_points", "value='walkin@example.com'"), 1);

  // 12. Who may open what.
  const money = fs.readFileSync("app/api/finance/stripe-sales/route.ts", "utf8"), ask2 = fs.readFileSync("app/api/website/questions/route.ts", "utf8");
  assert.match(money, /if \(!finance\.view && !admin\) throw/); assert.equal(money.split("await who()").length - 1, 2, "reading and writing both check");
  assert.match(ask2, /await access\(true\)/); assert.match(ask2, /headers\.get\("origin"\) !== new URL\(request\.url\)\.origin/);
  console.log("PASS staff sales: own trips and qt.localalike.com links payable again and again, one open Stripe page at a time, the paying browser gets the booking, no customer details on the page, qt answers nothing else, customer and company kept once, trip questions checked on the server, Stripe copied once and then only what is new.");
})().catch((error) => { console.error(error); process.exitCode = 1; });
