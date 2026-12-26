// CRM on D1: identity matching, sync from website records, duplicates, merge and undo, Customer 360. In-memory SQLite; no network.
const ts = require("typescript"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const db = new (require("node:sqlite").DatabaseSync)(":memory:");
function prepare(sql, args = []) {
  const query = () => db.prepare(sql);
  return { bind: (...values) => prepare(sql, values), run: async () => ({ meta: query().run(...args) }), all: async () => ({ results: query().all(...args) }), first: async (column) => { const row = query().get(...args); return column && row ? row[column] : row; } };
}
// A D1 batch is one transaction: all or nothing.
const batch = async (list) => { db.exec("BEGIN"); try { const out = []; for (const item of list) out.push(await item.run()); db.exec("COMMIT"); return out; } catch (e) { db.exec("ROLLBACK"); throw e; } };
const stubs = { "server-only": {}, "cloudflare:workers": { env: { DB: { prepare, batch } } } };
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
  if (fs.existsSync(target + ".ts")) return load(target + ".ts");
  if (fs.existsSync(target + ".tsx")) return load(target + ".tsx");
  return load(path.join(target, "index.ts"));
}
const reject = async (promise, pattern, status) => { await assert.rejects(promise, (e) => { assert.match(e.message, pattern); if (status) assert.equal(e.status, status); return true; }); };

