// The three ways to travel with Local Alike, end to end, through the real route handlers and stores on an
// in-memory SQLite stand-in for D1. Each flow runs from the customer's first contact until their survey is in,
// and checks what the customer (My trips) and staff (Sales › Trips & requests, Operations, Finance, project
// receipts) see at every step. Every payment goes through the real gateway code: the checkout routes open a
// Stripe Checkout Session (Stripe is a stand-in) and a signed event to the real webhook route settles it.
// The clock is simulated: bookings are made weeks before the trip, then time moves to the trip date and past it.
//   Standard trip: Book › Pay › Travel › Feedback
//   Join tour:     Interest › Min. reached › Book › Pay › Travel › Feedback
//   Private tour:  Request › Itinerary + quote › Book › Pay › Travel › Feedback
// Where the product blocks the way, the test says so in an `// OBSTACLE n:` comment, prints it, takes the
// smallest test-only way round it and goes on. Nothing reaches Stripe, Supabase or Google; emails are example.invalid.
const ts = require("typescript"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const db = new (require("node:sqlite").DatabaseSync)(":memory:");
function prepare(sql, args = []) {
  const query = () => db.prepare(sql);
  return {
    bind: (...values) => prepare(sql, values),
    run: async () => ({ meta: query().run(...args) }),
    all: async () => ({ results: query().all(...args) }),
    first: async (k) => { const r = query().get(...args); return k ? r?.[k] : r; },
  };
}

// ---------- simulated clock ----------
const RealDate = Date;
let NOW = RealDate.parse("2027-03-01T03:00:00Z"); // 10:00 in Bangkok
class FakeDate extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(NOW); }
  static now() { return NOW; }
}
global.Date = FakeDate;
const setDay = (day, hourUtc = 3) => { NOW = RealDate.parse(`${day}T${String(hourUtc).padStart(2, "0")}:00:00Z`); };
const later = (ms) => { NOW += ms; };

const STAFF = "sales.junior@example.invalid";
const cache = new Map(), accessFile = path.resolve("lib/access.ts");
const stubs = {
  "server-only": {},
  // Projects auto-creation is switched off by default, so Studio must never be reached.
  "@/lib/studio/server": { callStudio: async () => { throw new Error("Studio must not be called: Projects auto-creation is off"); } },
  // The retired Sales pipeline must not be written any more.
  "@/lib/sales-master/server": { callMaster: async () => { throw new Error("The retired Sales pipeline was called"); } },
  "cloudflare:workers": { env: { DB: { prepare, batch: (xs) => Promise.all(xs.map((x) => x.run())) } } },
  "@/app/chatgpt-auth": { getChatGPTUser: async () => ({ email: STAFF }) },
  // A staff member with view and edit on every page. getRole/canManageRoles are read by the bookings route;
  // OWNER_EMAIL is read by the survey store (Bass-only review approval, not exercised here).
  "@/lib/access": { getRole: async () => "sales_staff", canManageRoles: () => false, pageAccess: async () => ({ view: true, edit: true }), OWNER_EMAIL: "owner@example.invalid" },
  // Saved Stripe keys are sealed with the deployment's secret, which a local run does not have; same stand-in as tests/payment-modes.cjs.
  [path.resolve("lib/secure-value.ts")]: { encryptValue: async (value) => "sealed:" + value, decryptValue: async (value) => { if (!value.startsWith("sealed:")) throw Error("unreadable"); return value.slice(7); } },
};
function load(file) {
  if (file.endsWith(".json.ts")) return require(file.slice(0, -3));
  file = path.resolve(file);
  if (file === accessFile) return stubs["@/lib/access"];
  if (stubs[file]) return stubs[file];
  if (cache.has(file)) return cache.get(file);
  const out = {};
  cache.set(file, out);
  new Function("exports", "require", ts.transpile(fs.readFileSync(file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }))(
    out,
    (n) => stubs[n] || (n.startsWith("@/") ? load(n.slice(2) + ".ts") : n.startsWith(".") ? load(path.resolve(path.dirname(file), n + ".ts")) : require(n)),
  );
  return out;
}
// Keys are saved in Planner's payment settings below, not taken from the deployment.
delete process.env.STRIPE_SECRET_KEY; delete process.env.STRIPE_WEBHOOK_SECRET;
delete process.env.SITE_GOOGLE_SIGN_IN; // Google sign-in stays off: the device cookie is the customer's identity.
const SECRET_KEY = "sk_test_" + "t".repeat(24), HOOK = "whsec_" + "h".repeat(24);

// ---------- Stripe stand-in: records every request, keeps each Checkout Session's state ----------
const stripe = { checkouts: [], sessions: new Map(), expired: [], other: [], refunds: new Map() };
globalThis.fetch = async (url, init = {}) => {
  const u = String(url), json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  if (!u.startsWith("https://api.stripe.com/v1/")) throw new Error("Unexpected network call: " + u);
  assert.equal(init.headers?.Authorization, "Bearer " + SECRET_KEY, "the saved test key is used");
  if (u === "https://api.stripe.com/v1/balance") return json({ available: [], pending: [] }); // the key check when saving
  if (u === "https://api.stripe.com/v1/checkout/sessions" && init.method === "POST") {
    const params = new URLSearchParams(String(init.body)), id = "cs_test_fixture" + (stripe.checkouts.length + 1);
    const amount = Number(params.get("line_items[0][price_data][unit_amount]")) * Number(params.get("line_items[0][quantity]"));
    stripe.checkouts.push({ id, params, key: init.headers["Idempotency-Key"], amount });
    stripe.sessions.set(id, { status: "open", params, amount });
    return json({ id, url: "https://checkout.stripe.com/c/pay/" + id });
  }
  const m = /^https:\/\/api\.stripe\.com\/v1\/checkout\/sessions\/(cs_\w+?)(\/expire)?$/.exec(u);
  if (m && stripe.sessions.has(m[1])) {
    const s = stripe.sessions.get(m[1]);
    if (m[2]) { stripe.expired.push(m[1]); if (s.status !== "open") return json({ error: { message: "Session is not open" } }, 400); s.status = "expired"; }
    return json({ id: m[1], status: s.status });
  }
  // Read-only list of a payment's refunds (GET only: the stand-in refuses any attempt to create one).
  const rf = /^https:\/\/api\.stripe\.com\/v1\/refunds\?payment_intent=(pi_\w+)&limit=100$/.exec(u);
  if (rf && !init.body) return json({ data: stripe.refunds.get(rf[1]) || [], has_more: false });
  stripe.other.push(u);
  return json({ error: { message: "Not in the stand-in" } }, 404);
};

const obstacles = [];
/** Records a place where the product blocks or confuses the journey. When `broken` is false it was fixed. */
function obstacle(n, broken, text) {
  // Each one was found by this walk and fixed; it stays as a regression check.
  if (broken) obstacles.push(n);
  assert.ok(!broken, `obstacle ${n} is back: ${text}`);
}

