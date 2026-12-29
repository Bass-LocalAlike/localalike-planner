// The audit log: every writing address has a category, nothing private is kept, only Admins read it, and it can never
// change or hold up the request it describes. Synthetic people and an in-memory database; no network.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), ts = require("typescript");
const { DatabaseSync } = require("node:sqlite");
const root = path.resolve(__dirname, ".."), cache = new Map(), runtime = {}, session = { user: null };
const stand = { "cloudflare:workers": { env: runtime }, "server-only": {}, "@/app/chatgpt-auth": { getChatGPTUser: async () => session.user } };
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const code = ts.transpile(fs.readFileSync(file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true });
  new Function("exports", "require", "module", code)(module.exports, (name) => {
    if (Object.hasOwn(stand, name)) return stand[name];
    if (!name.startsWith(".") && !name.startsWith("@/")) return require(name);
    const at = name.startsWith("@/") ? path.join(root, name.slice(2)) : path.resolve(path.dirname(file), name);
    const found = [at, at + ".ts", at + ".tsx", path.join(at, "index.ts")].find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
    if (!found) throw Error("Not found: " + name);
    return /\.tsx?$/.test(found) ? load(found) : require(found);
  }, module);
  return module.exports;
}
const use = (file) => load(path.join(root, file));
const R = use("lib/audit/routes.ts"), E = use("lib/audit/event.ts"), S = use("lib/audit/store.ts"), W = use("lib/audit/watch.ts"), P = use("lib/audit/person.ts"), N = use("lib/audit/note.ts");

/** D1's shape over SQLite in memory. */
function database() {
  const sql = new DatabaseSync(":memory:");
  const prepare = (text, values = []) => ({
    bind: (...given) => prepare(text, given),
    first: async () => sql.prepare(text).get(...values) ?? null,
    all: async () => ({ results: sql.prepare(text).all(...values) }),
    run: async () => { sql.prepare(text).run(...values); return { meta: {} }; },
  });
  return { sql, prepare, batch: async (list) => { const out = []; for (const one of list) out.push(await one.run()); return out; } };
}
const details = (at, body, query = "") => E.detailsOf(at, new URLSearchParams(query), body);
const SECRET = "synthetic-test-secret-for-the-audit-log";
const COOKIE = "authjs.session-token";
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));

