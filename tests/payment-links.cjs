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
  "server-only": {},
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

  // Pressing Pay on a phone with no cookie: Stripe opens for the stored amount. Nothing is tied to that phone before it has paid.
  const paid = await links.payWithLink(second.token, "", () => "f".repeat(32), "https://www2.localalike.com", "");
  assert.equal(typeof paid, "object"); assert.equal(paid.profile, "f".repeat(32)); assert.equal(paid.url, "https://checkout.stripe.com/c/cs_test_1");
  const asked = stripe.created[0].body;
  assert.equal(asked.get("line_items[0][price_data][unit_amount]"), "450000"); assert.equal(asked.get("line_items[0][quantity]"), "1");
  assert.equal(asked.get("customer_email"), "pim@example.com"); assert.equal(asked.get("metadata[order_id]"), order.id);
  assert.equal(asked.get("success_url"), "https://www2.localalike.com/my-trips/travellers?order=" + order.id);
  assert.equal(asked.get("cancel_url"), "https://www2.localalike.com/pay/" + second.token);
  const owners = (id) => db.prepare("SELECT profile,claimed FROM website_order_profiles WHERE order_id=? ORDER BY profile").all(id).map((row) => row.profile + ":" + row.claimed);
  assert.deepEqual(owners(order.id), [], "pressing Pay alone opens the booking to nobody");
  assert.ok(Math.abs(Number(asked.get("expires_at")) - (Date.now() / 1000 + 35 * 60)) < 30, "the payment page closes by itself");
  assert.equal(db.prepare("SELECT stripe_session FROM website_orders WHERE id=?").get(order.id).stripe_session, "cs_test_1");

  // Pressing Pay again closes the first Stripe page before opening a new one: never two pages that take money.
  const again = await links.payWithLink(second.token, "f".repeat(32), () => "x", "https://www2.localalike.com", "");
  assert.deepEqual(stripe.expired, ["cs_test_1"]); assert.equal(again.url, "https://checkout.stripe.com/c/cs_test_2");

  // The link was forwarded: a second phone presses Pay and pays. The first phone, which only pressed, gets nothing.
  await links.payWithLink(second.token, "e".repeat(32), () => "x", "https://www2.localalike.com", "");
  assert.deepEqual(owners(order.id), []);
  await orders.applyPaymentEvent({ orderId: order.id, session: "cs_test_2", outcome: "expired", amount: 450000, currency: "thb", paymentIntent: "" });
  assert.deepEqual(owners(order.id), [], "a page that closed unpaid opens nothing");
  // Once Stripe reports the payment, the link only says it is paid, and no new link can be made.
  assert.equal(await orders.applyPaymentEvent({ orderId: order.id, session: "cs_test_3", outcome: "paid", amount: 450000, currency: "thb", paymentIntent: "pi_1" }), "paid");
  assert.deepEqual(owners(order.id), ["e".repeat(32) + ":0"], "the phone that paid, and only that one");
  await orders.applyPaymentEvent({ orderId: order.id, session: "cs_test_3", outcome: "paid", amount: 450000, currency: "thb", paymentIntent: "pi_1" });
  assert.deepEqual(owners(order.id), ["e".repeat(32) + ":0"], "a repeated event changes nothing");
  assert.equal(await links.payWithLink(second.token, "", () => "y".repeat(32), "https://www2.localalike.com", ""), "pay-paid");
  await assert.rejects(links.payLink("sales@localalike.com", order.id), /already paid/);
  assert.equal(stripe.created.length, 3);

  // A webhook that stopped halfway is sent again and finishes opening the booking.
  const halfway = await links.recordOrder("sales@localalike.com", { trip: "river-day", option: 0, date: DAY, guests: 1, ...person }), half = await links.payLink("sales@localalike.com", halfway.id);
  // A device the old rule had let in without paying is put out when Pay is pressed.
  db.prepare("INSERT INTO website_order_profiles(order_id,profile,claimed,created) VALUES(?,?,0,1)").run(halfway.id, "a".repeat(32));
  await links.payWithLink(half.token, "d".repeat(32), () => "x", "https://www2.localalike.com", "");
  assert.deepEqual(owners(halfway.id), []);
  db.prepare("UPDATE website_orders SET payment='paid' WHERE id=?").run(halfway.id);
  assert.equal(await orders.applyPaymentEvent({ orderId: halfway.id, session: "cs_test_4", outcome: "paid", amount: 150000, currency: "thb", paymentIntent: "pi_2" }), "paid");
  assert.deepEqual(owners(halfway.id), ["d".repeat(32) + ":0"]);

  // The last seat was sold after this booking's payment page closed: it cannot be paid any more, and nothing opens at Stripe.
  const seats = load(path.resolve("lib/projects/trip-live-seats.ts")), departures = load(path.resolve("lib/projects/trip-links-store.ts"));
  await departures.addDeparture({ projectId: "PRJ-SEATS", tripSlug: "river-day", date: "2030-02-01", seatsMax: 2, seatsMin: 1 }, "staff@example.test");
  await departures.updateDeparture("PRJ-SEATS", { stage: "active" }, 1, "staff@example.test", undefined, "2026-12-24");
  await seats.setLiveSeats("river-day", true, "staff@example.test");
  const late = await links.recordOrder("sales@localalike.com", { trip: "river-day", option: 0, date: "2030-02-01", guests: 2, ...person }), lateLink = await links.payLink("sales@localalike.com", late.id);
  assert.equal(typeof await links.payWithLink(lateLink.token, "", () => "c".repeat(32), "https://www2.localalike.com", ""), "object", "it holds its own two seats while it waits");
  const page = stripe.created.at(-1).id, opened = stripe.created.length;
  await orders.applyPaymentEvent({ orderId: late.id, session: page, outcome: "expired", amount: 300000, currency: "thb", paymentIntent: "" });
  const other = await links.recordOrder("sales@localalike.com", { trip: "river-day", option: 0, date: "2030-02-01", guests: 1, ...person });
  assert.equal(typeof await links.payWithLink(lateLink.token, "", () => "c".repeat(32), "https://www2.localalike.com", ""), "object", "a sale made by the team stays payable when the seats are gone: Sales may oversell");
  assert.equal(stripe.created.length, opened + 1);
  const reopened = stripe.created.at(-1).id; await orders.applyPaymentEvent({ orderId: late.id, session: reopened, outcome: "expired", amount: 300000, currency: "thb", paymentIntent: "" });
  const limit = { slug: "river-day", date: "2030-02-01", max: 2 };
  assert.equal(await orders.replaceSession(late.id, reopened, "cs_test_race", limit), false, "the write itself refuses it, so two people cannot take the last seat");
  db.prepare("UPDATE website_orders SET handling='cancelled' WHERE id=?").run(other.id);
  assert.equal(await orders.replaceSession(late.id, reopened, "cs_test_race", limit), true, "and allows it once the seats are free");

  // Paying again from My trips also needs the departure to be on sale; the team's own link does not.
  const paySeats = load(path.resolve("lib/website/pay-seats.ts")), waiting = { tripSlug: "river-day", travelDate: "2030-02-01", quantity: 2, payment: "pending" };
  assert.deepEqual(await paySeats.seatsToPay(waiting, true), { limit }, "a booking waiting for payment is not refused because it fills the trip itself");
  await departures.updateDeparture("PRJ-SEATS", { goStatus: "no_go" }, (await departures.departureAt("river-day", "2030-02-01")).revision, "staff@example.test", undefined, "2026-12-24");
  assert.equal(await paySeats.seatsToPay(waiting, true), "closed"); assert.deepEqual(await paySeats.seatsToPay(waiting), { limit });

  // One customer holds at most five unpaid bookings; a rush of other people's bookings no longer stops the team.
  const traveller = load(path.resolve("lib/website/traveller.ts")), at = new Date().toISOString();
  const put = (n, email) => db.prepare("INSERT INTO website_orders(id,created_at,updated_at,payment,handling,trip_slug,trip_title,option_label,travel_date,quantity,unit_amount,amount,currency,customer_name,customer_email,customer_phone,customer_note) VALUES(?,?,?,'pending','new','x','x','x','2030-03-01',1,1,1,'thb','',?,'','')").run("FILL-" + email + n, at, at, email);
  for (let n = 0; n < 4; n++) put(n, "many@example.invalid");
  assert.equal(await traveller.tooManyOpen("", "Many@example.invalid"), false); put(4, "many@example.invalid");
  assert.equal(await traveller.tooManyOpen("", "Many@example.invalid"), true);
  assert.equal(await traveller.tooManyOpen("", "someone@example.invalid"), false); assert.equal(await traveller.tooManyOpen("", ""), false, "no identity: nothing to count");
  for (let n = 0; n < 5; n++) { put(n, ""); db.prepare("INSERT INTO website_order_profiles(order_id,profile,claimed,created) VALUES(?,?,0,1)").run("FILL-" + n, "b".repeat(32)); }
  assert.equal(await traveller.tooManyOpen("b".repeat(32), ""), true, "a device without an account counts too");
  for (let n = 0; n < 450; n++) put(n, "flood" + n + "@example.invalid");
  assert.ok(await links.recordOrder("sales@localalike.com", { trip: "river-day", option: 0, date: DAY, guests: 1, ...person }));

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
  console.log("PASS payment links: recorded bookings priced from the trip or with a reasoned total, one stable link per booking, replace closes the old, Pay opens Stripe for the stored amount and only the paying device gets the booking, seats checked again before a new page, five unpaid bookings per customer, older Stripe page closed first, paid stops the link, GET changes nothing, sign-in asked after paying, staff actions need edit access.");
})().catch((error) => { console.error(error); process.exitCode = 1; });
