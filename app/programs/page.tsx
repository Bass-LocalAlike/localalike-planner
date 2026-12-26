import GroupPricing from "./group-pricing";
import {validatePolicy} from "@/lib/website/group-price";
import Home from "@/app/page";
import {ProgramRecord, TripBar} from "./workspace";
import { salesDates } from "@/lib/projects/trip-links-store";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getPermissions, getRole } from "@/lib/access";
import { canView, canEdit } from "@/lib/page-permissions";
import { env } from "cloudflare:workers";
import { programs, retail, dateTH, rated, type Program } from "@/lib/website/programs";
import WebsiteManager from "@/app/website/website-manager";
import { moveStatements } from "@/lib/website/slug-moves";
import { redirect, notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { pageWindow } from "@/lib/list-pager";
import { Performance } from "@/app/performance/panel";
import { programKeys } from "@/lib/programs/program-trip-links";
import { programTripLinks } from "@/lib/programs/program-trip-links-store";
export const dynamic = "force-dynamic";
async function access() {
  const user = await getChatGPTUser();
  if (!user) redirect("/sign-in?callbackUrl=/programs");
  const email = user.email,
    p = await getPermissions(email),
    owner = (await getRole(email)) === "owner";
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
    bookings: owner || (canView(p,"sales.pipeline") && canView(p,"website.bookings")),
    studio: owner || canView(p,"marketing.content_studio"),
    edit: owner || canEdit(p, "operations.bookings"),
    publish: owner || canEdit(p, "marketing.website"),
    net: owner || canView(p, "finance.budgets"),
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
async function manage(f: FormData) {
  "use server";
  const a = await access();
  if (!a.owner) notFound();
  const email = String(f.get("email")).toLowerCase().trim(),
    type = String(f.get("type")),
    expires = String(f.get("expires"));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw Error("Invalid email");
  if (type === "Remove")
    await env
      .DB!.prepare("DELETE FROM tour_partners WHERE email=?")
      .bind(email)
      .run();
  else if (
    ["Hotel", "Partner"].includes(type) &&
    /^\d{4}-\d\d-\d\d$/.test(expires) &&
    expires >= dateTH() &&
    expires <= "2027-10-31"
  )
    await env
      .DB!.prepare("INSERT OR REPLACE INTO tour_partners VALUES (?,?,?)")
      .bind(email, type, expires)
      .run();
  else throw Error("Check expiry");
  redirect("/programs?catalog=groups#partners");
}
async function save(f: FormData) {
  "use server";
  const a = await access(),
    t = (await programs(true)).find((x) => x.slug === f.get("slug"));
  if (!t || (!a.edit && !a.publish)) notFound();
  const { published, revision, ...record } = t;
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
    for (const [i, v] of record.variants.entries()) {
      v.prices = v.prices.map((_, j) => {
        const price = Number(f.get("net-" + i + "-" + j));
        if (!Number.isSafeInteger(price) || price < 1 || price > 500000)
          throw Error("Check contract prices");
        return price;
      });
    }
    record.place = String(f.get("place") || "")
      .trim()
      .slice(0, 80);
    record.region = String(f.get("region") || "")
      .trim()
      .slice(0, 60);
    const photo = String(f.get("photo") || "").trim();
    if (
      !record.place ||
      !record.region ||
      (photo && !/^https:\/\/[^\s"'<>]+$/.test(photo))
    )
      throw Error("Check location and image");
    record.images = photo ? [photo,...record.images.slice(1)] : record.images.slice(1);
    if (f.get("action") === "copy") {
      record.slug = "group-" + crypto.randomUUID().replaceAll("-", "");
      delete record.source;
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
  const result = await env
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
      Number(f.get("revision")),
    )
    .run();
  if (!result.meta.changes) redirect("/programs?conflict=1");
  if (address !== t.slug) await env.DB!.batch(await moveStatements(env.DB!, "trip", t.slug, address, a.email));
  redirect("/programs?saved=1&at=" + address + "#" + address);
}
export default async function Library({
  searchParams,
}: {
  searchParams: Promise<{ status?:string; q?: string; saved?: string; conflict?: string; page?: string; at?: string; catalog?: string; trip?: string; create?:string }>;
}) {
  const a = await access(),
    params = await searchParams,
    q = String(params.q || "")
      .trim()
      .toLowerCase();
  const showTrips = a.catalog && params.catalog!=="groups"&&!params.at&&!params.page&&!params.q&&!params.status&&!params.saved&&!params.conflict;
  const nav = a.catalog && <nav className="trip-tabs" aria-label="Program type">
    <a href="/programs" aria-current={showTrips?"page":undefined}>Trips</a>
    <a href="/programs?catalog=groups" aria-current={!showTrips?"page":undefined}>Group programs & rates</a>
  </nav>;
  if (showTrips) {
    return <Home initialPage="Tour Programs"><div className="trip-work">
      <TripBar sales={a.sales}/>{nav}
      <WebsiteManager view="trip" canEdit={a.draft} catalog={{publish:a.publish,trip:params.trip,create:params.create==="1"}}/>
    </div></Home>;
  }
  const links = a.sales || a.report || a.catalog ? await programTripLinks(env.DB!) : [];
  const all = await programs(true);
  const dates = a.sales ? await salesDates() : [];
  const state = (t:(typeof all)[number]) => t.end < dateTH() ? "Expired" : t.published && rated(t) ? "Published" : "Draft";
  const list = all.filter((t) => (!params.status || params.status===state(t)) &&
    (t.title + " " + t.place).toLowerCase().includes(q),
  );
  // After a save, `at` finds the page that holds the saved program.
  const at = params.at ? list.findIndex((t) => t.slug === params.at) : -1,
    view = pageWindow(list.length, at >= 0 ? Math.floor(at / 20) : Number(params.page) - 1),
    to = (page: number) => "/programs?" + new URLSearchParams({ ...(q ? { q } : {}), ...(params.status?{status:params.status}:{}), page: String(page + 1) });
  const keys=[...new Set(list.slice(view.start,view.end).flatMap(t=>programKeys(t.slug,links)))];
  const orders=a.bookings&&keys.length?(await env.DB!.prepare("SELECT id, trip_slug, travel_date, quantity, payment FROM website_orders WHERE trip_slug IN (SELECT value FROM json_each(?)) ORDER BY travel_date DESC").bind(JSON.stringify(keys)).all<{id:string;trip_slug:string;travel_date:string;quantity:number;payment:string}>()).results:undefined;
  const grants = a.owner
    ? (
        await env
          .DB!.prepare(
            "SELECT email,audience,expires FROM tour_partners ORDER BY email",
          )
          .all<{ email: string; audience: string; expires: string }>()
      ).results
    : [];
  return (
    <Home initialPage="Tour Programs"><div className="trip-work">
      <TripBar sales={a.sales} />{nav}
      <form className="trip-controls"><input type="hidden" name="catalog" value="groups"/>
        <input aria-label="Search programs" type="search" name="q" placeholder="Search programs or destinations" defaultValue={q}/>
        <select name="status" aria-label="Program status" defaultValue={params.status||""}><option value="">All statuses</option>{["Draft","Published","Expired"].map(v=><option key={v}>{v}</option>)}</select>
        <Button>Search</Button>
        <a href="/programs?catalog=groups">Reset</a>
        <a href="/site/trips?kind=Group%20Tour" target="_blank" rel="noreferrer">Group tours ↗</a>
      </form>
      {params.conflict && (
        <p role="alert">
          Another edit was saved. Reopen the program to review it.
        </p>
      )}
      {params.saved && <p>Saved · Published changes sync automatically.</p>}
      {a.owner && (
        <details id="partners" className="rounded-xl border p-4">
          <summary className="cursor-pointer">
            Partner access · {grants.length}
          </summary>
          <p className="my-3">
            Both types can view the same discounted catalog. Google sign-in
            required.
          </p>
          <input
            aria-label="Share link"
            readOnly
            className="w-full bg-transparent"
            value="https://planner.localalike.com/partner-rates"
          />
          {grants.map((g) => (
            <form
              className="flex flex-wrap items-center gap-2"
              action={manage}
              key={g.email}
            >
              <input type="hidden" name="email" value={g.email} />
              {g.email} · {g.audience} · {g.expires}
              <Button variant="outline" name="type" value="Remove">
                Revoke
              </Button>
            </form>
          ))}
          <form action={manage} className="mt-3 flex flex-wrap gap-3">
            <input
              className="rounded border bg-transparent p-2"
              type="email"
              name="email"
              required
              placeholder="Partner email"
            />
            <select name="type" aria-label="Account type">
              <option>Hotel</option>
              <option>Partner</option>
            </select>
            <input
              type="date"
              aria-label="Access until"
              name="expires"
              min={dateTH()}
              max="2027-10-31"
              required
            />
            <Button>Grant access</Button>
          </form>
        </details>
      )}
      <small>{list.length} programs · THB per person</small>
      {list.slice(view.start, view.end).map((t) => (
        <ProgramRecord key={t.slug} slug={t.slug} title={t.title} place={t.place} state={state(t)} image={t.images[0]} rates={rated(t)} sales={a.sales} studio={a.studio} autoOpen={params.at===t.slug} trips={programKeys(t.slug,links)} dates={dates.filter(d=>programKeys(t.slug,links).includes(d.slug))}
          orders={orders?.filter(o=>programKeys(t.slug,links).includes(o.trip_slug))}
          performance={a.report && <Performance program={t.slug} trips={programKeys(t.slug, links).slice(1)} />}
          overview={<>
          <div className="my-4 flex flex-wrap gap-3">
            {t.images[0] && (
              <img
                src={t.images[0]}
                alt=""
                loading="lazy"
                className="h-24 w-36 rounded-xl object-cover"
              />
            )}
            {t.start} – {t.end}{" "}
            {state(t)==="Published" && (
              <a target="_blank" href={"/site/trips/p/" + t.slug}>
                View trip ↗
              </a>
            )}
          </div>
          <p className="text-sm">{state(t)==="Published" ? "Website updates automatically when you save." : "Only published programs with current rates appear on the website."}</p>
          {a.catalog && programKeys(t.slug,links).slice(1).map(slug=><a key={slug} className="block underline" href={"/programs?trip="+encodeURIComponent(slug)}>Related trip · {slug.replaceAll("-"," ")}</a>)}
          </>} pricing={<>
          {!rated(t) && (
            <p className="my-3 text-sm">Rates to be confirmed. Not for sale, not quoted and not on the website until rates are confirmed and it is published.</p>
          )}
          {retail(t).group!.variants.map((v, i) => (
            <section key={i} className="my-3">
              <p>{v.label}</p>
              <div className="flex flex-wrap gap-2">
                {v.bands.map((b, j) => (
                  <div key={b} className="rounded-lg border p-2 text-sm">
                    {b} pax
                    <br />
                    <b>฿{v.prices[j]}</b>
                    {a.net && (
                      <>
                        <br />
                        Net ฿{t.variants[i].prices[j]}
                      </>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
          </>}>
          <form action={save} className="space-y-3">
            {a.owner&&<GroupPricing initial={t.pricing}/>}
            <input type="hidden" name="slug" value={t.slug} />
            <input type="hidden" name="revision" value={t.revision} />
            <input
              aria-label="Title"
              name="title"
              className="w-full rounded border bg-transparent p-2"
              defaultValue={t.title}
              readOnly={!a.edit}
            />
            <label className="block text-sm">
              Web address: /trips/p/
              <input
                name="address"
                className="mt-1 w-full rounded border bg-transparent p-2"
                defaultValue={t.slug}
                maxLength={140}
                pattern="[a-z0-9][a-z0-9-]*"
                readOnly={!a.edit}
              />
              <span className="text-xs text-muted-foreground">Lowercase letters, numbers and hyphens. If you change it, the earlier address forwards to the new one.</span>
            </label>
            <textarea
              aria-label="Itinerary"
              className="w-full rounded border bg-transparent p-3"
              rows={8}
              name="description"
              defaultValue={t.description}
              readOnly={!a.edit}
            />
            {a.owner && (
              <details>
                <summary className="cursor-pointer">
                  Location, cover and contract prices
                </summary>
                {(["region", "place", "photo"] as const).map((k) => (
                  <label key={k} className="block">
                    {k}
                    <input
                      className="w-full rounded border bg-transparent p-2"
                      name={k}
                      defaultValue={k === "photo" ? t.images[0] : t[k]}
                    />
                  </label>
                ))}
                {t.variants.map((v, i) => (
                  <section key={i}>
                    <p>{v.label}</p>
                    <div className="flex flex-wrap gap-2">
                      {v.prices.map((p, j) => (
                        <label key={j}>
                          {v.bands[j]} pax
                          <input
                            className="block w-24 rounded border bg-transparent p-2"
                            name={"net-" + i + "-" + j}
                            type="number"
                            min={1}
                            max={500000}
                            required
                            defaultValue={p}
                          />
                        </label>
                      ))}
                    </div>
                  </section>
                ))}
                <p>
                  Public prices include a 20% markup. Copy to keep the same
                  service options and group sizes.
                </p>
                <Button name="action" value="copy" variant="outline">
                  Copy to new draft
                </Button>
              </details>
            )}
            {a.publish && (
              <label>
                <input
                  type="checkbox"
                  name="published"
                  defaultChecked={t.published && rated(t)}
                  disabled={!rated(t)}
                />{" "}
                Published ·{" "}
              </label>
            )}
            {a.edit && !a.publish && (
              <p>Changes return this program to draft for Marketing review.</p>
            )}
            {(a.edit || a.publish) && <Button>Save program</Button>}
          </form>
        </ProgramRecord>
      ))}
      {!list.length && <p>No matching programs. <a href="/programs?catalog=groups">Clear filters</a></p>}
      {view.pages > 1 && (
        <nav aria-label="Pages of programs" className="flex items-center justify-end gap-3 text-sm">
          <span className="mr-auto">{view.from}–{view.to} of {list.length}</span>
          {view.page > 0 && <a className="rounded-lg border px-3 py-2" href={to(view.page - 1)}>Previous</a>}
          <span>Page {view.page + 1} / {view.pages}</span>
          {view.page < view.pages - 1 && <a className="rounded-lg border px-3 py-2" href={to(view.page + 1)}>Next</a>}
        </nav>
      )}
    </div></Home>
  );
}