async function main() {
  /* 1. Every address that writes is on the map. */
  const app = files(path.join(root, "app")), address = (file) => "/" + path.relative(path.join(root, "app"), path.dirname(file)).split(path.sep).filter((part) => !/^\(.*\)$/.test(part)).join("/");
  const writes = (text) => /export\s+(?:async\s+)?(?:function|const|let)\s+(?:POST|PUT|PATCH|DELETE)\b/.test(text) || /export\s*(?:const\s*)?\{[^}]*\b(?:POST|PUT|PATCH|DELETE)\b[^}]*\}/.test(text);
  const writing = app.filter((file) => /[\\/]route\.tsx?$/.test(file) && writes(fs.readFileSync(file, "utf8"))).map(address);
  assert.ok(writing.length > 80, "the search still finds the routes: " + writing.length);
  assert.deepEqual(writing.filter((at) => !Object.hasOwn(R.ROUTES, at) && !R.outOfScope(at)), [], "a route that writes needs a category in lib/audit/routes.ts (or, when it is not back-office work, a place in OUT_OF_SCOPE)");
  assert.deepEqual(Object.keys(R.ROUTES).filter((at) => !writing.includes(at) && !R.WRITING_READS.has(at)), [], "no entry is left for a route that is gone or no longer writes");
  const forms = app.filter((file) => /\.tsx?$/.test(file) && /^\s*["']use server["']|[{;]\s*["']use server["']/m.test(fs.readFileSync(file, "utf8"))).map(address);
  assert.ok(forms.length, "pages with their own forms are found");
  for (const at of forms) assert.ok(R.outOfScope(at) || R.routeFor(at).category !== "other", "a page that saves by itself needs a category: " + at);
  for (const [at, route] of Object.entries({ ...R.ROUTES, ...R.PAGES })) {
    for (const [category, name] of [[route.category, route.name], ...Object.values(route.module ?? {})]) { assert.ok(Object.hasOwn(R.CATEGORIES, category) && category !== "other", at); assert.ok(name[0] && /[฀-๿]|^[A-Z]/.test(name[1]), at + " is named in both languages"); }
  }
  assert.equal(R.routeFor("/api/not-written-yet").category, "other", "a new address is recorded before anyone names it");
  assert.equal(R.describe(R.ROUTES["/api/company"], "POST", "save", "expenses").category, "finance");
  assert.equal(R.describe(R.ROUTES["/api/company"], "POST", "save", "leave").category, "people");
  assert.deepEqual(R.describe(R.ROUTES["/api/approvals"], "POST", "decide.approve").label, ["Approved approval step", "อนุมัติขั้นตอนอนุมัติ"]);
  for (const at of ["/api/site/orders", "/api/v1/trips", "/api/partner-site/x", "/api/stripe/webhook", "/api/auth/callback/google", "/partner-rates"]) assert.ok(R.outOfScope(at), at);
  for (const at of ["/api/site-help", "/api/website/orders", "/sites", "/programs/partners"]) assert.ok(!R.outOfScope(at), at);

  /* 2. The allow-list: names of fields, never what is in them. */
  const PRIVATE = ["hunter2-password", "sk_live_abc123", "whsec_zzz", "4242424242424242", "somchai@customer.example", "+66 81 234 5678", "Dear Somchai, your trip", "a".repeat(64), "tok_secret_value"];
  const noisy = { action: "save", id: "order_01", password: PRIVATE[0], secretKey: PRIVATE[1], webhookSecret: PRIVATE[2], card: PRIVATE[3], email: PRIVATE[4], phone: PRIVATE[5], message: PRIVATE[6], token: PRIVATE[7], changes: { note: PRIVATE[6], contact: PRIVATE[4], apiToken: PRIVATE[8], [PRIVATE[4]]: 1, [PRIVATE[7]]: 1 }, title: "Call " + PRIVATE[5] + " or " + PRIVATE[4] };
  for (const at of [...Object.keys(R.ROUTES), "/api/not-written-yet", "/programs"]) {
    const kept = JSON.stringify(details(at, noisy, "token=" + PRIVATE[7] + "&key=" + PRIVATE[1]));
    for (const value of PRIVATE) if (!(value === PRIVATE[4] && R.ROUTES[at]?.person)) assert.ok(!kept.includes(value), at + " kept " + value.slice(0, 12));
  }
  assert.deepEqual(details("/api/website/orders", noisy), { action: "save", recordId: "order_01", recordName: "", fields: ["card", "email", "phone", "message", "note", "contact", "title"] }, "names only, and no title where it could be a customer's");
  assert.equal(details("/api/crm", { action: "person.create", name: "Somchai Jaidee" }).recordName, "");
  assert.equal(details("/api/studio", { sheet: "Tracker", id: "TASK-1", changes: { "Task Description": "Film the market", Status: "Done" } }).recordName, "Film the market");
  assert.deepEqual(details("/api/studio", { id: "TASK-1", changes: { Status: "Done", Deadline: "x" } }).fields, ["Status", "Deadline"]);
  assert.equal(details("/api/people", { action: "profile", email: "Niran@Example.test" }).recordId, "niran@example.test", "a colleague may be named by work email");
  assert.equal(details("/api/website/requests", { id: "0812345678" }).recordId, "", "a phone number is not an ID");
  assert.equal(details("/api/links", { id: "f".repeat(64) }).recordId, "", "a token is not an ID");
  assert.equal(details("/api/approvals", { action: "decide", decision: "approve", task: "T-1" }).action, "decide.approve");
  assert.equal(details("/api/approvals", { action: "please call 081 234 5678" }).action, "", "only a plain action name is kept");
  assert.equal(details("/mcp", { method: "tools/call", params: { name: "remind_delegated_work", arguments: { id: "W-1", message: "x" } } }).action, "remind_delegated_work");
  assert.equal(details("/mcp", { method: "tools/list" }).action, "");
  assert.ok(R.ROUTES["/mcp"].skip.includes(details("/mcp", { method: "tools/call", params: { name: "return_ai_workforce_work", arguments: { action: "activity_heartbeat", id: "W-1" } } }).action), "an agent that says it is still working is not an entry");
  assert.equal(E.pathOf("/api/x/" + "b".repeat(64)), "/api/x/…");
  assert.equal(E.pathOf("/api/x/a@b.co"), "/api/x/…");

  /* 3. The hook: beside the request, never in its way. */
  const { encode } = await import("next-auth/jwt");
  const cookieFor = async (email, name) => COOKIE + "=" + (await encode({ token: { email, name }, secret: SECRET, salt: COOKIE }));
  const mali = await cookieFor("mali@example.test", "Mali"), dao = await cookieFor("dao@example.test", "Dao"), out = await cookieFor("editor@partner.test", "Editor");
  const db = database();
  db.sql.exec("CREATE TABLE members(email TEXT PRIMARY KEY,role TEXT);INSERT INTO members(email,role) VALUES('mali@example.test','marketing_lead'),('dao@example.test','custom');CREATE TABLE people_profiles(email TEXT PRIMARY KEY,data TEXT);INSERT INTO people_profiles VALUES('mali@example.test','{\"displayName\":\"Mali P.\",\"department\":\"Marketing\"}');CREATE TABLE company_records(module TEXT,payload TEXT);INSERT INTO company_records VALUES('directory','{\"fields\":{\"email\":\"Dao@Example.test\",\"department\":\"Finance\"}}');");
  const env = { DB: db, AUTH_SECRET: SECRET }, rows = () => db.sql.prepare("SELECT * FROM audit_log ORDER BY id").all();
  const errors = [], realError = console.error;
  console.error = (...given) => errors.push(given);
  async function send(at, { cookie = mali, method = "POST", body = { action: "save", id: "R-1" }, headers = {}, answer = () => Response.json({ ok: true }), env: bindings = env, waitUntil } = {}) {
    const waiting = [], ctx = { waitUntil: waitUntil ?? ((job) => waiting.push(job)) };
    const request = new Request("https://planner.example.test" + at, { method, headers: { ...(cookie ? { cookie } : {}), ...(body instanceof FormData ? {} : { "content-type": "application/json" }), ...headers }, ...(method === "GET" ? {} : { body: body instanceof FormData || typeof body === "string" ? body : JSON.stringify(body) }) });
    let given, thrown;
    const response = await W.audited(request, bindings, ctx, async () => { given = await answer(request, ctx); return given; }).catch((error) => { thrown = error; });
    const pending = waiting.length;
    await Promise.all(waiting);
    return { response, given, thrown, pending };
  }
  try {
    const first = await send("/api/studio?x=1", { body: { sheet: "Tracker", id: "TASK-1", changes: { Status: "Done", Note: PRIVATE[6] } }, answer: async (request) => Response.json(await request.json()) });
    assert.equal(first.response, first.given, "the very same answer is returned");
    assert.equal((await first.response.json()).changes.Note, PRIVATE[6], "the application still reads its whole body");
    let row = rows().at(-1);
    assert.deepEqual([row.email, row.name, row.department, row.category, row.method, row.path, row.record_id, row.fields, row.status, row.outcome], ["mali@example.test", "Mali P.", "Marketing", "marketing", "POST", "/api/studio", "TASK-1", "Status, Note", 200, "ok"]);
    assert.ok(!JSON.stringify(rows()).includes("Dear Somchai"));

    await send("/api/roles", { cookie: dao, body: { email: "x@example.test", role: "admin" }, answer: () => Response.json({}, { status: 403 }) });
    row = rows().at(-1);
    assert.deepEqual([row.department, row.category, row.outcome, row.status, row.record_id], ["Finance", "people", "refused", 403, "x@example.test"], "a refusal is recorded, with the department of the Employee Directory");
    await send("/api/studio", { cookie: out });
    assert.equal(rows().at(-1).department, S.OUTSIDE);
    await send("/api/not-written-yet", { method: "DELETE", body: "" });
    assert.equal(rows().at(-1).category, "other", "a route nobody registered is recorded");
    const form = new FormData(); form.set("action", "accept"); form.set("id", "REQ-9"); form.set("message", PRIVATE[6]);
    await send("/api/website/requests", { body: form });
    assert.deepEqual([rows().at(-1).action, rows().at(-1).record_id, rows().at(-1).fields], ["accept", "REQ-9", "message"]);
    await send("/programs/partners", { answer: () => new Response(null, { status: 303, headers: { location: "/programs/partners?error=no" } }) });
    assert.deepEqual([rows().at(-1).category, rows().at(-1).outcome], ["sales", "failed"]);
    await send("/api/external-collaboration", { cookie: "__Host-la-collaborator=" + "c".repeat(64), body: { action: "interact", token: "d".repeat(64), text: PRIVATE[6] }, answer: (_request, ctx) => { globalThis[Symbol.for("__cloudflare-context__")] = { ctx }; N.noteGuest("guest@partner.test"); delete globalThis[Symbol.for("__cloudflare-context__")]; return Response.json({}); } });
    assert.deepEqual([rows().at(-1).email, rows().at(-1).department, rows().at(-1).fields], ["guest@partner.test", S.OUTSIDE, "text"]);

    let count = rows().length;
    const none = async (at, options, why) => { await send(at, options); assert.equal(rows().length, count, why); };
    await none("/api/studio", { method: "GET" }, "reads are left out");
    await none("/api/studio", { cookie: "" }, "nobody signed in");
    await none("/api/studio", { cookie: COOKIE + "=forged" }, "a cookie we did not make");
    await none("/api/studio", { cookie: "", headers: { authorization: "Bearer " + mali.split("=")[1] } }, "the application does not take a session from this header either");
    await none("/api/studio", { cookie: "__Host-la-collaborator=" + "c".repeat(64) }, "a collaborator the application did not recognise");
    await none("/api/site/orders", {}, "a customer's booking");
    await none("/api/task-notifications", {}, "marking as read");
    await none("/api/kpi", { body: { action: "kpi.getAccess" } }, "a read sent as POST");
    await none("/api/project-access", {}, "a preview of access");
    await send("/api/project-access", { method: "PUT" }); assert.equal(rows().length, ++count, "saving access is recorded");
    await send("/api/ugc/draft", { method: "PUT" }); await send("/api/ugc/draft", { method: "PUT" }); assert.equal(rows().length, ++count, "saves made while typing are one entry");
    await send("/api/ugc/draft", { method: "PUT", body: { collaborationId: "C-2" } }); assert.equal(rows().length, ++count);

    /* Failures of the log itself. */
    assert.deepEqual(errors, []);
    const broken = { prepare() { throw Error("D1 is down"); }, batch() { throw Error("D1 is down"); } };
    for (const bindings of [{ ...env, DB: broken }, { AUTH_SECRET: SECRET }, { DB: db }, {}]) {
      const sent = await send("/api/studio", { env: bindings });
      assert.equal(sent.response, sent.given); assert.deepEqual(await sent.response.json(), { ok: true });
    }
    assert.ok(errors.some(([label, text]) => label === "audit-log-failed" && /D1 is down/.test(text)), "the failure is in the console");
    let left; const refused = await send("/api/studio", { waitUntil: (job) => { left = job; throw Error("no context"); } });
    assert.equal(refused.response, refused.given, "a context that refuses the work changes nothing");
    const slow = { ...db, prepare: () => ({ bind: () => ({ first: () => new Promise(() => {}) }) }) }, waiting = [];
    const quick = await Promise.race([W.audited(new Request("https://p.test/api/studio", { method: "POST", headers: { cookie: mali }, body: "{}" }), { ...env, DB: slow }, { waitUntil: (job) => waiting.push(job) }, async () => new Response("now")), new Promise((done) => setTimeout(done, 2000, null))]);
    assert.equal(await quick?.text(), "now", "a database that never answers holds nothing up"); assert.equal(waiting.length, 1);
    await left; // the entry whose context refused is still written
    count = rows().length;
    const boom = Error("handler failed"), thrown = await send("/api/studio", { answer: () => { throw boom; } });
    assert.equal(thrown.thrown, boom, "the application's own error is passed on unchanged"); assert.deepEqual([rows().length, rows().at(-1).status], [count + 1, 500]);
    await send("/api/studio", { body: "not json" }); assert.deepEqual([rows().at(-1).action, rows().at(-1).fields], ["", ""]);
    await send("/api/studio", { body: { id: "BIG", note: "x".repeat(600 * 1024) }, answer: async (request) => Response.json({ size: (await request.text()).length }) }).then(async ({ response }) => assert.ok((await response.json()).size > 600 * 1024, "a large body reaches the application whole"));
    assert.equal(rows().at(-1).record_id, "", "and is recorded without looking inside");
    const kept = JSON.stringify(rows()); for (const value of [SECRET, mali.split("=")[1], "c".repeat(64), "d".repeat(64)]) assert.ok(!kept.includes(value));
  } finally { console.error = realError; }

  /* 4. Filters and pages, in the database. */
  const list = database(), base = { name: "A", department: "Marketing", category: "marketing", label: "Updated task", labelTh: "แก้ไขงาน", action: "save", method: "POST", path: "/api/tasks", recordId: "T-1", recordName: "", fields: ["status"], status: 200, outcome: "ok", email: "a@example.test" };
  for (let i = 0; i < 120; i++) await S.add(list, { ...base, at: new Date(Date.UTC(2026, 10, 1, i)).toISOString() });
  await S.add(list, { ...base, at: "2026-12-01T16:59:59.000Z", email: "b@example.test", name: "B", department: "Sales", category: "sales", recordName: "100%_done" });
  await S.add(list, { ...base, at: "2026-12-01T17:00:00.000Z", email: "b@example.test", name: "B2", department: "Sales", category: "finance" });
  const none = { person: "", department: "", category: "", from: "", to: "", q: "", page: 0 }, ask = (over) => S.list(list, { ...none, ...over });
  const all = await ask({});
  assert.deepEqual([all.total, all.rows.length, all.rows[0].at, all.rows[0].fields], [122, 50, "2026-12-01T17:00:00.000Z", ["status"]], "newest first, fifty at a time");
  assert.equal((await ask({ page: 2 })).rows.length, 22);
  assert.deepEqual([(await ask({ page: 99 })).page, (await ask({ page: -4 })).page], [2, 0], "a page outside the list is the nearest one");
  const seen = new Set(); for (const page of [0, 1, 2]) for (const one of (await ask({ page })).rows) seen.add(one.id); assert.equal(seen.size, 122, "no entry is lost or repeated between pages");
  assert.equal((await ask({ person: "B@example.test" })).total, 2); assert.equal((await ask({ department: "Sales", category: "sales" })).total, 1); assert.equal((await ask({ category: "finance" })).total, 1);
  assert.equal((await ask({ from: "2026-12-01", to: "2026-12-01" })).total, 1, "a day is a Bangkok day");
  assert.equal((await ask({ from: "2026-12-02" })).total, 1); assert.equal((await ask({ from: "nonsense' OR 1=1" })).total, 122);
  assert.equal((await ask({ q: "%" })).total, 1, "a percent sign is only a percent sign"); assert.equal((await ask({ q: "แก้ไข b2" })).total, 1); assert.equal((await ask({ q: "' OR 1=1 --" })).total, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(await S.choices(list))), { people: [{ email: "a@example.test", name: "A" }, { email: "b@example.test", name: "B2" }], departments: ["Marketing", "Sales"] });
  assert.deepEqual(await S.choices(database()), { people: [], departments: [] }); assert.deepEqual(await S.list(database(), none), { rows: [], total: 0, page: 0 });
  for (const [over, index] of [[{}, "audit_log_at"], [{ person: "a@example.test" }, "audit_log_email"], [{ department: "Sales" }, "audit_log_department"], [{ category: "sales", from: "2026-11-01" }, "audit_log_category"]]) {
    const { where, values } = S.conditions({ ...none, ...over }), plan = list.sql.prepare("EXPLAIN QUERY PLAN " + S.listSql(where)).all(...values, 50, 0).map((step) => step.detail).join(" | ");
    assert.ok(plan.includes("USING INDEX " + index + (index === "audit_log_at" ? "" : " (")) && !/USE TEMP B-TREE FOR ORDER BY$/.test(plan), plan);
  }

  /* 5. Admins only, and nothing but reading. */
  const api = use("app/api/audit-log/route.ts");
  assert.deepEqual(Object.keys(api).filter((name) => /^[A-Z]+$/.test(name)), ["GET"]);
  runtime.DB = list; list.sql.exec("CREATE TABLE IF NOT EXISTS members(email TEXT PRIMARY KEY,name TEXT,role TEXT,permissions_json TEXT,project_ids_json TEXT);INSERT INTO members(email,role) VALUES('admin@localalike.com','admin'),('staff@localalike.com','marketing_lead')");
  const open = async (email, query = "") => { session.user = email ? { email, displayName: "x" } : null; const response = await api.GET(new Request("https://p.test/api/audit-log" + query)); return [response.status, await response.json(), response.headers.get("cache-control")]; };
  assert.equal((await open("")).at(0), 401);
  for (const email of ["staff@localalike.com", "stranger@partner.test"]) { const [status, body] = await open(email); assert.equal(status, 403); assert.deepEqual(Object.keys(body), ["error"]); }
  const [status, body, caching] = await open("admin@localalike.com", "?category=sales&person=b@example.test");
  assert.deepEqual([status, body.total, body.rows[0].category, caching], [200, 1, "sales", "private, no-store"]);
  assert.equal((await open("admin@localalike.com", "?category=__proto__"))[1].total, 122, "an unknown category is no filter");
  const V = use("app/people/page-visible.ts");
  assert.ok(!V.pageVisible({ "settings.roles": "edit" }, "Audit Log"), "no page right shows it in the menu");
  assert.deepEqual(["owner", "admin", "marketing_lead", "custom", null].map((role) => V.adminPageVisible(role, "Audit Log")), [true, true, false, false, false]); assert.ok(!V.adminPageVisible("admin", "Roles"));
  assert.ok(!/\b(?:UPDATE|DELETE FROM|DROP|REPLACE INTO)\b/.test(["store", "watch", "person", "event", "note"].map((name) => fs.readFileSync(path.join(root, "lib/audit", name + ".ts"), "utf8")).join("")), "nothing changes or removes an entry");

  /* 6. The entry keeps everything OpenNext's worker offers. */
  const entry = fs.readFileSync(path.join(root, "cloudflare/web-worker.ts"), "utf8");
  assert.ok(entry.includes('export * from "../.open-next/worker.js";') && entry.includes("...next,"));
  assert.match(fs.readFileSync(path.join(root, "cloudflare/wrangler.web.jsonc"), "utf8"), /"main": "web-worker\.ts"/);
  assert.ok(P.signedIn("a=1; __Secure-authjs.session-token.0=x") && !P.signedIn("la_visitor=1; site_session=2"));
  console.log("audit-log: ok (" + writing.length + " writing routes)");
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
