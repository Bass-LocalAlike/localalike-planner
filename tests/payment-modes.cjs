// Online payment: test and live key sets, the off/test/live switch, per-trip switches, the webhook
// (including events for payments taken outside this website) and sending the balance to the bank.
// No network: Stripe is a stand-in.
const ts = require("typescript"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const db = new (require("node:sqlite").DatabaseSync)(":memory:");
function prepare(sql, args = []) {
  const query = () => db.prepare(sql);
  return { bind: (...values) => prepare(sql, values), run: async () => ({ meta: query().run(...args) }), all: async () => ({ results: query().all(...args) }), first: async () => query().get(...args) };
}
const stubs = {
  "server-only": {},
  "cloudflare:workers": { env: { DB: { prepare, batch: (list) => Promise.all(list.map((item) => item.run())) } } },
  [path.resolve("lib/secure-value.ts")]: { encryptValue: async (value) => "sealed:" + value, decryptValue: async (value) => { if (!value.startsWith("sealed:")) throw Error("unreadable"); return value.slice(7); } },
};
const cache = new Map();
function load(file) {
  if (stubs[file]) return stubs[file];
  if (file.endsWith(".json.ts")) return require(file.slice(0, -3));
  if (cache.has(file)) return cache.get(file);
  const out = {};
  cache.set(file, out);
  new Function("exports", "require", ts.transpile(fs.readFileSync(file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }))(out, (name) => stubs[name] || (name.startsWith("@/") ? load(path.resolve(name.slice(2) + ".ts")) : name.startsWith(".") ? load(path.resolve(path.dirname(file), name + ".ts")) : require(name)));
  return out;
}
const fresh = () => { cache.delete(path.resolve("lib/website/payment-keys.ts")); return load(path.resolve("lib/website/payment-keys.ts")); };
const K = (kind, set, fill = "a") => `${kind}_${set}_` + fill.repeat(24), HOOK = (fill) => "whsec_" + fill.repeat(24);

// Stripe stand-in: records what was asked and answers from a small table.
let calls = [], balance = 50000, refuse = false;
globalThis.fetch = async (url, init = {}) => {
  const address = String(url); calls.push({ url: address, init });
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  if (!address.startsWith("https://api.stripe.com/v1/")) throw Error("unexpected address " + address);
  if (refuse) return json({ error: { message: "Invalid API Key" } }, 401);
  if (address.endsWith("/balance")) return json({ available: [{ amount: balance, currency: "thb" }], pending: [{ amount: 1200, currency: "thb" }] });
  if (address.endsWith("/payouts") && init.method === "POST") return json({ id: "po_test12345", amount: Number(new URLSearchParams(String(init.body)).get("amount")), currency: "thb", status: "pending", created: 1797000000, arrival_date: 1797086400, automatic: false, destination: { bank_name: "Example Bank", last4: "4321" } });
  return json({ data: [] });
};

(async () => {
  delete process.env.STRIPE_SECRET_KEY; delete process.env.STRIPE_WEBHOOK_SECRET;
  let keys = fresh();
  // Nothing entered: off.
  let status = await keys.paymentStatus();
  assert.equal(status.mode, "off"); assert.equal(status.ready, false); assert.equal(await keys.paymentsReady(), false);
  await assert.rejects(keys.setPaymentMode("a@example.invalid", "test"), /Add the test secret key/);

  // A deployment's test keys keep working as before the switch existed.
  process.env.STRIPE_SECRET_KEY = K("sk", "test", "d"); process.env.STRIPE_WEBHOOK_SECRET = HOOK("d");
  keys = fresh(); status = await keys.paymentStatus();
  assert.equal(status.mode, "test"); assert.equal(status.ready, true); assert.equal(status.sets.test.stored.secretKey, false);
  assert.equal((await keys.stripeKeys()).secretKey, K("sk", "test", "d"));

  // Adding live keys does not move the switch to live.
  await assert.rejects(keys.savePaymentKeys("a@example.invalid", { set: "live", secretKey: K("sk", "test") }), /should start with sk_live_/);
  await assert.rejects(keys.savePaymentKeys("a@example.invalid", { set: "live", publishableKey: K("pk", "test") }), /should start with pk_live_/);
  await assert.rejects(keys.savePaymentKeys("a@example.invalid", { set: "live", secretKey: K("pk", "live") }), /should start with sk_live_/);
  refuse = true; await assert.rejects(keys.savePaymentKeys("a@example.invalid", { set: "live", secretKey: K("sk", "live") }), /did not accept/); refuse = false;
  status = await keys.savePaymentKeys("a@example.invalid", { set: "live", secretKey: K("sk", "live"), publishableKey: K("pk", "live"), webhookSecret: HOOK("l") });
  assert.equal(status.mode, "test", "saving keys must not switch the mode");
  assert.deepEqual([status.sets.live.ready, status.sets.live.secretKey, status.sets.live.publishableKey, status.sets.live.webhookSecret], [true, "live", "set", "set"]);
  assert.ok(!JSON.stringify(status).includes("sk_live") && !JSON.stringify(status).includes("whsec_"), "a status never carries a key");
  for (const row of db.prepare("SELECT value FROM website_payment_keys").all()) assert.ok(row.value.startsWith("sealed:"), "keys are stored sealed");

  // The switch.
  status = await keys.setPaymentMode("a@example.invalid", "live");
  assert.equal(status.mode, "live"); assert.equal(status.secretKey, "live");
  let now = await keys.stripeKeys();
  assert.equal(now.secretKey, K("sk", "live")); assert.deepEqual(now.webhookSecrets, [HOOK("l"), HOOK("d")], "both modes' signing secrets are accepted");
  assert.equal(await keys.keyForSession("cs_test_abc"), K("sk", "test", "d"), "a test checkout is still closed with the test key");
  assert.equal(await keys.keyForSession("cs_live_abc"), K("sk", "live"));
  await assert.rejects(keys.setPaymentMode("a@example.invalid", "sideways"), /Choose off, test or live/);
  status = await keys.setPaymentMode("a@example.invalid", "off");
  assert.equal(status.mode, "off"); assert.equal(status.ready, false); assert.equal(await keys.paymentsReady(), false);
  assert.equal((await keys.stripeKeys()).secretKey, "", "off hands out no key");
  assert.equal((await keys.stripeKeys()).webhookSecrets.length, 2, "payments already started can still be confirmed while off");
  assert.equal((await fresh().paymentStatus()).mode, "off", "the switch survives a restart");

  // Removing the set in use switches payment off rather than leaving it half working.
  keys = fresh(); await keys.setPaymentMode("a@example.invalid", "live");
  status = await keys.clearPaymentKeys("live");
  assert.equal(status.mode, "off"); assert.equal(status.sets.live.secretKey, "missing"); assert.equal(status.sets.test.ready, true);
  await assert.rejects(keys.clearPaymentKeys("both"), /Choose test or live/);

  // A pair saved before there were two sets fills the set its secret key names.
  db.prepare("DELETE FROM website_payment_keys").run();
  db.prepare("INSERT INTO website_payment_keys VALUES ('stripe_secret_key',?,'x','x'),('stripe_webhook_secret',?,'x','x')").run("sealed:" + K("sk", "live", "e"), "sealed:" + HOOK("e"));
  keys = fresh(); status = await keys.paymentStatus();
  assert.equal(status.mode, "live", "an earlier live pair keeps taking live payments"); assert.equal(status.sets.live.stored.secretKey, true);
  await keys.clearPaymentKeys("live");
  assert.equal(db.prepare("SELECT COUNT(*) n FROM website_payment_keys WHERE name LIKE 'stripe_%secret%'").get().n, 0);

  // Per-trip switches.
  assert.deepEqual(await keys.paymentOffTrips(), []);
  assert.deepEqual(await keys.setTripPayment("a@example.invalid", "bangkok-night-walk", false), ["bangkok-night-walk"]);
  assert.deepEqual(await fresh().paymentOffTrips(), ["bangkok-night-walk"]);
  keys = fresh(); assert.deepEqual(await keys.setTripPayment("a@example.invalid", "bangkok-night-walk", true), []);
  await assert.rejects(keys.setTripPayment("a@example.invalid", "../x", false), /Choose a trip/);
  await assert.rejects(keys.setTripPayment("a@example.invalid", "trip", "no"), /Choose a trip/);

  // Webhook: signed with either mode's secret; payments from elsewhere on the account are answered and ignored.
  keys = fresh();
  await keys.savePaymentKeys("a@example.invalid", { set: "live", secretKey: K("sk", "live"), webhookSecret: HOOK("l") });
  await keys.setPaymentMode("a@example.invalid", "live");
  const orders = load(path.resolve("lib/website/orders.ts")), { signPayload } = load(path.resolve("lib/website/stripe.ts")), hook = load(path.resolve("app/api/stripe/webhook/route.ts"));
  await orders.orderTable();
  const ID = "LA-261221-0A1B2C3D", at = new Date().toISOString();
  db.prepare("INSERT INTO website_orders (id,created_at,updated_at,payment,handling,trip_slug,trip_title,option_label,travel_date,quantity,unit_amount,amount,currency,customer_name,customer_email,customer_phone,customer_note,stripe_session) VALUES (?,?,?,'pending','new','trip','Trip','','2027-01-20',2,150000,300000,'thb','','','','','cs_test_one')").run(ID, at, at);
  const send = async (event, secret) => { const raw = JSON.stringify(event), t = Math.floor(Date.now() / 1000); const response = await hook.POST(new Request("https://office.localalike.com/api/stripe/webhook", { method: "POST", body: raw, headers: { "stripe-signature": `t=${t},v1=${await signPayload(secret, t, raw)}` } })); return { status: response.status, body: await response.json() }; };
  const paid = (extra, livemode = true) => ({ type: "checkout.session.completed", livemode, data: { object: { id: "cs_test_one", payment_status: "paid", amount_total: 300000, currency: "thb", payment_intent: "pi_test_123456", ...extra } } });
  const mine = { client_reference_id: ID, metadata: { order_id: ID } };
  assert.equal((await send(paid(mine, false), HOOK("x"))).status, 400, "an unknown signature is refused");
  // The earlier website's payments: no booking number of this website, or a number this website never issued.
  assert.deepEqual(await send(paid({ id: "cs_live_old", client_reference_id: "WP-99812", metadata: { order_id: "99812" } }), HOOK("l")), { status: 200, body: { received: true, ignored: true } });
  assert.deepEqual(await send(paid({ id: "cs_live_old" }), HOOK("l")), { status: 200, body: { received: true, ignored: true } });
  assert.deepEqual(await send({ type: "payment_intent.succeeded", livemode: true, data: { object: { id: "pi_old" } } }, HOOK("l")), { status: 200, body: { received: true, ignored: true } });
  assert.deepEqual(await send({ type: "charge.refunded", livemode: true, data: { object: { id: "ch_old" } } }, HOOK("l")), { status: 200, body: { received: true, ignored: true } });
  assert.deepEqual(await send(paid({ id: "cs_live_other", client_reference_id: "LA-200101-FFFFFFFF", metadata: { order_id: "LA-200101-FFFFFFFF" } }), HOOK("l")), { status: 200, body: { received: true, state: "unknown" } });
  // Test and live never mix, though both arrive at this one address.
  assert.equal((await send(paid(mine, false), HOOK("l"))).status, 400, "a test notice signed with the live secret is refused");
  assert.equal((await send(paid({ ...mine, id: "cs_live_one" }, true), HOOK("d"))).status, 400, "a live notice signed with the test secret is refused");
  assert.equal((await send({ type: "checkout.session.completed", data: paid(mine).data }, HOOK("l"))).status, 400, "a notice that does not say its mode is refused");
  assert.deepEqual(await send(paid({ ...mine, id: "cs_live_one" }, false), HOOK("d")), { status: 200, body: { received: true, ignored: true } }, "a page whose id names the other mode is not this notice's");
  // Only a payment page this website made: a payment link can carry the booking number in one place, never in both.
  assert.deepEqual(await send(paid({ client_reference_id: ID }, false), HOOK("d")), { status: 200, body: { received: true, ignored: true } }, "a payment link naming this booking is ignored");
  assert.deepEqual(await send(paid({ client_reference_id: ID, metadata: { order_id: "LA-200101-FFFFFFFF" } }, false), HOOK("d")), { status: 200, body: { received: true, ignored: true } });
  // A live booking that has no payment page yet cannot be settled from test mode, and a test page's booking not from live.
  const BARE = "LA-261221-0B1B2C3D";
  db.prepare("INSERT INTO website_orders (id,created_at,updated_at,payment,handling,trip_slug,trip_title,option_label,travel_date,quantity,unit_amount,amount,currency,customer_name,customer_email,customer_phone,customer_note,stripe_session) VALUES (?,?,?,'pending','new','trip','Trip','','2027-01-20',2,150000,300000,'thb','','','','','')").run(BARE, at, at);
  assert.deepEqual(await send(paid({ id: "cs_test_free", client_reference_id: BARE, metadata: { order_id: BARE } }, false), HOOK("d")), { status: 200, body: { received: true, state: "unknown" } }, "the website is live, so a test payment does not settle a booking without a page");
  assert.deepEqual(await send(paid({ ...mine, id: "cs_live_one" }, true), HOOK("l")), { status: 200, body: { received: true, state: "unknown" } }, "a live payment does not settle a booking whose page was made in test mode");
  assert.deepEqual(db.prepare("SELECT payment,stripe_session s FROM website_orders WHERE id IN (?,?) ORDER BY id").all(ID, BARE).map((r) => r.payment + ":" + r.s), ["pending:cs_test_one", "pending:"], "none of those touched a booking");
  assert.deepEqual(await send(paid({ id: "cs_live_real", payment_intent: "pi_live_654321", client_reference_id: BARE, metadata: { order_id: BARE } }, true), HOOK("l")), { status: 200, body: { received: true, state: "paid" } }, "the same booking paid on a live page of this website is settled");
  // A test payment that finishes after the switch moved to live is still confirmed, with the test secret.
  assert.deepEqual(await send(paid(mine, false), HOOK("d")), { status: 200, body: { received: true, state: "paid" } });
  assert.equal(db.prepare("SELECT payment,stripe_payment_intent p FROM website_orders WHERE id=?").get(ID).p, "pi_test_123456");
  assert.deepEqual(await orders.ordersByIntent(["pi_test_123456", "pi_unknown_1", "x"]), { pi_test_123456: { id: ID, customer: "", trip: "Trip" } });

  // Money: reading and sending to the bank.
  const money = load(path.resolve("lib/website/stripe-money.ts"));
  assert.deepEqual(money.toPayout({ id: "po_1", amount: 10000, currency: "thb", status: "in_transit", created: 1797000000, arrival_date: 1797086400, automatic: true, destination: { bank_name: "Example Bank", last4: "4321" }, failure_message: null }), { id: "po_1", amount: 10000, currency: "thb", status: "in_transit", created: new Date(1797000000000).toISOString(), arrival: new Date(1797086400000).toISOString(), automatic: true, bank: "Example Bank, ending 4321", failure: "" });
  const move = money.toMove({ id: "txn_1", type: "charge", amount: 300000, fee: 11235, net: 288765, currency: "thb", created: 1797000000, available_on: 1797259200, description: "Trip", source: { id: "ch_1", payment_intent: "pi_test_123456" }, status: "pending" });
  assert.deepEqual([move.kind, move.amount, move.fee, move.net, move.paymentIntent], ["charge", 300000, 11235, 288765, "pi_test_123456"]);
  assert.equal(money.toMove({ id: "txn_2", type: "payout", amount: -5000, currency: "thb", source: "po_1" }).paymentIntent, "");
  const detail = money.toPaymentDetail({ amount: 300000, amount_received: 300000, currency: "thb", status: "succeeded", latest_charge: { created: 1797000000, amount_refunded: 0, receipt_url: "https://pay.stripe.com/receipts/x", payment_method_details: { type: "card", card: { brand: "visa", last4: "4242", country: "TH" } }, balance_transaction: { fee: 11235, net: 288765, available_on: 1797259200 } } });
  assert.deepEqual([detail.method, detail.fee, detail.net, detail.receipt], ["Visa ending 4242 TH", 11235, 288765, "https://pay.stripe.com/receipts/x"]);
  assert.equal(money.toPaymentDetail({ latest_charge: { receipt_url: "https://example.invalid/r", payment_method_details: { type: "promptpay" } } }).receipt, "", "only Stripe's own receipt address is passed on");
  assert.equal(money.toPaymentDetail({ latest_charge: { payment_method_details: { type: "promptpay" } } }).method, "PromptPay");
  const request = "0f8fad5b-d9cb-469f-a165-70867728950e";
  await assert.rejects(money.sendToBank("", { amount: 100, currency: "thb", request }), /secret key/);
  await assert.rejects(money.sendToBank(K("sk", "live"), { amount: 0, currency: "thb", request }), /above zero/);
  await assert.rejects(money.sendToBank(K("sk", "live"), { amount: 12.5, currency: "thb", request }), /above zero/);
  await assert.rejects(money.sendToBank(K("sk", "live"), { amount: 100, currency: "thb", request: "short" }), /Reload/);
  calls = [];
  await assert.rejects(money.sendToBank(K("sk", "live"), { amount: balance + 1, currency: "thb", request }), /more than the balance/);
  assert.ok(!calls.some((call) => call.init.method === "POST"), "nothing is sent when the balance is too small");
  await assert.rejects(money.sendToBank(K("sk", "live"), { amount: 100, currency: "usd", request }), /more than the balance/);
  calls = [];
  const payout = await money.sendToBank(K("sk", "live"), { amount: 20000, currency: "thb", request });
  const post = calls.find((call) => call.init.method === "POST");
  assert.equal(post.url, "https://api.stripe.com/v1/payouts"); assert.equal(post.init.headers["Idempotency-Key"], "la-payout-" + request, "a repeated click cannot send twice");
  assert.equal(String(post.init.body), "amount=20000&currency=thb&expand%5B%5D=destination");
  assert.deepEqual([payout.id, payout.amount, payout.bank, payout.automatic], ["po_test12345", 20000, "Example Bank, ending 4321", false]);
  await keys.recordBankTransfer("a@example.invalid", "live", payout); await keys.recordBankTransfer("b@example.invalid", "live", payout);
  assert.equal((await keys.bankTransfersOrdered("live")).po_test12345.by, "a@example.invalid");
  assert.deepEqual(await keys.bankTransfersOrdered("test"), {});
  refuse = true; await assert.rejects(money.readMoney(K("sk", "live")), /did not accept the secret key/); refuse = false;
  await assert.rejects(money.readPayout(K("sk", "live"), "po_1/../../x"), /Unknown bank transfer/);
  await assert.rejects(money.readMoves(K("sk", "live"), "1&payout=x"), /Unknown ledger line/);
  console.log("payment-modes: ok");
})().catch((error) => { console.error(error); process.exitCode = 1; });
