import { catalogue, saveProgramme } from "./program-partners";
import { Contracts } from "./contracts";
import { ApiAccess } from "./api-access";
import { partnerDB, revoke } from "@/lib/promotions/agreements";
import "./directory.css";
import { Directory } from "./directory";
import "../program-design.css";
import { catalog, update, saveProfile } from "./access";
import Link from "next/link";
import { Selection } from "./selection";
import {
  rules,
  hotelSales,
  saveName,
  approveDate,
  verifyHotel,
} from "@/lib/promotions/channels";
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
    redirect("/programs/partners?error=verify#hotel-sales");
  redirect(
    f.get("name")
      ? "/programs/partners?saved=reseller"
      : "/programs/partners#hotel-sales",
  );
}
async function manage(f: FormData) {
  "use server";
  const a = await access();
  if (!a.owner) notFound();
  const email = String(f.get("email")).toLowerCase().trim(),
    type = String(f.get("type")),
    expires = String(f.get("expires"));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw Error("Invalid email");
  if (
    type !== "Remove" &&
    (await (await partnerDB())
      .prepare("SELECT 1 FROM partner_members WHERE email=?")
      .bind(email)
      .first())
  )
    throw Error(
      "Already on an organization team. Manage sales from its organization.",
    );
  if (type === "Remove") await revoke(email, a.email);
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
  redirect("/programs/partners?saved=reseller");
}
export default async function Partners({
  searchParams,
}: {
  searchParams: Promise<{
    org?: string;
    view?: string;
    saved?: string;
    error?: string;
    program?: string;
    tab?: string;
    partner?: string;
    errors?: string;
  }>;
}) {
  const a = await access();
  const { org, view, saved, program, error, tab, partner, errors } = await searchParams,
    affiliates = view === "affiliates";
  const options = view === "access" ? await catalog() : null,
    allowed = options ? await rules() : null;
  const selected =
    options?.items.find((i) => i.slug === (program || saved)) ||
    options?.items[0];
  const sales = options || affiliates ? [] : await hotelSales();
  const db = await partnerDB();
  const grants =
    !options && !affiliates && a.owner
      ? (
          await db
            .prepare(
              "SELECT email,audience,expires,(SELECT organization FROM partner_directory WHERE account=tour_partners.email) AS organization,(SELECT count(*) FROM partner_members WHERE org=tour_partners.email) AS teammates,(SELECT name FROM reseller_names n WHERE n.email=tour_partners.email) AS name FROM tour_partners ORDER BY email",
            )
            .all<{
              email: string;
              name: string;
              organization: string | null;
              teammates: number;
              audience: string;
              expires: string;
            }>()
        ).results
      : [];
  return (
    <Home initialPage="Tour Programs">
      <section className="mx-auto w-full max-w-7xl min-w-0 space-y-4 p-4">
        <Link prefetch={false} href="/programs">
          ← Programs
        </Link>
        <h1 className="text-2xl font-semibold">Program partners</h1>
        <nav
          aria-label="Partner management"
          className="flex flex-wrap gap-1 rounded-xl border bg-muted p-1 text-sm font-medium"
        >
          {["Resellers", "Affiliates", "Program access", "Rate agreements", "API"].map(
            (label, i) => (
              <Link
                prefetch={false}
                scroll={false}
                key={label}
                aria-current={
                  (view === "api" ? 4 : view === "rates" ? 3 : options ? 2 : affiliates ? 1 : 0) ===
                  i
                    ? "page"
                    : undefined
                }
                className={
                  "rounded-lg px-3 py-2 " +
                  ((view === "api" ? 4 : view === "rates" ? 3 : options ? 2 : affiliates ? 1 : 0) ===
                  i
                    ? "bg-background text-foreground shadow-sm"
                    : "bg-muted")
                }
                href={
                  i === 4
                    ? "/programs/partners?view=api"
                    : i === 3
                    ? "/programs/partners?view=rates"
                    : i === 2
                      ? "/programs/partners?view=access"
                      : i
                        ? "/programs/partners?view=affiliates"
                        : "/programs/partners"
                }
              >
                {label}
              </Link>
            ),
          )}
        </nav>
        {view === "api" ? (
          <ApiAccess
            tab={tab}
            partner={partner}
            errors={errors}
            resellers={grants
              .filter((g) => g.expires >= dateTH())
              .map((g) => ({ email: g.email, name: g.organization || g.name || g.email }))}
          />
        ) : view === "rates" ? (
          <Contracts
            org={org}
            people={grants.filter((g) => g.expires >= dateTH())}
            slug={program}
            error={error}
            saved={saved}
          />
        ) : options && allowed && selected ? (
          <article className="rounded-xl border p-5">
            <form key={selected.slug} className="flex flex-wrap gap-3">
              <input type="hidden" name="view" value="access" />
              <select
                className="flex-auto min-w-0 max-w-full rounded-lg border bg-background p-2"
                aria-label="Program"
                name="program"
                defaultValue={selected.slug}
              >
                {options.items.map((i) => (
                  <option key={i.slug} value={i.slug}>
                    {i.title} · {i.slug} ·{" "}
                    {allowed.has(i.slug)
                      ? allowed.get(i.slug)?.length
                        ? "Selected partners"
                        : "Direct only"
                      : "All approved"}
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
                saveProfile={saveProfile}
                people={options.people}
                saved={allowed.get(selected.slug)}
              />
              <Button>Save access</Button>
              {saved === selected.slug && (
                <span role="status"> Access saved</span>
              )}
            </form>
          </article>
        ) : options ? (
          <p>No programs available.</p>
        ) : affiliates ? (
          <div className="cm pr">
            <a href="https://www.localalike.com/my-trips?view=affiliate">
              Creator dashboard ↗
            </a>
            <AffiliatesPanel />
          </div>
        ) : (
          <>
            {a.owner && (
              <>
                {saved === "reseller" && <p role="status">Reseller updated.</p>}
                <Directory
                  catalogue={catalogue}
                  saveProgramme={saveProgramme}
                  today={dateTH()}
                  manage={manage}
                  verify={verify}
                  grants={grants.map((g) => ({
                    ...g,
                    pending: sales.filter(
                      (o) => o.email === g.email && !o.receipt,
                    ).length,
                  }))}
                />
                <h2
                  id="hotel-sales"
                  className="scroll-mt-20 border-t pt-4 font-semibold"
                >
                  Partner bookings · {sales.filter((o) => !o.receipt).length}{" "}
                  pending
                </h2>
                {!sales.length && (
                  <p className="text-sm text-muted-foreground">
                    Partner bookings will appear here for availability and
                    payment checks.
                  </p>
                )}
                {sales.length === 200 && (
                  <small>Showing up to 200 bookings, pending first.</small>
                )}
                {error && (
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
                    {o.agent && (
                      <p className="break-all">
                        Booked by {o.agent} · Client ฿{Number(o.client) / 100} ·{" "}
                        {o.collected ? "Collected" : "Collection unreported"}
                        {o.transfer && " · Transfer reference " + o.transfer}
                      </p>
                    )}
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
              </>
            )}
          </>
        )}
      </section>
    </Home>
  );
}
