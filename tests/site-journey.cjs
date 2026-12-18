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
  const {executeDatabaseAction}=await import("../lib/sales-master/database-engine.mjs")
  const headers=JSON.parse(fs.readFileSync("tests/sales-master-headers.json"))
  let state=Object.fromEntries(Object.entries(headers).filter(([,h])=>h.length).map(([name,h])=>[name,{headers:h,rows:[Array(h.length).fill("")],columnValidations:{},calculatedFields:[]}]))
  for(const [name,h] of Object.entries({CUSTOMERS:["Customer ID","Customer / Organization"],CONTACTS:["Contact ID","Customer ID","Full Name"],SETTINGS:["Setting","Value"]}))state[name]??={headers:h,rows:[],columnValidations:{},calculatedFields:[]}
  stubs["@/lib/access"].getRole=async()=>"sales_staff"
  stubs["@/lib/sales-master/server"].callMaster=async body=>{
    const run=executeDatabaseAction(state,body)
    state=run.state
    return run.result
  }
  db.exec(fs.readFileSync("db/tour-programs.sql","utf8"))
  const tours=load(path.resolve("lib/website/programs.ts"))
  const sample={slug:"group-01",title:"Fixture",place:"Town",region:"North",images:[],description:"Walk",start:"2020-01-01",end:"2099-12-31",variants:[{label:"Walk",bands:["1","2-4"],prices:[555,333]}]}
  db.prepare("INSERT INTO tour_programs(slug,record,published) VALUES(?,?,1)").run(sample.slug,JSON.stringify(sample))
  const retail=tours.retail(sample)
  assert.deepEqual(retail.group.variants[0].prices,[666,399.6])
  assert.equal(tours.groupQuote(retail,"0",5,day),undefined)
  stubs["@/lib/auth/google"]={auth:async()=>null}
  const partnerPage=load("app/partner-rates/route.ts")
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
  const booking=get().booking;
  assert.ok(booking);
  assert.equal((await post({action:"accept",id,revision:1},"",true)).status,200)
  assert.equal(get().booking,booking);
  const {annotateWebsite} = load(path.resolve("lib/website/origin.ts"));
  async function checkSource(expected) {
    const tables = {"SALES PIPELINE":{rows:[{id:booking,values:{}},{id:"other",values:{}}]}};
    for (const name of ["TOUR OPERATIONS","ITINERARY BOARD","INVOICES","TASKS & FOLLOWUPS"])
      tables[name]={rows:[{id:"child",values:{"Booking ID":booking}}]};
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
  for(const kind of ["corporate","private"]){
    assert.equal((await post({...brief,kind,trip:"",email:kind+"@example.invalid"})).status,303)
  }
  const policy=load(path.resolve("lib/page-permissions.ts"))
  for(const role of ["sales_head","sales_staff"]){
    for(const level of ["edit","read","none"])
      assert.equal(policy.permissionsFor(role,{"sales.pipeline":level})["website.bookings"],level)
    assert.equal(policy.permissionsFor(role,{"website.bookings":"none"})["website.bookings"],"none")
  }
  const orders=load(path.resolve("lib/website/orders.ts"))
  const links=load(path.resolve("lib/website/order-links.ts"))
  const order=orders.newOrderId("2099-01-01")
  await orders.createOrder(order,trip,{quantity:2,unitAmount:10000,amount:20000,currency:"thb",travelDate:day,optionLabel:"Adult"},{name:"Test",email:"order@example.invalid",phone:"0812345678",note:""})
  await assert.rejects(()=>links.acceptOrder("sales@example.invalid",order))
  const event={orderId:order,session:"fixture",outcome:"paid",amount:20000,currency:"thb",paymentIntent:"fixture"}
  assert.equal(await orders.applyPaymentEvent(event),"paid")
  assert.equal(await orders.applyPaymentEvent(event),"paid")
  const savedId=await links.acceptOrder("sales@example.invalid",order)
  assert.ok(savedId && savedId!==booking)
  assert.equal(await links.acceptOrder("sales@example.invalid",order),savedId)
  assert.equal((await links.orderLinks())[order],savedId)
  const handled=await orders.updateHandling("sales@example.invalid",{id:order,revision:0,handling:"contacted",staffNote:"follow up"})
  assert.equal(handled.handling,"contacted")
  await assert.rejects(()=>orders.updateHandling("sales@example.invalid",{id:order,revision:0,handling:"cancelled"}))
  // Carry this same customer-confirmed enquiry through the existing department engine.
  let step=0
  const run=(module,action,body={},actor="test@example.invalid",role="sales_staff")=>{
    const result=executeDatabaseAction(state,{module,action,actor,role,requestId:"journey-website-step-"+(++step),...body})
    for(const [n,t] of Object.entries(result.state)){t.rowRevisions??=[];for(let i=0;i<t.rows.length;i++){const a=JSON.stringify(t.rows[i].map(String)),b=JSON.stringify(state[n]?.rows[i]?.map(String));t.rowRevisions[i]=Number(state[n]?.rowRevisions?.[i]||0)+(a===b?0:1);}}
    state=result.state
    return result.result
  }
  const original=run("pipeline","read").tables["SALES PIPELINE"].rows.find(r=>r.id===booking)
  assert.equal(original.values.Client,brief.name)
  run("pipeline","booking.save",{id:booking,expectedVersion:original.version,changes:{Status:"Winning: Confirmed","Winning Confirmed Date":"2026-12-04","Approved Winning Value (THB)":"1200","Confirmation Evidence":"https://example.invalid/confirmation"}})
  const ops="ops@example.invalid"
  let itin=run("salesItinerary","itinerary.request",{bookingId:booking,changes:{"Itinerary Title":"Fixture","Draft Owner":ops,"Draft Due":"2026-12-05","Brief / Requirements":"Group visit"}}).item
  for(const [action,extra] of [["accept",{}],["save",{version:{itineraryLink:"https://example.invalid/trip",comment:"Draft"}}],["submit",{}]]){
    itin=run("operationsItinerary","itinerary."+action,{id:itin.id,expectedVersion:itin.version,...extra},ops,"project_staff").item
  }
  itin=run("salesItinerary","itinerary.review",{id:itin.id,expectedVersion:itin.version,decision:"approve"}).item
  assert.equal(itin.values["Booking ID"],booking)
  const finance=(action,changes)=>run("finance",action,{changes},"finance@example.invalid","admin")
  const inv=finance("invoice.save",{"Booking ID":booking,"Invoice Number":"TEST","Invoice Date":"2026-12-04","Invoice Amount (THB)":"1200"}).item
  finance("payment.save",{"Booking ID":booking,"Invoice ID (optional)":inv.id,"Payment Date":"2026-12-04","Amount Received (THB)":"1200","Transaction Reference":"TEST-TXN","Reconciliation Status":"Reconciled"})
  const view=finance("read",{}).tables
  await annotateWebsite(view)
  assert.equal(view.INVOICES.rows[0].values["Balance Due (THB)"],"0")
  assert.equal(view.PAYMENTS.rows[0].website,"shared")
  const access=load(path.resolve("lib/access.ts"))
  db.exec("CREATE TABLE members(email TEXT,role TEXT,permissions_json TEXT)")
  for(const [role,level,extra,expected] of [["sales_staff","edit",{},"edit"],["sales_head","read",{},"read"],["sales_staff","edit",{"website.bookings":"none"},"none"],["sales_staff","edit",{__projectIds:[]},"none"]]){
    const email="test"+(++step)+"@example.invalid"
    db.prepare("INSERT INTO members VALUES(?,?,?)").run(email,role,JSON.stringify({"sales.pipeline":level,...extra}))
    const perms=await access.getPermissions(email)
    assert.equal(perms["website.bookings"],expected)
    assert.equal(perms["finance.invoices"],"none")
  }
  console.log("PASS shared website booking through Sales, Operations, invoice, payment, role overrides and project isolation")
  const group={...brief,trip:sample.slug,kind:"private",guests:3,amount:1}
  assert.equal((await post({...group,guests:5})).status,400)
  assert.equal((await post(group)).status,303)
  const snapshot=db.prepare("SELECT amount,body FROM website_requests WHERE slug=?").get(sample.slug)
  assert.equal(snapshot.amount,119880)
  assert.equal(snapshot.body,"Walk")
  stubs["@/lib/access"].pageAccess=async()=>({view:true,edit:true})
  const groupId=db.prepare("SELECT id FROM website_requests WHERE slug=?").get(sample.slug).id
  assert.equal((await post({action:"accept",id:groupId,revision:0},"",true)).status,200)
  assert.ok(db.prepare("SELECT booking FROM website_requests WHERE id=?").get(groupId).booking)
  db.exec("DROP TABLE website_requests")
  const missing={"SALES PIPELINE":{rows:[{id:booking,values:{}}]}}
  await annotateWebsite(missing)
  assert.equal(missing["SALES PIPELINE"].rows[0].website,"unknown")
  stubs['@/lib/access'].pageAccess=async()=>({view:false,edit:false})
  assert.equal((await sales.GET()).status,403)
  const req=new Request(origin+"/partner-rates")
  assert.equal((await partnerPage.GET(req)).status,303)
  stubs["@/lib/auth/google"].auth=async()=>({user:{email:"test@example.invalid",verifiedForExternal:true}})
  assert.equal((await partnerPage.GET(req)).status,403)
  db.exec("INSERT INTO tour_partners VALUES ('test@example.invalid','Hotel','2099-01-01')")
  const response=await partnerPage.GET(req)
  assert.match(response.headers.get("cache-control"),/no-store/)
  assert.match(await response.text(),/333/)
  db.exec("DELETE FROM tour_partners")
  assert.equal((await partnerPage.GET(req)).status,403)
  console.log("Local SQLite journey passed");
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
