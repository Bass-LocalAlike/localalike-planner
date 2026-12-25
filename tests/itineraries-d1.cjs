// Itinerary requests and Sales Performance on D1 (off the retired Sales store). In-memory SQLite; no network.
const ts = require("typescript"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const db = new (require("node:sqlite").DatabaseSync)(":memory:");
function prepare(sql, args = []) {
  const query = () => db.prepare(sql);
  return { bind: (...values) => prepare(sql, values), run: async () => ({ meta: query().run(...args) }), all: async () => ({ results: query().all(...args) }), first: async (column) => { const row = query().get(...args); return column && row ? row[column] : row; } };
}
// A D1 batch runs its statements in order.
const batch = async (list) => { const out = []; for (const item of list) out.push(await item.run()); return out; };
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
  const store = load(path.resolve("lib/website/itineraries.ts")), orders = load(path.resolve("lib/website/orders.ts")), requests = load(path.resolve("lib/website/requests.ts"));
  await orders.orderTable(); const d = await requests.requests();
  await d.prepare("INSERT INTO website_requests(id,profile,kind,slug,day,guests,minimum,name,email,phone,note,title,booking,created) VALUES ('REQ1','p','private','','2027-01-10',4,0,'Ann','a@x','','','Chiang Mai family','sales@x',1796083200000)").run();
  await d.prepare("INSERT INTO website_requests(id,profile,kind,slug,day,guests,minimum,name,email,phone,note,title,booking,created) VALUES ('REQ2','p','cancelled-private','','',2,0,'Bo','b@x','','','Withdrawn','sales@x',1796083200000)").run();

  // Bookings Sales can pick: the private trip, not the withdrawn one.
  let board = await store.itineraryBoard();
  assert.deepEqual(board.tables["SALES PIPELINE"].rows.map((r) => r.id), ["REQ1"]);
  assert.equal(board.tables["SALES PIPELINE"].rows[0].values["Project / Inquiry"], "Chiang Mai family");
  assert.equal(board.count, 0);

  const sales = (body) => store.itineraryAction("salesItinerary", "sales@x", false, body);
  const ops = (body, actor = "op@x") => store.itineraryAction("operationsItinerary", actor, false, body);

  // Operations cannot create; Sales needs booking, brief, owner and deadline; the booking must be one listed.
  await reject(ops({ action: "itinerary.request", bookingId: "REQ1" }), /not allowed/, 403);
  await reject(sales({ action: "itinerary.request", bookingId: "REQ1", changes: { "Brief / Requirements": "3 days" } }), /required/);
  await reject(sales({ action: "itinerary.request", bookingId: "REQ2", changes: { "Brief / Requirements": "x", "Draft Owner": "op@x", "Draft Due": "2026-12-28" } }), /Choose a booking/);
  await reject(sales({ action: "itinerary.request", bookingId: "REQ1", changes: { "Brief / Requirements": "x", "Draft Owner": "op@x", "Draft Due": "28/12" } }), /YYYY-MM-DD/);

  let { item } = await sales({ action: "itinerary.request", bookingId: "REQ1", changes: { "Itinerary Title": "Chiang Mai 3D2N", "Brief / Requirements": "3 days, family", "Draft Owner": "OP@x", "Draft Due": "2026-12-28" } });
  assert.match(item.id, /^ITN-[0-9A-F]{8}$/);
  assert.equal(item.values["Current Stage"], "Assigned"); assert.equal(item.values.Version, "1"); assert.equal(item.values["Draft Owner"], "op@x"); assert.equal(item.values["Brief Owner"], "sales@x");
  await reject(sales({ action: "itinerary.request", bookingId: "REQ1", changes: { "Brief / Requirements": "x", "Draft Owner": "op@x", "Draft Due": "2026-12-28" } }), /already has an itinerary/, 409);

  // Someone else in Operations cannot take an assignment; a stale revision is refused.
  await reject(ops({ action: "itinerary.accept", id: item.id, expectedVersion: item.version }, "other@x"), /another owner/, 403);
  await reject(ops({ action: "itinerary.accept", id: item.id, expectedVersion: "0" }), /refresh/, 409);
  ({ item } = await ops({ action: "itinerary.accept", id: item.id, expectedVersion: item.version }));
  assert.equal(item.values["Current Stage"], "In Progress");

  // Operations may not change Sales' assignment; Sales may not change production.
  await reject(ops({ action: "itinerary.save", id: item.id, expectedVersion: item.version, changes: { "Draft Due": "2027-01-01" } }), /belong to Sales/, 403);
  await reject(sales({ action: "itinerary.assign", id: item.id, expectedVersion: item.version, changes: { Destination: "x" } }), /belong to Sales/, 403);
  await reject(ops({ action: "itinerary.submit", id: item.id, expectedVersion: item.version }), /Save an itinerary version/);
  await reject(ops({ action: "itinerary.save", id: item.id, expectedVersion: item.version, version: { itineraryLink: "javascript:alert(1)", comment: "v2" } }), /https/);
  ({ item } = await ops({ action: "itinerary.save", id: item.id, expectedVersion: item.version, changes: { Destination: "Chiang Mai" }, version: { itineraryLink: "https://docs.example/v2", comment: "First draft" } }));
  assert.equal(item.values.Version, "2"); assert.equal(item.values["Current Stage"], "Draft Ready"); assert.equal(item.values.Destination, "Chiang Mai");
  ({ item } = await ops({ action: "itinerary.submit", id: item.id, expectedVersion: item.version }));
  assert.equal(item.values["Current Stage"], "Sent to Sales");

  // Production is locked while Sales reviews; a revision needs a comment.
  await reject(ops({ action: "itinerary.save", id: item.id, expectedVersion: item.version, changes: { Notes: "x" } }), /locked/, 409);
  await reject(sales({ action: "itinerary.review", id: item.id, expectedVersion: item.version, decision: "revise" }), /comments are required/);
  ({ item } = await sales({ action: "itinerary.review", id: item.id, expectedVersion: item.version, decision: "approve", comment: "Looks good" }));
  assert.equal(item.values["Current Stage"], "Finalized");
  ({ item } = await sales({ action: "itinerary.forward", id: item.id, expectedVersion: item.version, comment: "Sent to Ann" }));
  assert.match(item.values.Notes, /Client handover: Sent to Ann/);

  // Two people saving from the same revision: only one wins, and only the winner is in the history.
  const before = item.version;
  const results = await Promise.allSettled([
    sales({ action: "itinerary.forward", id: item.id, expectedVersion: before, comment: "Second note" }),
    sales({ action: "itinerary.forward", id: item.id, expectedVersion: before, comment: "Third note" }),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);

  board = await store.itineraryBoard();
  const history = board.tables["STATUS EVENTS"].rows.map((r) => JSON.parse(r.values.Reason)).filter((r) => r.recordId === item.id);
  assert.equal(history.length, 7);                                  // request, accept, version, submit, approve, handover, the one concurrent winner
  assert.ok(history.some((h) => h.after["Itinerary Link"] === "https://docs.example/v2" && h.after.Version === "2"));
  assert.equal(board.tables["ITINERARY BOARD"].rows.length, 1);
  assert.equal(await store.itineraryExists(item.id), true);
  assert.equal(await store.itineraryExists("ITN-NOPE"), false);
  // Sharing reads only the shareable fields, with the revision as its version.
  const shared = await store.itineraryForSharing(item.id);
  assert.deepEqual(Object.keys(shared).sort(), ['destination','id','pax','revision','stage','title','trip_end','trip_start','version']);
  assert.equal(shared.title, 'Chiang Mai 3D2N'); assert.equal(String(shared.revision), board.tables['ITINERARY BOARD'].rows[0].version);
  assert.ok(!(await store.itineraryForSharing('ITN-NOPE')));

  // Sales Performance on the same database: a paid booking, a target, and the month's pipeline snapshot.
  const perf = load(path.resolve("lib/website/sales-performance.ts"));
  await d.prepare("INSERT INTO website_orders(id,created_at,updated_at,payment,handling,trip_slug,trip_title,option_label,travel_date,quantity,unit_amount,amount,currency,customer_name,customer_email,customer_phone,customer_note,paid_at) VALUES ('O1','2026-12-02T00:00:00Z','2026-12-02T00:00:00Z','paid','new','t','Trip','o','2026-12-30',2,100000,200000,'thb','Ann','a@x','','','2026-12-02T03:00:00Z')").run();
  await perf.saveTarget("sales@x", { changes: { Year: "2026", Month: "12", "Owner / Team": "All Sales", "Monthly Winning Goal (THB)": "4000" } });
  await reject(perf.saveTarget("sales@x", { changes: { Year: "2026", Month: "12", "Owner / Team": "all sales", "Monthly Winning Goal (THB)": "1" } }), /already exists/, 409);
  let data = await perf.salesPerformance();
  const target = data.tables.TARGETS.rows[0];
  assert.equal(data.tables["SALES PIPELINE"].rows[0].values["Approved Winning Value (THB)"], "2000");
  await reject(perf.saveTarget("sales@x", { id: target.id, expectedVersion: "9", changes: { ...target.values, "Monthly Winning Goal (THB)": "5000" } }), /changed meanwhile/, 409);
  await perf.saveTarget("sales@x", { id: target.id, expectedVersion: target.version, changes: { ...target.values, "Monthly Winning Goal (THB)": "5000" } });
  data = await perf.salesPerformance();
  assert.equal(data.tables.TARGETS.rows[0].values["Monthly Winning Goal (THB)"], "5000"); assert.equal(data.tables.TARGETS.rows[0].version, "2");
  assert.equal(data.tables["MONTH-END SNAPSHOTS"].rows.length, 1);
  console.log("itineraries-d1 ok");
})().catch((e) => { console.error(e); process.exit(1); });
