// Three ways one visitor could get in another customer's way, found in the December 2026 check of the customer API, and
// closed since: made-up people counting towards a join tour, a typed email using up its owner's requests, and wrong
// booking numbers locking the real customer out. Real routes and stores on an in-memory SQLite stand-in for D1.
const ts = require("typescript"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const { NextRequest } = require("next/server");
const db = new (require("node:sqlite").DatabaseSync)(":memory:");
function prepare(sql, args = []) {
  const query = () => db.prepare(sql);
  return { bind: (...values) => prepare(sql, values), run: async () => ({ meta: query().run(...args) }), all: async () => ({ results: query().all(...args) }), first: async (k) => { const r = query().get(...args); return k ? r?.[k] : r; } };
}
const cache = new Map(), stubs = {
  "server-only": {},
  "cloudflare:workers": { env: { DB: { prepare, batch: (xs) => Promise.all(xs.map((x) => x.run())) } } },
  "@/app/chatgpt-auth": { getChatGPTUser: async () => null },
};
function load(file) {
  if (file.endsWith(".json.ts")) return require(path.resolve(file.slice(0, -3)));
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file);
  const out = {};
  cache.set(file, out);
  new Function("exports", "require", ts.transpile(fs.readFileSync(file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }))(out,
    (n) => stubs[n] || (n.startsWith("@/") ? load(n.slice(2) + ".ts") : n.startsWith(".") ? load(path.resolve(path.dirname(file), n + (n.endsWith(".mjs") ? "" : ".ts"))) : require(n)));
  return out;
}
globalThis.fetch = async (url) => { throw Error("Unexpected network call: " + url); };

