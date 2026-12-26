import Link from "next/link";
import { Selection } from "./selection";
import {
  rules,
  setRule,
  hotelSales,
  saveName,
  approveDate,
  verifyHotel,
} from "@/lib/promotions/channels";
import { listAffiliates } from "@/lib/promotions/affiliates";
import { programs } from "@/lib/website/programs";
import { readDocs } from "@/lib/website/store";
import type { Trip } from "@/lib/website/model";
import Home from "@/app/sales/sales-shell";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getRole } from "@/lib/access";
import { env } from "cloudflare:workers";
import { dateTH } from "@/lib/website/programs";
import { redirect, notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import AffiliatesPanel from "@/app/promotions/affiliates-panel";
import "@/app/commerce/commerce.css";
import "@/app/promotions/promotions.css";
export const dynamic = "force-dynamic";
async function access() {
  const user = await getChatGPTUser();
  if (!user) redirect("/sign-in?callbackUrl=/programs/partners");
  if ((await getRole(user.email)) !== "owner") notFound();
  return { owner: true, email: user.email };
}
async function catalog() {
  const [sheets, docs, people, creators] = await Promise.all([
    programs(true),
    readDocs("trip"),
    env
      .DB!.prepare("SELECT email FROM tour_partners WHERE expires>=?")
      .bind(dateTH())
      .all<{ email: string }>(),
    listAffiliates(),
  ]);
  return {
    items: [
      ...sheets,
      ...docs.filter((d) => d.kind === "trip").map((d) => d.data as Trip),
    ].sort((a, b) => a.title.localeCompare(b.title)),
    people: [
      ...people.results.map((p) => ({
        id: p.email,
        label: "Reseller · " + p.email,
      })),
      ...creators
        .filter((c) => c.status === "approved")
        .map((c) => ({ id: "aff:" + c.code, label: "Affiliate · " + c.name })),
    ],
  };
}
async function update(f: FormData) {
  "use server";
  await access();
  const { items, people } = await catalog(),
    slug = String(f.get("slug")),
    ids = f.getAll("person").map(String);
  if (
    !items.some((i) => i.slug === slug) ||
    ids.some((id) => !people.some((p) => p.id === id))
  )
    throw Error("Refresh partner access");
  await setRule(slug, f.has("all") ? null : ids);
  redirect("/programs/partners?view=access&saved=" + encodeURIComponent(slug));
}
async function verify(f: FormData) {
  "use server";
  const a = await access();
  if (f.get("availability")) await approveDate(String(f.get("id")), a.email);
  else if (f.get("name"))
    await saveName(String(f.get("email")), String(f.get("name")));
  else if (
    !f.has("confirmed") ||
    !(await verifyHotel(
      String(f.get("id")),
      a.email,
      String(f.get("receipt") || ""),
      Math.round(Number(f.get("amount")) * 100),
    ))
  )
    redirect("/programs/partners?error=verify");
  redirect("/programs/partners");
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
  redirect("/programs/partners");
}
export default async function Partners({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string;
    saved?: string;
    error?: string;
    program?: string;
  }>;
}) {
  const a = await access();
  const { view, saved, program } = await searchParams,
    affiliates = view === "affiliates";
  const options = view === "access" ? await catalog() : null,
    allowed = options ? await rules() : null;
  const selected =
    options?.items.find((i) => i.slug === (program || saved)) ||
    options?.items[0];
  const sales = options || affiliates ? [] : await hotelSales();
  const grants =
    !options && !affiliates && a.owner
      ? (
          await env
            .DB!.prepare(
              "SELECT email,audience,expires,(SELECT name FROM reseller_names n WHERE n.email=tour_partners.email) AS name FROM tour_partners ORDER BY email",
            )
            .all<{
              email: string;
              name: string;
              audience: string;
              expires: string;
            }>()
        ).results
      : [];
  return (
    <Home initialPage="Tour Programs">
      <section className="mx-auto max-w-6xl space-y-5 p-4">
        <Link prefetch={false} href="/programs">← Programs</Link>
        <h1 className="text-2xl font-semibold">Partners</h1>
        <nav className="flex flex-wrap gap-2">
          {["Resellers", "Affiliates", "Program access"].map((label, i) => (
            <Link prefetch={false} scroll={false}
              key={label}
              className={
                "rounded-lg px-4 py-2 " +
                ((options ? 2 : affiliates ? 1 : 0) === i
                  ? "bg-blue-600 text-white"
                  : "bg-muted")
              }
              href={
                i === 2
                  ? "/programs/partners?view=access"
                  : i
                    ? "/programs/partners?view=affiliates"
                    : "/programs/partners"
              }
            >
              {label}
            </Link>
          ))}
        </nav>
        {options && allowed && selected ? (
          <article className="rounded-xl border p-5">
            <form className="flex flex-wrap gap-3">
              <input type="hidden" name="view" value="access" />
              <select
                className="min-w-0 max-w-full rounded-lg border bg-background p-2"
                aria-label="Program"
                name="program"
                defaultValue={selected.slug}
              >
                {options.items.map((i) => (
                  <option key={i.slug} value={i.slug}>
                    {i.title} · {i.slug}
                  </option>
                ))}
              </select>
              <Button variant="outline">Open program</Button>
            </form>
            <form
              action={update}
              key={selected.slug + JSON.stringify(allowed.get(selected.slug))}
              className="mt-5"
            >
              <h2 className="mb-3 text-lg">{selected.title}</h2>
              <input type="hidden" name="slug" value={selected.slug} />
              <Selection
                people={options.people}
                saved={allowed.get(selected.slug)}
              />
              <Button>Save access</Button>
              {saved === selected.slug && (
                <span role="status"> Access saved</span>
              )}
            </form>
          </article>
        ) : affiliates ? (
          <div className="cm pr">
            <a href="https://www2.localalike.com/my-trips?view=affiliate">
              Creator dashboard ↗
            </a>
            <AffiliatesPanel />
          </div>
        ) : (
          <>
            {a.owner && (
              <>
                <h2 className="font-semibold">
                  Hotel bookings · {sales.length}
                </h2>
                {(await searchParams).error && (
                  <p role="alert">
                    Check the receipt, amount and booking status.
                  </p>
                )}
                {sales.map((o) => (
                  <article key={o.id} className="rounded-xl border p-4">
                    <strong>
                      {o.hotel} · {o.ref}
                    </strong>
                    <p>
                      {o.guest} · {o.title} · {o.service} · {o.day} · {o.guests}{" "}
                      guests · ฿{(o.net * o.guests) / 100}
                    </p>
                    {o.receipt ? (
                      <p>Verified · {o.receipt}</p>
                    ) : !o.available ? (
                      <form action={verify}>
                        <input type="hidden" name="id" value={o.id} />
                        <Button name="availability" value="yes">
                          Confirm availability
                        </Button>
                      </form>
                    ) : (
                      <form
                        action={verify}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <input type="hidden" name="id" value={o.id} />
                        <input
                          className="rounded border p-2"
                          required
                          name="receipt"
                          placeholder="Unique transfer reference"
                        />
                        <input
                          className="rounded border p-2"
                          required
                          type="number"
                          step="0.01"
                          name="amount"
                          placeholder="Received THB"
                        />
                        <label>
                          <input required type="checkbox" name="confirmed" />{" "}
                          Net payment verified
                        </label>
                        <Button>Confirm booking</Button>
                      </form>
                    )}
                  </article>
                ))}
                <details open id="partners" className="rounded-xl border p-4">
                  <summary className="cursor-pointer">
                    Reseller access · {grants.length}
                  </summary>
                  <p className="my-3">
                    Hotels and travel partners sign in with an approved Google
                    account to see net prices.
                  </p>
                  <input
                    aria-label="Share link"
                    readOnly
                    className="w-full bg-transparent"
                    value="https://office.localalike.com/partner-rates"
                  />
                  {grants.map((g) => (
                    <form
                      action={verify}
                      key={g.email}
                      className="my-3 flex flex-wrap items-center gap-2"
                    >
                      {g.email}
                      <input type="hidden" name="email" value={g.email} />
                      <input
                        className="rounded border p-2"
                        name="name"
                        required
                        defaultValue={g.name || ""}
                        placeholder="Guest-facing hotel name"
                      />
                      <Button>Save name</Button>
                    </form>
                  ))}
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
              </>
            )}
          </>
        )}
      </section>
    </Home>
  );
}
