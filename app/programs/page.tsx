import Home from "@/app/page";
import {ProgramRecord, TripBar} from "./workspace";
import { salesDates } from "@/lib/projects/trip-links-store";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getPermissions, getRole } from "@/lib/access";
import { canView, canEdit } from "@/lib/page-permissions";
import { env } from "cloudflare:workers";
import { programs, retail, dateTH, rated, type Program } from "@/lib/website/programs";
import type { Trip } from "@/lib/website/model";
import { DraftError, draftProgramFromTrip } from "@/lib/programs/program-drafts";
import { moveStatements } from "@/lib/website/slug-moves";
import { redirect, notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { pageWindow } from "@/lib/list-pager";
import { Performance } from "@/app/performance/panel";
import { LinkError, programKeys, SLUG } from "@/lib/programs/program-trip-links";
import { linkProgramTrip, programTripLinks, unlinkProgramTrip, websiteTrips } from "@/lib/programs/program-trip-links-store";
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
    // Linking a website trip to a program: program library editors or Sales pipeline editors.
    link: owner || canEdit(p, "operations.bookings") || canEdit(p, "sales.pipeline"),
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
  redirect("/programs#partners");
}
async function linkTrip(f: FormData) {
  "use server";
  const a = await access();
  if (!a.link) notFound();
  const program = String(f.get("program") || ""), trip = String(f.get("trip") || "");
  try {
    if (f.get("action") === "unlink") await unlinkProgramTrip(env.DB!, program, trip);
    else await linkProgramTrip(env.DB!, program, trip, a.email);
  } catch (e) {
    if (e instanceof LinkError) redirect("/programs?linkError=" + encodeURIComponent(e.message) + "&at=" + encodeURIComponent(program) + "#" + program);
    throw e;
  }
  redirect("/programs?at=" + encodeURIComponent(program) + "#" + program);
}
/**
 * A new draft program from a website trip's own content: title, place, itinerary, cover and dated options. It has no
 * rates: they are held until confirmed, so it cannot be published or quoted, and nothing new appears on the website.
 * One draft per website trip. The trip itself is not changed or linked.
 */
async function draftFromTrip(f: FormData) {
  "use server";
  const a = await access();
  if (!a.owner) notFound();
  const slug = String(f.get("trip") || ""), fail = (message: string) => redirect("/programs?draftError=" + encodeURIComponent(message) + "#new-draft");
  if (!SLUG.test(slug)) fail("Choose a website trip.");
  const row = await env.DB!.prepare("SELECT data_json FROM website_content WHERE id=?").bind("trip:" + slug).first<{ data_json: string }>();
  if (!row) fail("Choose a website trip.");
  let record: Program | null = null, problem = "";
  try { record = draftProgramFromTrip(JSON.parse(row!.data_json) as Trip, await programs(true), "group-" + crypto.randomUUID().replaceAll("-", "")); }
  catch (e) { if (!(e instanceof DraftError)) throw e; problem = e.message; }
  if (!record) return fail(problem);
  await env.DB!.prepare("INSERT INTO tour_programs(slug,record,published,actor) VALUES(?,?,0,?)").bind(record.slug, JSON.stringify(record), a.email).run();
  redirect("/programs?saved=1&at=" + record.slug + "#" + record.slug);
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
    record.images = photo ? [photo] : [];
    if (f.get("action") === "copy") {
      record.slug = "group-" + crypto.randomUUID().replaceAll("-", "");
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
  searchParams: Promise<{ status?:string; q?: string; saved?: string; conflict?: string; page?: string; at?: string; linkError?: string; draftError?: string }>;
}) {
  const a = await access(),
    params = await searchParams,
    q = String(params.q || "")
      .trim()
      .toLowerCase();
  const [links, siteTrips] = a.sales || a.report || a.link ? await Promise.all([programTripLinks(env.DB!), websiteTrips(env.DB!)]) : [[], []];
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
      <TripBar sales={a.sales} />
      <form className="trip-controls">
        <input aria-label="Search programs" type="search" name="q" placeholder="Search programs or destinations" defaultValue={q}/>
        <select name="status" aria-label="Program status" defaultValue={params.status||""}><option value="">All statuses</option>{["Draft","Published","Expired"].map(v=><option key={v}>{v}</option>)}</select>
        <Button>Search</Button>
        <a href="/programs">Reset</a>
        <a href="/site/trips?kind=Group%20Tour" target="_blank" rel="noreferrer">Group tours ↗</a>
      </form>
      {params.conflict && (
        <p role="alert">
          Another edit was saved. Reopen the program to review it.
        </p>
      )}
      {params.saved && <p>Saved · Website updates within a minute.</p>}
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
      {a.owner && (
        <details id="new-draft" className="rounded-xl border p-4" open={!!params.draftError}>
          <summary className="cursor-pointer">New draft program from a website trip</summary>
          <p className="my-2 text-sm">Copies the trip’s title, place, itinerary, cover and option dates into an unpublished program. Rates stay to be confirmed, so it cannot be published or quoted. The website trip is not changed or linked.</p>
          <form action={draftFromTrip} className="flex flex-wrap items-center gap-2">
            <select name="trip" aria-label="Website trip to copy" required defaultValue="">
              <option value="" disabled>Choose a website trip</option>
              {siteTrips.map((s) => <option key={s} value={s}>{s.replaceAll("-", " ")}</option>)}
            </select>
            <Button variant="outline">Create draft</Button>
          </form>
          {params.draftError && <p role="alert">{params.draftError}</p>}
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
            {t.published && (
              <a target="_blank" href={"/site/trips/p/" + t.slug}>
                View trip ↗
              </a>
            )}
          </div>
          {(a.report || a.link) && (() => {
            const linked = programKeys(t.slug, links).slice(1), free = siteTrips.filter((s) => !links.some((l) => l.trip === s));
            return (
              <section className="my-2 text-sm" aria-label="Website trips linked to this program">
                <b>Website trips: </b>
                {linked.length ? linked.map((s) => (
                  <span key={s} className="mr-2 inline-flex items-center gap-1 rounded border px-2">
                    {s.replaceAll("-", " ")}
                    {a.link && (
                      <form action={linkTrip} className="inline">
                        <input type="hidden" name="program" value={t.slug} /><input type="hidden" name="trip" value={s} />
                        <button name="action" value="unlink" aria-label={"Unlink " + s} className="underline">Unlink</button>
                      </form>
                    )}
                  </span>
                )) : <span>Not linked</span>}
                {a.link && free.length > 0 && (
                  <form action={linkTrip} className="mt-1 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="program" value={t.slug} />
                    <select name="trip" aria-label={"Website trip to link to " + t.title} required defaultValue="">
                      <option value="" disabled>Choose a website trip</option>
                      {free.map((s) => <option key={s} value={s}>{s.replaceAll("-", " ")}</option>)}
                    </select>
                    <Button size="sm" variant="outline" name="action" value="link">Link</Button>
                  </form>
                )}
                {params.linkError && params.at === t.slug && <p role="alert">{params.linkError}</p>}
              </section>
            );
          })()}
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
      {!list.length && <p>No matching programs. <a href="/programs">Clear filters</a></p>}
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
