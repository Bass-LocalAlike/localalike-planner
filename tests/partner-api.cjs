// The partner API end to end: tokens, prices, seats, holds, payment, contracts and what one partner can see.
// Synthetic data only. The database is in memory and Stripe is a stand-in that records what was asked.
const ts = require("typescript"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict"), { DatabaseSync } = require("node:sqlite");
const sql = new DatabaseSync(":memory:");
// D1 runs a batch as one transaction, one after another; so does this stand-in.
let line = Promise.resolve();
const stmt = (q, args = []) => ({
  bind: (...v) => stmt(q, v), q, args,
  first: async (column) => { await line; const row = sql.prepare(q).get(...args); return column ? row?.[column] ?? null : row || null; },
  all: async () => { await line; return { results: sql.prepare(q).all(...args).map((r) => ({ ...r })) }; },
  run: async () => { await line; return { meta: { changes: Number(sql.prepare(q).run(...args).changes) } }; },
});
const db = { prepare: (q) => stmt(q), batch: (list) => { const job = line.then(() => { sql.exec("BEGIN"); try { const out = list.map((s) => { const found = sql.prepare(s.q); if (/^\s*select/i.test(s.q)) return { results: found.all(...s.args), meta: { changes: 0 } }; return { results: [], meta: { changes: Number(found.run(...s.args).changes) } }; }); sql.exec("COMMIT"); return out; } catch (e) { sql.exec("ROLLBACK"); throw e; } }); line = job.then(() => undefined, () => undefined); return job; } };
const base = { published: true, images: [], description: "", place: "", region: "", currency: "THB", bookingUrl: "", rates: [], priceFrom: 0, order: 1, kind: "Join tour" };
const TRIPS = [
  { ...base, slug: "river-day", title: "River day", booking: "online", perPerson: true, options: [{ label: "Any day", price: 1500 }] },
  { ...base, slug: "hill-tour", title: "Hill tour", booking: "online", perPerson: true, options: [{ label: "9-11 January 2030", price: 5000 }, { label: "13-15 February 2030", price: 5500 }] },
  { ...base, slug: "family-farm", title: "Family farm", booking: "online", perPerson: true, options: [{ label: "Any day", price: 900 }], rates: [{ label: "Adult", price: 900 }, { label: "Child", price: 400 }] },
  { ...base, slug: "ask-us", title: "Ask us", booking: "enquiry", perPerson: true, options: [{ label: "Any day", price: 1500 }] },
  { ...base, slug: "not-switched-on", title: "Not on", booking: "online", perPerson: true, options: [{ label: "Any day", price: 1500 }] },
];
const stubs = {
  "server-only": {}, "cloudflare:workers": { env: { DB: db } },
  [path.resolve("lib/cache-version.ts")]: { changed: async () => {}, versionOf: async () => null },
  [path.resolve("lib/secure-value.ts")]: { encryptValue: async (v) => "sealed:" + v, decryptValue: async (v) => v.slice(7) },
  [path.resolve("lib/website/store.ts")]: { publicSite: async () => ({ site: { trips: TRIPS, settings: { contact: { email: "hello@example.test", phone: "", address: "" } } }, live: true }), readDocs: async () => [] },
};
const cache = new Map();
function load(file) {
  if (stubs[file]) return stubs[file];
  if (cache.has(file)) return cache.get(file);
  const out = {}; cache.set(file, out);
  new Function("exports", "require", ts.transpile(fs.readFileSync(file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }))(out, (name) => stubs[name] || (name.startsWith("@/") ? resolve(path.resolve(name.slice(2))) : name.startsWith(".") ? resolve(path.resolve(path.dirname(file), name)) : require(name)));
  return out;
}
function resolve(target) {
  if (target.endsWith(".json")) return require(target);
  for (const end of [".ts", ".tsx"]) if (fs.existsSync(target + end)) return load(target + end);
  return load(path.join(target, "index.ts"));
}
const lib = (name) => load(path.resolve("lib/" + name + ".ts"));
process.env.STRIPE_SECRET_KEY = "sk_test_" + "a".repeat(24);
process.env.STRIPE_WEBHOOK_SECRET = "whsec_" + "b".repeat(24);
const stripe = { created: 0, expired: [], answer: "expired" };
global.fetch = async (url, init = {}) => {
  const address = String(url);
  if (address.endsWith("/v1/checkout/sessions") && init.method === "POST") { const id = "cs_test_" + ++stripe.created; return new Response(JSON.stringify({ id, url: "https://checkout.stripe.com/c/" + id })); }
  if (/\/expire$/.test(address)) { stripe.expired.push(address.split("/").at(-2)); return new Response(JSON.stringify({ status: stripe.answer })); }
  if (address.startsWith("https://cloudflare-dns.com/dns-query?name=shop.example.test")) return new Response(JSON.stringify({ Answer: address.endsWith("type=A") ? [{ type: 1, data: "192.0.2.9" }] : [] }));
  throw new Error("Unexpected request: " + address);
};
// The clock can be moved, so a hold ends without waiting for it.
const RealDate = Date; let shift = 0;
global.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + shift); } static now() { return RealDate.now() + shift; } };
const minutes = (n) => { shift += n * 60_000; };

