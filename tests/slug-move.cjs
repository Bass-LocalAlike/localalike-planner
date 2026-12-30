// Changing the web address of website content: the item moves, the earlier address forwards, and
// things that name it by address follow. Local SQLite, no network.
const ts = require("typescript"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const db = new (require("node:sqlite").DatabaseSync)(":memory:");
function prepare(sql, args = []) {
  const query = () => db.prepare(sql);
  return { bind: (...values) => prepare(sql, values), run: async () => ({ meta: query().run(...args) }), all: async () => ({ results: query().all(...args) }), first: async () => query().get(...args) };
}
// Like D1, a batch is one transaction: all of it happens or none of it.
const batch = async (list) => { db.exec("BEGIN"); try { const out = []; for (const item of list) out.push(await item.run()); db.exec("COMMIT"); return out; } catch (error) { db.exec("ROLLBACK"); throw error; } };
const stubs = { "cloudflare:workers": { env: { DB: { prepare, batch } } } }, cache = new Map();
function load(file) {
  if (file.endsWith(".json.ts")) return require(file.slice(0, -3));
  if (cache.has(file)) return cache.get(file);
  const out = {};
  cache.set(file, out);
  new Function("exports", "require", ts.transpile(fs.readFileSync(file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }))(out, (name) => stubs[name] || (name.startsWith("@/") ? load(path.resolve(name.slice(2) + ".ts")) : name.startsWith(".") ? load(path.resolve(path.dirname(file), name + (name.endsWith(".mjs") ? "" : ".ts"))) : require(name)));
  return out;
}
(async () => {
  const store = load(path.resolve("lib/website/store.ts")), moves = load(path.resolve("lib/website/slug-moves.ts")), WHO = "editor@example.invalid";
  const docs = await store.readDocs(), of = (kind) => docs.filter((doc) => doc.kind === kind);
  const post = of("post")[0], other = of("post")[1], trip = of("trip")[0], place = of("attraction")[0];
  assert.ok(post && other && trip && place, "the seed has articles, a trip and an attraction");
  const row = (id) => db.prepare("SELECT revision,data_json FROM website_content WHERE id=?").get(id);
  const from = post.data.slug, base = row(post.id).revision;

  // An attraction lists the article; a per-trip payment switch names the trip.
  const listed = await store.saveDoc(WHO, { kind: "attraction", revision: row(place.id).revision, data: { ...place.data, posts: [from, other.data.slug] } });
  db.exec("CREATE TABLE IF NOT EXISTS website_payment_off (trip TEXT PRIMARY KEY,updated_at TEXT NOT NULL,updated_by TEXT NOT NULL)");
  db.prepare("INSERT INTO website_payment_off VALUES (?,'x','x')").run(trip.data.slug);
  db.exec("CREATE TABLE IF NOT EXISTS trip_questions (slug TEXT PRIMARY KEY,data TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL)");
  db.prepare("INSERT INTO trip_questions VALUES (?,'{}',1,'x','x')").run(trip.data.slug);

  // Refusals leave everything as it was.
  await assert.rejects(store.saveDoc(WHO, { kind: "post", revision: base, previous: from, data: { ...post.data, slug: other.data.slug } }), /already used/);
  await assert.rejects(store.saveDoc(WHO, { kind: "post", revision: base + 5, previous: from, data: { ...post.data, slug: "a-new-address" } }), /Someone else saved/);
  await assert.rejects(store.saveDoc(WHO, { kind: "post", revision: base, previous: "never-existed", data: { ...post.data, slug: "a-new-address" } }), /no longer exists/);
  await assert.rejects(store.saveDoc(WHO, { kind: "post", revision: base, previous: from, data: { ...post.data, slug: "Not Allowed" } }), /lowercase letters/);
  assert.equal(row(post.id).revision, base); assert.equal(await moves.movedTo("post", from), null);

  // The move.
  const moved = await store.saveDoc(WHO, { kind: "post", revision: base, previous: from, data: { ...post.data, slug: "a-new-address", title: "Renamed" } });
  assert.deepEqual([moved.id, moved.revision, moved.data.title], ["post:a-new-address", base + 1, "Renamed"]);
  assert.equal(row(post.id), undefined, "the earlier address is no longer an item");
  assert.equal(await moves.movedTo("post", from), "a-new-address");
  assert.equal(await moves.movedTo("page", from), null, "a move belongs to one kind of content");
  assert.equal(await moves.movedTo("post", "../x"), null);
  assert.deepEqual(JSON.parse(row(place.id).data_json).posts, ["a-new-address", other.data.slug], "the attraction follows the article");
  assert.equal(row(place.id).revision, listed.revision + 1);
  assert.ok((await store.publicSite()).site.posts.some((item) => item.slug === "a-new-address") || !post.data.published);

  // Moved again: both earlier addresses forward to where it lives now.
  await store.saveDoc(WHO, { kind: "post", revision: base + 1, previous: "a-new-address", data: { ...post.data, slug: "third-address" } });
  assert.equal(await moves.movedTo("post", from), "third-address"); assert.equal(await moves.movedTo("post", "a-new-address"), "third-address");
  // Moved back to the first address: it is a page again and forwards nowhere.
  await store.saveDoc(WHO, { kind: "post", revision: base + 2, previous: "third-address", data: { ...post.data, slug: from } });
  assert.equal(await moves.movedTo("post", from), null); assert.equal(await moves.movedTo("post", "third-address"), from); assert.equal(await moves.movedTo("post", "a-new-address"), from);
  assert.equal(row(post.id).revision, base + 3);

  // A trip takes its payment switch along, and cannot take the address of a tour program.
  db.exec("CREATE TABLE tour_programs (slug TEXT PRIMARY KEY,record TEXT,actor TEXT,published INTEGER DEFAULT 0,revision INTEGER DEFAULT 1)");
  db.prepare("INSERT INTO tour_programs (slug,record,actor) VALUES ('group-trip','{}','x')").run();
  const tripBase = row(trip.id).revision;
  await assert.rejects(store.saveDoc(WHO, { kind: "trip", revision: tripBase, previous: trip.data.slug, data: { ...trip.data, slug: "group-trip" } }), /already used/);
  await store.saveDoc(WHO, { kind: "trip", revision: tripBase, previous: trip.data.slug, data: { ...trip.data, slug: "renamed-trip" } });
  assert.deepEqual(db.prepare("SELECT trip FROM website_payment_off").all().map((item) => item.trip), ["renamed-trip"]);
  assert.deepEqual(db.prepare("SELECT slug FROM trip_questions").all().map((item) => item.slug), ["renamed-trip"]);
  assert.equal(await moves.movedTo("trip", trip.data.slug), "renamed-trip");

  // Saving without a change of address works as before, with or without `previous`.
  const same = await store.saveDoc(WHO, { kind: "post", revision: base + 3, previous: from, data: { ...post.data, title: "Same place" } });
  assert.deepEqual([same.id, same.revision], [post.id, base + 4]);
  console.log("slug-move: ok");
})().catch((error) => { console.error(error); process.exitCode = 1; });
