// The real Marketing Direction workspace engine on in-memory SQLite. Used by the tests, and by the local preview, where
// it accepts writes: everything lives in this process and disappears with it. All data here is invented.
const fs = require("node:fs"), path = require("node:path"), ts = require("typescript"), { DatabaseSync } = require("node:sqlite");
const root = path.resolve(__dirname, "../.."), OWNER = "owner@example.test";
function open(file = ":memory:") {
  const sqlite = new DatabaseSync(file), files = new Map(); let serial = Promise.resolve();
  const val = (v) => v instanceof ArrayBuffer ? new Uint8Array(v) : v;
  const stmt = (query, values = []) => ({
    bind(...v) { return stmt(query, v.map(val)); },
    async first(col) { const r = sqlite.prepare(query).get(...values) || null; return r && col ? r[col] : r; },
    async all() { return { results: sqlite.prepare(query).all(...values) }; },
    async run() { const r = sqlite.prepare(query); if (/^\s*select/i.test(query)) { return { results: r.all(...values), meta: { changes: 0 } }; } return { meta: { changes: Number(r.run(...values).changes) } }; },
  });
  const db = { prepare: (q) => stmt(q), batch(list) { const job = serial.then(async () => { sqlite.exec("BEGIN"); try { const out = []; for (const s of list) out.push(await s.run()); sqlite.exec("COMMIT"); return out; } catch (e) { sqlite.exec("ROLLBACK"); throw e; } }); serial = job.catch(() => {}); return job; } };
  const BUCKET = { async put(k, v, o) { if (files.has(k)) throw Error("exists"); files.set(k, { v, o }); }, async get(k) { const f = files.get(k); return f && { body: new Blob([f.v]).stream(), httpMetadata: f.o.httpMetadata }; } };
  const mocks = { "cloudflare:workers": { env: { DB: db, BUCKET } }, "server-only": {} }, cache = new Map();
  function load(name) {
    const file = path.resolve(root, name);
    if (cache.has(file)) return cache.get(file).exports;
    const m = { exports: {} }; cache.set(file, m);
    new Function("require", "module", "exports", ts.transpile(fs.readFileSync(file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }))((n) => n in mocks ? mocks[n] : n.startsWith("@/") ? load(n.slice(2) + ".ts") : n.startsWith(".") ? load(path.resolve(path.dirname(file), n + ".ts")) : require(n), m, m.exports);
    return m.exports;
  }
  const at = (n) => load("lib/marketing-direction/workspace/" + n + ".ts");
  return { sqlite, db, files, load, model: at("model"), store: at("store"), service: at("service"), registry: at("registry"), sheet: at("sheet"), compare: at("compare"), migrate: at("migrate"), permissions: at("permissions"), owner: { email: OWNER, owner: true, grants: [] } };
}
const TINY = "UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAgA0JaQAA3AA/vuUAAA=";
const square = (color, w = 640, h = 480) => require("sharp")({ create: { width: w, height: h, channels: 3, background: color } }).webp().toBuffer();
/** Two invented annual dashboards in the format the earlier module saved. */
async function legacy(ws) {
  ws.sqlite.exec("CREATE TABLE IF NOT EXISTS md_boards (year INTEGER,rev INTEGER,body TEXT,actor TEXT,updated TEXT,PRIMARY KEY(year,rev));CREATE TABLE IF NOT EXISTS md_figures (year INTEGER,rev INTEGER,page INTEGER,bytes BLOB,PRIMARY KEY(year,rev,page))");
  const g = (...p) => ({ title: p.length === 1 ? "Image" : "Gallery", mode: "gallery", rows: p.map((n) => [String(n)]) });
  const board = (year, k) => ({
    year, title: "Sample direction " + year, subtitle: "Invented text for tests", status: "Sample", metrics: [["10+", "Sample communities"], ["฿1M", "Sample income"]],
    figures: year % 2 ? undefined : { "Revenue (THB)": { target: 1000 * k }, "Tours (THB)": { target: 140 * k } },
    sections: [
      { name: "Growth", intro: "Sample growth", pages: [], blocks: [{ title: "Revenue by year", mode: "line", rows: [["2024", "300"], ["2025", "435", "Shown as 435"], ["2026", String(1000 * k)]], note: "Shown total and component sum differ. Both are kept." }, { title: "Target mix", mode: "donut", rows: [["Government", "50"], ["Tours", "14"], ["Direct", "1"]] }, { title: "Account table", mode: "table", rows: [["Account", "Pax", "Revenue"], ["Sample A", "1,200", "50,000"], ["Sample B", "30", "Unlabelled"]] }] },
      { name: "Positioning", intro: "", pages: [], blocks: [{ title: "Promise", mode: "grid", rows: [["Meaningful", "Built with communities", "Second line"], ["Practical", "Easy to book"]] }] },
      { name: "Marketing", intro: "", pages: [1, 2], blocks: [{ title: "Journey", mode: "path", rows: [["See", "Reels"], ["Ask", "LINE"], ["Book", "Website"]] }, g(1, 2)] },
      { name: "Brand system", intro: "", pages: [3], blocks: [{ title: "Colours", mode: "palette", rows: [["Salmon", "#F9644E", "Main"], ["Jade", "#087C64", "Support"]] }, g(3)] },
      { name: "Review", intro: "", pages: [], blocks: [] },
    ],
    pages: [{ title: "Sample picture one", text: "What this shows" }, { title: "Sample picture two", text: "" }, { title: "Sample logo", text: "Logo use" }],
  });
  for (const [year, k] of [[2026, 65], [2027, 80]]) {
    ws.sqlite.prepare("INSERT INTO md_boards VALUES (?,?,?,?,?)").run(year, 1, JSON.stringify(board(year, k)), OWNER, year - 1 + "-12-01T00:00:00Z");
    for (const [i, c] of ["#F9644E", "#087C64", "#FFB1A3"].entries()) ws.sqlite.prepare("INSERT INTO md_figures VALUES (?,?,?,?)").run(year, 1, i + 1, await square(c, 640, i ? 640 : 420));
  }
}
let ready;
async function preview() { return ready ||= (async () => { const ws = open(); await legacy(ws); await ws.store.migrateLegacy(ws.owner, true); return ws; })(); }
/** Answers the two workspace addresses inside scripts/preview-app.cjs, writes included. `x-preview-as` picks another person. */
async function serve(req, url) {
  const ws = await preview(), as = String(url.searchParams.get("as") || req.headers["x-preview-as"] || ""), actor = as && as !== OWNER ? await ws.store.actorFor(as, false) : ws.owner;
  try {
    const media = url.pathname.endsWith("/media");
    if (req.method === "GET") return media ? await ws.service.readMedia(actor, url.searchParams, req.headers["if-none-match"] || null) : await ws.service.read(actor, url.searchParams);
    const parts = []; for await (const c of req) parts.push(c);
    const request = new Request("http://127.0.0.1", { method: "POST", headers: { "content-type": req.headers["content-type"] }, body: Buffer.concat(parts) });
    return media ? await ws.service.addMedia(actor, await request.formData()) : await ws.service.write(actor, await request.json());
  } catch (e) { return ws.service.failure(e); }
}
module.exports = { open, legacy, serve, preview, OWNER, TINY };
