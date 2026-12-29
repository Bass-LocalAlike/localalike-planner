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
    "server-only": {},
    // Accepting a booking may create a Project in the Studio Sheet (off by default); the journey never reaches it.
    "@/lib/studio/server": { callStudio: async () => { throw new Error("Studio is not part of the site journey"); } },
    "cloudflare:workers": {
      env: {
        DB: { prepare, batch: (xs) => Promise.all(xs.map((x) => x.run())) },
      },
    },
    "@/app/chatgpt-auth": {
      getChatGPTUser: async () => ({ email: "test@example.invalid" }),
    },
    "@/lib/access": {
      isAdmin: async (email) => ["owner", "admin"].includes(await stubs["@/lib/access"].getRole(email)),
      canManageRoles: (role) => role === "owner" || role === "admin",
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
      jsx: ts.JsxEmit.ReactJSX,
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
          ? load(path.resolve(path.dirname(file), n + (n.endsWith(".mjs") ? "" : ".ts")))
          : require(n)),
  );
  return out;
}
// Placeholder values in the shape Stripe uses; the test never reaches Stripe.
process.env.STRIPE_SECRET_KEY="sk_test_"+"x".repeat(30);process.env.STRIPE_WEBHOOK_SECRET="whsec_"+"x".repeat(30)
async function test() {
  // An older database gets the corrected wording once; text edited in Planner is left alone.
  {
    const {seedSite}=load(path.resolve("lib/website/model.ts")), fresh=()=>{cache.delete(path.resolve("lib/website/store.ts"));return load(path.resolve("lib/website/store.ts"))}
    const A="Have access to community tourism funds.", B="Community funding received from credit and sponsorships.", row=id=>db.prepare("SELECT data_json FROM website_content WHERE id=?").get(id).data_json
    const put=(id,text,by)=>db.prepare("UPDATE website_content SET data_json=?,updated_by=? WHERE id=?").run(text,by,id)
    assert.ok(!/13 ปี|13 years/i.test(JSON.stringify(seedSite())))
    await fresh().readDocs()
    const story=row("page:our-story"), home=row("settings:main")
    const K="Have acquired knowledge in tourism management across Thailand.", P="Have introduced cultural products.", S="Have improved service skills."
    for(const [figure,caption] of [["of 20 million",B],["'250+'",P],["1,500 people",S],["50+ communities",A],["over 300",K]]) assert.ok(story.indexOf(figure)>0&&JSON.stringify(JSON.parse(story).sections.flat()).split(figure)[1].split('"heading"')[1].includes(caption),figure)
    const arrange=list=>{let i=0;return story.replace(new RegExp([B,P,S,A,K].map(t=>t.replace(/\./g,"\\.")).join("|"),"g"),()=>list[i++])}
    const oldStory=arrange([A,K,B,P,S]).replace("For over 15 years","For over 13 years").replace("15 years ago","13 years ago").replace("15 Years later","13 Years later"), lastStory=arrange([B,K,A,P,S]), oldHome=home.replaceAll("15 ปี","13 ปี").replace('"AirAsia",','"AirAsia","Agoda",').replace(',"DASTA"]',"]")
    assert.ok(home.includes('"UNDP","DASTA"]'))
    put("page:our-story",oldStory,"");put("settings:main",oldHome,"")
    await fresh().readDocs();await fresh().readDocs()
    assert.equal(row("page:our-story"),story);assert.equal(row("settings:main"),home)
    put("page:our-story",lastStory,"");await fresh().readDocs();assert.equal(row("page:our-story"),story)
    put("page:our-story",oldStory,"staff");put("settings:main",oldHome,"staff")
    await fresh().readDocs()
    assert.equal(row("page:our-story"),oldStory);assert.equal(row("settings:main"),oldHome)
    put("page:our-story",story,"");put("settings:main",home,"");cache.clear()
  }
  const client = load("app/api/site/requests/route.ts"),
    sales = load("app/api/website/requests/route.ts"),
    proposal = load("app/proposal/[key]/route.ts");
  const model = load(path.resolve("lib/website/model.ts")),
    store = load(path.resolve("lib/website/store.ts"));
  const trip = model.assembleSite(await store.readDocs()).trips[0];
  const day = "2099-01-01";
// The website sells an open-date option up to about 18 months ahead, so its payment page is asked for a nearer day.
const payDay = new Date(Date.now() + 200 * 86_400_000).toISOString().slice(0, 10);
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
  function post(values, p = "", admin = false, referer = "") {
    const body = admin ? new FormData() : new URLSearchParams();
    for (const [k, v] of Object.entries(values)) body.append(k, v);
    if(values.kind==="interest")body.append("count","0");
    const req = new Request(origin, {
      method: "POST",
      headers: { origin, ...(referer ? { referer } : {}) },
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
  stubs["@/lib/access"].getRole=async()=>"sales_staff"
  db.exec(fs.readFileSync("db/tour-programs.sql","utf8"))
  const tours=load(path.resolve("lib/website/programs.ts"))
  const rules=load(path.resolve("lib/website/group-price.ts"))
  const groupPolicy=rules.validatePolicy({stack:false,cap:20,floor:50,tiers:[
    {from:3,mode:"percent",value:5,date:""},{from:6,mode:"price",value:450,date:""},
    {from:16,mode:"quote",value:0,date:""},{from:3,mode:"percent",value:10,date:"2098-12-01"}
  ]})
  const tiered={...product,pricing:groupPolicy,perPerson:true,rates:[],options:[{label:"Walk",price:500}]}
  const calc=(n,d=day)=>model.quoteBooking(tiered,0,n,d,"2026-12-18")
  assert.deepEqual(calc(1).deal.hint,{extra:2,percent:5})
  assert.equal(calc(2).amount,100000)
  assert.equal(calc(3).amount,142500)
  assert.equal(calc(3,"2098-12-01").amount,135000)
  assert.equal(calc(6).amount,270000)
  assert.throws(()=>calc(16),rules.QuoteRequired)
  assert.throws(()=>rules.validatePolicy({...groupPolicy,cap:3}))
  assert.throws(()=>rules.validatePolicy({...groupPolicy,tiers:[...groupPolicy.tiers,groupPolicy.tiers[0]]}))
  assert.throws(()=>rules.groupPrice({...groupPolicy,floor:490},day,3,150000),rules.QuoteRequired)
  assert.equal(rules.allowedTotal(calc(3).deal,140000),false)
  assert.equal(rules.allowedTotal({...calc(3).deal,stack:true},140000),true)
  assert.equal(rules.allowedTotal({...calc(3).deal,stack:true},119999),false)
  const mixed=model.quoteBooking({...product,pricing:{...groupPolicy,tiers:[groupPolicy.tiers[0]]}},0,3,day,"2026-12-18",[2,1])
  assert.equal(mixed.amount,114000)
  assert.equal(mixed.unitAmount,mixed.amount)
  const sample={pricing:{...groupPolicy,tiers:[groupPolicy.tiers[0]]},slug:"group-01",title:"Fixture",place:"Town",region:"North",images:[],description:"Walk",start:"2020-01-01",end:"2099-12-31",variants:[{label:"Walk",bands:["1","2-4"],prices:[555,333]}]}
  db.prepare("INSERT INTO tour_programs(slug,record,published) VALUES(?,?,1)").run(sample.slug,JSON.stringify(sample))
  const retail=tours.retail(sample)
  assert.deepEqual(retail.group.variants[0].prices,[666,399.6])
  assert.equal(tours.groupQuote(retail,"0",5,day),undefined)
  const transfer={bands:["1-3","4","5-6"],prices:[210,240,200],label:"Transfer"}
  const gated=tours.retail({...sample,pricing:undefined,classification:"standard",bookingMethod:"instant",variants:[sample.variants[0],{...transfer,staffConfirmation:true}]});
  assert.equal(model.quoteBooking(gated,0,1,day,"2026-12-18").amount,66600)
  assert.throws(()=>model.quoteBooking(gated,1,1,day,"2026-12-18"),/Staff confirmation/)
  assert.equal(tours.groupQuote(gated,"1",1,day,"2026-12-18").amount,25200)
  const multi={...retail,pricing:undefined,group:{...retail.group,variants:[...retail.group.variants,transfer]}}
  for(const [count,total] of [[3,63000],[4,96000],[5,100000],[6,120000]]){
    assert.equal(tours.groupQuote(multi,"1",count,day).amount,total)
    assert.equal(rules.contractPrice(transfer,count,day).amount,total)
  }
  for(const count of [0,1.5,7]) assert.equal(rules.contractPrice(transfer,count,day),undefined)
  assert.equal(rules.contractPrice(retail.group.variants[0],3,day,retail.pricing).amount,tours.groupQuote(retail,"0",3,day).amount)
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
    (await post({ ...brief, email: "second@example.invalid" }, "", false, origin + "/trips/p/" + trip.slug + "?utm_source=newsletter&utm_medium=email")).status,
    303,
  );
  assert.equal((await post(confirm, "a".repeat(32))).status, 409);
  assert.equal((await post(confirm, token)).status, 303);
  assert.equal(get().confirmed, 1);
  // Sales sees the same join-tour date in its one list: the second customer took it past the minimum.
  {
    const board = load("app/api/sales/journey/route.ts");
    const view = async () => (await board.GET()).json();
    const group = (v) => v.rows.find((r) => r.key === "join:" + trip.slug + "|" + day);
    let v = await view();
    assert.equal(group(v).flow, "join");
    assert.equal(group(v).people, 4);
    assert.equal(group(v).action, "publish-group", "one customer still waits for the price");
    const publish = (values, from = origin) => board.POST(new Request(origin, { method: "POST", headers: { origin: from, "content-type": "application/json" }, body: JSON.stringify(values) }));
    assert.equal((await publish({ action: "publish-group", slug: trip.slug, day, title: "Group", price: 500 }, "https://elsewhere.invalid")).status, 403);
    assert.equal((await publish({ action: "publish-group", slug: trip.slug, day, title: "Group", price: 5 })).status, 400);
    assert.equal((await publish({ action: "publish-group", slug: trip.slug, day: "2099-01-02", title: "Group", price: 500 })).status, 409);
    const sent = await (await publish({ action: "publish-group", slug: trip.slug, day, title: "Group", price: 500 })).json();
    assert.equal(sent.published, 1, "only the customer still waiting; the confirmed one is left alone");
    const second = db.prepare("SELECT amount,share,title,attribution FROM website_requests WHERE email='second@example.invalid'").get();
    // A request sent from a page opened by a campaign link keeps its labels; one without them stores "".
    assert.deepEqual(JSON.parse(second.attribution), { source: "newsletter", medium: "email" });
    assert.equal(get().attribution, "");
    assert.equal(second.amount, 100000); assert.match(second.share, /^[0-9a-f]{32}$/); assert.equal(second.title, "Group");
    assert.ok(db.prepare("SELECT 1 FROM website_proposal_links WHERE share=?").get(second.share), "the link's 90 days start");
    assert.equal(get().amount, 120000, "the confirmed customer's price is unchanged");
    v = await view();
    assert.equal(group(v).action, undefined);
    assert.equal(group(v).step, 2);
  }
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

  {
    const report = load("app/api/performance/route.ts");
    const readReport=(query="")=>report.GET(new Request("https://office.example/api/performance"+query));
    stubs["@/lib/access"].getPermissions = async()=>({"marketing.projects":"edit"});
    assert.equal((await readReport()).status,403);
    stubs["@/lib/access"].getPermissions = async()=>({"marketing.overview":"read"});
    const summary = await (await readReport()).json();
    assert.equal(summary.money,false);
    const emptyScope=await (await readReport("?program=")).json();
    assert.deepEqual(emptyScope.rows,[]);
    assert.deepEqual(emptyScope.visits,[]);
    assert(summary.rows.length && summary.rows.every(r=>r.value===null));
    stubs["@/lib/access"].getPermissions = async()=>({"finance.invoices":"read"});
    const financial = await (await readReport()).json();
    assert.deepEqual(financial.rows.map(r=>({...r,value:null})),summary.rows);
    // Departure finance (costs and profit) only with all three Finance views, as on the Project finance page.
    assert.equal(summary.departures,null);
    assert.equal(financial.departures,null,"payments view alone shows no costs or profit");
    stubs["@/lib/access"].getPermissions = async()=>({"finance.invoices":"read","finance.expenses":"read"});
    assert.equal((await (await readReport()).json()).departures,null,"no profit without the budgets view");
    stubs["@/lib/access"].getPermissions = async()=>({"finance.invoices":"read","finance.expenses":"read","finance.budgets":"read"});
    const full=(await (await readReport()).json()).departures;
    assert.ok(full&&Array.isArray(full.departures)&&Array.isArray(full.unlinked),"all three Finance views: departure finance shown");
    // Cost marks for break-even: Finance expenses edit (with the views that show departure finance), same origin only.
    const mark=(origin,body)=>report.POST(new Request("https://office.example/api/performance",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify(body)}));
    assert.equal((await (await readReport()).json()).canMarkCosts,false,"views only: no cost controls");
    assert.equal((await mark("https://office.example",{action:"mark",projectId:"PRJ-1",expenseId:"E1",behaviour:"fixed"})).status,403,"view-only Finance cannot mark costs");
    stubs["@/lib/access"].getPermissions = async()=>({"finance.invoices":"read","finance.expenses":"edit","finance.budgets":"read"});
    assert.equal((await (await readReport()).json()).canMarkCosts,true);
    assert.equal((await mark("https://evil.example",{action:"mark",projectId:"PRJ-1",expenseId:"E1",behaviour:"fixed"})).status,403,"same origin only");
    assert.equal((await mark("https://office.example",{action:"mark",projectId:"../x",expenseId:"E1",behaviour:"fixed"})).status,400);
    assert.equal((await mark("https://office.example",{action:"mark",projectId:"PRJ-1",expenseId:"E1",behaviour:"fixed"})).status,400,"only an approved cost of that Project");
    stubs["@/lib/access"].getPermissions = async()=>({"finance.expenses":"edit"});
    assert.equal((await mark("https://office.example",{action:"confirm",projectId:"PRJ-1",price:100})).status,403,"expenses edit alone is not enough");
    console.log("PASS shared aggregates, project denial, Finance-only values");
  }
  assert.equal((await sales.GET()).status, 200);
  // Private and business requests wait in the private flow until someone takes them.
  {
    const rows = (await (await load("app/api/sales/journey/route.ts").GET()).json()).rows.filter((r) => r.flow === "private");
    assert.equal(rows.length, 2);
    assert.ok(rows.every((r) => r.action === "take-request" && r.step === 0));
    assert.ok(rows.some((r) => /business/.test(r.trip)));
  }
  assert.equal((await post({action:"transfer"},token)).status,200);
  const code=db.prepare("SELECT code FROM website_transfer").get().code
  // My trips opens on one device at a time: the code works once, moves everything and signs the first device out.
  {
    const owned=(p)=>db.prepare("SELECT count(*) AS n FROM website_requests WHERE profile=?").get(p).n, old=token
    const had=owned(old); assert.ok(had>0); assert.match(code,/^[A-Z2-9]{8}$/)
    const bad=await post({action:"connect",code:"AAAA-AAAA"}); assert.ok(bad.headers.get("location").includes("notice=code"))
    const moved=await post({action:"connect",code:(code.slice(0,4)+"-"+code.slice(4)).toLowerCase()}), next=/la-traveller=([a-f0-9]{32})/.exec(moved.headers.get("set-cookie"))[1]
    assert.equal(moved.status,303); assert.notEqual(next,old); assert.equal(owned(next),had); assert.equal(owned(old),0)
    assert.ok((await post({action:"connect",code})).headers.get("location").includes("notice=code"))
    db.prepare("UPDATE website_requests SET profile=? WHERE profile=?").run(old,next) // the rest of this test goes on as the first device
  }
  // Google sign-in: one account opens the same trips on every device, and forged answers open nothing.
  {
    const back=load(path.resolve("app/api/site/google/route.ts")), realFetch=global.fetch, site="https://localalike.com" // a website host with its own return address
    const api=async(values,p="")=>client.POST(new (require("next/server").NextRequest)(site+"/api/site/requests",{method:"POST",headers:{origin:site,"content-type":"application/x-www-form-urlencoded",...(p?{cookie:"__Host-la-traveller="+p}:{})},body:new URLSearchParams(values)}))
    assert.ok((await api({action:"google"})).headers.get("location").includes("google-failed"),"off until the owner switches it on")
    Object.assign(process.env,{SITE_GOOGLE_SIGN_IN:"on",AUTH_GOOGLE_ID:"client-fixture",AUTH_GOOGLE_SECRET:"secret-fixture"})
    const login=async(sub,p="",change={},state)=>{
      const start=await api({action:"google",lang:"th"},p), to=new URL(start.headers.get("location")), jar=start.headers.get("set-cookie").split(";")[0]
      assert.equal(to.origin+to.pathname,"https://accounts.google.com/o/oauth2/v2/auth"); assert.equal(to.searchParams.get("redirect_uri"),site+"/api/site/google"); assert.equal(to.searchParams.get("scope"),"openid email profile")
      global.fetch=async(url,init)=>{
        assert.equal(url,"https://oauth2.googleapis.com/token")
        assert.equal(require("node:crypto").createHash("sha256").update(init.body.get("code_verifier")).digest("base64url"),to.searchParams.get("code_challenge"))
        const claims={iss:"https://accounts.google.com",aud:"client-fixture",exp:Date.now()/1000+60,nonce:to.searchParams.get("nonce"),sub,email:sub+"@example.invalid",email_verified:true,name:"สมชาย",...change}
        return Response.json({id_token:"h."+Buffer.from(JSON.stringify(claims)).toString("base64url")+".s"})
      }
      const done=await back.GET(new Request(site+"/api/site/google?code=c&state="+(state||to.searchParams.get("state")),{headers:{cookie:jar+(p?"; __Host-la-traveller="+p:"")}}))
      assert.equal(done.status,303)
      return {to:done.headers.get("location"),profile:/la-traveller=([a-f0-9]{32})/.exec(done.headers.get("set-cookie"))?.[1]}
    }
    // On the Planner address the staff return address is shared: only an answer this browser asked for as a customer is taken.
    {
      const planner="https://planner.localalike.com", before=process.env.AUTH_URL; process.env.AUTH_URL=planner
      Object.assign(stubs["@/lib/auth/google"]||={},{googleAuthConfigured:()=>true,handlers:{GET:async()=>new Response("staff"),POST:async()=>new Response("staff")}})
      const shared=load(path.resolve("app/api/auth/[...nextauth]/route.ts")), Req=require("next/server").NextRequest
      const begin=await client.POST(new Req(planner+"/api/site/requests",{method:"POST",headers:{origin:planner,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({action:"google",lang:"th"})}))
      const to=new URL(begin.headers.get("location")), jar=begin.headers.get("set-cookie").split(";")[0], at=planner+"/api/auth/callback/google"
      assert.equal(to.searchParams.get("redirect_uri"),at)
      global.fetch=async(url,init)=>{assert.equal(init.body.get("redirect_uri"),at);return Response.json({id_token:"h."+Buffer.from(JSON.stringify({iss:"https://accounts.google.com",aud:"client-fixture",exp:Date.now()/1000+60,nonce:to.searchParams.get("nonce"),sub:"shared1",email:"shared1@example.invalid",email_verified:true,name:"S"})).toString("base64url")+".s"})}
      const answer=(query,cookie)=>shared.GET(new Req(at+query,{headers:cookie?{cookie}:{}})), state="?code=c&state="+to.searchParams.get("state")
      const staffJar="__Secure-authjs.state=x"
      for(const [query,cookie] of [["?code=c&state=staff",jar+"; "+staffJar],[state,staffJar],["?code=c",jar+"; "+staffJar]])assert.equal(await (await answer(query,cookie)).text(),"staff","a staff answer stays with the staff sign-in")
      // A sign-in that began on the back office or on the website has its cookies there: the answer is passed on unchanged.
      const office=await answer("?code=c&state=staff",""); assert.equal(office.status,302); assert.equal(office.headers.get("location"),"https://office.localalike.com/api/auth/callback/google?code=c&state=staff")
      {
        // A sign-in that began on a www2 page opened before the move to www still returns there.
        const earlier="https://www2.localalike.com", begun=await client.POST(new Req(earlier+"/api/site/requests",{method:"POST",headers:{origin:earlier,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({action:"google",lang:"th"})})), its=new URL(begun.headers.get("location")).searchParams
        assert.equal(its.get("redirect_uri"),at); assert.ok(its.get("state").startsWith("w2-"))
        assert.equal((await answer("?code=c&state="+its.get("state"),staffJar)).headers.get("location"),earlier+"/api/site/google?code=c&state="+its.get("state"))
      }
      const main="https://www.localalike.com", begin2=await client.POST(new Req(main+"/api/site/requests",{method:"POST",headers:{origin:main,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({action:"google",lang:"th"})}))
      const to2=new URL(begin2.headers.get("location")), jar2=begin2.headers.get("set-cookie").split(";")[0], state2=to2.searchParams.get("state")
      assert.equal(to2.searchParams.get("redirect_uri"),at); assert.ok(/^ww-[\w-]{40}$/.test(state2))
      const relay=await answer("?code=c&state="+state2,staffJar); assert.equal(relay.status,302); assert.equal(relay.headers.get("location"),main+"/api/site/google?code=c&state="+state2)
      const nonce=to.searchParams.get("nonce"); to.searchParams.set("nonce",to2.searchParams.get("nonce"))
      const home=await load(path.resolve("app/api/site/google/route.ts")).GET(new Request(relay.headers.get("location"),{headers:{cookie:jar2}}))
      assert.ok(home.headers.get("location").includes("notice=google&lang=th")&&/la-traveller=[a-f0-9]{32}/.test(home.headers.get("set-cookie")),"a website customer is signed in on the website")
      // Signing out gives the account a new name and moves its trips there: a copy of the old cookie opens nothing.
      const signed=/la-traveller=([a-f0-9]{32})/.exec(home.headers.get("set-cookie"))[1],keep="LA-000000-KEEPME01",count=p=>db.prepare("SELECT count(*) AS n FROM website_accounts WHERE profile=?").get(p).n
      db.prepare("INSERT INTO website_order_profiles(order_id,profile,claimed,created) VALUES(?,?,0,1)").run(keep,signed); assert.equal(count(signed),1)
      const out=await client.POST(new Req(main+"/api/site/requests",{method:"POST",headers:{origin:main,cookie:"__Host-la-traveller="+signed,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({action:"logout"})}))
      const renamed=db.prepare("SELECT profile FROM website_order_profiles WHERE order_id=?").get(keep).profile
      assert.ok(/la-traveller=;/.test(out.headers.get("set-cookie"))&&renamed!==signed&&count(renamed)===1&&count(signed)===0,"sign-out retires the cookie value"); db.prepare("DELETE FROM website_order_profiles WHERE order_id=?").run(keep)
      to.searchParams.set("nonce",nonce)
      process.env.AUTH_URL="https://other.example"; assert.equal(await (await answer("?code=c&state=staff","")).text(),"staff","nothing is passed on from another deployment"); process.env.AUTH_URL=planner
      const done=await answer(state,jar), set=done.headers.get("set-cookie")
      assert.ok(done.headers.get("location").includes("notice=google&lang=th")&&/la-traveller=[a-f0-9]{32}/.test(set)&&!/authjs|next-auth/.test(set),"a customer gets My trips, never a Planner session")
      db.exec("DELETE FROM website_accounts WHERE email='shared1@example.invalid'")
      if(before===undefined)delete process.env.AUTH_URL;else process.env.AUTH_URL=before
    }
    const count=p=>db.prepare("SELECT count(*) AS n FROM website_requests WHERE profile=?").get(p).n, had=count(token), kept=db.prepare("SELECT * FROM website_profiles WHERE profile=?").get(token)
    for(const bad of [{aud:"other"},{iss:"https://evil.invalid"},{exp:1},{nonce:"x"},{email_verified:false}]){const r=await login("a1",token,bad);assert.ok(r.to.includes("google-failed")&&!r.profile)}
    assert.ok((await login("a1",token,{},"wrong")).to.includes("google-failed")); assert.equal(count(token),had)
    const phone=await login("a1",token); assert.ok(phone.to.includes("notice=google&lang=th")); assert.notEqual(phone.profile,token); assert.equal(count(phone.profile),had); assert.equal(count(token),0)
    assert.equal((await login("a1")).profile,phone.profile,"a second device opens the same trips")
    const other=await login("b2",phone.profile); assert.notEqual(other.profile,phone.profile); assert.equal(count(phone.profile),had,"another account never takes these trips")
    const extra="c".repeat(32); db.prepare("UPDATE website_requests SET profile=? WHERE id=(SELECT id FROM website_requests WHERE profile=? LIMIT 1)").run(extra,phone.profile)
    assert.equal((await login("a1",extra)).profile,phone.profile); assert.equal(count(phone.profile),had,"trips made before signing in join the account")
    const view=await (await client.GET(new (require("next/server").NextRequest)(site+"/api/site/requests?view=details&lang=ko",{headers:{cookie:"__Host-la-traveller="+other.profile}}))).text()
    assert.ok(view.includes("b2@example.invalid")&&view.includes("Google로 로그인됨")&&!view.includes("google-button"))
    // Nothing in My trips opens or changes without an account.
    const gate=await (await client.GET(new (require("next/server").NextRequest)(site+"/api/site/requests?view=details&lang=th",{headers:{cookie:"__Host-la-traveller="+extra}}))).text()
    assert.ok(gate.includes("google-button")&&!/name="(name|email|phone|order|code)"|class="tabs"|เครื่อง/.test(gate.replace(/<\/?la-w>|<wbr>/g,"").split("<main")[1].split("</main>")[0]))
    for(const action of ["details","claim","connect","transfer","forget","confirm","pay"])assert.ok((await api({action,name:"x",email:"x@example.invalid",phone:"0800000000"},extra)).headers.get("location").includes("notice=sign-in"),action)
    assert.equal(db.prepare("SELECT count(*) AS n FROM website_profiles WHERE profile=?").get(extra).n,0)
    // With Google sign-in off, a one-time code still moves everything, and the account follows it.
    process.env.SITE_GOOGLE_SIGN_IN="off"; await api({action:"transfer"},phone.profile); const move=db.prepare("SELECT code FROM website_transfer WHERE profile=?").get(phone.profile).code
    const moved=/la-traveller=([a-f0-9]{32})/.exec((await api({action:"connect",code:move})).headers.get("set-cookie"))[1]; process.env.SITE_GOOGLE_SIGN_IN="on"; assert.equal((await login("a1")).profile,moved); assert.equal(count(moved),had)
    await api({action:"unlink"},moved); assert.equal((await login("a1")).profile,moved,"the Google link cannot be removed from My trips"); assert.equal(count(moved),had)
    db.prepare("UPDATE website_requests SET profile=? WHERE profile=?").run(token,moved);db.prepare("UPDATE website_order_profiles SET profile=? WHERE profile=?").run(token,moved);db.prepare("UPDATE website_profiles SET profile=? WHERE profile=?").run(token,moved)
    assert.deepEqual(db.prepare("SELECT * FROM website_profiles WHERE profile=?").get(token),kept)
    global.fetch=realFetch; delete process.env.SITE_GOOGLE_SIGN_IN; delete process.env.AUTH_GOOGLE_ID; delete process.env.AUTH_GOOGLE_SECRET
  }
  // Live chat: a visitor sees only their own chat, staff answer it, and a repeated send is stored once.
  {
    const site=load(path.resolve("app/api/site/chat/route.ts")), staff=load(path.resolve("app/api/website/chats/route.ts"))
    const json=(route,url,body,cookie="",from=origin)=>route.POST(new Request(origin+url,{method:"POST",headers:{origin:from,"content-type":"application/json",...(cookie?{cookie}:{})},body:JSON.stringify(body)}))
    const read=(cookie)=>site.GET(new Request(origin+"/api/site/chat",{headers:cookie?{cookie}:{}})).then(r=>r.json())
    const hello={text:"Hello <b>there</b>",nonce:"nonce-0001",name:"Visitor",contact:"v@example.invalid",lang:"en",page:"/site"}
    assert.equal((await json(site,"/api/site/chat",hello,"","https://elsewhere.invalid")).status,403)
    assert.equal((await json(site,"/api/site/chat",{...hello,name:""})).status,400)
    assert.equal((await json(site,"/api/site/chat",{...hello,text:"x".repeat(1001)})).status,400)
    const first=await json(site,"/api/site/chat",hello), mine=first.headers.get("set-cookie").split(";")[0]
    assert.equal(first.status,200); assert.equal((await first.json()).messages.length,1)
    assert.equal((await (await json(site,"/api/site/chat",hello,mine)).json()).messages.length,1)
    assert.deepEqual(await read(""),{started:false,messages:[]}); assert.deepEqual(await read("__Host-la-traveller="+"b".repeat(32)),{started:false,messages:[]})
    const list=async f=>(await staff.GET(new Request(origin+"/api/website/chats?filter="+f))).json()
    const waiting=await list("waiting"); assert.equal(waiting.waiting,1); assert.equal(waiting.chats[0].name,"Visitor"); assert.ok(!("profile" in waiting.chats[0]))
    const id=waiting.chats[0].id
    assert.equal((await json(staff,"/api/website/chats",{id,text:"Hi!",nonce:"nonce-0002"})).status,200)
    assert.equal((await list("waiting")).waiting,0)
    const seen=await read(mine); assert.equal(seen.messages.length,2); assert.equal(seen.messages[1].text,"Hi!"); assert.ok(!JSON.stringify(seen).includes("test@example.invalid"))
    assert.equal((await json(staff,"/api/website/chats",{action:"status",id,status:"closed"})).status,200); assert.equal((await list("closed")).total,1)
    await json(site,"/api/site/chat",{...hello,text:"One more thing",nonce:"nonce-0003"},mine); assert.equal((await list("waiting")).waiting,1)
    let last; for(let i=0;i<12;i++) last=await json(site,"/api/site/chat",{...hello,nonce:"nonce-1"+String(i).padStart(3,"0")},mine)
    assert.equal(last.status,429)
    assert.equal((await staff.GET(new Request(origin+"/api/website/chats?id=missing"))).status,404)
  }
  const render=load(path.resolve('lib/website/render.ts'))
  const site=model.assembleSite(await store.readDocs())
  const ctx={site,base:'/site',today:'2026-12-18',indexable:false,origin}
  {
    const {validatePost,assembleSite}=load(path.resolve("lib/website/model.ts"))
    const post=validatePost({slug:"walk-along",journalCategories:["culture"],title:"Walk along",published:false,date:"",image:"https://example.org/cover.jpg",
      sections:[[{type:"image",src:"https://example.org/one.jpg"},{type:"heading",text:"Start"},{type:"text",text:"Sample text"},{type:"image",src:"https://example.org/two.jpg"},{type:"heading",text:"Finish"}]],
      thaiCopy:{title:"เดินด้วยกัน",excerpt:"อ่านเรื่องราว",sections:[[{type:"text",text:"ตัวอย่างเรื่องราว"}]]}})
    assert.equal(assembleSite([{kind:"post",data:post}]).posts.length,0)
    const show=lang=>render.renderSite({...ctx,site:{...site,posts:[{...post,published:true}]}},["update",post.slug],new URLSearchParams({lang})).html
    const more=render.renderSite({...ctx,site:{...site,posts:[{...post,published:true},{...post,slug:"other-story",published:true},{...post,slug:"hidden-story"},{...post,slug:"unrelated-story",journalCategories:["nature"],published:true}]}},["update",post.slug],new URLSearchParams("lang=en")).html
    assert.match(more,/jr-lead with-photo/)
    assert.match(more,/jr-reading[\s\S]*update\/other-story/)
    assert.doesNotMatch(more,/hidden-story/)
    // The global Journal menu may still link to other published topics.
    const recommendations=more.split('class="jr-reading"')[1].split('</section>')[0]
    assert.match(recommendations,/update\/other-story/)
    assert.doesNotMatch(recommendations,/unrelated-story|update\/walk-along/)
    assert.match(show("en"),/href="#chapter-2"/)
    assert.match(show("en"),/id="chapter-1"/)
    assert.match(show("en"),/id="chapter-2"/)
    assert.match(show("th").replace(/<[^>]*>/g,""),/ตัวอย่างเรื่องราว/)
    assert.doesNotMatch(show("en").replace(/<[^>]*>/g,""),/ตัวอย่างเรื่องราว/)
    assert.throws(()=>validatePost({...post,published:true,thaiCopy:{...post.thaiCopy,sections:[]}}))
  }
  for(const selected of ["0","1"]){
    const html=render.renderSite({...ctx,payments:true,site:{...site,trips:[gated]}},["trips","p",gated.slug],new URLSearchParams("option="+selected)).html
    const forms=html.match(/<form class="book-form" id="book[^"]*"[^>]*>[\s\S]*?<\/form>/g)||[]
    assert.equal(forms.length,2)
    assert.ok(forms[0].includes(selected==="1"?"/api/site/requests":"/api/site/checkout"))
    const instant=forms.find(f=>f.includes("/api/site/checkout")), request=forms.find(f=>f.includes("/api/site/requests"))
    assert.ok(instant.includes("Walk")&&!instant.includes("Transfer"))
    assert.ok(request.includes("Transfer")&&request.includes('name="email"')&&!request.includes("Walk"))
  }
  for (const plan of ["personalized","team","proposal","corporate","csr","education","government"]) {
    const result = render.renderSite(ctx, ["trips","plan",plan], new URLSearchParams())
    assert.equal(result.status,200)
    assert.ok(result.html.includes(`href="/site/trips/plan/${plan}"`))
    assert.ok(result.html.includes(`name="plan" value="${plan}"`))
    assert.ok(result.html.includes(`name="kind" value="${["personalized","team"].includes(plan)?"private":"corporate"}"`))
  }
  assert.equal(render.renderSite(ctx, ["trips","plan","unknown"], new URLSearchParams()).status,404)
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
  // Sales can maintain hidden offers without changing a live listing or its booking keys.
  const catalogUrl=origin+"/api/website?catalog=trips"
  const catalogSave=(data,revision=0,kind="trip")=>cms.POST(new Request(catalogUrl,{
    method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({kind,data,revision})
  }))
  const previousAccess=stubs["@/lib/access"].pageAccess
  stubs["@/lib/access"].pageAccess=async(_,k)=>({view:k==="sales.pipeline",edit:k==="sales.pipeline"})
  const draftOffer={...product,slug:"sales-draft-test",title:"Draft trip",published:false}
  assert.equal((await catalogSave(draftOffer)).status,200)
  assert.equal((await catalogSave({...product,published:false},3)).status,403)
  assert.equal((await catalogSave({...draftOffer,published:true},1)).status,403)
  assert.equal((await catalogSave(draftOffer,0,"page")).status,403)
  assert.equal((await cms.GET(new Request(catalogUrl+"&id=settings:main"))).status,403)
  const catalogue=await (await cms.GET(new Request(catalogUrl+"&q=sales-draft-test"))).json()
  assert.deepEqual(catalogue.items.map(d=>d.slug),[draftOffer.slug])
  assert.equal((await store.listDocs({kind:"trip",journeys:{[draftOffer.slug]:"join"},journey:"join",status:"Hidden",region:draftOffer.region})).total,1)
  assert.equal((await store.listDocs({kind:"trip",journeys:{},journey:"private"})).total,0)
  const visibleOffer=async()=> (await store.publicSite()).site.trips.filter(t=>t.slug===draftOffer.slug)
  assert.equal((await visibleOffer()).length,0)
  stubs["@/lib/access"].pageAccess=async()=>({view:true,edit:true})
  assert.equal((await catalogSave({...draftOffer,slug:sample.slug})).status,409)
  assert.equal((await catalogSave({...draftOffer,published:true},1)).status,200)
  assert.equal((await visibleOffer()).length,1)
  assert.equal((await catalogSave({...draftOffer,published:true,title:"Updated trip"},2)).status,200)
  assert.deepEqual((await visibleOffer()).map(t=>t.title),["Updated trip"])
  assert.equal((await catalogSave(draftOffer,3)).status,200)
  assert.equal((await visibleOffer()).length,0)
  stubs["@/lib/access"].pageAccess=previousAccess
  console.log("PASS Sales catalogue draft, permission gates, unique address, publish, sync and hide")
  for(const kind of ["corporate","private"]){
    const plan = kind === "corporate" ? "education" : "team"
    assert.equal((await post({...brief,kind,plan,trip:"",email:kind+"@example.invalid"})).status,303)
    const row = db.prepare("SELECT note FROM website_requests WHERE email=?").get(kind+"@example.invalid")
    assert.ok(row.note.startsWith(plan === "education" ? "Education & study trips" : "Travel as a team"))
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
  assert.equal((await links.orderLinks([order]))[order],savedId)
  assert.deepEqual(await links.orderLinks([]),{})
  // Operations, Invoices & Payments and project receipts read this same paid booking from the database.
  {
    const delivery=load(path.resolve("lib/website/delivery.ts"))
    const {trips}=await delivery.deliveryTrips(),mine=trips.find(t=>t.bookings.some(b=>b.id===order))
    assert.ok(mine,"the paid booking is a trip in Operations");assert.equal(mine.people,2);assert.equal(mine.owners[0],"sales")
    const money=await delivery.deliveryPayments(),paidRow=money.received.find(r=>r.id===order)
    assert.equal(paidRow.state,"paid");assert.equal(paidRow.amount,20000)
    assert.deepEqual((await delivery.paidReceipts()).find(s=>s.source==="ORDER:"+order).amountSatang,20000)
  }
  // Lists are cut to twenty, filtered and counted by the database.
  const insert=db.prepare("INSERT INTO website_orders (id,created_at,updated_at,payment,handling,trip_slug,trip_title,option_label,travel_date,quantity,unit_amount,amount,currency,customer_name,customer_email,customer_phone,customer_note) VALUES (?,?,'',?,?,'t','Trip','','',1,1,1,'thb',?,'','','')")
  for(let i=0;i<45;i++)insert.run("P"+String(i).padStart(2,"0"),"2000-01-01T00:00:"+String(i).padStart(2,"0"),i%3?"paid":"pending",i%2?"new":"confirmed",i===7?"Needle สมชาย":"Other")
  const pagesOf=async q=>{const seen=[];for(let page=0;;page++){const r=await orders.pageOrders({...q,page});assert.ok(r.orders.length<=20);seen.push(...r.orders.map(o=>o.id));if((page+1)*20>=r.total){assert.equal(seen.length,r.total);assert.equal(new Set(seen).size,r.total);return seen}}}
  assert.equal((await pagesOf({})).length,46)
  assert.equal((await pagesOf({filter:"paid"})).length,31)
  assert.equal((await pagesOf({filter:"open"})).length,16)
  assert.deepEqual(await pagesOf({q:"needle สมชาย"}),["P07"])
  assert.deepEqual(await pagesOf({q:"%"}),[])
  assert.equal((await orders.pageOrders({page:99})).page,2,"past the end shows the last page")
  assert.equal((await orders.pageOrders({filter:"constructor"})).total,46)
  db.exec("DELETE FROM website_orders WHERE id LIKE 'P%'")
  const every=await store.readDocs(), found=[]
  for(let page=0;page<9;page++){const r=await store.listDocs({page});assert.ok(r.items.length<=20);if(r.page<page)break;found.push(...r.items.map(d=>d.id));assert.equal(r.total,every.length)}
  assert.deepEqual(found.sort(),every.map(d=>d.id).sort())
  const trips=await store.listDocs({kind:"trip"}), hidden=await store.listDocs({kind:"trip",status:"Hidden"})
  assert.equal(trips.total,every.filter(d=>d.kind==="trip").length);assert.equal(trips.counts.trip,trips.total)
  assert.equal(hidden.total,trips.total-trips.published);assert.equal(hidden.all,trips.total)
  assert.ok((await store.listDocs({source:"Planner"})).items.every(d=>d.revision>0))
  assert.deepEqual((await store.listDocs({q:"/trips/p/"+trip.slug.toUpperCase()})).items.map(d=>d.slug).includes(trip.slug),true)
  assert.deepEqual((await store.readDoc("trip:"+trip.slug)).data,every.find(d=>d.id==="trip:"+trip.slug).data)
  assert.equal(await store.readDoc("trip:none"),null)
  db.prepare("INSERT INTO website_content VALUES('trip:broken','trip',0,'{oops','','')").run()
  assert.equal((await store.listDocs({kind:"trip"})).total,trips.total+1,"an unreadable row does not stop the list")
  db.exec("DELETE FROM website_content WHERE id='trip:broken'")
  // My trips: twenty at a time, group size and payment included without a query per trip.
  const visitor="b".repeat(32), ask=db.prepare("INSERT INTO website_requests(id,profile,kind,slug,day,guests,minimum,name,email,phone,note,title,created,order_id) VALUES(?,?,?,?,?,2,3,'n',?,'p','','Mine',?,?)")
  for(let i=0;i<25;i++)ask.run("mine"+i,visitor,i?"private":"interest","shared","2099-02-02","m"+i,i,i===1?order:"")
  ask.run("other","c".repeat(32),"interest","shared","2099-02-02","o",99,"")
  db.exec("UPDATE website_requests SET minimum=5 WHERE id='mine0'")
  const mine=async page=>{const r=new Request(origin+"/?page="+page);r.cookies={get:()=>({value:visitor})};return (await client.GET(r)).text()}
  const one=await mine(1),two=await mine(2)
  const cards=html=>html.split('<li class="booking">').length-1
  assert.equal(cards(one),20);assert.equal(cards(two),5)
  assert.ok(one.includes("page=2")&&!one.includes('rel="prev"')&&two.includes('rel="prev"')&&!two.includes('rel="next"'))
  assert.ok(two.includes("4 / 5 interested")&&two.includes("Payment received"))
  db.exec("DELETE FROM website_requests WHERE profile IN ('"+visitor+"','"+"c".repeat(32)+"')")
  // Paid bookings, history and saved details belong to one device cookie.
  const own="d".repeat(32), open=async(p,q="?view=upcoming")=>{const r=new Request(origin+"/"+q);r.cookies={get:()=>({value:p})};return client.GET(r)}
  const traveller=load(path.resolve("lib/website/traveller.ts"))
  assert.equal(cards(await (await open(own,"?view=upcoming")).text()),0)
  const claim=(number,email,p=own)=>post({action:"claim",order:number,email},p)
  assert.match((await claim(order,"wrong@example.invalid")).headers.get("location"),/notice=missing/)
  assert.equal(cards(await (await open(own,"?view=upcoming")).text()),0,"a wrong email never opens a booking")
  assert.match((await claim(order.toLowerCase()," Order@Example.invalid ")).headers.get("location"),/notice=added/)
  const claimed=await (await open(own,"?view=upcoming")).text()
  assert.ok(cards(claimed)===1&&claimed.includes(order)&&claimed.includes("Payment received"))
  assert.equal(await traveller.travellerDetails(own),null,"a claimed booking does not reveal its phone or email")
  assert.ok(!claimed.includes("order@example.invalid")&&!claimed.includes("0812345678"))
  for(let i=0;i<8;i++)await claim("LA-990101-0000000"+i,"guess@example.invalid")
  assert.match((await claim("LA-990101-00000009","guess@example.invalid")).headers.get("location"),/notice=busy/)
  const old=orders.newOrderId("2000-01-01")
  await orders.createOrder(old,trip,{quantity:1,unitAmount:10000,amount:10000,currency:"thb",travelDate:"2000-01-02",optionLabel:"2 January 2000"},{name:"Owner",email:"own@example.invalid",phone:"0899999999",note:""})
  await traveller.linkOrder(own,old)
  // One list holds trips ahead and trips that are over; a booking opens on its own page, for its owner only.
  assert.ok((await (await open(own,"?view=upcoming")).text()).includes(old))
  {const one=await (await open(own,"?view=booking&id="+old)).text();assert.ok(one.includes(old)&&one.includes("Booked on")&&one.includes("own@example.invalid"))
  const other=await open("e".repeat(32),"?view=booking&id="+old);assert.ok(other.status===303||!(await other.text()).includes("own@example.invalid"))}
  assert.ok((await (await open(own,"?view=history")).text()).includes(old))
  assert.ok((await (await open(own,"?view=history&lang=th")).text()).includes("2 ม.ค. 2543"))
  assert.equal((await (await open(own,"?contact=1")).json()).email,"own@example.invalid")
  assert.deepEqual(await (await open("","?contact=1")).json(),{})
  assert.match((await open(own,"?contact=1")).headers.get("cache-control"),/no-store/)
  assert.match((await post({action:"details",name:"",email:"x",phone:"1"},own)).headers.get("location"),/notice=invalid/)
  assert.match((await post({action:"details",name:"<b>New</b>",email:"new@example.invalid",phone:"0800000000"},own)).headers.get("location"),/notice=saved/)
  // "no-referrer" makes browsers send Origin: null with a form, which this page then refuses.
  assert.equal((await open(own,"?view=details")).headers.get("referrer-policy"),"same-origin")
  const kept=await (await open(own,"?view=details")).text()
  assert.ok(kept.includes("new@example.invalid")&&kept.includes("&lt;b&gt;New")&&!kept.includes("<b>New"))
  assert.equal((await (await open("e".repeat(32),"?contact=1")).json()).email,undefined,"another device sees nothing")
  await post({action:"forget"},own)
  assert.equal((await (await open(own,"?contact=1")).json()).email,"own@example.invalid")
  db.exec("DELETE FROM website_order_profiles");db.prepare("DELETE FROM website_orders WHERE id=?").run(old)
  // Starting a payment remembers the booking on that device, and a failure there never blocks paying.
  const checkout=load("app/api/site/checkout/route.ts"),payable={...product,slug:trip.slug,minimum:1,rates:[],bookingUrl:""}
  const held=(await store.readDoc("trip:"+trip.slug)).revision
  await store.saveDoc("fixture",{kind:"trip",revision:held,data:{...payable,published:true}})
  const realFetch=globalThis.fetch
  globalThis.fetch=async()=>Response.json({id:"cs_test_fixture",url:"https://checkout.stripe.com/c/pay/cs_test_fixture"})
  try{
    const pay=()=>checkout.POST(new Request(origin+"/api/site/checkout",{method:"POST",headers:{origin,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({trip:trip.slug,option:"0",guests:"1",date:payDay})}))
    const paying=await pay()
    assert.match(paying.headers.get("location"),/^https:\/\/checkout\.stripe\.com/,paying.headers.get("location"))
    const device=traveller.travellerId(paying.headers.get("set-cookie").split(";")[0].split("=")[1])
    assert.ok((await (await open(device)).text()).includes("Waiting for payment"))
    // A trip page opened from a QR code: the booking keeps its campaign labels and nothing else about the visit. Without them it is "", never "direct".
    {
      const qr=await checkout.POST(new Request(origin+"/api/site/checkout",{method:"POST",headers:{origin,referer:origin+"/trips/p/"+trip.slug+"?utm_source=QR&utm_medium=print&utm_campaign=Fair%202027","content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({trip:trip.slug,option:"0",guests:"1",date:payDay})}))
      assert.match(qr.headers.get("location"),/^https:\/\/checkout\.stripe\.com/)
      const [latest,earlier]=db.prepare("SELECT attribution FROM website_orders ORDER BY rowid DESC LIMIT 2").all()
      assert.deepEqual(JSON.parse(latest.attribution),{source:"qr",medium:"print",campaign:"fair_2027"});assert.equal(earlier.attribution,"")
      const forged=await checkout.POST(new Request(origin+"/api/site/checkout",{method:"POST",headers:{origin,referer:"https://elsewhere.example/?utm_source=spam","content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({trip:trip.slug,option:"0",guests:"1",date:payDay})}))
      assert.match(forged.headers.get("location"),/^https:\/\/checkout\.stripe\.com/);assert.equal(db.prepare("SELECT attribution FROM website_orders ORDER BY rowid DESC LIMIT 1").get().attribution,"","another site cannot label a booking")
    }
    // With Google sign-in on, nobody buys before signing in: Google first, then back to the trip with the same choice, then pay.
    {
      const site="https://localalike.com", google=load("app/api/site/google/route.ts"), stripeFetch=globalThis.fetch
      Object.assign(process.env,{SITE_GOOGLE_SIGN_IN:"on",AUTH_GOOGLE_ID:"client-fixture",AUTH_GOOGLE_SECRET:"secret-fixture"})
      const orderCount=()=>db.prepare("SELECT count(*) AS n FROM website_orders").get().n, before=orderCount()
      const jarOf=r=>r.headers.getSetCookie().map(x=>x.split(";")[0]).filter(x=>!x.endsWith("=")).join("; ")
      const start=(cookie="",change={},referer="")=>checkout.POST(new Request(site+"/api/site/checkout",{method:"POST",headers:{origin:site,"content-type":"application/x-www-form-urlencoded",...(cookie?{cookie}:{}),...(referer?{referer}:{})},body:new URLSearchParams({trip:trip.slug,option:"0",guests:"2",date:payDay,lang:"th",...change})}))
      const first=await start("",{},site+"/trips/p/"+trip.slug+"?utm_source=line&utm_campaign=oa"), to=new URL(first.headers.get("location")), jar=jarOf(first)
      assert.equal(to.origin,"https://accounts.google.com");assert.equal(orderCount(),before,"nothing is booked before signing in")
      assert.match((await start("",{date:"2020-01-01"})).headers.get("location"),/booking=details/,"a wrong choice is caught before Google")
      let sentToStripe
      globalThis.fetch=async(url,init)=>{
        if(!String(url).includes("googleapis")){sentToStripe=init.body;return Response.json({id:"cs_google_fixture",url:"https://checkout.stripe.com/c/pay/cs_google_fixture"})}
        const claims={iss:"https://accounts.google.com",aud:"client-fixture",exp:Date.now()/1000+60,nonce:to.searchParams.get("nonce"),sub:"buyer1",email:"buyer@example.invalid",email_verified:true,name:"Buyer One"}
        return Response.json({id_token:"h."+Buffer.from(JSON.stringify(claims)).toString("base64url")+".s"})
      }
      const no=await google.GET(new Request(site+"/api/site/google?error=access_denied&state="+to.searchParams.get("state"),{headers:{cookie:jar}}))
      assert.match(no.headers.get("location"),/trips\/p\/.*booking=login&lang=th&option=0.*#book$/);assert.equal(orderCount(),before)
      const done=await google.GET(new Request(site+"/api/site/google?code=c&state="+to.searchParams.get("state"),{headers:{cookie:jar}}))
      assert.match(done.headers.get("location"),new RegExp("/trips/p/"+trip.slug+"\\?booking=ready&lang=th&option=0&guests=2&date="+payDay+"&utm_source=line&utm_campaign=oa#book$"));assert.equal(orderCount(),before,"signing in alone books nothing");assert.ok(done.headers.getSetCookie().some(x=>/^__Host-la-buy=;.*Max-Age=0/.test(x)))
      const signedIn=jarOf(done);assert.match(signedIn,/la-traveller=/)
      assert.match((await start(signedIn,{},done.headers.get("location"))).headers.get("location"),/^https:\/\/checkout\.stripe\.com/,"a signed-in customer goes straight to payment")
      const made=db.prepare("SELECT * FROM website_orders WHERE stripe_session='cs_google_fixture'").get()
      assert.deepEqual([made.customer_name,made.customer_email,made.quantity,made.travel_date],["Buyer One","buyer@example.invalid",1,payDay]);assert.deepEqual(JSON.parse(made.attribution),{source:"line",campaign:"oa"},"the campaign survives signing in with Google");assert.equal(sentToStripe.get("customer_email"),"buyer@example.invalid")
      db.exec("DELETE FROM website_order_profiles WHERE order_id IN (SELECT id FROM website_orders WHERE customer_email='buyer@example.invalid');DELETE FROM website_orders WHERE customer_email='buyer@example.invalid';DELETE FROM website_accounts")
      for(const name of ["SITE_GOOGLE_SIGN_IN","AUTH_GOOGLE_ID","AUTH_GOOGLE_SECRET"])delete process.env[name]
      globalThis.fetch=stripeFetch
    }
    // An unpaid booking can be paid again from My trips: only by the one who made it, and only once Stripe has closed the old payment page.
    {
      const repay=async(id,p)=>{const at=(await post({action:"repay",id},p)).headers.get("location");return at.startsWith("https://checkout.stripe.com")?at:new URL(at,origin).searchParams.get("notice")}
      const orderOf=id=>db.prepare("SELECT * FROM website_orders WHERE id=?").get(id), base=globalThis.fetch
      const r=await pay(), mine=r.headers.get("set-cookie").split(";")[0].split("=")[1], id=db.prepare("SELECT id FROM website_orders ORDER BY rowid DESC LIMIT 1").get().id
      assert.ok((await (await open(mine)).text()).includes("Pay now"),"a booking waiting for payment offers to pay")
      {const home=await (await open(mine,"?")).text();assert.ok(home.includes("My Local Alike")&&home.includes("Your next adventure")&&home.includes("Needs attention")&&home.includes("Waiting for payment")&&home.includes("Pay now"),"Home leads with the next trip and the payment it waits for")
      const stranger=await (await open("7".repeat(32),"?")).text();assert.ok(!stranger.includes("Needs attention")&&!stranger.includes(id),"another visitor's Home shows none of it")}
      let closes="open";const created=[]
      globalThis.fetch=async(url,init)=>{const u=String(url);if(u.endsWith("/checkout/sessions")){created.push(init.headers["Idempotency-Key"]);return Response.json({id:"cs_test_again"+created.length,url:"https://checkout.stripe.com/c/pay/again"+created.length})}if(u.endsWith("/expire"))return closes==="closed"?Response.json({status:"expired"}):Response.json({error:{}},{status:400});return Response.json({status:closes==="paid"?"complete":"open"})}
      assert.equal(await repay(id,"f".repeat(32)),"pay-missing","someone else's booking cannot be paid from here")
      assert.equal(await repay(id,mine),"pay-later","a payment page that will not close is never replaced");assert.equal(created.length,0)
      closes="paid";assert.equal(await repay(id,mine),"pay-paid");assert.equal(created.length,0)
      assert.equal(orderOf(id).stripe_session,"cs_test_fixture","nothing changes while the old page may still take money")
      closes="closed";assert.equal(await repay(id,mine),"https://checkout.stripe.com/c/pay/again1")
      assert.equal(orderOf(id).stripe_session,"cs_test_again1");assert.equal(orderOf(id).payment,"pending");assert.notEqual(created[0],"checkout-"+id,"a new page is a new Stripe request, not a replay of the first")
      db.prepare("UPDATE website_orders SET payment='failed' WHERE id=?").run(id);assert.ok((await (await open(mine)).text()).includes("Pay again"),"a failed payment offers to pay again")
      assert.ok((await (await open(mine,"?")).text()).includes("Payment needed to keep this booking"),"a failed payment for a trip ahead is on Home")
      db.prepare("UPDATE website_orders SET payment='paid' WHERE id=?").run(id);assert.equal(await repay(id,mine),"pay-paid");assert.ok(!(await (await open(mine)).text()).includes("Pay again"))
      {const home=await (await open(mine,"?")).text();assert.ok(!home.includes("Pay again")&&!home.includes("Payment needed")&&home.includes("Payment received"),"a paid trip asks for no payment on Home")}
      db.prepare("UPDATE website_orders SET payment='expired',handling='cancelled' WHERE id=?").run(id);assert.equal(await repay(id,mine),"pay-closed");assert.equal(created.length,1)
      globalThis.fetch=base
    }
    // An unpaid trip can be cancelled, but only by the one who made it, and only once Stripe has closed the payment page.
    {
      const cancel=async(id,p)=>new URL((await post({action:"cancel",id},p)).headers.get("location"),origin).searchParams.get("notice")
      const orderOf=id=>db.prepare("SELECT * FROM website_orders WHERE id=?").get(id), stripeFetch=globalThis.fetch
      const bought=async()=>{const r=await pay();return [r.headers.get("set-cookie").split(";")[0].split("=")[1],db.prepare("SELECT id FROM website_orders ORDER BY rowid DESC LIMIT 1").get().id]}
      let expire=false, status="open", asked=[]
      const stripe=async(url,init)=>{asked.push(String(url).split("/sessions/")[1]);return init.method==="POST"&&!expire?Response.json({error:{}},{status:400}):Response.json({status:init.method==="POST"?"expired":status})}
      const [mine2,first2]=await bought(), shown=await (await open(mine2)).text()
      assert.ok(shown.includes("Cancel booking")&&shown.includes("Yes, cancel it"))
      globalThis.fetch=stripe
      assert.equal(await cancel(first2,"f".repeat(32)),"cancel-missing");assert.equal(await cancel(first2,""),"cancel-missing")
      db.prepare("INSERT INTO website_order_profiles(order_id,profile,claimed,created) VALUES(?,?,1,1)").run(first2,"9".repeat(32))
      assert.equal(await cancel(first2,"9".repeat(32)),"cancel-missing","adding a booking by number and email does not allow cancelling it")
      assert.ok(!(await (await open("9".repeat(32))).text()).includes("Yes, cancel it"))
      assert.equal(asked.length,0)
      assert.equal(await cancel(first2,mine2),"cancel-later");status="complete";assert.equal(await cancel(first2,mine2),"cancel-paid")
      assert.deepEqual([orderOf(first2).payment,orderOf(first2).handling],["pending","new"],"nothing changes while it may still be paid")
      expire=true;assert.equal(await cancel(first2,mine2),"cancelled");assert.equal(asked.at(-1),"cs_test_fixture/expire")
      assert.deepEqual([orderOf(first2).payment,orderOf(first2).handling],["expired","cancelled"])
      assert.equal(await cancel(first2,mine2),"cancel-missing","it cannot be cancelled twice")
      const past=await (await open(mine2)).text();assert.ok(past.includes(first2)&&past.includes("Cancelled")&&!past.includes("Yes, cancel it")&&past.includes("Yes, remove it"))
      // A booking that is over and unpaid can be taken off the list by its owner. The team's record stays.
      const remove=async(id,p)=>new URL((await post({action:"remove",id},p)).headers.get("location"),origin).searchParams.get("notice")
      assert.equal(await remove(first2,"f".repeat(32)),"cancel-missing");assert.equal(await remove(first2,mine2),"removed")
      assert.ok(!(await (await open(mine2)).text()).includes(first2));assert.equal(orderOf(first2).handling,"cancelled");assert.equal(await remove(first2,mine2),"cancel-missing")
      // Money that still arrives for a cancelled booking is put in front of staff.
      const late=orderOf(first2);assert.equal(await orders.applyPaymentEvent({orderId:first2,session:late.stripe_session,outcome:"paid",amount:late.amount,currency:late.currency,paymentIntent:"pi_late"}),"review")
      globalThis.fetch=stripeFetch;const [mine3,paid3]=await bought();globalThis.fetch=stripe
      db.prepare("UPDATE website_orders SET payment='paid' WHERE id=?").run(paid3);asked=[]
      assert.ok(!(await (await open(mine3)).text()).includes("Yes, cancel it"));assert.equal(await cancel(paid3,mine3),"cancel-paid");assert.equal(orderOf(paid3).handling,"new");assert.equal(asked.length,0)
      assert.equal(await remove(paid3,mine3),"remove-open","a paid booking stays in the list");assert.ok((await (await open(mine3)).text()).includes(paid3))
      // A request: cancelling frees its place in the group, lets the same person ask again, and staff cannot publish to it.
      const asker="8".repeat(32), put=(id,kind)=>db.prepare("INSERT INTO website_requests(id,profile,kind,slug,day,guests,minimum,name,email,phone,note,title,amount,share,confirmed,created) VALUES(?,?,?,'solo','2099-03-03',2,2,'n','z@example.invalid','p','','Solo',5000,'s',1,1)").run(id,asker,kind)
      put("ask1","interest");assert.ok((await (await open(asker)).text()).includes("Yes, cancel it"))
      assert.equal(await cancel("ask1","f".repeat(32)),"cancel-missing");assert.equal(await cancel("ask1",asker),"cancelled")
      const gone=db.prepare("SELECT * FROM website_requests WHERE id='ask1'").get();assert.deepEqual([gone.kind,gone.revision],["cancelled-interest",1])
      assert.equal(await load(path.resolve("lib/website/requests.ts")).people({...gone,kind:"interest"}),0)
      for(const action of ["confirm","pay"])assert.equal((await post({action,id:"ask1",revision:1},asker)).status,409)
      const held=stubs["@/lib/access"].pageAccess;stubs["@/lib/access"].pageAccess=async()=>({view:true,edit:true})
      for(const action of ["publish","accept"])assert.equal((await post({action,id:"ask1",revision:1,title:"x",amount:1},"",true)).status,409)
      stubs["@/lib/access"].pageAccess=held
      put("ask3","interest");assert.equal(await remove("ask3",asker),"remove-open","an open request is cancelled first");db.exec("DELETE FROM website_requests WHERE id='ask3'")
      assert.equal(await remove("ask1","f".repeat(32)),"cancel-missing");assert.equal(await remove("ask1",asker),"removed")
      assert.equal(db.prepare("SELECT profile FROM website_requests WHERE id='ask1'").get().profile,"");assert.ok(!(await (await open(asker)).text()).includes("Yes, remove it"))
      put("ask2","interest");db.prepare("UPDATE website_requests SET order_id=? WHERE id='ask2'").run(paid3);assert.equal(await cancel("ask2",asker),"cancel-paid")
      assert.equal(db.prepare("SELECT kind FROM website_requests WHERE id='ask2'").get().kind,"interest")
      db.exec("DELETE FROM website_requests WHERE slug='solo'")
      for(const id of [first2,paid3]){db.prepare("DELETE FROM website_orders WHERE id=?").run(id);db.prepare("DELETE FROM website_order_profiles WHERE order_id=?").run(id)}
      globalThis.fetch=stripeFetch
    }
    // After paying, only this device reaches the traveller form; what it sends is stored once and can be deleted.
    const travellers=load("app/api/site/travellers/route.ts"), paid=db.prepare("SELECT id FROM website_orders WHERE customer_email=''").get().id
    const as=(request,p)=>{request.headers.set("cookie",traveller.travellerCookie(p).split(";")[0]);return request}
    const form=p=>travellers.GET(as(new Request(origin+"/api/site/travellers?order="+paid),p))
    const send=(p,fields,from=origin)=>travellers.POST(as(new Request(origin+"/api/site/travellers",{method:"POST",headers:{origin:from,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams([["order",paid],...fields])}),p))
    const people=[["first","Ann"],["last","Lee"],["diet","No <nuts>"],["health",""],["first","Bo"],["last","Lee"],["diet",""],["health","Asthma"],["email","payer@example.invalid"],["phone","+66811111111"],["remarks",""]]
    assert.ok((await (await form(device)).text()).includes("We are confirming your payment"))
    // Stripe supplies the contact details with the payment, and never replaces known ones.
    const row=()=>db.prepare("SELECT * FROM website_orders WHERE id=?").get(paid), due=row()
    const settle=customer=>orders.applyPaymentEvent({orderId:paid,session:due.stripe_session,outcome:"paid",amount:due.amount,currency:due.currency,paymentIntent:"pi_x",customer})
    assert.equal(await settle({name:"Payer",email:"Payer@Example.invalid",phone:"+66811111111"}),"paid")
    assert.deepEqual([row().customer_name,row().customer_email,row().customer_phone],["Payer","payer@example.invalid","+66811111111"])
    await orders.fillCustomer(paid,{name:"Other",email:"other@example.invalid",phone:"1"});assert.equal(row().customer_name,"Payer")
    const blank=await form(device);assert.equal(blank.status,200);assert.match(blank.headers.get("cache-control"),/no-store/);assert.ok((await blank.text()).includes("Payment received. One more step"))
    const stranger="f".repeat(32)
    assert.match((await form(stranger)).headers.get("location"),/booking.success\?order=LA-/)
    assert.match((await send(stranger,[...people,["agree","yes"]])).headers.get("location"),/^\/my-trips$/)
    assert.equal((await send(device,[...people,["agree","yes"]],"https://other.example.invalid")).status,403)
    const refused=await send(device,people);assert.equal(refused.status,400);assert.ok((await refused.text()).includes("No &lt;nuts&gt;"),"typed answers stay after a mistake")
    const stored=()=>db.prepare("SELECT data FROM website_travellers WHERE order_id=?").get(paid)
    assert.equal(stored(),undefined)
    assert.match((await send(device,[...people,["extra","car"],["extra","nope"],["agree","yes"]])).headers.get("location"),/notice=saved/)
    assert.equal(row().customer_note,"Extra services: Private car or transfer")
    assert.deepEqual(JSON.parse(stored().data).people[1],{first:"Bo",last:"Lee",diet:"",health:"Asthma"})
    assert.ok((await (await open(device)).text()).includes("Edit traveller details"))
    // Group links: each traveller fills in only their own details; the owner sees their name, never their food or health notes.
    {
      const linkOf=async()=>{const page=await (await send(device,[["action","link-new"]])).text();return /\?join=([a-f0-9]{48})/.exec(page)?.[1]}
      const joinPage=t=>travellers.GET(new Request(origin+"/api/site/travellers?join="+t))
      const joinSend=(t,fields)=>travellers.POST(new Request(origin+"/api/site/travellers",{method:"POST",headers:{origin,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams([["join",t],...fields])}))
      const token=await linkOf();assert.ok(token,"the owner gets a link, shown once")
      assert.ok(!(await (await form(device)).text()).includes(token),"the link is never shown again")
      assert.ok(!JSON.stringify(db.prepare("SELECT * FROM website_traveller_links").all()).includes(token),"only a hash of the link is stored")
      assert.equal((await send(stranger,[["action","link-new"]])).headers.get("location"),"/my-trips","someone else cannot make links")
      const opened=await joinPage(token);assert.equal(opened.status,200);assert.notEqual(opened.headers.get("referrer-policy"),"no-referrer","no-referrer would make browsers post the form with Origin: null")
      const shown=await opened.text();assert.ok(shown.includes("Your traveller details")&&!shown.includes("payer@example.invalid")&&!shown.includes("Asthma")&&!shown.includes(paid),"the link shows only the trip")
      assert.equal((await joinSend(token,[["first","Cy"],["last","Kim"]])).status,400,"agreement is required")
      assert.ok((await (await joinSend(token,[["first","Cy"],["last","Kim"],["diet","Vegan"],["health","Diabetes"],["agree","yes"]])).text()).includes("Your details are in"))
      assert.ok((await (await joinPage(token)).text()).includes('value="Diabetes"'),"the traveller can come back and change their own entry")
      const list=()=>JSON.parse(stored().data).people
      assert.deepEqual(list().map(p=>p.first),["Ann","Bo","Cy"]);assert.equal(list()[2].health,"Diabetes")
      const owner=await (await form(device)).text();assert.ok(owner.includes("Cy Kim")&&owner.includes("Details sent")&&!owner.includes("Diabetes")&&!owner.includes("Vegan"),"the owner sees the name only")
      assert.match((await send(device,[...people,["agree","yes"]])).headers.get("location"),/notice=saved/);assert.deepEqual(list().map(p=>p.first),["Ann","Bo","Cy"],"the owner's form never replaces a traveller's own entry")
      assert.ok(!row().customer_name.includes("Cy"),"a traveller's link never becomes the booking contact")
      assert.equal((await joinPage("0".repeat(48))).status,410)
      const linkId=db.prepare("SELECT id FROM website_traveller_links WHERE revoked=0").get().id
      assert.match((await send(device,[["action","link-off"],["link",linkId]])).headers.get("location"),/notice=link-off/)
      assert.deepEqual(list().map(p=>p.first),["Ann","Bo"],"closing a link removes what came through it");assert.equal((await joinPage(token)).status,410,"a closed link opens nothing")
    }
    // Someone who added the booking with its number and email may send the form but never reads what was sent.
    db.prepare("INSERT INTO website_order_profiles(order_id,profile,claimed,created) VALUES(?,?,1,1)").run(paid,stranger)
    const seen=await (await form(stranger)).text();assert.ok(seen.includes("Traveller details were already sent")&&!seen.includes("Asthma")&&!seen.includes("payer@example.invalid")&&!seen.includes('name="first"')&&!seen.includes('value="delete"'))
    // ...and can neither replace nor delete it.
    const kept=stored().data;for(const extra of [[["action","delete"]],[["first","Mallory"]]]){const tried=await send(stranger,extra);assert.ok(!/notice=(deleted|saved)/.test(tried.headers.get("location")||""));assert.equal(stored().data,kept)}
    assert.match((await send(device,[["action","delete"]])).headers.get("location"),/notice=deleted/);assert.equal(stored(),undefined)
    db.prepare("UPDATE website_orders SET handling='cancelled' WHERE id=?").run(paid);assert.equal((await form(device)).status,303)
    assert.equal(row().customer_note,"")
    db.prepare("DELETE FROM website_orders WHERE id=?").run(paid);db.exec("DELETE FROM website_order_profiles")
    const prepared=stubs["cloudflare:workers"].env.DB.prepare
    stubs["cloudflare:workers"].env.DB.prepare=sql=>{if(sql.includes("INTO website_order_profiles"))throw Error("down");return prepared(sql)}
    const still=await pay();stubs["cloudflare:workers"].env.DB.prepare=prepared
    assert.match(still.headers.get("location"),/^https:\/\/checkout\.stripe\.com/);assert.equal(still.headers.get("set-cookie"),null)
  }finally{globalThis.fetch=realFetch}
  db.exec("DELETE FROM website_order_profiles;DELETE FROM website_orders WHERE customer_email=''")
  const handled=await orders.updateHandling("sales@example.invalid",{id:order,revision:0,handling:"contacted",staffNote:"follow up"})
  assert.equal(handled.handling,"contacted")
  await assert.rejects(()=>orders.updateHandling("sales@example.invalid",{id:order,revision:0,handling:"cancelled"}))
  // Taking a request records who owns it; the retired Sales pipeline is never written.
  assert.equal(booking,"test@example.invalid")
  let step=0
  const access=load(path.resolve("lib/access.ts"))
  db.exec("CREATE TABLE members(email TEXT,role TEXT,permissions_json TEXT)")
  for(const [role,level,extra,expected] of [["sales_staff","edit",{},"edit"],["sales_head","read",{},"read"],["sales_staff","edit",{"website.bookings":"none"},"none"],["sales_staff","edit",{__projectIds:[]},"none"]]){
    const email="test"+(++step)+"@example.invalid"
    db.prepare("INSERT INTO members VALUES(?,?,?)").run(email,role,JSON.stringify({"sales.pipeline":level,...extra}))
    const perms=await access.getPermissions(email)
    assert.equal(perms["website.bookings"],expected)
    assert.equal(perms["finance.invoices"],"none")
  }
  console.log("PASS website request and booking taken by Sales without the retired pipeline, role overrides and project isolation")
  const group={...brief,trip:sample.slug,kind:"private",guests:3,amount:1}
  assert.equal((await post({...group,guests:5})).status,400)
  assert.equal((await post(group)).status,303)
  const snapshot=db.prepare("SELECT amount,body,kind FROM website_requests WHERE slug=?").get(sample.slug)
  assert.equal(snapshot.kind,"individual");assert.equal(snapshot.amount,113886)
  assert.equal(snapshot.body,"Walk")
  stubs["@/lib/access"].pageAccess=async()=>({view:true,edit:true})
  const groupId=db.prepare("SELECT id FROM website_requests WHERE slug=?").get(sample.slug).id
  assert.equal((await post({action:"accept",id:groupId,revision:0},"",true)).status,200)
  assert.ok(db.prepare("SELECT booking FROM website_requests WHERE id=?").get(groupId).booking)
  db.exec("ALTER TABLE website_requests RENAME TO temporary_requests")
  const missing={"SALES PIPELINE":{rows:[{id:booking,values:{}}]}}
  await annotateWebsite(missing)
  assert.equal(missing["SALES PIPELINE"].rows[0].website,"unknown")
  stubs['@/lib/access'].pageAccess=async()=>({view:false,edit:false})
  assert.equal((await sales.GET()).status,403)
  const req=new Request(origin+"/partner-rates")
  assert.equal((await partnerPage.GET(req)).status,303)
  stubs["@/lib/auth/google"].auth=async()=>({user:{email:"test@example.invalid",verifiedForExternal:true}})
  const stranger=await partnerPage.GET(req), said=await stranger.text()
  assert.equal(stranger.status,403)
  assert.match(said,/not a partner account[\s\S]*test@example\.invalid[\s\S]*\/api\/auth\/signout/)
  assert.doesNotMatch(said,/฿/)
  const roleBefore=stubs["@/lib/access"].getRole
  stubs["@/lib/access"].getRole=async()=>"admin"
  const adminVisit=await partnerPage.GET(req)
  assert.deepEqual([adminVisit.status,adminVisit.headers.get("location")],[303,"/programs/partners"])
  stubs["@/lib/access"].getRole=roleBefore
  db.exec("INSERT INTO tour_partners VALUES ('test@example.invalid','Hotel','2099-01-01')")
  const response=await partnerPage.GET(req)
  assert.match(response.headers.get("cache-control"),/no-store/)
  assert.match(await response.text(),/333/)
  assert.match(await (await partnerPage.GET(new Request(origin+"/partner-rates?guests=3"))).text(),/999 total/)
  const ch=load("lib/promotions/channels.ts");
  const hotel="test@example.invalid";
  await ch.setRule("group-01",[]);
  assert.doesNotMatch(await (await partnerPage.GET(req)).text(),/333/);
  await ch.setRule("group-01",[hotel]);
  await ch.saveName(hotel,"River House Hotel");
  const hotelPost=()=>partnerPage.POST(new Request(origin+"/partner-rates",{method:"POST",headers:{origin},body:new URLSearchParams({option:"0",slug:"group-01",total:"99900",guests:"3",ref:"River 123",guest:"guest@example.invalid",day:"2099-01-01"})}));
  assert.equal((await hotelPost()).status,303);
  assert.equal((await hotelPost()).status,409);
  const hs=(await ch.hotelSales(hotel))[0];
  assert.equal(await ch.verifyHotel(hs.id,"sales","transfer-test",99900),false);
  await ch.approveDate(hs.id,"sales");
  assert.equal(await ch.verifyHotel(hs.id,"sales","transfer-test",100),false);
  assert.equal(await ch.verifyHotel(hs.id,"sales","transfer-test",99900),true);
  assert.equal(await ch.verifyHotel(hs.id,"sales","transfer-test",99900),false);
  assert.match(db.prepare("SELECT option_label FROM website_orders WHERE id=?").get(hs.id).option_label,/Booked via River House Hotel/);
  db.exec("ALTER TABLE temporary_requests RENAME TO website_requests")
  const travellerApi=load("lib/website/traveller.ts");
  async function hotelGuest(email,bookingId=hs.id){
   const uid=await travellerApi.signInTraveller({sub:email,email,name:"Guest"},"");
   return (await client.GET(new (require("next/server").NextRequest)(origin+"/api/site/requests?view=booking&id="+bookingId,{headers:{cookie:"__Host-la-traveller="+uid}}))).text();
  }
  const guestHtml=await hotelGuest("guest@example.invalid");
  assert.match(guestHtml,/Booked via River House Hotel/);
  assert.doesNotMatch(guestHtml,/฿999|Pay now/);
  assert.doesNotMatch(await hotelGuest("other@example.invalid"),/River House Hotel/);
  if(process.env.CHANNEL_PREVIEW){
    fs.writeFileSync(process.env.CHANNEL_PREVIEW+"/guest.html",guestHtml);
    fs.writeFileSync(process.env.CHANNEL_PREVIEW+"/hotel.html",await (await partnerPage.GET(new Request(origin+"/partner-rates?guests=3"))).text());
  }
  const api=load("lib/promotions/agreements.ts");
  const postPartner=fields=>partnerPage.POST(new Request(origin+"/partner-rates",{method:"POST",headers:{origin},body:new URLSearchParams(fields)}));
  const asPartner=email=>stubs["@/lib/auth/google"].auth=async()=>({user:{email,verifiedForExternal:true}});
  const teammate="sales@example.invalid";
  const record={action:"team",member:teammate,role:"Presenter"};
  assert.equal((await postPartner(record)).status,303);
  asPartner(teammate);
  assert.doesNotMatch(await (await partnerPage.GET(new Request(origin+"/partner-rates?mode=compare&guests=3&view=orders"))).text(),/999 total|River 123|Gross profit|Partner price/);
  assert.equal((await postPartner({...record,role:"Admin"})).status,403);
  asPartner(hotel);
  assert.equal((await postPartner({...record,role:"Remove"})).status,303);
  asPartner(teammate);
  assert.equal((await partnerPage.GET(req)).status,403);
  asPartner(hotel);
  const business={action:"profile",organization:"River House",promo:"5"};
  assert.equal((await postPartner({...business,promo:"90"})).status,409);
  assert.equal((await postPartner(business)).status,303);
  db.prepare("INSERT INTO partner_prices VALUES(?,?,?,?,?)").run("Preferred",sample.slug,"Walk","2-4",31000);
  db.prepare("INSERT INTO partner_prices VALUES(?,?,?,?,?)").run(hotel,sample.slug,"Walk","2-4",30000);
  const netFor=async(org)=>api.netRate(await api.agreement(org),sample,0,1);
  assert.equal(await netFor(hotel),33300);
  db.prepare("UPDATE partner_terms SET plan='Preferred' WHERE org=?").run(hotel);
  assert.equal(await netFor(hotel),31000);
  db.prepare("UPDATE partner_terms SET plan='Custom' WHERE org=?").run(hotel);
  assert.equal(await netFor(hotel),30000);
  assert.equal(await netFor("different@example.invalid"),33300);
  assert.equal(api.netRate(await api.agreement(hotel),sample,0,0),55500);
  assert.equal((await hotelPost()).status,409);
  assert.equal((await ch.hotelSales(hotel))[0].net,33300);
  // Exercise the program editor against the actual partner catalogue and booking path.
  stubs["./partner-grid"]={PartnerGrid:"section"}
  const {ProgramPartners,catalogue:partnerCatalogue,saveProgramme}=load("app/programs/partners/program-partners.tsx")
  const sheet=(await tours.programs(true)).find(p=>p.slug===sample.slug)
  const grid=async()=>(await ProgramPartners({program:sheet})).props
  const second="zz@example.invalid"
  db.prepare("INSERT INTO tour_partners VALUES(?,?,?)").run(second,"Partner","2099-01-01")
  await ch.setRule(sample.slug,[hotel,second,"aff:example"])
  const {initial,save:saveGrid}=await grid()
  assert.equal(initial.rows[0].promo,500)
  const values={all:false,rows:[{on:true,prices:[null,27500]},{on:true,prices:[null,null]}]}
  stubs["@/lib/access"].getRole=async()=>"staff"
  await assert.rejects(saveGrid(initial,values),/Owner required/)
  stubs["@/lib/access"].getRole=async()=>"owner"
  const changed=await saveGrid(initial,values)
  assert.equal(changed.grid.rows[0].rates[1].override,27500)
  assert.match((await saveGrid(initial,values)).error,/Reload/)
  assert.equal(await netFor(hotel),27500)
  assert.equal(await netFor(second),33300)
  const quoted=await (await partnerPage.GET(new Request(origin+"/partner-rates?mode=compare&guests=3&day=2099-01-01"))).text()
  assert.match(quoted,/825 total/)
  const bookGrid=()=>postPartner({option:"0",slug:sample.slug,total:"82500",guests:"3",ref:"Grid price",guest:"grid@example.invalid",day:"2099-01-01",client:quoted.match(/name="client" value="(\d+)"/)[1]})
  values.rows[0].on=false
  const partnerView=async()=>(await partnerCatalogue(hotel)).find(x=>x.grid.slug===sample.slug).grid
  assert.equal((await postPartner({...record,role:"Sales"})).status,303)
  asPartner(teammate)
  assert.deepEqual({...await api.membership(teammate)},{org:hotel,role:"Sales"})
  assert.match(await (await partnerPage.GET(new Request(origin+"/partner-rates?mode=compare&guests=3&day=2099-01-01"))).text(),/825 total/)
  const mirror=await partnerView()
  assert.equal(mirror.rows[0].rates[1].override,27500)
  const off=await saveProgramme(mirror,false,[null,27400])
  assert.equal(off.grid.rows[0].on,false)
  assert.equal((await grid()).initial.rows[0].rates[1].override,27400)
  assert.match((await saveProgramme(mirror,true,[null,27500])).error,/Reload/)
  assert.deepEqual((await ch.rules()).get(sample.slug),[second,"aff:example"])
  assert.equal((await bookGrid()).status,409)
  values.rows[0].on=true
  asPartner(hotel)
  assert.equal((await postPartner({...record,role:"Remove"})).status,303)
  const enabled=await saveGrid((await grid()).initial,values)
  assert.equal((await bookGrid()).status,303)
  values.rows[0].prices[1]=null
  await saveGrid(enabled.grid,values)
  assert.equal(await netFor(hotel),30000)
  assert.equal((await ch.hotelSales(hotel)).find(x=>x.ref==="GRID PRICE").net,27500)
  console.log("Program overrides, selling permissions, snapshots, discount and restoration passed")
  if(process.env.PARTNER_BROWSER)await require("./partner-browser.cjs")({partnerPage,origin,ch,db,hotel,hotelGuest});
  db.exec("DELETE FROM tour_partners")
  stubs["@/lib/access"].getRole=async()=>null
  assert.equal((await partnerPage.GET(req)).status,403)
  console.log("Local SQLite journey passed");
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
