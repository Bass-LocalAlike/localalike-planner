// What the website keeps in memory: a save through one running copy of the app reaches the others within seconds,
// a quiet page view asks the database for nothing, and prices that are charged are still worked out every time.
// Synthetic data only, in an in-memory database shared by two stand-in copies of the app.
const ts = require("typescript"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict"), { DatabaseSync } = require("node:sqlite");
const sql = new DatabaseSync(":memory:");
let queries = [], down = false;
const stmt = (q, args = []) => {
  const go = (run) => async () => { if (down) throw new Error("database unreachable"); queries.push(q); return run(); };
  return {
    bind: (...v) => stmt(q, v), q, args,
    first: go(() => sql.prepare(q).get(...args) || null),
    all: go(() => ({ results: sql.prepare(q).all(...args).map((r) => ({ ...r })) })),
    run: go(() => ({ meta: { changes: Number(sql.prepare(q).run(...args).changes) } })),
  };
};
const db = { prepare: (q) => stmt(q), batch: async (list) => { const out = []; for (const s of list) out.push(/^\s*select/i.test(s.q) ? await s.all() : await s.run()); return out; } };
const RealDate = Date; let shift = 0;
global.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + shift); } static now() { return RealDate.now() + shift; } };
const later = (ms) => { shift += ms; };

/** One running copy of the app: its own modules and memory, the same database. */
function copy() {
  const stubs = {
    "server-only": {}, "cloudflare:workers": { env: { DB: db } },
    [path.resolve("lib/website/programs.ts")]: { programs: async () => [], retail: (x) => x },
  };
  const cache = new Map();
  function load(file) {
    if (stubs[file]) return stubs[file];
    if (cache.has(file)) return cache.get(file);
    const out = {}; cache.set(file, out);
    new Function("exports", "require", ts.transpile(fs.readFileSync(file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }))(out, (name) => stubs[name] || (name.startsWith("@/") ? resolve(path.resolve(name.slice(2))) : name.startsWith(".") ? resolve(path.resolve(path.dirname(file), name)) : require(name)));
    return out;
  }
  function resolve(target) {
    if (target.endsWith(".json")) return require(target);
    // Plain modules keep their own memory too, so each copy gets a fresh one.
    if (target.endsWith(".mjs")) { if (!cache.has(target)) { const out = {}; new Function("exports", ts.transpile(fs.readFileSync(target, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, allowJs: true }))(out); cache.set(target, out); } return cache.get(target); }
    for (const end of [".ts", ".tsx"]) if (fs.existsSync(target + end)) return load(target + end);
    return load(path.join(target, "index.ts"));
  }
  return { store: load(path.resolve("lib/website/store.ts")), offers: load(path.resolve("lib/promotions/program-store.ts")), version: load(path.resolve("lib/cache-version.ts")) };
}

(async () => {
  const a = copy(), b = copy();
  const first = await a.store.publicSite(); assert.equal(first.live, true);
  await b.store.publicSite();
  const page = (await a.store.readDocs()).find((doc) => doc.kind === "page"), title = (site) => site.pages.find((item) => item.slug === page.data.slug).title;
  assert.ok(page, "the seed has a page to edit");

  // A quiet moment: page views ask the database for nothing at all.
  await a.store.shownSite(); queries = [];
  for (let i = 0; i < 20; i++) await a.store.shownSite();
  assert.deepEqual(queries, [], "a kept page view reads nothing");
  // Money still asks for promotions every time.
  await a.store.publicSite(); assert.equal(queries.filter((q) => q.includes("program_offer_log")).length, 1);

  // A save through copy A: A shows it at once, B within a few seconds and by one small look, not after the full minute.
  await a.store.saveDoc("editor@example.test", { kind: "page", revision: page.revision, data: { ...page.data, title: "Changed by A" } });
  assert.equal(title((await a.store.shownSite()).site), "Changed by A");
  assert.notEqual(title((await b.store.shownSite()).site), "Changed by A", "B has not looked yet");
  later(7_000); queries = [];
  assert.equal(title((await b.store.shownSite()).site), "Changed by A", "B sees the save within seconds");
  assert.ok(queries.some((q) => q.includes("cache_versions")));
  queries = []; await b.store.shownSite(); assert.deepEqual(queries, []);

  // Nothing saved: after the look-again time B asks only for the two numbers, never the whole content.
  later(7_000); queries = []; await b.store.shownSite();
  assert.equal(queries.length, 2); assert.ok(queries.every((q) => q.includes("cache_versions")));

  // A promotion saved through A reaches B's shown prices within seconds.
  const trip = (await b.store.shownSite()).site.trips[0], seen = (await b.store.shownSite()).site;
  assert.equal(await a.offers.append({ id: "offer-1", state: "draft", trips: [trip.slug] }, 0), true);
  later(7_000); queries = [];
  assert.notEqual((await b.store.shownSite()).site, seen, "worked out again after a promotion was saved");
  assert.equal(queries.filter((q) => q.includes("program_offer_log")).length, 1);
  assert.equal(queries.some((q) => q.includes("website_content")), false, "the content itself was not read again");

  // The numbers cannot be read: keep serving what is kept, and a failed save signal never fails the caller.
  later(7_000); down = true;
  assert.equal((await b.store.shownSite()).live, true); assert.equal(await b.version.versionOf("site"), null);
  await b.version.changed("site"); down = false;

  // Still expires by age for what other screens change (group programs, trip types).
  later(120_000); queries = []; await b.store.shownSite();
  assert.ok(queries.some((q) => q.includes("FROM website_content")), "read again after a minute");
  console.log("PASS site cache: one look per few seconds, saves and promotions reach every copy, quiet views read nothing, money reads fresh, storage trouble keeps the page.");
})().catch((error) => { console.error(error); process.exit(1); });
