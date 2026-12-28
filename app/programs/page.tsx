import {ProgramPartners} from "./partners/program-partners";
import {catalog as partnerCatalog, update as updateAccess, saveProfile} from "./partners/access";
import {rules} from "@/lib/promotions/channels";
import {Selection} from "./partners/selection";
import {activitiesOf, ACTIVITIES} from "@/lib/website/search";
import {ItineraryEditor,PartnerPanel} from "./program-panels";
import OffDates from "./off-dates";
import Link from "next/link";
import {Catalog,type Offer} from "./catalog";
import {readDocs} from "@/lib/website/store";
import {tripTypes,departuresForTrip,setTripType} from "@/lib/projects/trip-links-store";
import {TRIP_TYPE_LABEL} from "@/lib/projects/trip-links-model";
import {reportDates} from "@/lib/programs/report-dates";
import type {Trip} from "@/lib/website/model";
import {ProgramPricing} from "./program-pricing";
import {applyServices,partnerPriceStatements,type ServiceChange} from "@/lib/programs/services";
import {partnerDB} from "@/lib/promotions/agreements";
import {pricingCaps} from "@/lib/pricing/access";
import {list as pricingRecords} from "@/lib/pricing/store";
import {validatePolicy} from "@/lib/website/group-price";
import Home from "@/app/sales/sales-shell";
import {ProgramRecord, TripBar} from "./workspace";
import { salesDates } from "@/lib/projects/trip-links-store";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getPermissions, isAdmin } from "@/lib/access";
import { canView, canEdit } from "@/lib/page-permissions";
import { env } from "cloudflare:workers";
import { programs, retail, dateTH, rated, type Program } from "@/lib/website/programs";

import { moveStatements } from "@/lib/website/slug-moves";
import { redirect, notFound } from "next/navigation";
import { Button } from "@/components/ui/button";