async function main() {
  Object.assign(process.env, { SITE_GOOGLE_SIGN_IN: "on", AUTH_GOOGLE_ID: "client-fixture", AUTH_GOOGLE_SECRET: "secret-fixture" });
  db.exec(fs.readFileSync("db/tour-programs.sql", "utf8"));
  const model = load("lib/website/model.ts"), store = load("lib/website/store.ts"), route = load("app/api/site/requests/route.ts");
  const traveller = load("lib/website/traveller.ts"), orders = load("lib/website/orders.ts"), checkout = load("lib/website/checkout.ts"), { renderSite } = load("lib/website/render.ts");
  const seeded = model.assembleSite(await store.readDocs()).trips[0], DAY = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
  const trip = { ...seeded, booking: "online", published: true, perPerson: true, rates: [], pricing: undefined, bookingUrl: "", minimum: 3, options: [{ label: "Shared departure", price: 1500 }] };
  await store.saveDoc("fixture", { kind: "trip", revision: (await store.readDoc("trip:" + trip.slug)).revision, data: trip });

  const origin = "https://localalike.com", [real, stranger, third] = ["a", "b", "c"].map((x) => x.repeat(32));
  const send = (values, p = "", headers = {}) => route.POST(new NextRequest(origin + "/api/site/requests", { method: "POST", headers: { origin, "content-type": "application/x-www-form-urlencoded", ...(p ? { cookie: "__Host-la-traveller=" + p } : {}), ...headers }, body: new URLSearchParams(values) }));
  const signIn = (sub, email, device) => traveller.signInTraveller({ sub, email, name: sub }, device);
  const joining = (email, guests = 1, day = DAY) => ({ kind: "interest", trip: trip.slug, option: "0", date: day, guests: String(guests), name: "Someone", email, phone: "0800000000", lang: "th" });
  const interested = () => db.prepare("SELECT profile,email,guests FROM website_requests WHERE kind='interest'").all().map((r) => ({ ...r }));

  // 1. A join tour counts people by their own Google account.
  const asked = await send(joining("made-up@example.invalid", 20), "", { referer: origin + "/trips/p/" + trip.slug + "?utm_source=line" });
  assert.equal(asked.status, 303); assert.equal(new URL(asked.headers.get("location")).origin, "https://accounts.google.com", "sign in first");
  assert.deepEqual(interested(), [], "nothing is counted before signing in");
  const buy = asked.headers.getSetCookie().find((c) => c.startsWith("__Host-la-buy="));
  const choice = checkout.waitingChoice(new Request(origin, { headers: { cookie: buy.split(";")[0] } }));
  assert.deepEqual([choice.trip, choice.option, choice.date, choice.guests, choice.lang, choice.attribution.source], [trip.slug, "0", DAY, "20", "th", "line"], "the choice comes back after signing in");
  assert.ok(!decodeURIComponent(decodeURIComponent(buy)).includes("example.invalid"), "no contact details wait in the cookie");
  const me = await signIn("real", "real@example.invalid", real), other = await signIn("stranger", "stranger@example.invalid", stranger);
  await send(joining("real@example.invalid"), other);
  assert.deepEqual(interested(), [{ profile: other, email: "stranger@example.invalid", guests: 1 }], "the account's email is stored, not the typed one");
  await send(joining("again-1@example.invalid", 5), other); await send(joining("again-2@example.invalid", 5), other);
  assert.equal(interested().length, 1, "one account is counted once for a date");
  assert.match((await send(joining("", 2), me)).headers.get("location"), /notice=sent/, "the real customer still joins, with no email field");
  assert.deepEqual(interested().map((r) => r.email).sort(), ["real@example.invalid", "stranger@example.invalid"]);

  // The page: signed out it only offers Google; signed in it asks for no email.
  const page = (signedIn, query = "") => renderSite({ site: model.assembleSite([]), base: "", today: new Date().toISOString().slice(0, 10), indexable: false, origin, payments: true, paymentOff: [], signIn: true, signedIn, cookieLang: "en", site: { ...model.assembleSite([]), trips: [trip] } }, ["trips", "p", trip.slug], new URLSearchParams(query)).html;
  const form = (html) => /<form id="book"[\s\S]*?<\/form>/.exec(html)[0];
  const out = form(page(false)), inside = form(page(true, "booking=ready"));
  assert.ok(out.includes("google-button") && !out.includes('name="email"') && !out.includes('name="name"') && out.includes('value="interest"'));
  assert.ok(inside.includes('name="name"') && inside.includes('name="phone"') && !inside.includes('name="email"') && !inside.includes("google-button") && inside.includes("then send it") && !inside.includes("then pay"));

  // 2. A quote request still needs no account, and a typed email uses up nobody's requests.
  const quote = (email) => ({ kind: "private", date: DAY, guests: "2", name: "Someone", email, phone: "0800000000" });
  for (let i = 0; i < 10; i++) assert.match((await send(quote("target@example.invalid"), third)).headers.get("location"), /notice=sent/);
  assert.equal((await send(quote("target@example.invalid"), third)).status, 409, "the sender reaches their own limit");
  assert.equal((await send(quote("another@example.invalid"), third)).status, 409, "whichever email they type");
  assert.match((await send(quote("target@example.invalid"), "d".repeat(32))).headers.get("location"), /notice=sent/, "the owner of the email is not affected");

  // 3. Wrong booking numbers stop the person trying them, not the customer whose email was typed.
  const id = orders.newOrderId(DAY);
  await orders.createOrder(id, trip, { quantity: 1, unitAmount: 150000, amount: 150000, currency: "thb", travelDate: DAY, optionLabel: "Shared departure" }, { name: "Real", email: "real@example.invalid", phone: "", note: "" });
  const claim = async (order, email, p) => new URL((await send({ action: "claim", order, email }, p)).headers.get("location"), origin).searchParams.get("notice");
  for (let i = 0; i < 8; i++) assert.equal(await claim("LA-990101-0000000" + i, "real@example.invalid", other), "missing");
  assert.equal(await claim(id, "real@example.invalid", other), "busy", "eight wrong tries stop the person guessing, even with the right number");
  assert.equal(await claim("LA-990101-00000009", "someone@example.invalid", other), "busy", "and typing another email does not give them more");
  assert.equal(await claim(id, "real@example.invalid", me), "added", "the real customer is let in");
  assert.ok(!db.prepare("SELECT email FROM website_claims").all().some((r) => r.email.includes("@")), "no typed email is kept");
  await traveller.retireProfile(other);
  const back = await signIn("stranger", "stranger@example.invalid", "");
  assert.equal(await claim(id, "real@example.invalid", back), "busy", "signing out and in again gives no new tries");
  console.log("Customer requests: join tours count signed-in people, and nobody can use up another customer's tries.");
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