(async () => {
  const model = load(path.resolve("lib/crm/model.ts"));
  // Normalisation.
  assert.equal(model.normEmail("  Ann@Example.COM "), "ann@example.com");
  assert.equal(model.normEmail("not-an-email"), "");
  assert.equal(model.normPhone("081-234-5678"), "+66812345678");
  assert.equal(model.normPhone("+66 81 234 5678"), "+66812345678");
  assert.equal(model.normPhone("0066812345678"), "+66812345678");
  assert.equal(model.normPhone("1234"), "");
  assert.ok(model.namesCompatible("Ann Lee", "ann  lee"));
  assert.ok(model.namesCompatible("Ann Lee", "Ann"));
  assert.ok(model.namesCompatible("", "Bo"));
  assert.ok(!model.namesCompatible("Ann Lee", "Bo Lee"), "a shared family surname is not the same person");
  assert.match(model.partyId("person"), /^CUS-[A-Z0-9]{10}$/);
  assert.match(model.partyId("organization"), /^ORG-[A-Z0-9]{10}$/);
  // Identity: shared family email with a different name is a new person plus a duplicate suggestion.
  const known = [{ id: "CUS-A", name: "Ann Lee", emails: ["fam@x.com"], phones: [] }];
  assert.deepEqual(model.resolveIdentity({ name: "Ann", email: "FAM@x.com", phone: "" }, known), { party: "CUS-A", duplicateOf: [] });
  assert.deepEqual(model.resolveIdentity({ name: "Bo Lee", email: "fam@x.com", phone: "" }, known), { party: null, duplicateOf: ["CUS-A"] });
  assert.deepEqual(model.resolveIdentity({ name: "Bo Lee", email: "bo@x.com", phone: "" }, known), { party: null, duplicateOf: [] });
  // Lifecycle stays separate from upcoming travel, and explains itself.
  const order = (id, travelDate, payment = "paid", paidAt = "2026-01-01T00:00:00.000Z") => ({ id, created: paidAt, payment, handling: "new", trip: "Trip", slug: "t", travelDate, quantity: 2, amount: 300000, currency: "THB", paidAt });
  assert.equal(model.lifecycle([], [], "2026-12-26").stage, "lead");
  assert.equal(model.lifecycle([], [order("O1", "2027-01-10")], "2026-12-26").stage, "first-time");
  assert.equal(model.lifecycle([], [order("O1", "2027-01-10")], "2026-12-26").upcoming, 1);
  assert.equal(model.lifecycle([], [order("O1", "2026-03-01")], "2026-12-26").stage, "returned");
  assert.equal(model.lifecycle([], [order("O1", "2026-03-01"), order("O2", "2026-06-01", "paid", "2026-05-01T00:00:00.000Z")], "2026-12-26").stage, "repeat");
  assert.equal(model.lifecycle([], [order("O1", "2026-03-01", "expired")], "2026-12-26").stage, "lead", "an unpaid booking is not a purchase");
  assert.equal(model.lifecycle([], [order("O1", "2024-01-10", "paid", "2024-01-01T00:00:00.000Z")], "2026-12-26").stage, "inactive");
  assert.deepEqual(model.spend([order("R", "", "review"), {...order("C",""), handling:"cancelled"}]), {});
  assert.deepEqual(model.spend([order("O1", "2026-03-01"), order("O2", "2026-03-01", "expired")]), { THB: 300000 });

  // ── Store with website tables ──
  const orders = load(path.resolve("lib/website/orders.ts")), requests = load(path.resolve("lib/website/requests.ts"));
  await orders.orderTable(); const d = await requests.requests();
  db.exec("CREATE TABLE website_accounts(sub TEXT PRIMARY KEY,profile TEXT NOT NULL,email TEXT NOT NULL,name TEXT NOT NULL,updated INTEGER NOT NULL)");
  db.exec("CREATE TABLE website_profiles(profile TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL,phone TEXT NOT NULL,updated INTEGER NOT NULL)");
  db.exec("CREATE TABLE website_order_profiles(order_id TEXT NOT NULL,profile TEXT NOT NULL,claimed INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL,PRIMARY KEY(order_id,profile))");
  db.exec("INSERT INTO website_accounts VALUES ('g-1','dev1','ann@example.com','Ann Lee',1796083200000)");
  await d.prepare("INSERT INTO website_requests(id,profile,kind,slug,day,guests,minimum,name,email,phone,note,title,booking,created,amount,share) VALUES ('REQ1','dev1','private','','2027-02-10',4,0,'Ann Lee','ann@example.com','081 234 5678','','Family trip','sales@x',1796083200000,4000000,'abc')").run();
  await d.prepare("INSERT INTO website_requests(id,profile,kind,slug,day,guests,minimum,name,email,phone,note,title,booking,created) VALUES ('REQ2','dev9','interest','pha','2027-03-01',2,6,'Bo Lee','ANN@example.com','','','Join tour','',1796083200000)").run();
  const ins = (id, name, email, payment, travel) => db.prepare("INSERT INTO website_orders (id,created_at,updated_at,payment,handling,trip_slug,trip_title,option_label,travel_date,quantity,unit_amount,amount,currency,customer_name,customer_email,customer_phone,customer_note,paid_at) VALUES (?,?,?,?,'new','t','Forest walk','',?,2,150000,300000,'THB',?,?,'','',?)").run(id, "2026-12-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z", payment, travel, name, email, payment === "paid" ? "2026-12-02T00:00:00.000Z" : "");
  ins("LA-1", "Ann Lee", "ann@example.com", "paid", "2027-01-05");
  ins("LA-2", "Cara", "cara@example.com", "expired", "2027-01-05");
  db.exec("INSERT INTO website_order_profiles VALUES ('LA-1','dev1',0,1)");

  const store = load(path.resolve("lib/crm/store.ts"));
  const viewer = { email: "sales@x", edit: true, money: true, merge: true };
  assert.deepEqual(await store.syncWebsite(true), { linked: 5 });
  assert.deepEqual(await store.syncWebsite(true), { linked: 0 }, "sync is idempotent");
  let list = await store.listParties("customers", "", 1);
  assert.equal(list.total, 3, "Ann (account, request, booking), Bo (shared email, other name) and Cara");
  const ann = list.items.find((i) => i.name === "Ann Lee"), bo = list.items.find((i) => i.name === "Bo Lee");
  assert.equal(ann.trips, 1); assert.equal(ann.stage, "first-time"); assert.equal(ann.upcoming, 1);
  assert.equal((await store.listParties("customers", "081-234", 1)).total, 0, "search uses the normalised value");
  assert.equal((await store.listParties("customers", "+6681234", 1)).total, 1);
  assert.equal((await store.listParties("customers", "cara@", 1)).items[0].stage, "lead", "an expired booking is not a purchase");

  let p = await store.profile(ann.id, viewer);
  assert.deepEqual(p.contacts.map((c) => c.channel + ":" + c.value).sort(), ["email:ann@example.com", "phone:081 234 5678"]);
  assert.deepEqual(p.orders.map((o) => o.id), ["LA-1"]);
  assert.deepEqual(p.requests.map((r) => r.id), ["REQ1"]);
  assert.deepEqual(p.spend, { THB: 300000 });
  assert.ok(p.timeline.some((t) => t.key === "paid:LA-1") && p.timeline.some((t) => t.key === "quote:REQ1"));
  assert.equal(new Set(p.timeline.map((t) => t.key)).size, p.timeline.length, "no duplicate timeline events");
  assert.deepEqual(p.duplicates.map((x) => x.id), [bo.id]);
  // Without money rights, amounts and spend are not sent at all.
  const noMoney = await store.profile(ann.id, { ...viewer, money: false, merge: false });
  assert.equal(noMoney.spend, null); assert.equal(noMoney.orders[0].amount, 0); assert.equal(noMoney.requests[0].amount, 0);
  assert.ok(!noMoney.timeline.some((t) => t.title === "Payment verified"));

  // Organisation, relationship, activity.
  await reject(store.act("organization.create", { name: "" }, viewer), /name/);
  await reject(store.act("person.create", { name: "X" }, { ...viewer, edit: false }), /view customers but not change/, 403);
  const { id: orgId } = await store.act("organization.create", { name: "Green School", orgType: "school" }, viewer);
  assert.match(orgId, /^ORG-/);
  await store.act("relation.add", { person: ann.id, org: orgId, role: "teacher", primary: true }, viewer);
  await reject(store.act("relation.add", { person: ann.id, org: orgId, role: "teacher" }, viewer), /already has that role/, 409);
  await store.act("link.move", { entity: "website_request", entityId: "REQ1", to: orgId }, viewer);
  const orgProfile = await store.profile(orgId, viewer);
  assert.equal(orgProfile.relations[0].personName, "Ann Lee");
  assert.deepEqual(orgProfile.requests.map((r) => r.id), ["REQ1"], "an organisation sees the request linked to it");
  assert.deepEqual((await store.profile(ann.id, viewer)).requests.map((r) => r.id), ["REQ1"], "and the person still has it");
  await store.act("activity.add", { party: ann.id, kind: "call", summary: "Asked about vegetarian food", nextAction: "Send menu", nextDate: "2099-01-01" }, viewer);
  await store.act("activity.add", { party: ann.id, kind: "note", summary: "Private note", visibility: "restricted" }, viewer);
  p = await store.profile(ann.id, viewer);
  assert.equal(p.nextAction.action, "Send menu");
  assert.ok(p.timeline.some((t) => t.title === "Private note"));
  assert.ok(!(await store.profile(ann.id, { ...viewer, email: "other@x", merge: false })).timeline.some((t) => t.title === "Private note"), "restricted notes stay with their author and Sales heads");
  // Optimistic concurrency on edits.
  await store.act("update", { id: ann.id, revision: p.party.revision, name: "Ann Lee", classes: ["family", "bogus"], preferences: { interests: ["Food"] }, owner: "Sales@Example.com" }, viewer);
  await reject(store.act("update", { id: ann.id, revision: p.party.revision, name: "Stale" }, viewer), /changed this customer/, 409);
  p = await store.profile(ann.id, viewer);
  assert.deepEqual(p.party.classes, ["family"]); assert.equal(p.party.owner, "sales@example.com"); assert.deepEqual(p.party.preferences.interests, ["Food"]);

  // Duplicate review: only Sales heads/admins merge; merge moves records; undo restores them.
  await reject(store.act("merge", { keep: ann.id, merge: bo.id }, { ...viewer, merge: false }), /Only Sales heads/, 403);
  await reject(store.act("merge", { keep: ann.id, merge: orgId }, viewer), /person and an organisation/);
  const before = await store.profile(bo.id, viewer);
  const merged = await store.act("merge", { keep: ann.id, merge: bo.id }, viewer);
  assert.equal((await store.profile(bo.id, viewer)).party.id, ann.id, "an old id opens the surviving record");
  p = await store.profile(ann.id, viewer);
  assert.ok(p.requests.some((r) => r.id === "REQ2"));
  assert.equal(p.contacts.filter((c) => c.channel === "email").length, 1, "the same email is kept once");
  assert.equal((await store.duplicates()).pairs.length, 0);
  assert.equal((await store.listParties("customers", "", 1)).total, 2);
  await store.act("merge.undo", { merge: merged.merge }, viewer);
  const restored = await store.profile(bo.id, viewer);
  assert.equal(restored.party.id, bo.id);
  assert.deepEqual(restored.requests.map((r) => r.id), before.requests.map((r) => r.id));
  assert.deepEqual(restored.contacts.map((c) => c.value), before.contacts.map((c) => c.value));
  assert.ok(!(await store.profile(ann.id, viewer)).requests.some((r) => r.id === "REQ2"));
  await reject(store.act("merge.undo", { merge: merged.merge }, viewer), /already undone/, 404);
  await store.act("duplicate.dismiss", { a: bo.id, b: ann.id }, viewer);
  assert.equal((await store.duplicates()).pairs.length, 0);

  // A later booking by a signed-in customer joins the same record through the account's device, not a new one.
  ins("LA-3", "Ann L.", "ann.new@example.com", "paid", "2027-04-01");
  db.exec("INSERT INTO website_order_profiles VALUES ('LA-3','dev1',0,2)");
  await store.syncWebsite(true);
  p = await store.profile(ann.id, viewer);
  assert.deepEqual(p.orders.map((o) => o.id).sort(), ["LA-1", "LA-3"]);
  assert.equal(p.lifecycle.stage, "repeat");
  // Nothing in the website tables changed.
  assert.equal(db.prepare("SELECT count(*) AS n FROM website_orders").get().n, 3);
  assert.equal(db.prepare("SELECT customer_name FROM website_orders WHERE id='LA-3'").get().customer_name, "Ann L.");
  console.log("crm-d1: ok");
})().catch((error) => { console.error(error); process.exit(1); });