async function main() {
  const { NextRequest } = require("next/server");
  db.exec(fs.readFileSync("db/tour-programs.sql", "utf8"));
  const model = load("lib/website/model.ts"), store = load("lib/website/store.ts");
  const client = load("app/api/site/requests/route.ts"), checkout = load("app/api/site/checkout/route.ts"), hook = load("app/api/stripe/webhook/route.ts");
  const salesRequests = load("app/api/website/requests/route.ts"), board = load("app/api/sales/journey/route.ts");
  const ordersRoute = load("app/api/website/orders/route.ts"), opsRoute = load("app/api/operations/trips/route.ts"), finRoute = load("app/api/finance/payments/route.ts");
  const orders = load("lib/website/orders.ts"), delivery = load("lib/website/delivery.ts"), keys = load("lib/website/payment-keys.ts"), { signPayload } = load("lib/website/stripe.ts");
  const surveySite = load("lib/surveys/site.ts"), surveyApi = load("app/api/site/survey/route.ts"), surveys = load("lib/surveys/store.ts");
  const { TRAVELLERS } = load("lib/website/traveller-form.ts"), { FLOWS } = load("lib/website/journey-model.ts");

  // An administrator saves the Stripe test keys in Planner and switches payments to test mode.
  await keys.savePaymentKeys(STAFF, { set: "test", secretKey: SECRET_KEY, webhookSecret: HOOK });
  await keys.setPaymentMode(STAFF, "test");
  assert.equal((await keys.paymentStatus()).ready, true);

  // Three published trips from the seeded website content: one standard, one join tour (minimum 3).
  const seeded = model.assembleSite(await store.readDocs()).trips;
  const base = { booking: "online", published: true, perPerson: true, rates: [], bookingUrl: "" };
  // Keep expected receipts unchanged by discounting the higher test base price.
  const pricing={stack:false,cap:25,floor:800,tiers:[{from:2,date:"",mode:"percent",value:20}]};
  const standardTrip = { ...seeded[0], ...base, pricing, minimum: 1, options: [{ label: "Day trip", price: 1500 }] };
  const joinTrip = { ...seeded[1], ...base, pricing:{...pricing,tiers:[{from:1,date:"",mode:"price",value:1500}]}, minimum: 3, options: [{ label: "Shared departure", price: 1875 }] };
  for (const t of [standardTrip, joinTrip]) await store.saveDoc("fixture", { kind: "trip", revision: (await store.readDoc("trip:" + t.slug)).revision, data: t });

  const origin = "https://example.invalid";
  const DAY = "2027-03-22", DAY2 = "2027-03-29"; // a few weeks after the simulated "now" (2027-03-01); DAY2 for the edge cases
  const cookieOf = (r) => /la-traveller=([a-f0-9]{32})/.exec(r.headers.get("set-cookie") || "")?.[1];
  let ref="";
  const as = p=>({cookie:[p?"__Host-la-traveller="+p:"",ref].filter(Boolean).join("; ")});
  const channels=load("lib/promotions/channels.ts"),aff=load("lib/promotions/affiliates.ts");
  const creator=await aff.applyAffiliate("creator",{name:"River Studio",terms:"yes",channel:"https://river.example.invalid"},"creator@example.invalid");
  await aff.decideAffiliate("creator","approve",STAFF,1000,"");
  await aff.saveAffiliateSettings({minimum:10000,days:30,rate:1000});
  const notice = (r) => new URL(r.headers.get("location"), origin).searchParams.get("notice");
  // Customer: the website forms post to /api/site/requests; My trips is its GET; the trip page's form posts to /api/site/checkout.
  const send = (values, p = "") => client.POST(new NextRequest(origin + "/api/site/requests", { method: "POST", headers: { origin, "content-type": "application/x-www-form-urlencoded", ...as(p) }, body: new URLSearchParams(values) }));
  const book = (values, p = "") => checkout.POST(new Request(origin + "/api/site/checkout", { method: "POST", headers: { origin, "content-type": "application/x-www-form-urlencoded", ...as(p) }, body: new URLSearchParams(values) }));
  const myTrips = async (p, q = "?view=upcoming") => (await client.GET(new NextRequest(origin + "/api/site/requests" + q, { headers: as(p) }))).text();
  const card = (html, id) => html.split('<li class="booking">').find((c) => c.includes(id)) || "";
  const status = (html, id) => /<span class="status status-\w+">([^<]+)</.exec(card(html, id))?.[1];
  /** The button My trips shows for a request, with the revision it posts. */
  const button = (html, id, action) => { const m = new RegExp(`name="id" value="${id}"><input type="hidden" name="revision" value="(\\d+)"><button class="btn btn-brand" name="action" value="${action}">`).exec(card(html, id)); return m ? Number(m[1]) : null; };
  // Staff.
  const staffForm = (values) => { const f = new FormData(); for (const [k, v] of Object.entries(values)) f.append(k, String(v)); return salesRequests.POST(new Request(origin + "/api/website/requests", { method: "POST", headers: { origin }, body: f })); };
  const json = (route, url, body) => route.POST(new Request(origin + url, { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) }));
  const journey = async () => (await board.GET()).json();
  const rowOf = (j, key) => j.rows.find((r) => r.key === key);
  const ops = async () => { const r = await opsRoute.GET(new Request(origin + "/api/operations/trips")); assert.equal(r.status, 200); return r.json(); };
  const fin = async () => { const r = await finRoute.GET(); assert.equal(r.status, 200); return r.json(); };
  const tripOf = (o, id) => o.trips.find((t) => t.bookings.some((b) => b.id === id));
  const orderRow = (id) => db.prepare("SELECT * FROM website_orders WHERE id=?").get(id);
  const request = (id) => db.prepare("SELECT * FROM website_requests WHERE id=?").get(id);

  /** What the checkout route asked Stripe for, checked against the stored booking. */
  function checkSession(orderId, cancelPrefix, attempt = false) {
    const o = orderRow(orderId), c = stripe.checkouts.find((x) => x.id === o.stripe_session);
    assert.ok(c, "the booking holds the session Stripe returned");
    assert.equal(c.amount, o.amount, "line amount × quantity = the booking amount");
    assert.equal(c.params.get("line_items[0][price_data][currency]"), "thb");
    assert.equal(c.params.get("client_reference_id"), orderId); assert.equal(c.params.get("metadata[order_id]"), orderId);
    assert.equal(c.params.get("payment_intent_data[metadata][order_id]"), orderId);
    assert.equal(c.params.get("success_url"), origin + TRAVELLERS + "?order=" + orderId, "after paying, the traveller form");
    assert.ok(c.params.get("cancel_url").startsWith(origin + cancelPrefix), c.params.get("cancel_url"));
    assert.ok(attempt ? c.key.startsWith("checkout-" + orderId + "-") && c.key.length > ("checkout-" + orderId).length + 10 : c.key === "checkout-" + orderId, "Idempotency-Key " + c.key);
    assert.ok(!/Â|Ã/.test(c.params.get("line_items[0][price_data][product_data][description]") || ""), "description text is not garbled");
    return c;
  }
  /** Stripe's webhook delivery, signed with the saved signing secret. */
  async function deliver(event, sign = "good") {
    const raw = JSON.stringify(event), t = Math.floor(Date.now() / 1000);
    const headers = { "content-type": "application/json" };
    if (sign === "good") headers["stripe-signature"] = `t=${t},v1=${await signPayload(HOOK, t, raw)}`;
    if (sign === "wrong") headers["stripe-signature"] = `t=${t},v1=${await signPayload("whsec_" + "w".repeat(24), t, raw)}`;
    const r = await hook.POST(new Request(origin + "/api/stripe/webhook", { method: "POST", headers, body: raw }));
    return { status: r.status, body: await r.json() };
  }
  let events = 0;
  const sessionEvent = (type, orderId, extra = {}) => {
    const o = orderRow(orderId), s = stripe.sessions.get(o.stripe_session);
    return { id: "evt_test_" + ++events, type, data: { object: { id: o.stripe_session, object: "checkout.session", client_reference_id: orderId, metadata: { order_id: orderId }, amount_total: s.amount, currency: "thb", payment_intent: "pi_test_" + events, ...extra } } };
  };
  /** The customer finishes paying at Stripe: Stripe sends checkout.session.completed (twice, as it may). */
  async function completePayment(orderId, extra = {}) {
    const s = stripe.sessions.get(orderRow(orderId).stripe_session); assert.equal(s.status, "open", "paying on an open page");
    s.status = "complete";
    const event = sessionEvent("checkout.session.completed", orderId, { status: "complete", payment_status: "paid", ...extra });
    const first = await deliver(event);
    assert.equal(first.status, 200, JSON.stringify(first.body));
    const before = orderRow(orderId), again = await deliver(event);
    assert.equal(again.status, 200); assert.equal(again.body.state, first.body.state, "a second delivery answers the same");
    assert.deepEqual(orderRow(orderId), before, "a second delivery changes nothing");
    return first.body.state;
  }
  /** Staff open the booking and set Follow-up to Confirmed (Bookings page posts the revision it read). */
  const followUpConfirmed = async (id) => {
    const read = await (await ordersRoute.GET(new Request(origin + "/api/website/orders?order=" + id))).json();
    const r = await json(ordersRoute, "/api/website/orders", { id, revision: read.order.revision, handling: "confirmed", staffNote: "Called the customer" });
    assert.equal(r.status, 200, await r.clone().text()); assert.equal((await r.json()).order.handling, "confirmed");
  };
  const surveyPage = (p, parts, q = "") => surveySite.surveySitePage(new Request(origin + "/site/" + parts.join("/") + q, { headers: as(p) }), parts, new URL(origin + "/site/" + parts.join("/") + q), null, "/site");
  let surveyKeys = 0;
  const submitSurvey = (token, answers = { overall: 5, nps: 9 }) => surveyApi.POST(new Request(origin + "/api/site/survey", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ action: "submit", mode: "personal", token, answers, language: "en", clientKey: "three-flow-key-" + String(++surveyKeys).padStart(6, "0") }) }));

  // =====================================================================================================
  // STANDARD TRIP: Book › Pay › Travel › Feedback
  // =====================================================================================================
  console.log("— Standard trip");
  // 1. Book: the customer picks the option, date and guests on the trip page and is sent to Stripe.
  const preview=await checkout.GET(new Request(origin+"/api/site/checkout?"+new URLSearchParams({trip:standardTrip.slug,option:"0",guests:"2",date:DAY})))
  const shown=await preview.json()
  assert.equal(shown.total,240000,"the website previews the group price")
  assert.equal(shown.groupSaving,60000)
  const bought = await book({ trip: standardTrip.slug, option: "0", guests: "2", date: DAY });
  assert.match(bought.headers.get("location"), /^https:\/\/checkout\.stripe\.com\//, bought.headers.get("location"));
  const sp = cookieOf(bought); assert.ok(sp, "the device that books gets My trips");
  const stdId = db.prepare("SELECT id FROM website_orders WHERE stripe_session=?").get(stripe.checkouts.at(-1).id).id;
  ref="";
  await channels.setRule(standardTrip.slug,[]);
  await channels.saveSource(new Request(origin,{headers:{cookie:"__Host-la-aff="+creator.code}}),"restricted",standardTrip.slug,"guest@example.invalid");
  assert.equal(db.prepare("SELECT count(*) n FROM channel_requests WHERE id='restricted'").get().n,0);
  await channels.setRule(standardTrip.slug,null);
  assert.equal(orderRow(stdId).amount, 240000); assert.equal(orderRow(stdId).customer_email, "", "no Google sign-in: Stripe supplies the contact later");
  let c = checkSession(stdId, "/site/trips/p/" + standardTrip.slug);
  assert.equal(c.params.get("line_items[0][quantity]"), "2"); assert.equal(c.params.get("phone_number_collection[enabled]"), "true");
  let html = await myTrips(sp);
  assert.equal(status(html, stdId), "Waiting for payment"); assert.ok(card(html, stdId).includes("Pay now"));
  // Staff before payment: Sales sees it waiting for payment; Finance has it under awaiting; Operations has nothing yet.
  let j = await journey(), row = rowOf(j, "order:" + stdId);
  assert.equal(row.flow, "standard"); assert.equal(row.step, 1, "Pay"); assert.equal(row.action, undefined); assert.match(row.next, /Waiting for the customer to pay/);
  let money = await fin();
  assert.ok(money.awaiting.some((a) => a.key === "order:" + stdId && a.amount === 240000 && /Paying now/.test(a.state)));
  assert.ok(!money.received.some((r) => r.id === stdId)); assert.ok(!tripOf(await ops(), stdId));
  // A forged or unsigned "paid" event is refused and changes nothing.
  const forged = sessionEvent("checkout.session.completed", stdId, { payment_status: "paid" }), untouched = orderRow(stdId);
  assert.equal((await deliver(forged, "none")).status, 400); assert.equal((await deliver(forged, "wrong")).status, 400);
  assert.deepEqual(orderRow(stdId), untouched);
  // 2. Pay: the customer pays at Stripe; Stripe's signed event brings the contact details they typed there.
  later(5 * 60_000);
  assert.equal(await completePayment(stdId, { customer_details: { name: "Std Customer", email: "std@example.invalid", phone: "+66800000001" } }), "paid");
  assert.deepEqual([orderRow(stdId).customer_name, orderRow(stdId).customer_email], ["Std Customer", "std@example.invalid"]);
  html = await myTrips(sp);
  assert.equal(status(html, stdId), "Payment received"); assert.ok(card(html, stdId).includes("Fill in traveller details"));
  j = await journey(); row = rowOf(j, "order:" + stdId);
  assert.equal(row.step, 2, "Travel"); assert.equal(row.action, "take-order"); assert.match(row.next, /Take it/);
  money = await fin();
  assert.equal(money.received.find((r) => r.id === stdId)?.state, "paid"); assert.ok(!money.awaiting.some((a) => a.key === "order:" + stdId));
  assert.equal((await delivery.paidReceipts()).find((s) => s.source === "ORDER:" + stdId)?.amountSatang, 240000);
  let trip = tripOf(await ops(), stdId);
  assert.equal(trip.flow, "standard"); assert.equal(trip.stage, "confirm"); assert.match(trip.next, /not taken by Sales yet/);
  // Sales takes it ("Take it" on the list posts to /api/website/orders), then confirms with the customer.
  let r = await json(ordersRoute, "/api/website/orders", { action: "accept", id: stdId });
  assert.equal(r.status, 200, await r.clone().text()); assert.equal((await r.json()).booking, STAFF);
  j = await journey(); row = rowOf(j, "order:" + stdId);
  assert.equal(row.action, undefined); assert.equal(row.owner, "sales.junior"); assert.match(row.next, /Follow-up to Confirmed/);
  trip = tripOf(await ops(), stdId); assert.equal(trip.stage, "confirm"); assert.match(trip.next, /Confirm 1 booking/);
  await followUpConfirmed(stdId);
  trip = tripOf(await ops(), stdId); assert.equal(trip.stage, "ready"); assert.match(trip.next, /No Project yet/);
  assert.match(rowOf(await journey(), "order:" + stdId).next, /Confirmed\. Trip on 2027-03-22/);
  html = await myTrips(sp); assert.equal(status(html, stdId), "Booking confirmed");
  // Before the trip the survey exists but does not open yet.
  let s = await surveyPage(sp, ["survey", "trip", stdId]);
  assert.equal(s.status, 303); let invitePath = s.headers.get("location"); assert.match(invitePath, /^\/site\/survey\/i\/[a-f0-9]{40}$/);
  assert.match(await (await surveyPage("", invitePath.slice(6).split("/"))).text(), /opens on your trip date/i);

  // ---- Gateway edge cases on standard bookings for another date ----
  console.log("— Gateway edge cases");
  // Stripe reports a different amount: parked for review, Operations says check, Finance flags it.
  r = await book({ trip: standardTrip.slug, option: "0", guests: "1", date: DAY2 });
  const odd = db.prepare("SELECT id FROM website_orders WHERE stripe_session=?").get(stripe.checkouts.at(-1).id).id;
  checkSession(odd, "/site/trips/p/" + standardTrip.slug);
  assert.equal(await completePayment(odd, { amount_total: orderRow(odd).amount - 10000 }), "review");
  assert.equal(orderRow(odd).payment, "review");
  trip = tripOf(await ops(), odd); assert.equal(trip.stage, "confirm"); assert.match(trip.next, /Stripe reported a different amount/);
  money = await fin(); assert.equal(money.received.find((x) => x.id === odd)?.state, "check"); assert.ok(money.totals.toCheck >= 1);
  assert.match(rowOf(await journey(), "order:" + odd).next, /Stripe reported a different amount/);
  assert.ok(!(await delivery.paidReceipts()).some((x) => x.source === "ORDER:" + odd), "not counted as project revenue");
  html = await myTrips(cookieOf(r)); assert.equal(status(html, odd), "Payment under review");
  // A payment that arrives for a booking the customer cancelled goes to review.
  r = await book({ trip: standardTrip.slug, option: "0", guests: "1", date: DAY2 });
  const pc = cookieOf(r), gone = db.prepare("SELECT id FROM website_orders WHERE stripe_session=?").get(stripe.checkouts.at(-1).id).id;
  r = await send({ action: "cancel", id: gone }, pc); assert.equal(notice(r), "cancelled");
  assert.equal(stripe.sessions.get(orderRow(gone).stripe_session).status, "expired", "cancelling closed the payment page at Stripe first");
  const late = await deliver(sessionEvent("checkout.session.completed", gone, { payment_status: "paid" }));
  assert.equal(late.status, 200); assert.equal(late.body.state, "review"); assert.equal(orderRow(gone).payment, "review");
  money = await fin(); assert.equal(money.received.find((x) => x.id === gone)?.state, "cancelled");
  const seenBySales = !!rowOf(await journey(), "order:" + gone), seenByOps = !!tripOf(await ops(), gone);
  // OBSTACLE 7: money that arrives for a cancelled booking shows only in Finance (state "cancelled"). Sales'
  // list and Operations drop every cancelled booking (journey-model.ts buildJourney, delivery-model.ts live()),
  // so nobody who owns the customer is told a refund is due, and My trips still says "Cancelled".
  obstacle(7, !seenBySales && !seenByOps, `a payment for cancelled booking ${gone} is in Finance only (Sales list: ${seenBySales}, Operations: ${seenByOps}); My trips reads "${status(await myTrips(pc), gone)}"`);

  // =====================================================================================================
  // JOIN TOUR: Interest › Min. reached › Book › Pay › Travel › Feedback
  // =====================================================================================================
  console.log("— Join tour");
  const interest = (name, email, guests) => ({ kind: "interest", trip: joinTrip.slug, option: "0", date: DAY, guests: String(guests), count: "0", name, email, phone: "0812345678" });
  // 1. Interest: customer A (2 people) is the first for this date.
  ref=(await aff.trackVisit(creator.code,DAY)).split(";")[0];
  r = await send(interest("Join A", "join-a@example.invalid", 2)); assert.equal(r.status, 303, await r.clone().text()); assert.equal(notice(r), "sent");
  ref="";
  const pa = cookieOf(r), idA = db.prepare("SELECT id FROM website_requests WHERE profile=?").get(pa).id;
  html = await myTrips(pa); assert.equal(status(html, idA), "Waiting for more travellers"); assert.ok(card(html, idA).includes("2 / 3 interested"));
  const groupKey = "join:" + joinTrip.slug + "|" + DAY;
  j = await journey(); row = rowOf(j, groupKey);
  assert.equal(row.flow, "join"); assert.equal(row.step, 0); assert.equal(row.people, 2); assert.equal(row.action, undefined); assert.match(row.next, /1 more traveller needed/);
  r = await json(board, "/api/sales/journey", { action: "publish-group", slug: joinTrip.slug, day: DAY, title: joinTrip.title, price: 1500 });
  assert.equal(r.status, 409, "no price before the minimum");
  // 2. Min. reached: customer B (1 person) on another device takes the date to three.
  later(3600_000);
  r = await send(interest("Join B", "join-b@example.invalid", 1)); assert.equal(r.status, 303);
  const pb = cookieOf(r), idB = db.prepare("SELECT id FROM website_requests WHERE profile=?").get(pb).id;
  html = await myTrips(pa); assert.equal(status(html, idA), "Awaiting a proposal"); assert.match(card(html, idA), /preparing your itinerary and price/);
  j = await journey(); row = rowOf(j, groupKey);
  assert.equal(row.step, 1); assert.equal(row.people, 3); assert.equal(row.action, "publish-group"); assert.match(row.next, /Publish the price to the 2 customers/);
  assert.ok(!(await fin()).awaiting.some((a) => a.key === "request:" + idA), "nothing to collect before a price");
  // Sales publishes one price per person to everyone waiting.
  r = await json(board, "/api/sales/journey", { action: "publish-group", slug: joinTrip.slug, day: DAY, title: joinTrip.title, price: 1875, note: "Guide, lunch and transfers" });
  assert.equal(r.status, 200); assert.equal((await r.json()).published, 2);
  assert.equal(request(idA).amount, 300000); assert.equal(request(idB).amount, 150000);
  j = await journey(); row = rowOf(j, groupKey); assert.equal(row.step, 2); assert.equal(row.action, undefined);
  money = await fin(); assert.ok(money.awaiting.some((a) => a.key === "request:" + idA && a.amount === 300000 && /Quote sent/.test(a.state)));
  // 3. Book: each customer confirms from My trips. 4. Pay from My trips, at Stripe.
  const joinIds = {};
  for (const [p, id, who] of [[pa, idA, "A"], [pb, idB, "B"]]) {
    html = await myTrips(p); assert.equal(status(html, id), "Review your proposal");
    const rev = button(html, id, "confirm"); assert.ok(rev !== null, "Confirm booking button");
    r = await send({ action: "confirm", id, revision: rev }, p); assert.equal(r.status, 303, await r.clone().text()); assert.equal(notice(r), "confirmed");
    html = await myTrips(p); assert.equal(status(html, id), "Booking confirmed");
    const payRev = button(html, id, "pay"); assert.ok(payRev !== null, "Pay securely button");
    if (who === "A") assert.ok((await fin()).awaiting.some((a) => a.key === "request:" + idA && /Confirmed by the customer/.test(a.state)));
    r = await send({ action: "pay", id, revision: payRev }, p); assert.match(r.headers.get("location") || "", /^https:\/\/checkout\.stripe\.com\//, await r.clone().text());
    joinIds[who] = request(id).order_id; assert.ok(orders.validOrderId(joinIds[who]));
    c = checkSession(joinIds[who], "/my-trips"); assert.equal(c.params.get("customer_email"), `join-${who.toLowerCase()}@example.invalid`);
    assert.ok((await fin()).awaiting.some((a) => a.key === "order:" + joinIds[who]), "Finance: paying now");
    later(5 * 60_000);
    assert.equal(await completePayment(joinIds[who]), "paid");
    html = await myTrips(p); assert.equal(status(html, id), "Payment received");
  }
  j = await journey();
  assert.equal(rowOf(j, groupKey), undefined, "everyone booked: the interest row leaves the list");
  for (const id of Object.values(joinIds)) { row = rowOf(j, "order:" + id); assert.equal(row.flow, "join"); assert.equal(FLOWS.join.steps[row.step], "Travel"); assert.equal(row.action, "take-order"); }
  trip = tripOf(await ops(), joinIds.A);
  // OBSTACLE 9: a booking paid from a request is stored with quantity 1 whatever the group size
  // (app/api/site/requests/route.ts, createOrder quantity: 1, the size only in the label "2 travellers"). So
  // Operations counts 2 people on this departure instead of 3, Sales shows "1 traveller" for a party of two, and
  // travellers-this-month and per-owner reports undercount every join and private tour.
  obstacle(9, trip.people === 2 && rowOf(j, "order:" + joinIds.A).people === 1, `join departure: Operations counts ${trip.people} people for 3 travellers; Sales shows ${rowOf(j, "order:" + joinIds.A).people} traveller for customer A's party of 2`);
  assert.equal(trip.flow, "join"); assert.equal(trip.bookings.length, 2); assert.equal(trip.amount, 450000); assert.equal(trip.stage, "confirm"); assert.match(trip.next, /2 bookings not taken/);
  money = await fin(); for (const id of Object.values(joinIds)) assert.equal(money.received.find((x) => x.id === id)?.state, "paid");
  const receipts = await delivery.paidReceipts(); for (const id of Object.values(joinIds)) assert.ok(receipts.some((x) => x.source === "ORDER:" + id));
  // Sales presses "Take it" on a join booking: the list posts the order to /api/website/orders.
  r = await json(ordersRoute, "/api/website/orders", { action: "accept", id: joinIds.A });
  // OBSTACLE 1: "Take it" on a paid join-tour booking fails with 409 "Take the original website request first."
  // The join interest was never taken (nobody takes interests; publish-group records no owner), and once the
  // customer pays, the request leaves Sales › Trips & requests, so the list offers no way to take it.
  obstacle(1, r.status === 409, `"Take it" on a paid join booking answers ${r.status} ${JSON.stringify(await r.clone().json())}; the request it needs taken is no longer on the list`);
  // Workaround: take the original requests where Quotations does (/api/website/requests accept).
  for (const id of [idA, idB]) { r = await staffForm({ action: "accept", id, revision: request(id).revision }); assert.equal(r.status, 200, await r.clone().text()); }
  j = await journey(); for (const id of Object.values(joinIds)) { assert.equal(rowOf(j, "order:" + id).action, undefined); assert.match(rowOf(j, "order:" + id).next, /Follow-up to Confirmed/); }
  trip = tripOf(await ops(), joinIds.A); assert.equal(trip.stage, "confirm"); assert.match(trip.next, /Confirm 2 bookings/);
  for (const id of Object.values(joinIds)) await followUpConfirmed(id);
  trip = tripOf(await ops(), joinIds.A); assert.equal(trip.stage, "ready"); assert.match(trip.next, /Add this date as a departure/);
  html = await myTrips(pa);
  // OBSTACLE 2 (minor): a join/private customer's card never shows that the team confirmed the trip, nor later
  // that it was travelled. It reads "Payment received" throughout (a standard booking reads "Booking confirmed",
  // then "Travelled"): lib/website/my-trips.ts leadState() never looks at the booking's Follow-up or date.
  obstacle(2, status(html, idA) === "Payment received", `after staff confirmed, the join customer's card still reads "${status(html, idA)}"`);

  // =====================================================================================================
  // PRIVATE TOUR: Request › Itinerary + quote › Book › Pay › Travel › Feedback
  // =====================================================================================================
  console.log("— Private tour");
  r = await send({ kind: "private", trip: "", date: DAY, guests: "6", name: "Private Customer", email: "private@example.invalid", phone: "0898765432", note: "Family of six, vegetarian food" });
  assert.equal(r.status, 303, await r.clone().text()); assert.equal(notice(r), "sent");
  const pp = cookieOf(r), idP = db.prepare("SELECT id FROM website_requests WHERE profile=?").get(pp).id;
  html = await myTrips(pp); assert.equal(status(html, idP), "Awaiting a proposal");
  j = await journey(); row = rowOf(j, "request:" + idP);
  assert.equal(row.flow, "private"); assert.equal(row.step, 0); assert.equal(row.action, "take-request"); assert.equal(row.people, 6);
  // "Take it": the list posts the request id with the revision it read.
  r = await staffForm({ action: "accept", id: idP, revision: j.revisions[idP] });
  assert.equal(r.status, 200, await r.clone().text()); assert.match(JSON.stringify((await r.json()).project), /switched off/);
  j = await journey(); row = rowOf(j, "request:" + idP);
  assert.equal(row.step, 1); assert.equal(row.owner, "sales.junior"); assert.equal(row.open.label, "Write quote"); assert.match(row.next, /Write the itinerary and the price/);
  html = await myTrips(pp); assert.equal(status(html, idP), "Awaiting a proposal");
  // Sales writes the proposal and publishes it (Quotations › Publish).
  r = await staffForm({ action: "publish", id: idP, revision: j.revisions[idP], title: "Private family day", body: "Day 1: village walk and cooking class", amount: 18000 });
  assert.equal(r.status, 200, await r.clone().text());
  j = await journey(); row = rowOf(j, "request:" + idP); assert.equal(row.step, 2); assert.equal(row.amount, 1800000); assert.match(row.next, /Quote shared/);
  money = await fin(); assert.ok(money.awaiting.some((a) => a.key === "request:" + idP && a.amount === 1800000 && /Quote sent/.test(a.state)));
  html = await myTrips(pp); assert.equal(status(html, idP), "Review your proposal"); assert.ok(card(html, idP).includes("/proposal/" + request(idP).share));
  r = await send({ action: "confirm", id: idP, revision: button(html, idP, "confirm") }, pp); assert.equal(notice(r), "confirmed");
  assert.match(rowOf(await journey(), "request:" + idP).next, /The customer confirmed/);
  assert.ok((await fin()).awaiting.some((a) => a.key === "request:" + idP && /Confirmed by the customer/.test(a.state)));
  html = await myTrips(pp);
  r = await send({ action: "pay", id: idP, revision: button(html, idP, "pay") }, pp); assert.match(r.headers.get("location") || "", /^https:\/\/checkout\.stripe\.com\//);
  let privId = request(idP).order_id, firstSession = orderRow(privId).stripe_session;
  checkSession(privId, "/my-trips");
  j = await journey(); row = rowOf(j, "order:" + privId);
  assert.equal(row.flow, "private"); assert.equal(FLOWS.private.steps[row.step], "Pay"); assert.equal(rowOf(j, "request:" + idP), undefined);
  // The customer leaves the payment page open. After ten minutes that booking is cancelled and its page closed at Stripe;
  // the confirmed request stays, with its price, and can be paid with a new booking.
  const leftId = privId, leftSession = firstSession;
  later(11 * 60_000);
  html = await myTrips(pp);
  assert.deepEqual([orderRow(leftId).payment, orderRow(leftId).handling], ["expired", "cancelled"]); assert.ok(stripe.expired.includes(leftSession));
  r = await deliver(sessionEvent("checkout.session.expired", leftId, { status: "expired", payment_status: "unpaid" }));
  assert.equal(r.status, 200); assert.equal(orderRow(leftId).handling, "cancelled");
  assert.equal(status(html, idP), "Booking confirmed"); assert.ok(!card(html, idP).includes('name="action" value="repay"'), "that booking cannot be paid again");
  money = await fin();
  // OBSTACLE 8: while the quote waits for a new payment, Sales and Finance must not lose it.
  const salesSees = !!rowOf(await journey(), "request:" + idP), finSees = money.awaiting.some((a) => a.key === "request:" + idP);
  obstacle(8, !salesSees && !finSees, `after the checkout expired, the confirmed private booking is on Sales' list: ${salesSees}, in Finance awaiting: ${finSees}`);
  assert.ok(salesSees && finSees);
  r = await send({ action: "pay", id: idP, revision: button(html, idP, "pay") }, pp); assert.match(r.headers.get("location") || "", /^https:\/\/checkout\.stripe\.com\//);
  privId = request(idP).order_id; firstSession = orderRow(privId).stripe_session; assert.notEqual(privId, leftId);
  // Within the ten minutes, pay again from My trips: the old page is closed at Stripe, a new session opens and is paid.
  later(2 * 60_000);
  html = await myTrips(pp); assert.ok(card(html, idP).includes('name="action" value="repay"'), "a pay button");
  r = await send({ action: "repay", id: idP }, pp); assert.match(r.headers.get("location") || "", /^https:\/\/checkout\.stripe\.com\//, r.headers.get("location"));
  assert.ok(stripe.expired.includes(firstSession), "the old session was asked to expire");
  assert.notEqual(orderRow(privId).stripe_session, firstSession); assert.equal(orderRow(privId).payment, "pending");
  checkSession(privId, "/my-trips", true);
  // A late "expired" for the old page must not undo the new one.
  stripe.sessions.get(firstSession).status = "expired";
  const stale = sessionEvent("checkout.session.expired", privId); stale.data.object.id = firstSession;
  assert.equal((await deliver(stale)).status, 200); assert.equal(orderRow(privId).payment, "pending");
  later(5 * 60_000);
  assert.equal(await completePayment(privId), "paid");
  html = await myTrips(pp); assert.equal(status(html, idP), "Payment received");
  j = await journey(); row = rowOf(j, "order:" + privId);
  assert.equal(FLOWS.private.steps[row.step], "Travel"); assert.equal(row.action, undefined, "taken with the request"); assert.match(row.next, /Follow-up to Confirmed/);
  trip = tripOf(await ops(), privId); assert.equal(trip.flow, "private"); assert.equal(trip.key, "private:" + privId); assert.equal(trip.stage, "confirm");
  money = await fin(); assert.equal(money.received.find((x) => x.id === privId)?.state, "paid"); assert.ok(!money.awaiting.some((a) => a.key === "request:" + idP));
  assert.equal((await delivery.paidReceipts()).find((x) => x.source === "ORDER:" + privId)?.amountSatang, 1800000);
  await followUpConfirmed(privId);
  trip = tripOf(await ops(), privId); assert.equal(trip.stage, "ready"); assert.match(trip.next, /No Project yet/);
  assert.deepEqual(stripe.other, [], "no other Stripe address was called");

  // =====================================================================================================
  // TRAVEL DAY and FEEDBACK, for all three
  // =====================================================================================================
  console.log("— Trip day " + DAY);
  setDay(DAY);
  const o = await ops();
  for (const id of [stdId, joinIds.A, privId]) assert.equal(tripOf(o, id).stage, "today", id);
  j = await journey();
  const stale3 = [stdId, joinIds.A, privId].every((id) => rowOf(j, "order:" + id).next === `Confirmed. Trip on ${DAY}: send the final details a few days before.`);
  // OBSTACLE 3 (minor): on the trip date Sales still reads "send the final details a few days before", while
  // Operations says "Travelling today" (journey-model.ts orderRow treats date >= today as before the trip).
  obstacle(3, stale3, "on the trip date Sales' next step still says to send the final details a few days before");

  // Standard: My trips should offer "Give feedback" from the trip date.
  html = await myTrips(sp);
  const feedbackLink = card(html, stdId).includes("/survey/trip/" + stdId);
  // OBSTACLE 4: "Give feedback" never appears in My trips. lib/website/my-trips.ts feedback() works out the last
  // day with validDay(day), which is only true for dates AFTER today, so from the trip date on `until` is "" and
  // the link is hidden. Home's "How was your trip?" uses the same function.
  obstacle(4, !feedbackLink && !(await myTrips(sp, "?")).includes("How was your trip?"), `on the trip date the standard booking card has no "Give feedback" link (status "${status(html, stdId)}")`);
  // Workaround: open the address the button would have, /survey/trip/<booking>, as the signed-in owner.
  s = await surveyPage(sp, ["survey", "trip", stdId]); assert.equal(s.status, 303); invitePath = s.headers.get("location");
  const stdToken = invitePath.split("/").pop();
  let page = await (await surveyPage("", ["survey", "i", stdToken])).text();
  assert.match(page, /How was your Local Alike experience/); assert.ok(!/opens on your trip date/i.test(page));
  assert.equal((await surveyPage("e".repeat(32), ["survey", "trip", stdId])).status, 404, "someone else's device gets nothing");
  r = await submitSurvey(stdToken); assert.equal(r.status, 200, await r.clone().text()); assert.equal((await r.json()).repeated, false);
  assert.match(await (await surveyPage("", ["survey", "i", stdToken])).text(), /You have already shared your feedback/);
  assert.equal((await submitSurvey(stdToken)).status, 409, "one response per booking");

  // Join and private: the paid booking is shown as its request card.
  for (const [p, id, orderId, label] of [[pa, idA, joinIds.A, "join"], [pb, idB, joinIds.B, "join"], [pp, idP, privId, "private"]]) {
    html = await myTrips(p);
    // OBSTACLE 5: join-tour and private-tour customers have no way to the survey. Their paid booking is shown as
    // the request card (lib/website/traveller.ts MINE hides the order behind its request), the request card has
    // no feedback button at all (lib/website/my-trips.ts row(), request branch), and /survey/trip/<booking>
    // answers 404 because lib/surveys/site.ts only accepts a My trips item whose source is "order".
    const direct = await surveyPage(p, ["survey", "trip", id]); // the address the card's button opens
    obstacle(5, !card(html, id).includes("/survey/trip/") && direct.status === 404, `${label} customer: no feedback button on the card and /survey/trip/${orderId} answers ${direct.status}`);
    let token;
    assert.equal(direct.status, 303); assert.ok(card(html, id).includes("/survey/trip/" + id), "a feedback button on the request card");
    token = direct.headers.get("location").split("/").pop().split("?")[0];
    r = await submitSurvey(token, { overall: 4, nps: 8 }); assert.equal(r.status, 200, await r.clone().text());
    assert.match(await (await surveyPage("", ["survey", "i", token])).text(), /You have already shared your feedback/);
  }
  const responses = db.prepare("SELECT participant FROM survey_responses WHERE completed=1").all().map((x) => x.participant).sort();
  assert.deepEqual(responses, ["order:" + joinIds.A, "order:" + joinIds.B, "order:" + privId, "order:" + stdId].sort());
  const kinds = db.prepare("SELECT trip_slug,kind FROM survey_instances").all();
  // OBSTACLE 6 (minor): every survey opened from a booking uses the join-tour template (lib/surveys/site.ts calls
  // ensureInstance without a kind), and all custom private tours on one date share one survey ("private" + date).
  assert.equal(kinds.find((k) => k.trip_slug === "private-" + privId.toLowerCase())?.kind, "private-tour", "a private tour has its own survey");
  obstacle(6, kinds.every((k) => k.kind === "join-tour"),`survey kinds: ${kinds.map((k) => k.trip_slug + "=" + k.kind).join(", ")}`);

  // The day after: Feedback in Sales and Operations; My trips calls the standard booking travelled.
  setDay("2027-03-23");
  j = await journey(); const o2 = await ops();
  for (const id of [stdId, joinIds.A, joinIds.B, privId]) {
    const rr = rowOf(j, "order:" + id); assert.equal(FLOWS[rr.flow].steps[rr.step], "Feedback"); assert.equal(rr.done, false);
    assert.equal(tripOf(o2, id).stage, "feedback");
  }
  html = await myTrips(sp); assert.equal(status(html, stdId), "Travelled");
  html = await myTrips(pa);
  obstacle(2, status(html, idA) === "Payment received", `after the trip the join customer's card still reads "${status(html, idA)}" (a standard booking reads "Travelled")`);

  // Fourteen days after the trip: finished everywhere.
  setDay("2027-04-06");
  j = await journey(); const o3 = await ops();
  for (const id of [stdId, joinIds.A, joinIds.B, privId]) { assert.equal(rowOf(j, "order:" + id).done, true); assert.equal(tripOf(o3, id).stage, "done"); }
  money = await fin(); for (const id of [stdId, joinIds.A, joinIds.B, privId]) assert.equal(money.received.find((x) => x.id === id)?.state, "paid");
  assert.equal(money.awaiting.length, 0);

  // Performance: the shared report reads the same records (lib/performance/report.ts).
  const { reportSQL, totals } = load(path.resolve("lib/performance/report.ts")), report = () => db.prepare(reportSQL).all();
  {
    await load(path.resolve("lib/projects/trip-links-store.ts")).tripTypes(stubs["cloudflare:workers"].env.DB);
    const of = (rows, flow) => totals(rows.filter((r) => r.flow === flow));
    // Until someone confirms the trip's type, a booking with no request stays "Type unconfirmed": never guessed from its name.
    let rows = report(), t = of(rows, "unknown");
    assert.deepEqual([t.bookings, t.pax, t.values.get("THB"), t.review], [1, 2, 240000, 1], "standard booking counted once; the payment in review apart; the cancelled one left out");
    db.prepare("INSERT INTO trip_types (trip_slug,type,confirmed_by,confirmed_at) VALUES (?,?,?,?)").run("doi-tung-starry-night", "standard", "test", "2027-03-01");
    rows = report();
    t = of(rows, "standard"); assert.deepEqual([t.bookings, t.pax, t.values.get("THB"), t.review], [1, 2, 240000, 1]);
    // Join: interest reached the minimum, both requests paid; travellers and money match Operations (2 bookings, ฿4,500).
    t = of(rows, "join"); assert.deepEqual([t.enquiries, t.interest, t.converted, t.bookings, t.pax, t.values.get("THB")], [2, 3, 2, 2, 3, 450000]);
    // Private: the request and its booking share one program key, so they group together.
    t = of(rows, "private"); assert.deepEqual([t.enquiries, t.converted, t.bookings, t.pax, t.values.get("THB")], [1, 1, 1, 6, 1800000]);
    assert.deepEqual([...new Set(rows.filter((r) => r.flow === "private").map((r) => r.slug))], ["private"]);
    // Every paid, uncancelled booking appears exactly once, with the same money Finance shows as received.
    t = totals(rows); assert.equal(t.bookings, 4); assert.equal(t.values.get("THB"), 240000 + 450000 + 1800000);
    assert.equal(t.values.get("THB"), money.received.filter((x) => x.state === "paid").reduce((n, x) => n + x.amount, 0), "Performance and Finance agree");
  }
  // =====================================================================================================
  // JOIN TOUR, BOOKED DIRECTLY: Book › Pay › Travel › Feedback, no interest request first
  // =====================================================================================================
  console.log("— Join tour booked directly");
  {
    // A shared departure anyone can book straight away (minimum 1), confirmed as a join tour by staff.
    const directTrip = { ...seeded[2], ...base, minimum: 1, options: [{ label: "Shared departure", price: 1500 }] };
    await store.saveDoc("fixture", { kind: "trip", revision: (await store.readDoc("trip:" + directTrip.slug)).revision, data: directTrip });
    const links = load(path.resolve("lib/projects/trip-links-store.ts"));
    await links.setTripType(directTrip.slug, "join", STAFF);
    const DIRECT = "2027-05-10", before = report();
    const go = async (guests) => {
      const b = await book({ trip: directTrip.slug, option: "0", guests: String(guests), date: DIRECT });
      assert.match(b.headers.get("location"), /^https:\/\/checkout\.stripe\.com\//, b.headers.get("location"));
      devices.push(cookieOf(b));
      return db.prepare("SELECT id FROM website_orders WHERE stripe_session=?").get(stripe.checkouts.at(-1).id).id;
    };
    const devices = [], d1 = await go(2), d2 = await go(1);
    assert.deepEqual([orderRow(d1).amount, orderRow(d2).amount], [300000, 150000]);
    assert.equal(rowOf(await journey(), "order:" + d1).flow, "join", "Sales: a join booking, though no request came first");
    assert.equal(rowOf(await journey(), "order:" + d1).unconfirmed, undefined, "the type was confirmed");
    later(60_000);
    assert.equal(await completePayment(d1, { customer_details: { name: "Direct One", email: "direct1@example.invalid", phone: "+66800000011" } }), "paid");
    assert.equal(await completePayment(d2, { customer_details: { name: "Direct Two", email: "direct2@example.invalid", phone: "+66800000012" } }), "paid");
    // Operations: one departure with both bookings and three travellers; Finance has both as received.
    const o = await ops(), dep = tripOf(o, d1);
    assert.equal(dep.flow, "join"); assert.equal(tripOf(o, d2)?.key, dep.key, "both direct bookings are one departure");
    assert.deepEqual([dep.bookings.length, dep.people, dep.amount], [2, 3, 450000]);
    const m = await fin();
    for (const id of [d1, d2]) assert.equal(m.received.find((x) => x.id === id)?.state, "paid");
    // Performance: the same departure, as a join tour, counted once; no requests were invented.
    const rowsNow = report(), mine = totals(rowsNow.filter((r) => r.slug === directTrip.slug));
    assert.deepEqual([mine.bookings, mine.pax, mine.values.get("THB"), mine.enquiries, mine.interest], [2, 3, 450000, 0, 0]);
    assert.ok(rowsNow.filter((r) => r.slug === directTrip.slug).every((r) => r.flow === "join"));
    assert.equal(totals(rowsNow).bookings, totals(before).bookings + 2);
    // Live seats: staff switch them on and give the departure 4 seats; 3 are paid. Two customers press Pay for the
    // last seat at the same moment: exactly one is sent to Stripe, the other is told the date is full.
    const liveSeats = load(path.resolve("lib/projects/trip-live-seats.ts"));
    await liveSeats.setLiveSeats(directTrip.slug, true, STAFF);
    const linked = await links.addDeparture({ projectId: "PRJ-DIRECT", tripSlug: directTrip.slug, date: DIRECT, seatsMax: 4, seatsMin: 1 }, STAFF);
    // A new departure is a draft: with seats on, a draft is closed, never sold uncapped.
    assert.equal(linked.departure.stage, "draft");
    assert.match(await book({ trip: directTrip.slug, option: "0", guests: "1", date: DIRECT }).then((r) => r.headers.get("location")), /booking=gone/, "a draft departure takes no bookings while seats are on");
    await links.updateDeparture("PRJ-DIRECT", { stage: "active" }, linked.departure.revision, STAFF);
    const attempt = () => book({ trip: directTrip.slug, option: "0", guests: "1", date: DIRECT }).then((r) => r.headers.get("location"));
    const held = () => db.prepare("SELECT count(*) AS n FROM website_orders WHERE trip_slug=? AND travel_date=? AND payment='pending'").get(directTrip.slug, DIRECT).n;
    const raced = await Promise.all([attempt(), attempt()]);
    assert.equal(raced.filter((l) => l.startsWith("https://checkout.stripe.com/")).length, 1, "one customer gets the last seat: " + raced.join(" | "));
    assert.equal(raced.filter((l) => /booking=gone/.test(l)).length, 1, "the other is told the date is full");
    assert.equal(held(), 1, "only one seat is held");
    assert.match(await attempt(), /booking=gone/, "a full departure takes no more bookings");
    assert.equal(held(), 1);
    // Trip day and after: Feedback, then done, as for the other flows.
    setDay(DIRECT);
    j = await journey(); assert.equal(FLOWS.join.steps[rowOf(j, "order:" + d1).step], "Travel");
    setDay("2027-05-11");
    j = await journey(); assert.equal(FLOWS.join.steps[rowOf(j, "order:" + d1).step], "Feedback"); assert.equal(tripOf(await ops(), d1).stage, "feedback");
    // The customer gives feedback from My trips, once.
    const fb = await surveyPage(devices[0], ["survey", "trip", d1]); assert.equal(fb.status, 303, "a direct join customer reaches the survey");
    const fbToken = fb.headers.get("location").split("/").pop().split("?")[0];
    assert.equal((await submitSurvey(fbToken, { overall: 5, nps: 10 })).status, 200);
    assert.equal((await submitSurvey(fbToken)).status, 409, "one response per booking");
    assert.ok(db.prepare("SELECT 1 FROM survey_responses WHERE participant=? AND completed=1").get("order:" + d1));
    setDay("2027-05-25");
    assert.equal(rowOf(await journey(), "order:" + d1).done, true); assert.equal(tripOf(await ops(), d1).stage, "done");

    // Departure finance (Performance › Departure finance): the departure's Project next to its paid bookings. Nothing is
    // allocated yet, so both bookings are named as not allocated; no costs recorded, so cost and profit are not final.
    const dfx_fin = load(path.resolve("lib/performance/departure-finance-store.ts"));
    const dfx_prj = (await links.addDeparture({ projectId: "PRJ-FIN", tripSlug: directTrip.slug, date: DIRECT, seatsMax: 4, seatsMin: 1 }, STAFF)).departure.projectId;
    const dfx_dbStub = stubs["cloudflare:workers"].env.DB;
    let dfx_fr = await dfx_fin.departureFinanceReport(dfx_dbStub), df = dfx_fr.departures.find((x) => x.projectId === dfx_prj);
    assert.deepEqual([df.type, df.bookings, df.participants, df.occupancy, df.bookedSatang, df.allocatedSatang], ["join", 2, 3, 75, 450000, 0]);
    assert.equal(df.unallocated.length, 2);
    assert.deepEqual([df.costSatang, df.actualProfitSatang, df.marginPercent, df.breakEven], [0, null, null, null]);
    assert.ok(dfx_fr.unlinked.length > 0 && !dfx_fr.unlinked.some((id) => df.unallocated.includes(id)), "bookings of other trips show as linked to no Project");
    // A paid booking allocated to the Project as revenue is no longer listed as not allocated.
    const dfx_fstore = load(path.resolve("lib/company/project-finance-store.ts"));
    const dfx_one = df.unallocated[0], dfx_amountOne = db.prepare("SELECT amount FROM website_orders WHERE id=?").get(dfx_one).amount;
    db.prepare("INSERT INTO company_records (id,module,revision,payload,updated_at) VALUES ('PROJECT-FINANCE-V1','project-finance',1,?,'2027-05-01')")
      .run(JSON.stringify({ revision: 1, lastMutation: "", payments: [], credits: [], configs: {}, revenueLinks: [{ projectId: dfx_prj, source: "ORDER:" + dfx_one, amountSatang: dfx_amountOne }], events: [] }));
    assert.equal((await dfx_fstore.financeState(dfx_dbStub)).revenueLinks.length, 1);
    dfx_fr = await dfx_fin.departureFinanceReport(dfx_dbStub); df = dfx_fr.departures.find((x) => x.projectId === dfx_prj);
    assert.deepEqual([df.allocatedSatang, df.unallocated.length], [dfx_amountOne, 1]);

    // ---- Program ↔ website trip link: a linked booking shows on its program and departure, nothing else does ----
    const ptl = load(path.resolve("lib/programs/program-trip-links.ts")), ptls = load(path.resolve("lib/programs/program-trip-links-store.ts"));
    for (const s of ["group-test-program-a", "group-test-program-b"]) db.prepare("INSERT INTO tour_programs(slug,record,actor) VALUES(?,'{}',?)").run(s, STAFF);
    const libraryPrograms = db.prepare("SELECT slug FROM tour_programs ORDER BY slug").all().map((x) => x.slug);
    assert.ok(libraryPrograms.length >= 2 && !libraryPrograms.includes(directTrip.slug), "programs and website trips share no key");
    const [progA, progB] = libraryPrograms;
    const forProgram = async (prog) => {
      const keys = ptl.programKeys(prog, await ptls.programTripLinks(dfx_dbStub)).slice(1);
      const inScope = (slug) => ptl.inProgramScope(slug, prog, prog, keys);
      return { keys, rows: report().filter((r) => inScope(r.slug)), departures: (await dfx_fin.departureFinanceReport(dfx_dbStub)).departures.filter((d) => inScope(d.tripSlug)) };
    };
    let pa = await forProgram(progA);
    assert.deepEqual([pa.keys, pa.rows.length, pa.departures.length], [[], 0, 0], "Not linked: the program shows none of the website's bookings");
    await ptls.linkProgramTrip(dfx_dbStub, progA, directTrip.slug, STAFF);
    await ptls.linkProgramTrip(dfx_dbStub, progA, directTrip.slug, STAFF); // linking again changes nothing
    pa = await forProgram(progA);
    const directPaid = report().filter((r) => r.slug === directTrip.slug).reduce((n, r) => n + r.bookings, 0);
    assert.ok(directPaid > 0);
    assert.equal(pa.rows.reduce((n, r) => n + r.bookings, 0), directPaid, "every paid booking of the linked trip is on the program");
    assert.ok(pa.rows.every((r) => r.slug === directTrip.slug), "no other trip's bookings");
    assert.ok(pa.departures.some((d) => d.projectId === dfx_prj), "the trip's departure shows on the program");
    // A trip belongs to one program, so nothing counts twice; a program's own page and unknown trips are refused.
    await assert.rejects(ptls.linkProgramTrip(dfx_dbStub, progB, directTrip.slug, STAFF), /already linked/);
    await assert.rejects(ptls.linkProgramTrip(dfx_dbStub, progB, progA, STAFF), /website trip|program's own page/);
    await assert.rejects(ptls.linkProgramTrip(dfx_dbStub, progB, "no-such-trip", STAFF), /Choose a website trip/);
    await assert.rejects(ptls.linkProgramTrip(dfx_dbStub, "no-such-program", directTrip.slug, STAFF), /Choose a program/);
    const pb = await forProgram(progB);
    assert.deepEqual([pb.rows.length, pb.departures.length], [0, 0], "the other program stays separate");
    const unlinkedTrips = report().filter((r) => r.slug !== directTrip.slug && r.bookings > 0);
    assert.ok(unlinkedTrips.length > 0 && unlinkedTrips.every((r) => !pa.rows.includes(r)), "unlinked trips stay out of the program");
    // Choosing a single trip in the program's report shows that trip alone.
    assert.equal(report().filter((r) => ptl.inProgramScope(r.slug, unlinkedTrips[0].slug, progA, pa.keys)).every((r) => r.slug === unlinkedTrips[0].slug), true);
    // A website trip's new address carries its link.
    const moves = load(path.resolve("lib/website/slug-moves.ts"));
    await dfx_dbStub.batch(await moves.moveStatements(dfx_dbStub, "trip", directTrip.slug, directTrip.slug + "-new", STAFF));
    assert.deepEqual((await ptls.programTripLinks(dfx_dbStub)).map((l) => [l.program, l.trip]), [[progA, directTrip.slug + "-new"]]);
    await dfx_dbStub.batch(await moves.moveStatements(dfx_dbStub, "trip", directTrip.slug + "-new", directTrip.slug, STAFF));
    await ptls.unlinkProgramTrip(dfx_dbStub, progA, directTrip.slug);
    assert.deepEqual((await forProgram(progA)).rows.length, 0, "unlinked again: back to Not linked");

    // ---- Approved rules: refunds, net payments, add-ons, break-even (synthetic data, nothing sent anywhere) ----
    const refundOrder = db.prepare("SELECT id, amount, stripe_payment_intent AS pi FROM website_orders WHERE id=?").get(d1);
    const refundRows = () => db.prepare("SELECT refund_id, status, amount FROM booking_refunds WHERE order_id=? ORDER BY refund_id").all(d1).map((x) => [x.refund_id, x.status, x.amount]);
    const refundEvent = (type) => ({ id: "evt_test_" + ++events, type, data: { object: { id: "ch_test_1", object: "charge", payment_intent: refundOrder.pi } } });
    // Partial refund made in Stripe; Stripe tells the webhook (twice, as it may).
    stripe.refunds.set(refundOrder.pi, [{ id: "re_test_partial1", amount: 50000, currency: "thb", status: "succeeded", created: 1800000000, payment_intent: refundOrder.pi }]);
    for (let i = 0; i < 2; i++) { const w = await deliver(refundEvent("charge.refunded")); assert.deepEqual([w.status, w.body.refunds], [200, 1]); }
    assert.deepEqual(refundRows(), [["re_test_partial1", "succeeded", 50000]], "a repeated event records the refund once");
    // Out of order: a refund created earlier arrives later, first pending, then succeeded.
    stripe.refunds.get(refundOrder.pi).push({ id: "re_test_early02", amount: 25000, currency: "thb", status: "pending", created: 1799999000, payment_intent: refundOrder.pi });
    await deliver(refundEvent("refund.created"));
    assert.deepEqual(refundRows().map((x) => x[1]), ["pending", "succeeded"]);
    stripe.refunds.get(refundOrder.pi)[1].status = "succeeded";
    await deliver(refundEvent("refund.updated"));
    assert.deepEqual(refundRows(), [["re_test_early02", "succeeded", 25000], ["re_test_partial1", "succeeded", 50000]]);
    // A signed refund event for a payment this website does not know changes nothing; an unsigned one is refused.
    assert.deepEqual((await deliver({ id: "evt_x", type: "charge.refunded", data: { object: { payment_intent: "pi_unknown_123" } } })).body.ignored, true);
    assert.equal((await deliver(refundEvent("charge.refunded"), "wrong")).status, 400);
    // Finance sees the booking's net payment; Finance's own check gives the same rows (idempotent).
    const finReply = await (await finRoute.GET()).json();
    assert.deepEqual(finReply.refunds[d1], { paid: refundOrder.amount, refunded: 75000, net: refundOrder.amount - 75000, state: "partial", rows: finReply.refunds[d1].rows });
    const recheck = await (await finRoute.POST(new Request(origin + "/api/finance/payments", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ action: "refunds", order: d1 }) }))).json();
    assert.deepEqual([recheck.checked, recheck.refunds, recheck.problems], [1, 2, []]);
    assert.equal(refundRows().length, 2);
    assert.equal((await finRoute.POST(new Request(origin + "/api/finance/payments", { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: JSON.stringify({ action: "refunds" }) }))).status, 403, "same-origin only");
    assert.equal(db.prepare("SELECT payment FROM website_orders WHERE id=?").get(d1).payment, "paid", "recording a refund never changes the booking's payment state");
    assert.ok(!stripe.other.some((u) => /refunds/.test(u) && !/payment_intent=/.test(u)), "no refund is ever created in Stripe");

    // CRM: net payments per customer and company-wide lifetime value use the recorded refunds.
    const crmStore = load(path.resolve("lib/crm/store.ts"));
    await crmStore.syncWebsite(true).catch(() => {});
    const value = await crmStore.customerValueReport();
    assert.ok(value.byCurrency.thb && value.byCurrency.thb.refunded >= 75000, "lifetime value subtracts recorded refunds");
    assert.equal(value.byCurrency.thb.net, value.byCurrency.thb.paid - value.byCurrency.thb.refunded);
    assert.match(value.basis, /not accounting revenue/);

    // Paid add-on for the booking: shown beside the departure, not in its booking total.
    db.exec("CREATE TABLE IF NOT EXISTS commerce_orders(id TEXT PRIMARY KEY,channel TEXT NOT NULL,payment TEXT NOT NULL,fulfilment TEXT NOT NULL,revision INTEGER NOT NULL,total REAL NOT NULL,data_json TEXT NOT NULL,website_order TEXT,external_platform TEXT,external_ref TEXT,expires_at TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)");
    db.prepare("INSERT INTO commerce_orders VALUES ('CO-TEST-1','tour-addon','paid','new',1,450.5,'{}',?,NULL,NULL,NULL,'2027-05-01','2027-05-01')").run(d1);
    db.prepare("INSERT INTO commerce_orders VALUES ('CO-TEST-2','tour-addon','refunded','new',1,999,'{}',?,NULL,NULL,NULL,'2027-05-01','2027-05-01')").run(d1);
    dfx_fr = await dfx_fin.departureFinanceReport(dfx_dbStub); df = dfx_fr.departures.find((x) => x.projectId === dfx_prj);
    assert.deepEqual([df.bookedSatang, df.addOns, df.addOnsSatang], [450000, 1, 45050], "only the paid add-on, apart from bookings");
    assert.equal(df.breakEven, null); assert.match(df.breakEvenReason, /No approved costs/);

    // Break-even: Finance marks the Project's two approved costs and confirms the price per person.
    const expense = (id, unitPrice, quantity) => ({ id, module: "expenses", revision: 1, title: id, status: "Approved", fields: { project: dfx_prj, amount: "0", date: "2027-04-01", category: "Tour", url: "" },
      expenseDetail: { unitPrice, quantity, unit: "item", secondaryQuantity: "1", secondaryUnit: "", vat: "0", withholding: "0", vatRecoverable: true, recognition: "Incurred", workflow: "Direct payment", supplierRef: "", payee: "Supplier", dueDate: "", responsibleEmail: "", milestoneId: "", commitmentRef: "", sourceRef: "SRC-" + id, documents: [] } });
    for (const e of [expense("EXP-VAN", "6000", "1"), expense("EXP-MEAL", "300", "10")]) db.prepare("INSERT INTO company_records (id,module,revision,payload,updated_at) VALUES (?,?,1,?,'2027-04-01')").run(e.id, "expenses", JSON.stringify(e));
    const be = load(path.resolve("lib/performance/break-even-store.ts"));
    const fresh = async () => [await dfx_fstore.financeState(dfx_dbStub), (await dfx_fstore.financeClaims(dfx_dbStub)).filter((c) => c.module === "expenses")];
    let [st, cl] = await fresh();
    assert.deepEqual(be.costLines(st, cl, dfx_prj).map((l) => [l.expenseId, l.costSatang]).sort(), [["EXP-MEAL", 300000], ["EXP-VAN", 600000]]);
    await be.markCost(dfx_dbStub, st, cl, { projectId: dfx_prj, expenseId: "EXP-VAN", behaviour: "fixed" }, STAFF);
    await assert.rejects(be.confirmInputs(dfx_dbStub, st, cl, { projectId: dfx_prj, pricePerPersonSatang: 150000 }, STAFF), /1 cost not marked/, "cannot confirm with a cost unmarked");
    await assert.rejects(be.markCost(dfx_dbStub, st, cl, { projectId: dfx_prj, expenseId: "EXP-MEAL", behaviour: "per_person", people: 0 }, STAFF), /how many people/);
    await assert.rejects(be.markCost(dfx_dbStub, st, cl, { projectId: dfx_prj, expenseId: "EXP-OTHER", behaviour: "fixed" }, STAFF), /approved cost of this Project/);
    await be.markCost(dfx_dbStub, st, cl, { projectId: dfx_prj, expenseId: "EXP-MEAL", behaviour: "per_person", people: 10 }, STAFF);
    dfx_fr = await dfx_fin.departureFinanceReport(dfx_dbStub); df = dfx_fr.departures.find((x) => x.projectId === dfx_prj);
    assert.equal(df.breakEven, null, "not shown before Finance confirms"); assert.match(df.breakEvenReason, /not confirmed/);
    await be.confirmInputs(dfx_dbStub, st, cl, { projectId: dfx_prj, pricePerPersonSatang: 150000 }, STAFF);
    dfx_fr = await dfx_fin.departureFinanceReport(dfx_dbStub); df = dfx_fr.departures.find((x) => x.projectId === dfx_prj);
    assert.deepEqual([df.breakEven, df.breakEvenReason], [5, ""], "fixed 6,000 / (1,500 - 300) = 5 travellers");
    // A cost added after confirmation: break-even disappears until Finance marks it and confirms again.
    db.prepare("INSERT INTO company_records (id,module,revision,payload,updated_at) VALUES ('EXP-GUIDE','expenses',1,?,'2027-04-02')").run(JSON.stringify(expense("EXP-GUIDE", "1200", "1")));
    dfx_fr = await dfx_fin.departureFinanceReport(dfx_dbStub); df = dfx_fr.departures.find((x) => x.projectId === dfx_prj);
    assert.equal(df.breakEven, null); assert.match(df.breakEvenReason, /not marked/);
    [st, cl] = await fresh();
    await be.markCost(dfx_dbStub, st, cl, { projectId: dfx_prj, expenseId: "EXP-GUIDE", behaviour: "fixed" }, STAFF);
    await be.confirmInputs(dfx_dbStub, st, cl, { projectId: dfx_prj, pricePerPersonSatang: 150000 }, STAFF);
    dfx_fr = await dfx_fin.departureFinanceReport(dfx_dbStub); df = dfx_fr.departures.find((x) => x.projectId === dfx_prj);
    assert.equal(df.breakEven, 6, "fixed 7,200 / 1,200 = 6");
    await assert.rejects(be.confirmInputs(dfx_dbStub, st, cl, { projectId: dfx_prj, pricePerPersonSatang: 30000 }, STAFF), /does not cover/);
  }
  const commissions=await aff.commissionsOf("creator");
  assert.equal(commissions.length,1);
  assert.equal(commissions[0].orderId,joinIds.A);
  const batch=await aff.preparePayout(STAFF,"2027-05-01");
  assert.equal(batch.total,30000);
  await aff.markPayoutPaid(batch.id,STAFF,"Simulated transfer");
  assert.equal(await aff.preparePayout(STAFF,"2027-05-01"),null);
  if(process.env.CHANNEL_PREVIEW){
    const me=await aff.affiliateOf("creator"),day="2027-05-01";
    const html=load("lib/website/member.ts").renderMember({site:model.assembleSite(await store.readDocs()),base:"",today:day,indexable:false,origin,lang:"en",thai:false,queryBase:"view=affiliate"},{balance:0,held:0,rate:0,rewards:[],missions:[],history:[],trips:[],view:"affiliate",google:true,account:me.email,notice:"",affiliate:{me,link:origin+"/?aff="+me.code,totals:await aff.affiliateTotals("creator",me.code,day),commissions:await aff.commissionsOf("creator"),...await aff.affiliateSettings()}});
    require("fs").writeFileSync(process.env.CHANNEL_PREVIEW+"/creator.html",html);
  }
  // A Standard program with contract rates follows its own booking method.
  {
    const availability=load("lib/website/group-price.ts");
    const weekly={group:{leadDays:3,offDates:["2027-03-05"]}};
    assert.equal(availability.runsOn(weekly,"2027-03-03","2027-03-01"),false);
    assert.equal(availability.runsOn(weekly,"2027-03-04","2027-03-01"),true);
    assert.equal(availability.runsOn(weekly,"2027-03-05","2027-03-01"),false);
    const slug="group-verified",date="2027-08-03";
    const record={slug,title:"Band fixture",description:"Walk",place:"Town",region:"South",images:[],
      start:"2027-01-01",end:"2027-10-31",variants:[{label:"Meet on site",bands:["1","2-4"],prices:[4000,2600]}]};
    db.prepare("INSERT INTO trip_types(trip_slug,type,confirmed_by,confirmed_at) VALUES(?,?,?,?)").run(slug,"standard",STAFF,"2027-03-01");
    db.prepare("INSERT INTO tour_programs(slug,record,published,actor) VALUES(?,?,1,?)").run(slug,JSON.stringify(record),STAFF);
    const pick={trip:slug,date,option:"0",guests:"4"};
    const reload=async()=>{await store.saveDoc("fixture",{kind:"trip",revision:(await store.readDoc("trip:"+standardTrip.slug)).revision,data:standardTrip})};
    await reload();
    const price=async()=> (await checkout.GET(new Request(origin+"/api/site/checkout?"+new URLSearchParams(pick)))).json();
    assert.equal((await price()).total,1248000);
    assert.match((await book(pick)).headers.get("location"),/booking=/);
    const ask=await send({...pick,kind:"individual",name:"Rate test",email:"rate@example.invalid",phone:"0812345678",amount:"1"});
    assert.equal(ask.status,303,await ask.clone().text());
    const profile=cookieOf(ask), rid=db.prepare("SELECT id FROM website_requests WHERE slug=?").get(slug).id;
    assert.equal(request(rid).amount,1248000);
    assert.match(request(rid).note,/Meet on site/);
    assert.equal(rowOf(await journey(),"request:"+rid).flow,"standard");
    assert.equal((await staffForm({action:"accept",id:rid,revision:request(rid).revision})).status,200);
    assert.equal((await staffForm({action:"publish",id:rid,revision:request(rid).revision,title:record.title,body:"Walk",amount:12480})).status,200);
    const confirm=await send({action:"confirm",id:rid,revision:button(await myTrips(profile),rid,"confirm")},profile);
    assert.equal(notice(confirm),"confirmed");
    const goPay=await send({action:"pay",id:rid,revision:button(await myTrips(profile),rid,"pay")},profile);
    assert.match(goPay.headers.get("location"),/^https:\/\/checkout\.stripe\.com\//);
    const confirmedId=request(rid).order_id;
    assert.deepEqual([orderRow(confirmedId).quantity,orderRow(confirmedId).amount],[4,1248000]);
    assert.equal(await completePayment(confirmedId),"paid");
    assert.ok(tripOf(await ops(),confirmedId));
    const setMode=mode=>db.prepare("UPDATE tour_programs SET record=json_set(record,'$.bookingMethod',?) WHERE slug=?").run(mode,slug);
    setMode("instant");
    db.prepare("UPDATE tour_programs SET record=json_set(record,'$.travelDays',json('[2,3]'),'$.offDates',json('[\"2027-08-04\"]'),'$.dailyCap',8,'$.leadDays',3) WHERE slug=?").run(slug);
    await reload();
    assert.match((await book({...pick,date:"2027-08-02"})).headers.get("location"),/booking=/);

    assert.equal((await price()).total,1248000);
    for(const bad of [{guests:"5"},{date:"2027-11-10"},{date:"2027-06-31"},{option:"4"}])
      assert.match((await book({...pick,...bad})).headers.get("location"),/booking=/);
    assert.match((await book({...pick,date:"2027-08-04"})).headers.get("location"),/booking=/);
    const paidGroup=await book({...pick,amount:"1"});
    assert.match(paidGroup.headers.get("location"),/^https:\/\/checkout\.stripe\.com\//);
    const id=db.prepare("SELECT id FROM website_orders WHERE trip_slug=? AND id<>?").get(slug,confirmedId).id;
    checkSession(id,"/site/trips/p/"+slug);
    assert.deepEqual([orderRow(id).quantity,orderRow(id).amount],[4,1248000]);
    assert.equal(rowOf(await journey(),"order:"+id).flow,"standard");
    assert.equal((await price()).full,true);assert.match((await book(pick)).headers.get("location"),/booking=/);
    setMode("enquiry");
    assert.match((await book(pick)).headers.get("location"),/booking=/);
    assert.equal(await completePayment(id,{customer_details:{name:"Test",email:"test@example.invalid"}}),"paid");
    assert.equal(orderRow(id).amount,1248000);
    assert.ok((await fin()).received.some(x=>x.id===id));
    assert.equal((await price()).ok,false);
    assert.match((await book(pick)).headers.get("location"),/booking=/);
    console.log("PASS group calculator, confirmation and enquiry gates, instant booking, stored payment and Sales/Finance");
  }
  console.log(`PASS four flows: standard, join by interest, join booked directly and private from first contact to survey, every payment through checkout, Stripe stand-in and signed webhook (nine earlier obstacles checked as fixed)`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
