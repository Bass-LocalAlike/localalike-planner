const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  ts = require("typescript"),
  { DatabaseSync } = require("node:sqlite");
const sql = new DatabaseSync(":memory:");
sql.exec(fs.readFileSync("db/tour-programs.sql", "utf8"));
const stmt = (q, args = []) => ({
  bind(...v) {
    return stmt(q, v);
  },
  async first() {
    return sql.prepare(q).get(...args) || null;
  },
  async all() {
    return { results: sql.prepare(q).all(...args) };
  },
  async run() {
    return { meta: { changes: Number(sql.prepare(q).run(...args).changes) } };
  },
});
const db = { prepare: (q) => stmt(q) };
const mocks = { "server-only": {}, "cloudflare:workers": { env: { DB: db } } };
const cache = new Map();
function load(file) {
  if (file.endsWith(".json")) return require(path.resolve(file));
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const mod = { exports: {} };
  cache.set(file, mod);
  const js = ts.transpile(fs.readFileSync(file, "utf8"), {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    esModuleInterop: true,
  });
  const resolve = (p) => (fs.existsSync(p + ".ts") ? p + ".ts" : p);
  new Function("require", "module", "exports", js)(
    (n) =>
      n in mocks
        ? mocks[n]
        : n.startsWith("@/")
          ? load(resolve(n.slice(2)))
          : n.startsWith(".")
            ? load(resolve(path.resolve(path.dirname(file), n)))
            : require(n),
    mod,
    mod.exports,
  );
  return mod.exports;
}
(async () => {
  const model = load("lib/promotions/program-offer.ts"),
    store = load("lib/promotions/program-store.ts");
  const { contractPrice } = load("lib/website/group-price.ts");
  const service = { label: "Guide", prices: [4020], bands: ["2-3"] };
  const products = Array.from({ length: 600 }, (_, i) => ({
    slug: "trip-" + i,
    title: "Sample " + i,
    booking: "online",
    perPerson: true,
    options: [{ price: 4020, label: "Guide" }],
  }));
  let role = "marketing_internal",
    edit = true;
  mocks["@/app/chatgpt-auth"] = {
    getChatGPTUser: async () => ({ email: "bass@localalike.com" }),
  };
  mocks["@/lib/access"] = {
    canManageRoles: (value) => value === "owner" || value === "admin",
    getRole: async () => role,
    pageAccess: async () => ({ view: true, edit }),
  };
  mocks["@/lib/page-permissions"] = { canView: () => false };
  mocks["@/lib/website/store"] = {
    readDocs: async () => products.map((data) => ({ data })),
  };
  const api = load("app/api/promotions/programs/route.ts");
  const call = async (data) =>
    api.POST(
      new Request("https://office.localalike.com/api/promotions/programs", {
        method: "POST",
        headers: {
          origin: "https://office.localalike.com",
          "content-type": "application/json",
        },
        body: JSON.stringify(data),
      }),
    );
  const offer = {
    name: "Booking window",
    targets: products.map((p) => p.slug),
    from: 2,
    percent: 5,
    travel: "",
    starts: "2025-12-01T00:00",
    ends: "2099-01-01T23:59",
  };
  const save = { version: 0, action: "save", offer };
  edit = false;
  assert.equal((await call(save)).status, 403);
  edit = true;
  assert.equal((await (await call(save)).json()).state, "live");
  assert.equal((await call(save)).status, 409);
  const first = await store.history();
  assert.equal(model.active(first, offer.starts).size, 600);
  assert.equal(model.active(first, offer.ends).size, 600);
  assert.equal(model.active(first, "2099-01-02T00:00").size, 0);
  assert.equal(model.active(first, "2025-11-30T23:59").size, 0);
  const total = async () =>
    contractPrice(
      service,
      2,
      "2027-01-01",
      (await store.applyOffers([products[0]]))[0].pricing,
    ).amount;
  assert.equal(await total(), 763800);
  const second = {
    ...save,
    version: 1,
    offer: { ...offer, name: "Overlap", percent: 10, targets: ["trip-0"] },
  };
  assert.equal((await (await call(second)).json()).state, "pending");
  assert.equal(await total(), 763800);
  const pick = { action: "approve", seq: 2, version: 2 };
  assert.equal((await call(pick)).status, 403);
  role = "marketing_head";
  assert.equal((await call(pick)).status, 200);
  assert.equal(await total(), 723600);
  assert.equal((await call({ ...save, version: 3 })).status, 200);
  role = "owner";
  assert.equal(
    (await call({ action: "decline", seq: 4, version: 4 })).status,
    200,
  );
  assert.equal(await total(), 723600);
  assert.equal(
    (await call({ action: "cancel", seq: 3, version: 5 })).status,
    200,
  );
  assert.equal(await total(), 763800);
  assert.equal(
    (await call({ ...save, version: 6, offer: { ...offer, percent: -5 } }))
      .status,
    400,
  );
  assert.equal(
    contractPrice(
      service,
      2,
      "2027-01-02",
      model.withOffers(undefined, [{ ...offer, travel: "2027-01-01" }]),
    ).amount,
    804000,
  );
  mocks["../programs/direct-tasks"] = {
    taskSchema: "CREATE TABLE IF NOT EXISTS program_task_history(slug TEXT)",
  };
  const moves = await load("lib/website/slug-moves.ts").moveStatements(
    db,
    "trip",
    "trip-0",
    "new-trip",
    "bass@localalike.com",
  );
  for (const stmt of moves) await stmt.run();

  assert.equal((await store.applyOffers([products[0]]))[0].pricing, undefined);
  assert.equal(
    (await store.applyOffers([{ slug: "new-trip" }]))[0].pricing.specials[0]
      .percent,
    5,
  );
  console.log(
    "PASS 600 programs, booking clock, departures, approval roles, rejection, cancellation, stale writes, no stacking",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