import { Performance } from "@/app/performance/panel";
import { programKeys } from "@/lib/programs/program-trip-links";
import { programTripLinks } from "@/lib/programs/program-trip-links-store";
export const dynamic = "force-dynamic";
async function access() {
  const user = await getChatGPTUser();
  if (!user) redirect("/sign-in?callbackUrl=/programs");
  const email = user.email,
    p = await getPermissions(email),
    owner = await isAdmin(email);
  if (
    !owner &&
    !(
      [
        "marketing.website",
        "operations.bookings",
        "project.operation",
        "sales.itinerary",
        "sales.pipeline",
        "finance.invoices",
        "finance.budgets",
      ] as const
    ).some((k) => canView(p, k))
  )
    notFound();
  return {
    owner,
    email,
    sales: owner || canView(p, "sales.pipeline"),
    configure:owner || canEdit(p,"sales.pipeline"),
    bookings: owner || (canView(p,"sales.pipeline") && canView(p,"website.bookings")),
    promos:owner||canView(p,"marketing.promotions"),
    studio: owner || canView(p,"marketing.content_studio"),
    edit: owner || canEdit(p, "operations.bookings"),
    publish: owner || canEdit(p, "marketing.website"),
    net: owner || canView(p, "finance.budgets"),
    costs: (await pricingCaps(email)).costs !== "none",
    catalog: owner || canView(p,"marketing.website") || canView(p,"sales.pipeline"),
    draft: owner || canEdit(p,"sales.pipeline") || canEdit(p,"marketing.website"),
    // The check /api/performance applies, so the entry only shows to people the report will answer.
    report:
      owner ||
      canView(p, "finance.invoices") ||
      (canView(p, "sales.pipeline") && canView(p, "website.bookings")) ||
      canView(p, "operations.bookings") ||
      canView(p, "marketing.overview"),
  };
}
const methodsById={confirm:"Availability confirmation",instant:"Instant booking",enquiry:"Enquiry only"};
async function classify(f:FormData){
  "use server";
  const a=await access();
  if(!a.configure)notFound();
  const slug=String(f.get("slug")), type=String(f.get("type"));
  const current=(await programs(true)).find(t=>t.slug===slug);
  if(!current)notFound();
  if(((await tripTypes())[slug]||"")!==f.get("previous"))redirect("/programs?conflict=1");
  if(type!=="join" && (await departuresForTrip(slug)).length)redirect("/programs?conflict=1");
  await setTripType(slug,type,a.email);
  redirect("/programs?saved=1&at="+encodeURIComponent(slug));
}
async function save(f: FormData) {
  "use server";
  const a = await access(),
    t = (await programs(true)).find((x) => x.slug === f.get("slug"));
  if (!t || (!a.edit && !a.publish && !a.configure)) notFound();
  const { published, revision, ...record } = t;
  let services:ServiceChange|undefined;
  if(a.configure && f.has("method")){
    const method=f.get("method");
    if(method!=="instant" && method!=="confirm" && method!=="enquiry")notFound();
    if((await tripTypes())[t.slug]!=="standard")redirect("/programs?conflict=1");
    if(f.has("schedule")){
      const days=f.getAll("travelDay").map(Number);
      if(!days.length || days.some(d=>!Number.isInteger(d)||d<0||d>6))
        redirect("/programs?conflict=1");
      if(f.has("availability")){
        const dates=Array.from(new Set(f.getAll("offDate").map(String))).sort();
        const lead=Number(f.get("leadDays")||0),cap=Number(f.get("dailyCap")||0);
        if(dates.some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)
          || !Number.isSafeInteger(lead)||lead<0||lead>3650||!Number.isSafeInteger(cap)||cap<0)
          redirect("/programs?conflict=1");
        record.offDates=dates;
        record.leadDays=lead||undefined;
        record.dailyCap=cap||undefined;
      }
      record.travelDays=Array.from(new Set(days));
    }
    record.bookingMethod=method;
  }else if(!a.edit&&!a.publish)notFound();
  if (a.edit) {
    const title = String(f.get("title") || "").trim(),
      description = String(f.get("description") || "").trim();
    if (
      !title ||
      title.length > 180 ||
      !description ||
      description.length > 15000
    )
      throw Error("Check program details");
    record.title = title;
    record.description = description;
  }
  if (a.owner) {
    if(f.has("pricing")) record.pricing=validatePolicy(JSON.parse(String(f.get("pricing"))),10000);
    if(f.has("defaultMarkup")){
      const markup=Number(f.get("defaultMarkup"));
      if(!Number.isFinite(markup)||markup<0||markup>10000)throw Error("Invalid markup");
      record.defaultMarkup=markup;
    }
    if(f.has("services")){
      services=applyServices(t.variants,JSON.parse(String(f.get("services"))));
      record.variants=services.variants;
      // A costing is linked only when a person chose it, and only to one that exists.
      const linked=record.variants.flatMap((v,i)=>v.pricingId&&!t.variants.some(o=>o.pricingId===v.pricingId)?[{id:v.pricingId,i}]:[]);
      if(linked.length){
        const known=new Set((await pricingRecords(undefined,["variant"])).map(r=>r.id));
        if(linked.some(l=>!known.has(l.id)))throw Error("That costing no longer exists. Choose it again");
      }
    }
    if(f.has("start")){
      const [start,end]=["start","end"].map(k=>String(f.get(k)||""));
      if([start,end].some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)||start>end)
        throw Error("Check the contract dates");
      record.start=start;
      record.end=end;
    }
    record.place = String(f.get("place") || "")
      .trim()
      .slice(0, 80);
    record.region = String(f.get("region") || "")
      .trim()
      .slice(0, 60);
    const photos = Array.from(new Set(String(f.get("photos") || "").split(/\s+/).filter(Boolean)));
    if (
      !record.place ||
      !record.region ||
      photos.length > 30 ||
      photos.some(photo => !t.images.includes(photo) && !/^https:\/\/[^\s"'<>]+$/.test(photo))
    )
      throw Error("Check location and image");
    record.images = photos;
    if (f.get("action") === "copy") {
      record.slug = "group-" + crypto.randomUUID().replaceAll("-", "");
      delete record.source;
      record.bookingMethod="confirm";
      record.title = "Draft · " + record.title;
      await env
        .DB!.prepare(
          "INSERT INTO tour_programs(slug,record,actor) VALUES(?,?,?)",
        )
        .bind(record.slug, JSON.stringify(record), a.email)
        .run();
      redirect("/programs?saved=1&at=" + record.slug + "#" + record.slug);
    }
  }
  // A program with no confirmed rates stays a draft: publishing it is refused, and an edit never publishes it.
  if (!rated(record) && a.publish && f.has("published")) throw Error("Add confirmed rates before publishing. This program's rates are held.");
  // The web address can be changed; the earlier one then forwards to the new one.
  const address = a.edit ? String(f.get("address") || t.slug).trim().toLowerCase() : t.slug;
  if (address !== t.slug) {
    if (!/^[a-z0-9][a-z0-9-]{0,139}$/.test(address)) throw Error("The web address can use lowercase letters, numbers and hyphens only");
    const used = await env.DB!.prepare("SELECT 1 AS used FROM tour_programs WHERE slug=?1 UNION ALL SELECT 1 FROM website_content WHERE id='trip:'||?1").bind(address).first();
    if (used) throw Error("That web address is already used by another trip");
    record.slug = address;
  }
  // Agreed partner prices follow a renamed service or group size, in the same step as the program itself.
  const at=Number(f.get("revision"));
  const partnerPrices=services&&(services.moves.length||services.drops.length)?partnerPriceStatements(await partnerDB(),t.slug,at,services,a.email):[];
  const update = env
    .DB!.prepare(
      "UPDATE tour_programs SET slug=?,record=?,published=?,revision=revision+1,actor=?,updated=CURRENT_TIMESTAMP WHERE slug=? AND revision=?",
    )
    .bind(
      address,
      JSON.stringify(record),
      Number(
        rated(record) && (a.publish
          ? f.has("published")
          : published &&
              record.title === t.title &&
              record.description === t.description),
      ),
      a.email,
      t.slug,
      at,
    );
  const result = (await env.DB!.batch([...partnerPrices, update])).at(-1)!;
  if (!result.meta.changes) redirect("/programs?conflict=1");
  if (address !== t.slug) await env.DB!.batch(await moveStatements(env.DB!, "trip", t.slug, address, a.email));
  redirect("/programs?saved=1&at=" + address + "#" + address);
}
export default async function Library({
  searchParams,
}: {
  searchParams: Promise<{ panel?:string; region?:string; rates?:string; status?:string; q?: string; saved?: string; conflict?: string; page?: string; at?: string; catalog?: string; trip?: string; create?:string }>;
}) {
  const a = await access(),
    params = await searchParams;
  const links = a.sales || a.report || a.catalog ? await programTripLinks(env.DB!) : [];
  const all = await programs(true);
  const dates = a.sales ? await salesDates() : [];
  const state = (t:(typeof all)[number]) => t.end < dateTH() ? "Expired" : t.published && rated(t) ? "Published" : "Draft";
  const [docs,types]=a.catalog?await Promise.all([readDocs("trip"),tripTypes()]):[[],{} as Awaited<ReturnType<typeof tripTypes>>];
  const trips=docs.filter(d=>d.kind==="trip").map(d=>({revision:d.revision,data:d.data as Trip})).filter(d=>d.data?.slug);
  const category=(slug:string)=>TRIP_TYPE_LABEL[types[slug]]||"Unclassified";
  const rows:Offer[][]=all.map(t=>[{
   slug:t.slug,title:t.title,group:true,place:t.place,region:t.region,category:category(t.slug),state:state(t),
   method:rated(t)?"Group rates":"On request",booking:rated(t)&&t.published&&t.end>=dateTH()?methodsById[types[t.slug]==="standard"?t.bookingMethod||"confirm":"enquiry"]:"Not bookable",ready:rated(t),image:t.images[0],keywords:t.variants.map(v=>v.label).join(" "),
   summary:rated(t)?"From ฿"+retail(t).priceFrom.toLocaleString("en-GB")+" / person":""
  }]);
  const groups=new Map(rows.map(r=>[r[0].slug,r]));
  for(const {data:t} of trips){
   const offer:Offer={slug:t.slug,title:t.title,group:false,place:t.place,region:t.region,category:category(t.slug),state:t.published?"Published":"Hidden",
    method:t.pricing?.tiers?.length?"Group rates":t.rates?.length?"Traveller rates":t.priceFrom||t.options?.some(v=>v.price>0)?"Fixed price":"On request",booking:t.booking==="link"?"External link":t.booking==="enquiry"?"Request quotation":(t.minimum??1)>1?"Minimum group":"Online booking",
    ready:t.priceFrom>0||[...(t.rates||[]),...(t.options||[])].some(v=>v.price>0),image:t.images?.[0],keywords:t.kind,summary:t.priceFrom>0?"From ฿"+t.priceFrom.toLocaleString("en-GB"):""};
   const parent=groups.get(links.find(l=>l.trip===t.slug)?.program||"");
   if(parent)parent.push(offer);else rows.push([offer]);
  }
  rows.sort((a,b)=>a[0].title.localeCompare(b[0].title));
  const selected=all.find(t=>t.slug===params.at);
  const trip=!selected?trips.find(t=>t.data.slug===params.trip):undefined;
  const fresh=!selected&&!trip&&a.catalog&&a.draft&&params.create==="1";
  const slug=selected?.slug||trip?.data.slug||"";
  const offer=rows.flat().find(o=>o.slug===slug);const methods=offer?[offer.category,offer.method,offer.booking].join(" · "):"";
  const related=rows.find(r=>r.some(o=>o.slug===slug))?.map(({title,slug,group})=>({title,slug,group}));
  const keys=selected?programKeys(selected.slug,links):trip?[slug]:[];
  const reportType = a.report && slug ? (a.catalog?types:await tripTypes())[slug] : "";
  const calendar = a.report && slug ? reportDates(keys, reportType,
    selected || trip?.data.group, trip?.data.options || [], a.sales?dates:(await salesDates()).filter(d=>d.stage!=="draft")) : {};
  const initial=Object.fromEntries(["q","status","rates","region","page"].flatMap(k=>{const v=params[k as keyof typeof params];return typeof v==="string"&&v?[[k,v]]:[]}));
  const partners=async (key:string)=>{
    if(!a.owner)return null;
    if(selected)return <ProgramPartners key={key} program={selected}/>;
    const [{people},allowed]=await Promise.all([partnerCatalog(),rules()]);
    return <PartnerPanel action={updateAccess}><a href={"/programs/partners?view=rates&program="+encodeURIComponent(key)}>Manage partner rate agreements →</a><input type="hidden" name="inline" value="1"/><input type="hidden" name="slug" value={key}/><Selection saveProfile={saveProfile} people={people} saved={allowed.get(key)}/></PartnerPanel>
  };
  const projectIds=a.studio&&keys.length?(await env.DB!.prepare("SELECT DISTINCT project_id FROM project_trip_links WHERE trip_slug IN (SELECT value FROM json_each(?))").bind(JSON.stringify(keys)).all<{project_id:string}>()).results.map(row=>row.project_id):[];
  const partnerPanel=keys.length?await partners(selected?.slug||slug):null;
  const orders=a.bookings&&keys.length?(await env.DB!.prepare("SELECT id, trip_slug, travel_date, quantity, payment FROM website_orders WHERE trip_slug IN (SELECT value FROM json_each(?)) ORDER BY travel_date DESC").bind(JSON.stringify(keys)).all<{id:string;trip_slug:string;travel_date:string;quantity:number;payment:string}>()).results:undefined;
  return (
    <Home initialPage="Tour Programs"><div className="trip-work">
      <TripBar account={a.email} sales={a.sales}/>
      {((params.at||params.trip)&&!selected&&!trip)&&<p role="alert">This program is unavailable.</p>}
      {params.conflict && (
        <p role="alert">
          Another edit was saved. Reopen the program to review it.
        </p>
      )}
      {params.saved && <p>Saved · Published changes sync automatically.</p>}

      <Catalog partners={a.owner} rows={rows} account={a.email} create={a.catalog&&a.draft} initial={initial}/>
      {(trip||fresh)&&<ProgramRecord projectIds={projectIds} partners={partnerPanel} methods={methods} key={slug+"-"+trip?.revision} slug={slug} panel={params.panel} related={related}
        title={trip?.data.title||"New program"} place={trip?.data.place||""} state={trip?.data.published?"Published":"Hidden"}
        sales={a.sales} promos={a.promos} studio={a.studio} trips={keys} dates={dates.filter(d=>d.slug===slug)} orders={orders}
        trip={{data:trip?.data,fresh,revision:trip?.revision||0,edit:a.draft&&(a.publish||!trip?.data.published),publish:a.publish}}
        performance={a.report&&trip&&<Performance program={slug} trips={[]} calendar={calendar} standard={reportType==="standard"}/>}/>}
      {all.filter(t=>t===selected).map((t) => (
        <ProgramRecord footer={ <>
            {a.publish && (
              <label>
                <input
                  type="checkbox"
                  form="program-edit" name="published"
                  defaultChecked={t.published && rated(t)}
                  disabled={!rated(t)}
                />{" "}
                Published
              </label>
            )}
            {a.edit && !a.publish && (
              <p>Changes return this program to draft for Marketing review.</p>
            )}
            {(a.edit || a.publish || (a.configure&&types[t.slug]==="standard")) && <Button type="submit" form="program-edit">Save program</Button>}</>} projectIds={projectIds} partners={partnerPanel} methods={methods} rename={a.edit} key={t.slug+"-"+t.revision} slug={t.slug} title={t.title} place={t.place} state={state(t)} sales={a.sales} promos={a.promos} rules={a.owner?{policy:t.pricing}:undefined} studio={a.studio} panel={params.panel} related={related} trips={programKeys(t.slug,links)} dates={dates.filter(d=>programKeys(t.slug,links).includes(d.slug))}
          orders={orders?.filter(o=>programKeys(t.slug,links).includes(o.trip_slug))}
          performance={a.report && <Performance program={t.slug} trips={programKeys(t.slug, links).slice(1)} calendar={calendar} standard={reportType==="standard"} />}
          overview={<>
          <section className="pm-cover">
            {t.images[0] && <img src={t.images[0]} alt=""/>}
            <div>
              <small>{t.region} · {t.place}</small>
              <h3>{rated(t)?"From ฿"+retail(t).priceFrom.toLocaleString("en-GB")+" per person":"Rates pending"}</h3>
              <p>{t.variants.length} service {t.variants.length===1?"option":"options"} · {t.travelDays?.length??7} days a week</p>
              <p>{[t.start,t.end].map(d=>new Date(d+"T12:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"})).join(" – ")}</p>
              {state(t)==="Published" && <a target="_blank" rel="noreferrer" href={"/site/trips/p/"+t.slug}>View trip ↗</a>}
            </div>
          </section>
          <dl className="pm-facts">
            {orders&&<div><dt>Bookings</dt><dd>{orders.length}</dd></div>}
            <div><dt>Daily capacity</dt><dd>{t.dailyCap||"Unlimited"}</dd></div>
            <div><dt>Dates off</dt><dd>{t.offDates?.length||0}</dd></div>
            {a.sales&&<div><dt>Scheduled departures</dt><dd>{dates.filter(d=>keys.includes(d.slug)).length}</dd></div>}
          </dl>
          <div className="pm-classify">
          {a.configure&&<form action={classify} className="flex flex-wrap items-center gap-3">
            <input name="slug" type="hidden" value={t.slug}/>
            <input name="previous" type="hidden" value={types[t.slug]||""}/>
            <label>Trip type <select required name="type" defaultValue={types[t.slug]||""} className="rounded-lg border bg-background p-2">
              <option value="" disabled>Select trip type</option>
              {Object.entries(TRIP_TYPE_LABEL).map(([key,label])=><option key={key} value={key}>{label}</option>)}
            </select></label>
            <Button variant="outline">Save trip type</Button>
          </form>}
          <small>{state(t)==="Published"?"Saving updates the live trip.":"Publish with current rates to appear online."}</small></div>
          {a.catalog && programKeys(t.slug,links).slice(1).map(slug=><a key={slug} className="block underline" href={"/programs?trip="+encodeURIComponent(slug)}>Related trip · {slug.replaceAll("-"," ")}</a>)}
          </>}>
          <form id="program-edit" action={save} className="space-y-3">
          <details className="rate-sheet pm-availability space-y-3"><summary>Booking & availability · {t.travelDays?.length??7} days a week</summary>

            {types[t.slug]==="standard"?<>
              <div className="pm-schedule">
              <label className="block text-sm">Booking method
                <select name="method" defaultValue={t.bookingMethod||"confirm"} disabled={!a.configure}>
                  {Object.entries(methodsById).map(([id,label])=><option value={id} key={id}>{label}</option>)}
                </select>
              </label>
              <fieldset disabled={!a.configure} className="pm-days">
                <legend className="text-sm font-semibold">Weekly travel days</legend>
                <input type="hidden" name="schedule" value="1"/>
                <div className="flex flex-wrap gap-2">
                  {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map((name,i)=>{
                    const day=(i+1)%7;
                    return <label key={name} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 pm-weekday">
                      <input type="checkbox" name="travelDay" value={day} style={{width:16,height:16}} defaultChecked={t.travelDays?.includes(day)??true}/>{name}
                    </label>
                  })}
                </div>
                <p className="pm-hint">Select at least one day.</p>
              </fieldset>
              </div>
              <fieldset disabled={!a.configure} className="pm-limits">
                <input type="hidden" name="availability" value="1"/>

                  <OffDates initial={t.offDates??[]}/>
                    <label>Minimum advance notice (days)
                      <input type="number" min="1" max="3650" name="leadDays" placeholder="Next day" defaultValue={t.leadDays}/>
                    </label>
                    <label>Daily capacity across services
                      <input type="number" min="1" name="dailyCap" placeholder="No daily limit" defaultValue={t.dailyCap}/>
                    </label>
              </fieldset>
              <p className="text-sm text-muted-foreground">Use instant payment only for guaranteed dates. If payments are offline, bookings require confirmation.</p>
            </>:<p>Instant checkout requires a Standard trip. Manage dated departures separately.</p>}
          </details>
            <ProgramPricing costs={a.costs} about={{slug:t.slug,title:t.title,region:t.region,place:t.place}} defaultMarkup={a.owner?t.defaultMarkup:undefined} variants={retail(t).group!.variants} net={a.net?t.variants:undefined} owner={a.owner} initial={t.pricing} start={t.start} end={t.end}/>
            <div className="program-details space-y-3">
            <input type="hidden" name="slug" value={t.slug} />
            <input type="hidden" name="revision" value={t.revision} />
            <label className="pm-address">Web address · /trips/p/
              <input name="address" defaultValue={t.slug} maxLength={140} pattern="[a-z0-9][a-z0-9-]*" readOnly={!a.edit}/>
              <small>Previous links redirect automatically.</small>
            </label>
            <ItineraryEditor initial={t.description} edit={a.edit}/>
            <p className="pm-tags-label text-sm">Experiences detected on save</p>
            <div className="flex flex-wrap gap-2">{ACTIVITIES.filter(x=>activitiesOf(retail(t)).has(x.id)).map(x=><span className="rounded-full bg-muted px-3 py-1 text-sm" key={x.id}>{x.names.en}</span>)}</div>
            {a.owner && (
              <details className="pm-location">
                <summary className="cursor-pointer">
                  Location and photos
                </summary>
                {(["region", "place"] as const).map((k) => (
                  <label key={k} className="block">
                    {{region:"Region",place:"Destination"}[k]}
                    <input
                      className="w-full rounded border bg-transparent p-2"
                      name={k}
                      defaultValue={t[k]}
                    />
                  </label>
                ))}
                <label className="block">
                  Photo links, one on each line. The first is the cover.
                  <textarea className="w-full rounded border bg-transparent p-2" name="photos" rows={4} defaultValue={t.images.join("\n")}/>
                </label>
                <Button name="action" value="copy" variant="outline">
                  Copy to new draft
                </Button>
              </details>
            )}
            </div>

          </form>
        </ProgramRecord>
      ))}
    </div></Home>
  );
}