(async () => {
  const store = lib("partner-api/store"), http = lib("partner-api/http"), orders = lib("website/orders"), live = lib("projects/trip-live-seats"), links = lib("projects/trip-links-store"), payLinks = lib("website/pay-links"), office = lib("partner-api/bookings"), window10 = lib("website/payment-window"), model = lib("partner-api/model");
  sql.exec("CREATE TABLE tour_partners(email TEXT PRIMARY KEY,audience TEXT NOT NULL,expires TEXT NOT NULL); CREATE TABLE tour_programs(slug TEXT PRIMARY KEY,record TEXT,revision INTEGER,published INTEGER)");
  const ME = "owner@example.test", uuid = () => crypto.randomUUID();
  const person = (name) => ({ sub: "sub" + name, email: name + "@example.test", name });
  const register = (name) => store.join(person(name), { business: name + " travel", contact: name, terms: store.TERMS_VERSION });
  let forms = 0;
  const token = async (account, mode = "live", more = {}) => store.makeToken(ME, await store.accountById(account.id), { name: "Main", mode, book: true, days: 365, form: "form-" + ++forms, ...more });
  const call = async (key, method, where, body, headers = {}) => {
    const response = await http.handle(new Request("https://partners.localalike.com/api/v1" + where, { method, headers: { ...(key ? { authorization: "Bearer " + key } : {}), "octo-capabilities": "octo/pricing", ...(body ? { "content-type": "application/json" } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined }));
    return { status: response.status, headers: response.headers, body: await response.json() };
  };
  const good = async (...a) => { const r = await call(...a); assert.equal(r.status, 200, a[1] + " " + a[2] + " " + JSON.stringify(r.body)); return r.body; };
  const bad = async (code, status, ...a) => { const r = await call(...a); assert.deepEqual([r.body.error, r.status], [code, status], a[2] + " " + JSON.stringify(r.body)); assert.ok(r.body.errorMessage); return r.body; };
  const order = (id) => sql.prepare("SELECT * FROM website_orders WHERE id=?").get(id);
  const count = () => sql.prepare("SELECT count(*) n FROM website_orders").get().n;
  await orders.orderTable();

  // ---- Joining and tokens ----
  await assert.rejects(store.join(person("ann"), { business: "Ann", contact: "Ann" }), /terms/);
  const ann = await register("ann"), ben = await register("ben");
  assert.equal(ann.kind, "direct"); assert.equal(ann.status, "active", "paying through us needs no approval");
  assert.equal((await store.join(person("ann"), { business: "Again", contact: "A", terms: store.TERMS_VERSION })).id, ann.id, "one account for a person");
  const liveA = await token(ann), testA = await token(ann, "test"), liveB = await token(ben), readA = await token(ann, "live", { book: false });
  assert.match(liveA, /^la_live_[A-Za-z0-9_-]{43}$/); assert.match(testA, /^la_test_/);
  const dump = () => JSON.stringify(["partner_api_tokens", "partner_api_log", "partner_api_changes", "partner_api_accounts"].map((t) => sql.prepare("SELECT * FROM " + t).all()));
  assert.ok(!dump().includes(liveA), "a token is never stored");
  assert.equal(await store.makeToken(ME, ann, { name: "Main", mode: "live", form: "form-1" }), null, "the same form makes nothing and shows nothing");
  await bad("UNAUTHORIZED", 401, "", "GET", "/products");
  for (const wrong of ["nope", "la_live_" + "x".repeat(43), liveA + "x"]) await bad("FORBIDDEN", 403, wrong, "GET", "/products");
  await bad("FORBIDDEN", 403, readA, "POST", "/bookings", {});

  // ---- What is on sale ----
  assert.deepEqual(await good(liveA, "GET", "/products"), [], "nothing is on sale until the team switches it on");
  for (const slug of ["river-day", "hill-tour", "family-farm", "ask-us"]) await store.setTrip(ME, slug, true);
  const products = await good(liveA, "GET", "/products");
  assert.deepEqual(products.map((p) => p.id).sort(), ["family-farm", "hill-tour", "river-day"], "enquiry-only and switched-off trips are not listed");
  const river = products.find((p) => p.id === "river-day"), hill = products.find((p) => p.id === "hill-tour"), farm = products.find((p) => p.id === "family-farm");
  assert.equal(hill.options.length, 1, "the same option on two dates is one option");
  assert.deepEqual([river.options[0].units[0].pricingFrom[0].retail, river.options[0].units[0].pricingFrom[0].net], [150000, null], "a partner that pays through us sees the public price only");
  assert.deepEqual(farm.options[0].units.map((u) => u.type), ["ADULT", "CHILD"]);
  await bad("INVALID_PRODUCT_ID", 400, liveA, "GET", "/products/not-switched-on"); await bad("INVALID_PRODUCT_ID", 400, liveA, "GET", "/products/ask-us");
  const plain = (await call(liveA, "GET", "/products/river-day", undefined, { "octo-capabilities": "" })).body;
  assert.equal(plain.options[0].units[0].pricingFrom, undefined, "prices only when asked for");
  // A rule about who may sell a trip includes the API.
  await lib("promotions/channels").rules(); await lib("promotions/channels").setRule("family-farm", ["someone@example.test"]);
  await bad("INVALID_PRODUCT_ID", 400, liveA, "GET", "/products/family-farm");
  await lib("promotions/channels").setRule("family-farm", null);

  // ---- Seats and prices ----
  const DAY = "2030-01-09";
  await live.setLiveSeats("hill-tour", true, ME);
  await links.addDeparture({ projectId: "PRJ1", tripSlug: "hill-tour", date: DAY, seatsMax: 2, seatsMin: 1, deadline: "2030-01-05" }, ME);
  const hillAsk = { productId: "hill-tour", optionId: hill.options[0].id, localDateStart: "2030-01-01", localDateEnd: "2030-02-28" }, unit = hill.options[0].units[0].id;
  assert.equal((await good(liveA, "POST", "/availability", hillAsk))[0].status, "CLOSED", "a draft departure is not on sale");
  await links.updateDeparture("PRJ1", { stage: "active" }, 1, ME);
  let days = await good(liveA, "POST", "/availability", { ...hillAsk, units: [{ id: unit, quantity: 2 }] });
  assert.deepEqual(days.map((d) => [d.id, d.status, d.vacancies]), [[DAY, "AVAILABLE", 2], ["2030-02-13", "FREESALE", null]], "a date with no seat number is sold freely, never with an invented one");
  assert.equal(days[0].pricing.retail, 1000000);
  assert.equal((await good(liveA, "POST", "/availability", { ...hillAsk, units: [{ id: unit, quantity: 3 }] }))[0].status, "SOLD_OUT");
  const riverAsk = { productId: "river-day", optionId: river.options[0].id };
  assert.equal((await good(liveA, "POST", "/availability/calendar", { ...riverAsk, localDateStart: "2030-03-01", localDateEnd: "2030-03-31" })).length, 31);
  await bad("BAD_REQUEST", 400, liveA, "POST", "/availability", { ...riverAsk, localDateStart: "2030-01-01", localDateEnd: "2031-01-01" });
  await bad("INVALID_OPTION_ID", 400, liveA, "POST", "/availability", { ...hillAsk, optionId: "x" });
  const farmPrice = await good(liveA, "POST", "/availability", { productId: "family-farm", optionId: farm.options[0].id, availabilityIds: ["2030-03-01"], units: farm.options[0].units.map((u, i) => ({ id: u.id, quantity: 2 - i })) });
  assert.equal(farmPrice[0].pricing.retail, 220000, "two adults and a child");

  // ---- The last seat, bought twice at once ----
  const want = (n, more = {}) => ({ uuid: uuid(), productId: "hill-tour", optionId: hill.options[0].id, availabilityId: DAY, unitItems: Array.from({ length: n }, () => ({ unitId: unit })), ...more });
  const first = await good(liveA, "POST", "/bookings", want(1));
  assert.equal(first.status, "ON_HOLD"); assert.equal(order(first.id).payment, "pending"); assert.match(order(first.id).attribution, /^\{"source":"partner-api"/);
  const race = await Promise.all([call(liveA, "POST", "/bookings", want(1)), call(liveB, "POST", "/bookings", want(1)), call(liveB, "POST", "/bookings", want(1))]);
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 400, 400], "one buyer gets the last seat");
  assert.equal(sql.prepare("SELECT sum(quantity) n FROM website_orders WHERE trip_slug='hill-tour' AND payment='pending'").get().n, 2);
  assert.equal(sql.prepare("SELECT count(*) n FROM partner_api_bookings").get().n, 2, "a refused booking leaves nothing behind");
  assert.equal((await good(liveA, "POST", "/availability", hillAsk))[0].status, "SOLD_OUT");

  // ---- The same uuid again ----
  const river1 = (more = {}) => ({ uuid: uuid(), ...riverAsk, availabilityId: "2030-03-05", unitItems: [{ unitId: "unit_traveller" }], ...more }), again = river1(), before = count();
  const twice = await Promise.all([good(liveA, "POST", "/bookings", again), good(liveA, "POST", "/bookings", again)]);
  assert.equal(twice[0].id, twice[1].id); assert.equal((await good(liveA, "POST", "/bookings", again)).id, twice[0].id); assert.equal(count(), before + 1, "one booking for one uuid");
  await bad("UNPROCESSABLE_ENTITY", 400, liveA, "POST", "/bookings", { ...again, availabilityId: "2030-03-06" });
  assert.notEqual((await good(liveB, "POST", "/bookings", again)).id, twice[0].id, "another partner's uuid is its own");
  await bad("INVALID_UNIT_ID", 400, liveA, "POST", "/bookings", river1({ unitItems: [{ unitId: "x" }] })); await bad("INVALID_AVAILABILITY_ID", 400, liveA, "POST", "/bookings", river1({ availabilityId: "2020-01-01" }));

  // ---- One partner never sees another's ----
  for (const [method, end, body] of [["GET", ""], ["PATCH", "", { notes: "x" }], ["POST", "/confirm", { contact: { fullName: "X Y", emailAddress: "x@example.test" } }], ["POST", "/extend", {}], ["POST", "/cancel", {}]]) await bad("INVALID_BOOKING_UUID", 400, liveB, method, "/bookings/" + first.uuid + end, body);
  assert.deepEqual(await good(liveB, "GET", "/bookings?supplierReference=" + first.id), []);
  assert.equal((await good(liveA, "GET", "/bookings?supplierReference=" + first.id)).length, 1); await bad("BAD_REQUEST", 400, liveA, "GET", "/bookings");
  await bad("INVALID_BOOKING_UUID", 400, testA, "GET", "/bookings/" + first.uuid);

  // ---- Paying through us: never confirmed without the payment ----
  const contact = { firstName: "Mali", lastName: "Example", emailAddress: "Mali@Example.test", phoneNumber: "+66800000000" };
  await bad("BAD_REQUEST", 400, liveA, "POST", `/bookings/${first.uuid}/confirm`, { contact: { firstName: "Mali" } });
  const waiting = await good(liveA, "POST", `/bookings/${first.uuid}/confirm`, { contact, resellerReference: "ANN-1" });
  assert.equal(waiting.status, "PENDING"); assert.equal(waiting.utcConfirmedAt, null); assert.match(waiting.localalike.paymentUrl, /^https:\/\/www\.localalike\.com\/pay\/[\w-]{32}$/); assert.equal(waiting.localalike.amountOwed, 0);
  assert.equal(order(first.id).payment, "pending"); assert.equal(order(first.id).customer_email, "mali@example.test"); assert.equal(waiting.utcExpiresAt, first.utcExpiresAt);
  assert.equal((await good(liveA, "POST", `/bookings/${first.uuid}/confirm`, { contact })).localalike.paymentUrl, waiting.localalike.paymentUrl, "confirming again gives the same link");
  const opened = await payLinks.payWithLink(waiting.localalike.paymentUrl.split("/").at(-1), "", () => "f".repeat(32), "https://www.localalike.com", "");
  assert.equal(opened.url, "https://checkout.stripe.com/c/cs_test_1");
  assert.equal(await orders.applyPaymentEvent({ orderId: first.id, session: "cs_test_1", outcome: "paid", amount: 500000, currency: "thb", paymentIntent: "pi_1" }), "paid");
  const paid = await good(liveA, "GET", "/bookings/" + first.uuid);
  assert.equal(paid.status, "CONFIRMED"); assert.equal(paid.cancellable, false); assert.equal(paid.localalike.paymentUrl, null);
  await bad("UNPROCESSABLE_ENTITY", 400, liveA, "POST", `/bookings/${first.uuid}/cancel`, { reason: "Ill" });
  assert.equal(order(first.id).payment, "paid"); assert.notEqual(order(first.id).handling, "cancelled", "a paid booking is not cancelled by the partner");
  assert.ok((await good(liveA, "GET", "/bookings/" + first.uuid)).localalike.utcCancellationRequestedAt); assert.equal((await office.officeBookings(ann.id))[0].cancelRequested, true);

  // ---- Changing, extending and cancelling a hold ----
  const held = twice[0].uuid;
  assert.equal((await good(liveA, "PATCH", "/bookings/" + held, { resellerReference: "ANN-2", notes: "Vegetarian" })).notes, "Vegetarian"); assert.equal(order(twice[0].id).customer_note, "Vegetarian");
  await bad("UNPROCESSABLE_ENTITY", 400, liveA, "PATCH", "/bookings/" + held, { availabilityId: "2030-03-06" });
  assert.equal((await good(liveA, "POST", `/bookings/${held}/extend`, { expirationMinutes: 60 })).utcExpiresAt, twice[0].utcExpiresAt, "a hold the traveller pays for keeps its ten minutes");
  assert.equal((await good(liveA, "POST", `/bookings/${held}/cancel`, { reason: "Changed" })).status, "CANCELLED"); assert.equal(order(twice[0].id).handling, "cancelled");
  assert.equal((await good(liveA, "POST", `/bookings/${held}/cancel`)).status, "CANCELLED"); await bad("UNPROCESSABLE_ENTITY", 400, liveA, "POST", `/bookings/${held}/confirm`, { contact });
  // The payment page closes before the booking is cancelled; one that was just paid is not cancelled.
  const last = race.find((r) => r.status === 200).body, lastKey = order(last.id).attribution.includes("ann") ? liveA : liveB;
  const url = (await good(lastKey, "POST", `/bookings/${last.uuid}/confirm`, { contact })).localalike.paymentUrl;
  await payLinks.payWithLink(url.split("/").at(-1), "", () => "e".repeat(32), "https://www.localalike.com", "");
  stripe.answer = "complete"; await bad("UNPROCESSABLE_ENTITY", 400, lastKey, "POST", `/bookings/${last.uuid}/cancel`, {}); assert.notEqual(order(last.id).handling, "cancelled");
  stripe.answer = "expired"; assert.equal((await good(lastKey, "POST", `/bookings/${last.uuid}/cancel`, {})).status, "CANCELLED"); assert.equal(stripe.expired.at(-1), "cs_test_2");
  assert.equal((await good(liveA, "POST", "/availability", hillAsk))[0].vacancies, 1, "the seat is back");

  // ---- An ended hold ----
  const late = await good(liveA, "POST", "/bookings", want(1)); minutes(11);
  await bad("UNPROCESSABLE_ENTITY", 400, liveA, "POST", `/bookings/${late.uuid}/confirm`, { contact });
  const ended = await good(liveA, "GET", "/bookings/" + late.uuid); assert.equal(ended.status, "EXPIRED"); assert.equal(ended.cancellable, false); assert.equal(order(late.id).handling, "cancelled");
  assert.equal((await good(liveB, "POST", "/availability", hillAsk))[0].vacancies, 1, "its seat is free for the next buyer");

  // ---- A cap on open holds ----
  for (let i = 0; i < office.OPEN_HOLDS.direct; i++) await good(liveB, "POST", "/bookings", river1());
  assert.match((await bad("UNPROCESSABLE_ENTITY", 400, liveB, "POST", "/bookings", river1())).errorMessage, /open holds/);
  minutes(11); assert.equal((await window10.closeLateBookings()).cancelled.length, office.OPEN_HOLDS.direct + 1, "the sweep closes them");

  // ---- A contract: approved by an Admin, own prices, confirmed without paying ----
  await assert.rejects(store.approveContract(ME, ben.id, { org: "hotel@example.test" }), /reseller/);
  sql.prepare("INSERT INTO tour_partners VALUES ('hotel@example.test','Hotel','2031-01-01')").run();
  await store.approveContract(ME, ben.id, { org: "hotel@example.test", credit: "4000" });
  const deal = await good(liveB, "POST", "/bookings", river1({ unitItems: [{ unitId: "unit_traveller" }, { unitId: "unit_traveller" }], expirationMinutes: 25 }));
  assert.equal(deal.pricing.net, 300000); minutes(12);
  assert.equal((await window10.closeLateBookings()).cancelled.includes(deal.id), false, "a longer contract hold outlives ten minutes");
  await assert.rejects(payLinks.payLink(ME, deal.id), /contract/);
  const done = await good(liveB, "POST", `/bookings/${deal.uuid}/confirm`, { contact, resellerReference: "BEN-1" });
  assert.equal(done.status, "CONFIRMED"); assert.equal(done.localalike.amountOwed, 300000); assert.equal(done.localalike.paymentUrl, null); assert.equal(order(deal.id).payment, "contract"); assert.equal(order(deal.id).paid_at, "", "no money has been received");
  const over = await good(liveB, "POST", "/bookings", river1());
  assert.match((await bad("UNPROCESSABLE_ENTITY", 400, liveB, "POST", `/bookings/${over.uuid}/confirm`, { contact })).errorMessage, /ceiling/); assert.equal(order(over.id).payment, "pending");
  // Two confirmations at once cannot pass the ceiling together.
  await store.approveContract(ME, ben.id, { org: "hotel@example.test", credit: "4500" }); const other = await good(liveB, "POST", "/bookings", river1());
  assert.deepEqual((await Promise.all([over, other].map((b) => call(liveB, "POST", `/bookings/${b.uuid}/confirm`, { contact })))).map((r) => r.status).sort(), [200, 400]);
  assert.equal((await store.listPartners()).find((p) => p.id === ben.id).owed, 450000);

  // ---- A contract booking takes its seats, and is never money received ----
  await store.approveContract(ME, ben.id, { org: "hotel@example.test", credit: "" });
  const seat = await good(liveB, "POST", "/bookings", want(1)); await good(liveB, "POST", `/bookings/${seat.uuid}/confirm`, { contact });
  const departure = (await links.departuresForTrip("hill-tour"))[0]; assert.deepEqual([departure.paid, departure.held, departure.contract, departure.left], [1, 0, 1, 0]);
  await bad("UNPROCESSABLE_ENTITY", 400, liveA, "POST", "/bookings", want(1));
  const revenue = sql.prepare("SELECT coalesce(sum(amount),0) n FROM website_orders WHERE payment='paid'").get().n; assert.equal(revenue, 500000, "only the paid booking is revenue");
  assert.equal(await orders.applyPaymentEvent({ orderId: seat.id, session: "cs_x", outcome: "paid", amount: 500000, currency: "thb", paymentIntent: "" }), "contract", "a payment notice never changes a contract booking");
  const trips = lib("website/delivery-model").buildTrips({ orders: sql.prepare("SELECT *,'' owner,'' source_kind,'' request_id FROM website_orders").all(), links: [], departures: [], types: { "hill-tour": "join" }, today: "2027-01-01" });
  const trip = trips.find((t) => t.slug === "hill-tour"); assert.deepEqual([trip.people, trip.amount], [2, 500000], "both travel, one has paid");
  assert.deepEqual((await orders.pageOrders({ filter: "paid" })).orders.map((o) => o.id), [first.id], "the paid list leaves contracts out");
  assert.ok((await orders.pageOrders({ filter: "partner" })).orders.some((o) => o.id === seat.id)); assert.ok((await orders.pageOrders({ filter: "open" })).orders.some((o) => o.id === seat.id));
  assert.equal((await good(liveB, "POST", `/bookings/${seat.uuid}/cancel`, {})).status, "CANCELLED"); assert.equal((await links.departuresForTrip("hill-tour"))[0].left, 1);
  // Inside the cutoff a contract booking becomes a request.
  const soon = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10), close = await good(liveB, "POST", "/bookings", river1({ availabilityId: soon })); await good(liveB, "POST", `/bookings/${close.uuid}/confirm`, { contact });
  assert.match((await bad("UNPROCESSABLE_ENTITY", 400, liveB, "POST", `/bookings/${close.uuid}/cancel`, {})).errorMessage, /cutoff/); assert.equal(order(close.id).handling, "new");
  // The contract ends with the reseller agreement, and prices with it.
  sql.prepare("UPDATE tour_partners SET expires='2020-01-01'").run(); await bad("FORBIDDEN", 403, liveB, "GET", "/products"); sql.prepare("UPDATE tour_partners SET expires='2031-01-01'").run();

  // ---- A test token changes nothing real ----
  const state = JSON.stringify(sql.prepare("SELECT * FROM website_orders").all()), asked = stripe.created + stripe.expired.length;
  const pretend = await good(testA, "POST", "/bookings", want(1)); assert.equal(pretend.testMode, true); assert.match(pretend.id, /^TEST-/);
  assert.equal((await good(testA, "POST", `/bookings/${pretend.uuid}/confirm`, { contact })).status, "PENDING"); shift += 11_000; assert.equal((await good(testA, "GET", "/bookings/" + pretend.uuid)).status, "CONFIRMED");
  const pretend2 = await good(testA, "POST", "/bookings", want(1)); assert.equal((await good(testA, "POST", `/bookings/${pretend2.uuid}/cancel`, {})).status, "CANCELLED");
  const pretend3 = await good(testA, "POST", "/bookings", want(1)); minutes(11); assert.equal((await good(testA, "GET", "/bookings/" + pretend3.uuid)).status, "EXPIRED");
  assert.equal(JSON.stringify(sql.prepare("SELECT * FROM website_orders").all()), state, "no real booking or seat"); assert.equal(stripe.created + stripe.expired.length, asked, "Stripe is never called");

  // ---- Replacing, revoking and suspending ----
  const mine = await store.listTokens(ann.id), old = mine.find((t) => t.last === liveA.slice(-4) && t.mode === "live" && t.scopes === "read,book"), next = await store.makeToken(ME, ann, { form: "replace-1", replaces: old.id });
  await good(liveA, "GET", "/supplier"); await good(next, "GET", "/supplier"); minutes(store.OVERLAP_HOURS * 60 + 1); await bad("FORBIDDEN", 403, liveA, "GET", "/supplier"); await good(next, "GET", "/supplier");
  assert.equal(await store.revokeToken(ME, ben.id, (await store.listTokens(ann.id)).find((t) => !t.revoked).id), false, "a partner cannot revoke another's token");
  for (const t of await store.listTokens(ann.id)) if (t.last === next.slice(-4)) await store.revokeToken(ME, ann.id, t.id);
  await bad("FORBIDDEN", 403, next, "GET", "/supplier");
  await store.setStatus(ME, ben.id, "suspended"); await bad("FORBIDDEN", 403, liveB, "GET", "/supplier"); await store.setStatus(ME, ben.id, "active"); await good(liveB, "GET", "/supplier");

  // ---- Limits, sizes, addresses and the record ----
  let limited; for (let i = 0; i <= store.LIMITS.book + 1; i++) limited = await call(liveB, "POST", "/bookings", {}); assert.equal(limited.status, 429); assert.equal(limited.headers.get("retry-after"), "60");
  await good(liveB, "GET", "/supplier"); minutes(1);
  await bad("BAD_REQUEST", 413, liveB, "POST", "/bookings", { notes: "x".repeat(30000) }); await bad("BAD_REQUEST", 404, liveB, "GET", "/nothing"); await bad("BAD_REQUEST", 405, liveB, "DELETE", "/products");
  const answer = await call(liveB, "GET", "/supplier"); assert.match(answer.headers.get("cache-control"), /no-store/); assert.equal(answer.headers.get("access-control-allow-origin"), null);
  assert.ok((await call(liveB, "GET", "/products/")).status === 200, "a slash at the end is fine");
  const log = JSON.stringify(sql.prepare("SELECT * FROM partner_api_log").all()); for (const secret of ["Mali", "mali@", "66800000000", "la_live_", "la_test_", first.uuid]) assert.ok(!log.includes(secret), "the record has no " + secret);
  assert.ok((await store.recentRequests({ errors: true })).every((r) => r.status >= 400));
  const spec = await (await http.handle(new Request("https://partners.localalike.com/api/v1/openapi.json"))).json(); assert.equal(spec.openapi, "3.1.0"); assert.equal(Object.values(spec.paths).flatMap((p) => Object.keys(p)).length, 12);
  for (const name of JSON.stringify(spec).matchAll(/#\/components\/schemas\/(\w+)/g)) assert.ok(spec.components.schemas[name[1]], name[1]);

  // ---- The partner site ----
  const site = lib("partner-api/site"), at = (where, init) => new Request("https://partners.localalike.com" + where, init);
  for (const [where, lang] of [["/", "th"], ["/", "en"], ["/docs", "th"], ["/docs", "en"], ["/terms", "th"], ["/account", "en"]]) { const html = await (await site.partnerPage(at(where, { headers: { cookie: "la-partner-lang=" + lang } }), where)).text(); assert.match(html, new RegExp(`<html lang="${lang}"`)); assert.doesNotMatch(html, /<script(?![^>]*src=)|\sstyle=|\son\w+=|undefined|\[object/); assert.equal(html.match(/<h1/g).length, 1); }
  assert.equal((await site.partnerPage(at("/x"), "/x")).status, 404);
  const session = store.sessionCookie(await store.signIn(person("ann"))).split(";")[0], post = (action, fields, headers = {}) => site.partnerPost(at("/api/partner-site/" + action, { method: "POST", headers: { origin: "https://partners.localalike.com", host: "partners.localalike.com", cookie: session + "; la-partner-lang=en", "content-type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams(fields) }), action);
  assert.equal((await post("token", {}, { origin: "https://evil.example" })).status, 403); assert.equal((await post("token", {}, { origin: "" })).status, 403);
  const fields = { name: "<b>Shop</b>", mode: "live", scope: "book", days: "90", form: "site-1" }, made = await post("token", fields), html = await made.text(), shown = /la_live_[A-Za-z0-9_-]{43}/.exec(html)[0];
  assert.match(made.headers.get("cache-control"), /no-store/); assert.ok(!html.includes("<b>Shop")); await good(shown, "GET", "/supplier"); assert.equal((await post("token", fields)).status, 303, "loading it again shows nothing");
  assert.ok(!(await (await site.partnerPage(at("/account", { headers: { cookie: session } }), "/account")).text()).includes(shown));
  // ---- Where a token works from: anywhere, listed addresses, or the servers a domain names ----
  const allow2 = lib("partner-api/allow"), annId = (await store.accountFor(person("ann"))).id, from2 = (ip) => ({ "cf-connecting-ip": ip });
  assert.equal(allow2.allowText("ip", "203.0.113.10, 203.0.113.0/24\n2001:db8::/32"), "203.0.113.10\n203.0.113.0/24\n2001:db8::/32"); assert.equal(allow2.allowText("domain", "https://Shop.Example.com/x"), "shop.example.com"); assert.equal(allow2.allowText("any", "1.2.3.4"), "");
  for (const [kind, bad] of [["ip", "0.0.0.0/0"], ["ip", "example.com"], ["ip", ""], ["domain", "not a domain"], ["domain", "203.0.113.10"]]) assert.throws(() => allow2.allowText(kind, bad), kind + " " + bad);
  const key2 = /la_live_[A-Za-z0-9_-]{43}/.exec(await (await post("token", { name: "Limited", mode: "live", scope: "read", days: "90", form: "site-2", env: "live", allowKind: "ip", allow: "203.0.113.0/24" })).text())[0], tokenId = (await store.listTokens(annId)).find((token) => token.name === "Limited").id;
  assert.equal((await call(key2, "GET", "/supplier", null, from2("203.0.113.77"))).status, 200);
  const far2 = await call(key2, "GET", "/supplier", null, from2("198.51.100.1")); assert.equal(far2.status, 403); assert.match(far2.body.errorMessage, /198\.51\.100\.1/);
  assert.equal((await call(key2, "GET", "/supplier")).status, 403, "a limited token needs an address to check");
  assert.equal((await post("allow", { id: tokenId, allowKind: "ip", allow: "nonsense", env: "live" })).status, 400);
  assert.equal((await post("allow", { id: tokenId, allowKind: "domain", allow: "shop.example.test", env: "live" })).status, 303);
  assert.equal((await call(key2, "GET", "/supplier", null, from2("192.0.2.9"))).status, 200, "the address the domain names"); assert.equal((await call(key2, "GET", "/supplier", null, from2("203.0.113.77"))).status, 403);
  assert.equal((await post("allow", { id: tokenId, allowKind: "any", allow: "" })).status, 303); assert.equal((await call(key2, "GET", "/supplier")).status, 200);
  await store.setAllow("x", "PA-nobody", tokenId, "ip", "198.51.100.1"); assert.equal((await call(key2, "GET", "/supplier")).status, 200, "another partner cannot change it");

  // ---- History: each system shows its own requests2 and bookings ----
  const mine2 = async (where) => (await site.partnerPage(at(where, { headers: { cookie: session + "; la-partner-lang=en" } }), where.split("?")[0])).text();
  const requests2 = await mine2("/account?env=live&view=requests"); assert.match(requests2, /GET \/supplier/); assert.match(requests2, /FORBIDDEN/); assert.match(requests2, /Limited/); assert.equal(requests2.match(/<h1/g).length, 1);
  assert.doesNotMatch(await mine2("/account?env=test&view=requests"), /Limited/);
  const back2 = async (to) => (await site.partnerGet(at("/api/partner-site/lang?to=th&back=" + encodeURIComponent(to)), "lang")).headers.get("location");
  assert.equal(await back2("/account?env=live&view=requests"), "/account?env=live&view=requests"); assert.equal(await back2("//evil.example"), "/"); assert.equal(await back2("/account?next=//evil.example"), "/account");

  // ---- Selling by link, without the API: the same seats and records as a live token ----
  const form2 = await mine2("/sell?trip=river-day"), sellDay = /name="day"[^>]*><option value="([\d-]+)"/.exec(form2)[1], unit2 = /name="qty-([^"]+)"/.exec(form2)[1], sellOption = /name="option" value="([^"]+)"/.exec(form2)[1], sale = uuid();
  assert.doesNotMatch(form2, /<script(?![^>]*src=)|\sstyle=|\son\w+=|undefined|\[object/); assert.match(await mine2("/sell"), /River day/); assert.doesNotMatch(await mine2("/sell"), /Not on|Ask us/);
  const sell2 = (fields) => post("sell", { form: sale, trip: "river-day", option: sellOption, day: sellDay, ["qty-" + unit2]: "2", firstName: "Mali", lastName: "Example", email: "mali@example.test", reference: "SELL-1", ...fields });
  assert.equal((await sell2({ ["qty-" + unit2]: "0" })).status, 400); assert.equal((await sell2({ email: "" })).status, 400);
  const sold2 = await sell2({}); assert.equal(sold2.status, 303); assert.equal(sold2.headers.get("location"), "/sell?done=" + sale); assert.equal((await sell2({})).status, 303, "the same form2 again makes no second booking");
  assert.equal(sql.prepare("SELECT count(*) n FROM partner_api_bookings WHERE reference='SELL-1'").get().n, 1); assert.equal(sql.prepare("SELECT quantity FROM website_orders WHERE id=(SELECT order_id FROM partner_api_bookings WHERE reference='SELL-1')").get().quantity, 2);
  const result2 = await mine2("/sell?done=" + sale); assert.match(result2, /Waiting for payment/); assert.match(result2, /\/pay\/[A-Za-z0-9_-]{20,}/); assert.match(await mine2("/account?env=live"), /SELL-1/); assert.doesNotMatch(await mine2("/account?env=test"), /SELL-1/);
  assert.equal((await site.partnerPage(at("/sell"), "/sell")).status, 303, "signed out");
  assert.equal((await post("signout", {})).status, 303); assert.equal(await store.signedIn(at("/", { headers: { cookie: session } })), null);

  // ---- An account the team made opens only for its verified address ----
  const added = await store.addPartner(ME, { email: "Kim@Example.test", business: "Kim", contact: "Kim" }); assert.equal(await store.accountFor(person("lee")), null); assert.equal((await store.accountFor(person("kim"))).id, added); assert.equal(await store.accountFor({ ...person("kim"), sub: "another" }), null);

  // ---- Small rules ----
  assert.equal(model.optionName("9-11 January 2027 · Single room"), "Single room"); assert.equal(model.optionName("Any day"), "Any day"); assert.equal(model.validDay("2027-02-30"), false);
  assert.equal(model.bookingStatus({ payment: "review", handling: "new", confirmed: "x", cancelled: "", expires: 0 }, 1), "PENDING", "a payment under review is not a confirmed booking");
  console.log("PASS partner API: tokens, products, live seats, last seat, repeated uuid, holds, payment, contracts and ceiling, isolation, test mode, limits, record, partner site, allowed addresses, history and selling by link.");
})().catch((error) => { console.error(error); process.exit(1); });
