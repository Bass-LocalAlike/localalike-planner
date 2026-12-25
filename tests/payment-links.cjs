// Bookings recorded by the team and the customer's payment link (pay first, sign in after).
// No network: the database is in memory and Stripe is a stand-in that records what was asked.
const ts = require("typescript"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const db = new (require("node:sqlite").DatabaseSync)(":memory:");
function prepare(sql, args = []) {
  const query = () => db.prepare(sql);
  return { bind: (...values) => prepare(sql, values), run: async () => ({ meta: query().run(...args) }), all: async () => ({ results: query().all(...args) }), first: async (column) => { const row = query().get(...args); return column && row ? row[column] : row; } };
}
const TRIP = { slug: "river-day", title: "River day", booking: "online", published: true, perPerson: true, options: [{ label: "Any day", price: 1500 }], rates: [] };
const stubs = {
  "cloudflare:workers": { env: { DB: { prepare, batch: (list) => Promise.all(list.map((item) => item.run())) } } },
  [path.resolve("lib/secure-value.ts")]: { encryptValue: async (value) => "sealed:" + value, decryptValue: async (value) => value.slice(7) },
  [path.resolve("lib/website/store.ts")]: { publicSite: async () => ({ site: { trips: [TRIP], settings: {} }, live: true }) },
};
const cache = new Map();
function load(file) {
  if (stubs[file]) return stubs[file];
  if (file.endsWith(".json.ts")) return require(file.slice(0, -3));
  if (cache.has(file)) return cache.get(file);
  const out = {};
  cache.set(file, out);
  new Function("exports", "require", ts.transpile(fs.readFileSync(file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }))(out, (name) => stubs[name] || (name.startsWith("@/") ? resolve(path.resolve(name.slice(2))) : name.startsWith(".") ? resolve(path.resolve(path.dirname(file), name)) : require(name)));
  return out;
}
// A local import: a JSON file as it is, otherwise the .ts file or the folder's index.ts.
function resolve(target) {
  if (target.endsWith(".json")) return require(target);
  if (fs.existsSync(target + ".ts")) return load(target + ".ts");
  if (fs.existsSync(target + ".tsx")) return load(target + ".tsx");
  return load(path.join(target, "index.ts"));
}
process.env.STRIPE_SECRET_KEY = "sk_test_" + "a".repeat(24);
process.env.STRIPE_WEBHOOK_SECRET = "whsec_" + "b".repeat(24);
const stripe = { created: [], expired: [] };
let sessions = 0;
global.fetch = async (url, init = {}) => {
  const address = String(url);
  if (address.endsWith("/v1/checkout/sessions") && init.method === "POST") { const body = new URLSearchParams(String(init.body)); const id = "cs_test_" + (++sessions); stripe.created.push({ id, body }); return new Response(JSON.stringify({ id, url: "https://checkout.stripe.com/c/" + id })); }
  if (/\/v1\/checkout\/sessions\/cs_test_\d+\/expire$/.test(address)) { stripe.expired.push(address.split("/").at(-2)); return new Response(JSON.stringify({ status: "expired" })); }
  throw new Error("Unexpected request: " + address);
};

(async () => {
  const links = load(path.resolve("lib/website/pay-links.ts")), orders = load(path.resolve("lib/website/orders.ts"));
  await orders.orderTable();
  const DAY = "2030-01-15", person = { name: "Pim", email: "Pim@Example.com", phone: "0812345678" };

  // The form lists the trips sold online, with today's options.
  const trips = await links.bookableTrips();
  assert.equal(trips.length, 1); assert.equal(trips[0].options[0].price, 1500);

  // A booking at the trip price: unpaid, priced from the trip, and the note says who recorded it.
  const order = await links.recordOrder("sales@localalike.com", { trip: "river-day", option: 0, date: DAY, guests: 3, ...person });
  assert.equal(order.payment, "pending"); assert.equal(order.amount, 450000); assert.equal(order.customerEmail, "pim@example.com");
  assert.match(order.staffNote, /^Recorded in Planner by sales@localalike\.com\.$/);
  // A different total needs a reason, and keeps it with who set it.
  await assert.rejects(links.recordOrder("sales@localalike.com", { trip: "river-day", option: 0, date: DAY, guests: 3, ...person, total: "4000" }), /Say why/);
  await assert.rejects(links.recordOrder("sales@localalike.com", { trip: "nope", option: 0, date: DAY, guests: 1, ...person }), /Choose a trip/);
  const deal = await links.recordOrder("lead@localalike.com", { trip: "river-day", option: 0, date: DAY, guests: 3, ...person, total: "4000", reason: "agreed group price" });
  assert.equal(deal.amount, 400000); assert.match(deal.staffNote, /Total set by lead@localalike\.com: agreed group price/);

  // One link per booking, the same each time until the team replaces it; the replaced link stops working.
  const first = await links.payLink("sales@localalike.com", order.id);
  assert.match(first.token, /^[A-Za-z0-9_-]{32}$/);
  assert.equal((await links.payLink("sales@localalike.com", order.id)).token, first.token);
  const second = await links.payLink("sales@localalike.com", order.id, true);
  assert.notEqual(second.token, first.token);
  assert.equal(await links.orderForLink(first.token), null);
  assert.equal((await links.orderForLink(second.token)).id, order.id);
  assert.equal(await links.orderForLink("short"), null);

  // Pressing Pay on a phone with no cookie: the booking is tied to a new device profile, then Stripe opens for the stored amount.
  const paid = await links.payWithLink(second.token, "", () => "f".repeat(32), "https://www2.localalike.com", "");
  assert.equal(typeof paid, "object"); assert.equal(paid.profile, "f".repeat(32)); assert.equal(paid.url, "https://checkout.stripe.com/c/cs_test_1");
  const asked = stripe.created[0].body;
  assert.equal(asked.get("line_items[0][price_data][unit_amount]"), "450000"); assert.equal(asked.get("line_items[0][quantity]"), "1");
  assert.equal(asked.get("customer_email"), "pim@example.com"); assert.equal(asked.get("metadata[order_id]"), order.id);
  assert.equal(asked.get("success_url"), "https://www2.localalike.com/my-trips/travellers?order=" + order.id);
  assert.equal(asked.get("cancel_url"), "https://www2.localalike.com/pay/" + second.token);
  assert.ok(db.prepare("SELECT 1 FROM website_order_profiles WHERE order_id=? AND profile=? AND claimed=0").get(order.id, "f".repeat(32)), "the booking is tied to the paying device, unclaimed");
  assert.equal(db.prepare("SELECT stripe_session FROM website_orders WHERE id=?").get(order.id).stripe_session, "cs_test_1");

  // Pressing Pay again closes the first Stripe page before opening a new one: never two pages that take money.
  const again = await links.payWithLink(second.token, "f".repeat(32), () => "x", "https://www2.localalike.com", "");
  assert.deepEqual(stripe.expired, ["cs_test_1"]); assert.equal(again.url, "https://checkout.stripe.com/c/cs_test_2");

  // Once Stripe reports the payment, the link only says it is paid, and no new link can be made.
  assert.equal(await orders.applyPaymentEvent({ orderId: order.id, session: "cs_test_2", outcome: "paid", amount: 450000, currency: "thb", paymentIntent: "pi_1" }), "paid");
  assert.equal(await links.payWithLink(second.token, "", () => "y".repeat(32), "https://www2.localalike.com", ""), "pay-paid");
  await assert.rejects(links.payLink("sales@localalike.com", order.id), /already paid/);
  assert.equal(stripe.created.length, 2);

  // The same rules as paying again from My trips.
  const base = { payment: "pending", handling: "new", travelDate: DAY, amount: 100 };
  assert.equal(links.notPayable(base, "2030-01-01"), "");
  assert.match(links.notPayable({ ...base, handling: "cancelled" }, "2030-01-01"), /cancelled/);
  assert.match(links.notPayable({ ...base, travelDate: "2029-12-31" }, "2030-01-01"), /passed/);
  assert.match(links.notPayable({ ...base, payment: "review" }, "2030-01-01"), /already paid/);

  // Opening the link changes nothing (chat apps open links to preview them); only the Pay button starts a payment.
  const route = fs.readFileSync("app/api/site/pay/route.ts", "utf8"), get = route.slice(route.indexOf("export async function GET"), route.indexOf("export async function POST"));
  assert.ok(!get.includes("payWithLink") && route.includes("payWithLink(token"), "only POST opens Stripe");
  assert.match(route, /request\.headers\.get\("origin"\) !== new URL\(request\.url\)\.origin/);
  const proxy = fs.readFileSync("proxy.ts", "utf8");
  assert.match(proxy, /\/\^\\\/pay\\\/\(\[A-Za-z0-9_-\]\{32\}\)\$\//);
  // After paying, someone without an account is asked to sign in, which moves the booking into their account.
  assert.match(fs.readFileSync("lib/website/traveller-form.ts", "utf8"), /data\.signIn \? keepTrip\(ctx, lang\)/);
  assert.match(fs.readFileSync("app/api/site/travellers/route.ts", "utf8"), /signIn: account === null/);
  // Staff actions sit behind booking edit access, like every other change to a booking.
  const staff = fs.readFileSync("app/api/website/orders/route.ts", "utf8");
  assert.ok(staff.indexOf('body.action==="record"') > staff.indexOf("await access(true)"), "recording needs edit access");
  assert.ok(staff.indexOf('body.action==="pay-link"') > staff.indexOf("await access(true)"), "payment links need edit access");
  console.log("PASS payment links: recorded bookings priced from the trip or with a reasoned total, one stable link per booking, replace closes the old, Pay ties the booking to the device then opens Stripe for the stored amount, older Stripe page closed first, paid stops the link, GET changes nothing, sign-in asked after paying, staff actions need edit access.");
})().catch((error) => { console.error(error); process.exitCode = 1; });
