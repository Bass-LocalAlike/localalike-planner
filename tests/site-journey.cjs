const ts = require("typescript"),
  fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const db = new (require("node:sqlite").DatabaseSync)(":memory:");
function prepare(sql, args = []) {
  const query = () => db.prepare(sql);
  return {
    bind: (...values) => prepare(sql, values),
    run: async () => ({ meta: query().run(...args) }),
    all: async () => ({ results: query().all(...args) }),
    first: async (k) => {
      const r = query().get(...args);
      return k ? r?.[k] : r;
    },
  };
}
const cache = new Map(),
  stubs = {
    "cloudflare:workers": {
      env: {
        DB: { prepare, batch: (xs) => Promise.all(xs.map((x) => x.run())) },
      },
    },
    "@/app/chatgpt-auth": {
      getChatGPTUser: async () => ({ email: "test@example.invalid" }),
    },
    "@/lib/access": {
      getRole: async () => "test",
      pageAccess: async () => ({ view: true, edit: true }),
    },
    "@/lib/sales-master/server": {
      callMaster: async (b) => {
        assert.equal(b.action, "booking.save");
        return { item: { id: "fixture" } };
      },
    },
  };
function load(file) {
  if (file.endsWith(".json.ts")) return require(file.slice(0, -3));
  if (cache.has(file)) return cache.get(file);
  const out = {};
  cache.set(file, out);
  new Function(
    "exports",
    "require",
    ts.transpile(fs.readFileSync(file, "utf8"), {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    }),
  )(
    out,
    (n) =>
      stubs[n] ||
      (n.startsWith("@/")
        ? load(path.resolve(n.slice(2) + ".ts"))
        : n.startsWith(".")
          ? load(path.resolve(path.dirname(file), n + ".ts"))
          : require(n)),
  );
  return out;
}
async function test() {
  const client = load("app/api/site/requests/route.ts"),
    sales = load("app/api/website/requests/route.ts"),
    proposal = load("app/proposal/[key]/route.ts");
  const model = load(path.resolve("lib/website/model.ts")),
    store = load(path.resolve("lib/website/store.ts"));
  const trip = model.assembleSite(await store.readDocs()).trips[0];
  const day = "2099-01-01";
  const product = {
    ...trip,
    minimum: 3,
    booking: "online",
    options: [{ label: "Any", price: 500 }],
    rates: [
      { label: "Adult", price: 500 },
      { label: "Child", price: 200 },
    ],
  };
  await store.saveDoc("fixture", { kind: "trip", revision: 0, data: product });
  assert.equal(
    model.quoteBooking(product, 0, 3, day, "2026-12-18", [2, 1]).amount,
    120000,
  );
  assert.throws(() =>
    model.quoteBooking(product, 0, 3, day, "2026-12-18", [1, 1]),
  );
  const origin = "https://example.invalid";
  function post(values, p = "", admin = false) {
    const body = admin ? new FormData() : new URLSearchParams();
    for (const [k, v] of Object.entries(values)) body.append(k, v);
    if(values.kind==="interest")body.append("count","0");
    const req = new Request(origin, {
      method: "POST",
      headers: { origin },
      body,
    });
    req.cookies = { get: () => ({ value: p }) };
    return (admin ? sales : client).POST(req);
  }
  const brief = {
    kind: "interest", option:"0",count:"2",
    trip: trip.slug,
    date: day,
    guests: 2,
    name: "Test",
    email: "mock@example.invalid",
    phone: "0812345678",
  };
  const first = await post(brief);
  assert.equal(first.status, 303, await first.clone().text());
  const token = first.headers.get("set-cookie").split(";")[0].split("=")[1];
  const get = () =>
    db.prepare("select * from website_requests where profile=?").get(token);
  const id = get().id;
  assert.equal((await post(brief)).status, 409);
  assert.equal(
    (await post({ action: "accept", id, revision: 0 }, "", true)).status,
    200,
  );
  assert.equal(get().booking, "fixture");
  const {annotateWebsite} = load(path.resolve("lib/website/origin.ts"));
  async function checkSource(expected) {
    const tables = {"SALES PIPELINE":{rows:[{id:"fixture",values:{}},{id:"other",values:{}}]}};
    for (const name of ["TOUR OPERATIONS","ITINERARY BOARD","INVOICES","TASKS & FOLLOWUPS"])
      tables[name]={rows:[{id:"child",values:{"Booking ID":"fixture"}}]};
    await annotateWebsite(tables);
    for (const t of Object.values(tables)) assert.equal(t.rows[0].website,expected);
    assert.equal(tables["SALES PIPELINE"].rows[1].website,"unlinked");
    assert.ok(!JSON.stringify(tables).includes(token));
  }
  await checkSource("inbound");
  assert.equal(
    (
      await post(
        {
          action: "publish",
          id,
          revision: 1,
          title: "Test",
          body: "<b>visit</b>",
          amount: 1200,
        },
        "",
        true,
      )
    ).status,
    200,
  );
  await checkSource("shared");
  const confirm = { action: "confirm", id, revision: 2 };
  assert.equal((await post(confirm, token)).status, 409);
  assert.equal(
    (await post({ ...brief, email: "second@example.invalid" })).status,
    303,
  );
  assert.equal((await post(confirm, "a".repeat(32))).status, 409);
  assert.equal((await post(confirm, token)).status, 303);
  assert.equal(get().confirmed, 1);
  assert.equal(
    (
      await post(
        { action: "publish", id, revision: 3, title: "Change" },
        "",
        true,
      )
    ).status,
    409,
  );
  const html = await (
    await proposal.GET(new Request(origin), { params: { key: get().share } })
  ).text();
  assert.ok(html.includes("&lt;b&gt;visit") && !html.includes(brief.email));
  assert.equal(
    (await post({ ...brief, kind: "corporate", trip: "" })).status,
    303,
  );
  assert.equal(
    (await post({ ...brief, kind: "private", trip: "" })).status,
    303,
  );
  assert.equal((await sales.GET()).status, 200);
  assert.equal((await post({action:"transfer"},token)).status,200);
  const code=db.prepare("SELECT code FROM website_transfer").get().code
  assert.equal((await post({action:"connect",code})).status,303)
  assert.equal((await post({action:"connect",code})).status,403)
  const render=load(path.resolve('lib/website/render.ts'))
  const site=model.assembleSite(await store.readDocs())
  const ctx={site,base:'/site',today:'2026-12-18',indexable:false,origin}
  const page=render.renderSite(ctx,['trips','p',trip.slug],new URLSearchParams()).html
  assert.ok(page.includes('Show your interest')&&page.includes('data-rate="200"')&&!page.includes('/api/site/checkout'))
  assert.ok(!page.includes('src="https://images.squarespace'))
  assert.ok(!render.renderSite(ctx,['trips'],new URLSearchParams('budget=1')).html.includes('panel trip-card'))
  const cms=load("app/api/website/route.ts");
  const save=(revision,published)=>cms.POST(new Request(origin+"/api/website",{
    method:"POST",headers:{origin,"content-type":"application/json"},
    body:JSON.stringify({kind:"trip",revision,data:{...product,published}})
  }));
  assert.equal((await (await cms.GET()).json()).canRequests,true)
  assert.equal((await save(1,false)).status,200)
  const listed=async()=> (await store.publicSite()).site.trips.some(t=>t.slug===trip.slug)
  assert.equal(await listed(),false)
  assert.equal((await save(1,true)).status,409)
  assert.equal((await save(2,true)).status,200)
  assert.equal(await listed(),true)
  stubs['@/lib/access'].pageAccess=async(_,k)=>({view:k==="marketing.website",edit:false})
  assert.equal((await (await cms.GET()).json()).canRequests,false)
  assert.equal((await save(3,false)).status,403)
  db.exec("DROP TABLE website_requests")
  const missing={"SALES PIPELINE":{rows:[{id:"fixture",values:{}}]}}
  await annotateWebsite(missing)
  assert.equal(missing["SALES PIPELINE"].rows[0].website,"unknown")
  stubs['@/lib/access'].pageAccess=async()=>({view:false,edit:false})
  assert.equal((await sales.GET()).status,403)
  console.log("Local SQLite journey passed");
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
