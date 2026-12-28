// A website booking must be paid within 10 minutes: after that its Stripe page is closed and the booking cancelled.
// No network: the database is in memory and Stripe is a stand-in.
const ts = require("typescript"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const db = new (require("node:sqlite").DatabaseSync)(":memory:");
function prepare(sql, args = []) {
  const query = () => db.prepare(sql);
  return { bind: (...values) => prepare(sql, values), run: async () => ({ meta: query().run(...args) }), all: async () => ({ results: query().all(...args) }), first: async (column) => { const row = query().get(...args); return column && row ? row[column] : row; } };
}
const D1 = { prepare, batch: (list) => Promise.all(list.map((item) => item.run())) };
const released = [];
const stubs = {
  "server-only": {},
  "cloudflare:workers": { env: { DB: D1 } },
  [path.resolve("lib/website/traveller.ts")]: { travellerDatabase: async () => D1 },
  [path.resolve("lib/promotions/store.ts")]: { releaseBooking: async (id) => { released.push(id); } },
  [path.resolve("lib/website/payment-keys.ts")]: { keyForSession: async () => "sk_test_" + "a".repeat(24) },
  [path.resolve("lib/website/requests.ts")]: { requests: async () => D1 },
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
  if (stubs[target + ".ts"]) return stubs[target + ".ts"];
  if (fs.existsSync(target + ".ts")) return load(target + ".ts");
  return load(path.join(target, "index.ts"));
}

(async () => {
  const win = load(path.resolve("lib/website/payment-window.ts")), stripe = load(path.resolve("lib/website/stripe.ts"));
  const orders = load(path.resolve("lib/website/orders.ts"));
  await orders.database(); // makes website_orders
  db.exec("CREATE TABLE website_requests (id TEXT PRIMARY KEY, order_id TEXT NOT NULL DEFAULT ''); INSERT INTO website_requests VALUES ('R1','LA-QUOTE')");
  db.exec("CREATE TABLE website_pay_links (token TEXT PRIMARY KEY,order_id TEXT NOT NULL,created_at TEXT NOT NULL,created_by TEXT NOT NULL,closed_at TEXT NOT NULL DEFAULT '')");
  const now = Date.parse("2026-12-28T10:00:00.000Z"), ago = (min) => new Date(now - min * 60_000).toISOString();
  const add = (id, minutes, payment, session) => db.prepare("INSERT INTO website_orders (id,created_at,updated_at,payment,handling,trip_slug,trip_title,option_label,travel_date,quantity,unit_amount,amount,currency,customer_name,customer_email,customer_phone,customer_note,stripe_session) VALUES (?,?,?,?,'new','t','T','',?,2,100,200,'thb','A','a@x.co','0800000000','',?)").run(id, ago(minutes), ago(minutes), payment, "2027-02-01", session);
  add("LA-LATE", 11, "pending", "cs_test_late");     // past 10 minutes: page closed, booking cancelled
  add("LA-FRESH", 5, "pending", "cs_test_fresh");    // still inside its 10 minutes
  add("LA-PAID", 12, "pending", "cs_test_paid");     // paid at the last moment: left for the payment notice
  add("LA-LINK", 15, "pending", "cs_test_link");     // sent by staff as a payment link: not timed
  add("LA-QUOTE", 16, "pending", "cs_test_quote");   // pays for a request the team confirmed: not timed
  add("LA-NOPAGE", 20, "pending", "");               // its page never opened
  add("LA-FAILED", 13, "failed", "cs_test_failed");  // a failed try is unpaid too
  add("LA-OLD", 180, "pending", "cs_test_old");      // beyond the sweep's two hours (Stripe closed it at 35 minutes)
  add("LA-ASK", 14, "pending", "cs_test_ask");       // Stripe could not answer: tried again next minute
  add("LA-DONE", 30, "paid", "cs_test_done");        // paid: never touched
  db.prepare("INSERT INTO website_pay_links (token,order_id,created_at,created_by) VALUES ('tok','LA-LINK',?,'staff')").run(ago(15));
  const closed = [];
  const close = async (session) => { closed.push(session); return session === "cs_test_paid" ? "paid" : session === "cs_test_ask" ? "unknown" : "closed"; };
  const result = await win.closeLateBookings(now, close, async () => "sk_test_x");
  assert.deepEqual(result.cancelled.sort(), ["LA-FAILED", "LA-LATE", "LA-NOPAGE"]);
  assert.deepEqual(result.paid, ["LA-PAID"]);
  assert.deepEqual(result.retry, ["LA-ASK"]);
  assert.deepEqual(closed.sort(), ["cs_test_ask", "cs_test_failed", "cs_test_late", "cs_test_paid"], "the page is closed before the booking is cancelled; fresh, linked, quote, old and paid ones are not asked");
  const state = Object.fromEntries(db.prepare("SELECT id,payment,handling,handled_by FROM website_orders").all().map((r) => [r.id, r]));
  for (const id of ["LA-LATE", "LA-NOPAGE", "LA-FAILED"]) { assert.equal(state[id].handling, "cancelled", id); assert.equal(state[id].payment, "expired", id); assert.match(state[id].handled_by, /not paid within 10 minutes/); }
  for (const id of ["LA-FRESH", "LA-PAID", "LA-LINK", "LA-QUOTE", "LA-OLD", "LA-ASK"]) assert.notEqual(state[id].handling, "cancelled", id);
  assert.equal(state["LA-DONE"].payment, "paid");
  assert.deepEqual(released.sort(), ["LA-FAILED", "LA-LATE", "LA-NOPAGE"], "coupons and points go back");
  // Running again changes nothing more.
  assert.deepEqual((await win.closeLateBookings(now, close, async () => "")).cancelled, []);
  assert.equal(await win.cancelLate("LA-DONE"), false, "a paid booking is never cancelled");

  assert.equal(win.payWindowOver(ago(9.9), now), false);
  assert.equal(win.payWindowOver(ago(10), now), true);
  assert.equal(win.payWindowOver("not a date", now), false);

  // The pay page says so, for website bookings only.
  const base = { orderId: "LA-1", name: "Trip", description: "", unitAmount: 100, quantity: 1, currency: "thb", successUrl: "https://www.localalike.com/ok", cancelUrl: "https://www.localalike.com/no" };
  assert.match(stripe.checkoutParams({ ...base, note: win.PAY_WINDOW_NOTE }).get("custom_text[submit][message]"), /10 นาที.*10 minutes/);
  assert.equal(stripe.checkoutParams(base).get("custom_text[submit][message]"), null);
  const src = (f) => fs.readFileSync(f, "utf8");
  assert.match(src("lib/website/checkout.ts"), /createCheckoutSession\(\{ note: PAY_WINDOW_NOTE,/);
  assert.match(src("lib/website/repay.ts"), /createCheckoutSession\(\{ note: timed \? PAY_WINDOW_NOTE : undefined,/);
  assert.doesNotMatch(src("app/api/site/requests/route.ts"), /PAY_WINDOW_NOTE/, "confirmed requests are not timed");
  // A link staff sent is not timed either. Only a booking a partner made through the API says so on its payment page.
  assert.equal(src("lib/website/pay-links.ts").match(/PAY_WINDOW_NOTE/g).length, 2);
  assert.match(src("lib/website/pay-links.ts"), /createCheckoutSession\(\{ \.\.\.\(partner \? \{ note: PAY_WINDOW_NOTE \} : \{\}\),/);
  // Paying again after the window is refused, and closes and cancels the booking first.
  assert.match(src("lib/website/repay.ts"), /const timed = await timedBooking\(order\.id\);\s*if \(timed && payWindowOver\(order\.createdAt\)\) \{[\s\S]{0,260}cancelLate\(order\.id\)[\s\S]{0,40}return "pay-closed"/);

  // The scheduler's signature: its own key, never a publishing or sync one.
  const sec = load(path.resolve("lib/platform/scheduler-security.ts"));
  const shared = { PLANNER_PUBLISH_SIGNING_KEY: "k".repeat(40) };
  const key = await sec.paymentExpiryKey(shared);
  assert.match(key, /^[a-f0-9]{64}$/);
  assert.notEqual(key, await sec.metaSyncKey(shared));
  assert.equal(await sec.paymentExpiryKey({}), "");
  const signed = await sec.signScheduler(sec.PAYMENT_EXPIRY_BODY, key);
  const ask = (secret, extra = {}) => new Request("https://planner.localalike.com/api/internal/payment-expiry", { method: "POST", body: sec.PAYMENT_EXPIRY_BODY, headers: { "x-planner-timestamp": signed.timestamp, "x-planner-signature": signed.signature, ...extra } });
  assert.equal(await sec.verifyScheduler(ask(), sec.PAYMENT_EXPIRY_BODY, key), true);
  assert.equal(await sec.verifyScheduler(ask(), sec.PAYMENT_EXPIRY_BODY, shared.PLANNER_PUBLISH_SIGNING_KEY), false);
  assert.equal(await sec.verifyScheduler(ask(key, { origin: "https://evil.example" }), sec.PAYMENT_EXPIRY_BODY, key), false);
  // The scheduler Worker calls it every minute and a failure there never stops the publishing schedule.
  assert.match(src("cloudflare/database-bridge.ts"), /if\(event\.cron==='\* \* \* \* \*'\)\{[\s\S]{0,160}await closeUnpaidBookings\(env\)\.catch\(\(\)=>null\);\s*await runStudioPublishSchedule\(env\);/);
  console.log("PASS payment window: website bookings unpaid after 10 minutes have their Stripe page closed, then are cancelled with coupon and points returned; fresh, paid, staff-link, confirmed-request and older bookings untouched; unanswered pages retried; pay page states the 10 minutes; paying again refused; scheduler signs with its own key.");
})().catch((error) => { console.error(error); process.exit(1); });
