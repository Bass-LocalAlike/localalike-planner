// A website booking not paid within ten minutes is cancelled and can no longer be paid.
// No network: the database is in memory and Stripe is a stand-in.
const ts = require("typescript"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const db = new (require("node:sqlite").DatabaseSync)(":memory:");
function prepare(sql, args = []) {
  const query = () => db.prepare(sql);
  return { bind: (...values) => prepare(sql, values), run: async () => ({ meta: query().run(...args) }), all: async () => ({ results: query().all(...args) }), first: async (column) => { const row = query().get(...args); return column && row ? row[column] : row; } };
}
const DB = { prepare, batch: async (list) => { const out = []; for (const item of list) out.push(await item.run()); return out; } };
const TRIP = { slug: "river-day", title: "River day", booking: "online", published: true, perPerson: true, options: [{ label: "Any day", price: 1500 }], rates: [] };
const stubs = {
  "server-only": {},
  "cloudflare:workers": { env: { DB } },
  [path.resolve("lib/secure-value.ts")]: { encryptValue: async (value) => "sealed:" + value, decryptValue: async (value) => value.slice(7) },
  [path.resolve("lib/website/store.ts")]: { publicSite: async () => ({ site: { trips: [TRIP], settings: {} }, live: true }) },
};
const cache = new Map();
function load(file) {
  if (stubs[file]) return stubs[file];
  if (cache.has(file)) return cache.get(file);
  const out = {};
  cache.set(file, out);
  new Function("exports", "require", ts.transpile(fs.readFileSync(file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }))(out, (name) => stubs[name] || (name.startsWith("@/") ? resolve(path.resolve(name.slice(2))) : name.startsWith(".") ? resolve(path.resolve(path.dirname(file), name)) : require(name)));
  return out;
}
function resolve(target) {
  if (target.endsWith(".json")) return require(target);
  for (const end of [".ts", ".tsx"]) if (fs.existsSync(target + end)) return load(target + end);
  return load(path.join(target, "index.ts"));
}
const lib = (name) => load(path.resolve(name));
process.env.STRIPE_SECRET_KEY = "sk_test_" + "a".repeat(24);
process.env.STRIPE_WEBHOOK_SECRET = "whsec_" + "b".repeat(24);
process.env.PLANNER_PUBLISH_SIGNING_KEY = "k".repeat(48);
const stripe = { created: [], closed: [], state: {} };
global.fetch = async (url, init = {}) => {
  const address = String(url), json = (body, status = 200) => new Response(JSON.stringify(body), { status });
  if (address.endsWith("/v1/checkout/sessions")) { const id = "cs_test_new" + stripe.created.length; stripe.created.push(new URLSearchParams(String(init.body))); return json({ id, url: "https://checkout.stripe.com/c/" + id }); }
  const [, session, expire] = /\/sessions\/(cs_test_\w+?)(\/expire)?$/.exec(address) || [];
  if (!session) throw new Error("Unexpected request: " + address);
  const state = stripe.state[session] || "open";
  if (state === "down") return json({}, 500);
  if (expire) { if (state !== "open") return json({ error: {} }, 400); stripe.closed.push(session); stripe.state[session] = "expired"; return json({ status: "expired" }); }
  return json({ status: state });
};

(async () => {
  const orders = lib("lib/website/orders.ts"), links = lib("lib/website/pay-links.ts"), unpaid = lib("lib/website/unpaid.ts"), rule = lib("lib/website/unpaid-rule.ts"), repay = lib("lib/website/repay.ts"), traveller = lib("lib/website/traveller.ts");
  const { requests } = lib("lib/website/requests.ts"), security = lib("lib/platform/scheduler-security.ts"), scheduler = lib("cloudflare/unpaid-orders-scheduler.ts"), route = lib("app/api/internal/unpaid-orders/route.ts");
  await requests(); await traveller.travellerDatabase();
  const DAY = "2030-01-15", me = "a".repeat(32), row = (id) => db.prepare("SELECT * FROM website_orders WHERE id=?").get(id);
  const age = (id, minutes) => db.prepare("UPDATE website_orders SET created_at=? WHERE id=?").run(new Date(Date.now() - minutes * 60_000).toISOString(), id);
  let made = 0;
  /** A booking made on the website `minutes` ago, with its payment page open. */
  async function book(minutes, session = true) {
    const id = orders.newOrderId("2026-12-27"), page = "cs_test_" + ++made;
    await orders.createOrder(id, TRIP, { quantity: 2, unitAmount: 150000, amount: 300000, currency: "thb", travelDate: DAY, optionLabel: "Any day" }, { name: "Pim", email: "pim@example.invalid", phone: "", note: "" });
    if (session) await orders.attachSession(id, page);
    await traveller.linkOrder(me, id); age(id, minutes);
    return [id, page];
  }
  const pay = (id, session) => orders.applyPaymentEvent({ orderId: id, session, outcome: "paid", amount: 300000, currency: "thb", paymentIntent: "pi_" + id });
  const again = (id) => repay.repayOrder(me, id, "https://www.localalike.com", "/t?order=", "/my-trips");

  // Ten minutes, not nine. The page is closed at Stripe and the seats are free again.
  const [early, earlyPage] = await book(9), [late, latePage] = await book(10.1);
  db.prepare("INSERT INTO website_travellers(order_id,data,updated) VALUES(?,'{}',1)").run(late);
  assert.equal(await orders.fitsDay(TRIP.slug, DAY, 1, 4), false);
  assert.deepEqual(await unpaid.sweepUnpaid(), { checked: 1, cancelled: 1 });
  assert.deepEqual([row(early).payment, row(early).handling], ["pending", "new"]);
  assert.deepEqual([row(late).payment, row(late).handling, row(late).handled_by], ["expired", "cancelled", rule.UNPAID_BY]);
  assert.deepEqual(stripe.closed, [latePage]); assert.equal(await orders.fitsDay(TRIP.slug, DAY, 2, 4), true);
  assert.equal(db.prepare("SELECT count(*) AS n FROM website_travellers").get().n, 0, "health and food notes are not kept");
  assert.deepEqual(await unpaid.sweepUnpaid(), { checked: 0, cancelled: 0 });

  // It cannot be paid again, from My trips or by a page that was being opened. A payment that still arrives is checked by the team.
  assert.equal(await again(late), "pay-late"); assert.equal(await orders.replaceSession(late, latePage, "cs_test_x"), false);
  assert.equal(await orders.applyPaymentEvent({ orderId: late, session: latePage, outcome: "expired", amount: 0, currency: "thb", paymentIntent: "" }), "expired"); assert.equal(row(late).handling, "cancelled");
  assert.equal(await pay(late, latePage), "review", "money is never lost, and never confirms a cancelled booking by itself");
  // Within the time a new page may open; it names the same deadline, not ten more minutes.
  const opened = await again(early); assert.equal(typeof opened, "object"); assert.equal(stripe.created.length, 1); assert.equal(stripe.closed.at(-1), earlyPage);
  const until = new Date(rule.payBy(row(early).created_at) + 7 * 3600_000).toISOString().slice(11, 16);
  assert.ok(stripe.created[0].get("custom_text[submit][message]").includes(until));
  // Pressed before the scheduler came by: refused, and cancelled there and then.
  age(early, 11);
  assert.equal(await orders.replaceSession(early, row(early).stripe_session, "cs_test_x"), false, "the write itself refuses a late one");
  assert.equal(await again(early), "pay-late"); assert.equal(row(early).handling, "cancelled"); assert.equal(stripe.created.length, 1);

  // The customer finished paying in time and the bank is slow: it waits for the payment.
  const [slow, slowPage] = await book(12); stripe.state[slowPage] = "complete";
  assert.deepEqual(await unpaid.sweepUnpaid(), { checked: 1, cancelled: 0 }); assert.equal(await again(slow), "pay-paid");
  assert.equal(row(slow).payment, "pending"); assert.equal(await pay(slow, slowPage), "paid"); assert.deepEqual(await unpaid.sweepUnpaid(), { checked: 0, cancelled: 0 });

  // Stripe does not answer: not cancelled while its page may still take money, but refused. A day later it is over.
  const [down, downPage] = await book(12); stripe.state[downPage] = "down";
  assert.deepEqual(await unpaid.sweepUnpaid(), { checked: 1, cancelled: 0 }); assert.equal(row(down).handling, "new"); assert.equal(await again(down), "pay-late");
  age(down, 25 * 60); assert.deepEqual(await unpaid.sweepUnpaid(), { checked: 1, cancelled: 1 });
  // A page that never opened, and a payment that failed: nothing to close.
  const [none] = await book(11, false), [failed, failedPage] = await book(11); db.prepare("UPDATE website_orders SET payment='failed' WHERE id=?").run(failed);
  assert.deepEqual(await unpaid.sweepUnpaid(), { checked: 2, cancelled: 2 }); assert.equal(row(none).handling, "cancelled"); assert.ok(!stripe.closed.includes(failedPage));

  // Bookings the team follows up stay open: recorded by hand, given a payment link (also before this rule), or marked as contacted.
  const typed = await links.recordOrder("sales@localalike.com", { trip: TRIP.slug, option: 0, date: DAY, guests: 1, name: "Pim", email: "pim@example.com", phone: "0812345678" }); age(typed.id, 600);
  const [linked] = await book(5); await links.payLink("sales@localalike.com", linked); assert.equal(row(linked).handled_by, "sales@localalike.com"); age(linked, 600);
  const [called] = await book(5); await orders.updateHandling("sales@localalike.com", { id: called, revision: 0, handling: "contacted", staffNote: "" }); age(called, 600);
  assert.deepEqual(await unpaid.sweepUnpaid(), { checked: 0, cancelled: 0 }); assert.equal(typeof await again(linked), "object", "and can still be paid"); assert.equal(stripe.created.at(-1).get("custom_text[submit][message]"), null, "with no ten-minute notice");
  const [older] = await book(5); db.prepare("INSERT INTO website_pay_links(token,order_id,created_at,created_by) VALUES('t',?,'2026','sales@localalike.com')").run(older); age(older, 600);
  cache.delete(path.resolve("lib/website/pay-links.ts")); await lib("lib/website/pay-links.ts").payLinkTable(); assert.equal(row(older).handled_by, "sales@localalike.com");
  await assert.rejects(links.payLink("sales@localalike.com", none), /cancelled/);

  // A request the team approved: its unpaid booking is cancelled and the customer can press Pay for a new one. One they cancelled stays cancelled.
  const ask = (id, kind, order) => db.prepare("INSERT INTO website_requests(id,profile,kind,slug,day,guests,minimum,name,email,phone,note,title,created,order_id,confirmed) VALUES(?,?,?,'',?,2,1,'n','e','p','','Mine',1,?,1)").run(id, me, kind, DAY, order);
  const [asked] = await book(11), [dropped] = await book(11); ask("r1", "private", asked); ask("r2", "cancelled-private", dropped);
  await unpaid.sweepUnpaid();
  const lead = (id) => db.prepare("SELECT order_id,revision,confirmed FROM website_requests WHERE id=?").get(id);
  assert.deepEqual({ ...lead("r1") }, { order_id: "", revision: 1, confirmed: 1 }); assert.equal(row(asked).handling, "cancelled"); assert.equal(lead("r2").order_id, dropped);

  // Opening My trips cancels only that visitor's.
  const [mine] = await book(11), [theirs] = await book(11); db.prepare("UPDATE website_order_profiles SET profile=? WHERE order_id=?").run("b".repeat(32), theirs);
  await unpaid.sweepUnpaid(me); assert.equal(row(mine).handling, "cancelled"); assert.equal(row(theirs).handling, "new");

  // The scheduler asks only when something is late, with a signature only this job accepts.
  let sent = null; const env = { DB, PLANNER_PUBLISH_SIGNING_KEY: process.env.PLANNER_PUBLISH_SIGNING_KEY };
  const deliver = async (url, init) => { sent = String(url); return route.POST(new Request(url, init)); };
  await scheduler.runUnpaidOrders(env, deliver); assert.equal(sent, "https://planner.localalike.com/api/internal/unpaid-orders"); assert.equal(row(theirs).handling, "cancelled");
  sent = null; await scheduler.runUnpaidOrders(env, deliver); assert.equal(sent, null);
  const post = (body, signed, extra = {}) => route.POST(new Request("https://planner.localalike.com/api/internal/unpaid-orders", { method: "POST", body, headers: { "X-Planner-Timestamp": signed.timestamp, "X-Planner-Signature": signed.signature, ...extra } }));
  const good = await security.signScheduler(rule.UNPAID_SWEEP, env.PLANNER_PUBLISH_SIGNING_KEY);
  assert.equal((await post(rule.UNPAID_SWEEP, good)).status, 200); assert.equal((await post(rule.UNPAID_SWEEP, good, { origin: "https://planner.localalike.com" })).status, 401, "never from a browser");
  assert.equal((await post("x", await security.signScheduler("x", env.PLANNER_PUBLISH_SIGNING_KEY))).status, 401, "a signature for another job"); assert.equal((await post(rule.UNPAID_SWEEP, { timestamp: good.timestamp, signature: "0".repeat(64) })).status, 401);
  // Publishing failing does not keep an unpaid booking open.
  assert.match(fs.readFileSync("cloudflare/database-bridge.ts", "utf8"), /const unpaid=runUnpaidOrders[\s\S]+try\{await runStudioPublishSchedule\(env\);\}finally\{await unpaid;\}/);
  // Nobody paid, so it is not a lost sale.
  assert.ok(fs.readFileSync("lib/website/sales-performance.ts", "utf8").includes("o.handled_by<>'${UNPAID_BY}'"));
  console.log("PASS unpaid bookings: cancelled after ten minutes with the Stripe page closed first, seats free, refused in My trips and by the write itself, slow bank payments wait, late money goes to review, the team's bookings and links stay open, approved requests can be paid with a new booking, signed scheduler call only when needed.");
})().catch((error) => { console.error(error); process.exitCode = 1; });
