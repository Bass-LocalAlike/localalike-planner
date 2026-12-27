import {
  agreement,
  partnerDB,
  priceKey,
  logChange,
} from "@/lib/promotions/agreements";
import { partner, programs, retail } from "@/lib/website/programs";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getRole } from "@/lib/access";
import { redirect, notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
async function save(f: FormData) {
  "use server";
  const user = await getChatGPTUser();
  if (!user || (await getRole(user.email)) !== "owner") notFound();
  const org = String(f.get("org")),
    plan = String(f.get("plan")),
    slug = String(f.get("slug"));
  if (
    !(await partner(org)) ||
    !["Standard", "Preferred", "Custom"].includes(plan)
  )
    notFound();
  const db = await partnerDB();
  const back =
    "/programs/partners?" +
    new URLSearchParams({ view: "rates", org, program: slug });
  if (f.has("assign")) {
    await db.batch([
      db
        .prepare(
          "INSERT INTO partner_terms(org,plan) VALUES(?,?) ON CONFLICT(org) DO UPDATE SET plan=excluded.plan",
        )
        .bind(org, plan),
      logChange(org, user.email, "plan", plan),
    ]);
  } else {
    const p = (await programs(true)).find((x) => x.slug === slug);
    if (
      !p ||
      String(p.revision) !== f.get("revision") ||
      (await agreement(org)).plan !== plan ||
      plan === "Standard"
    )
      redirect(back + "&error=stale");
    const key = plan === "Preferred" ? "Preferred" : org;
    if (key === "Preferred" && !f.has("shared"))
      redirect(back + "&error=shared");
    const rows: { service: string; band: string; net: number }[] = [];
    const publicRates = retail(p).group!.variants;
    for (const [j, v] of p.variants.entries())
      for (const [i, band] of v.bands.entries()) {
        if (!v.prices[i]) continue;
        const value = f.get(j + "-" + i);
        if (value === "") continue;
        const net = Math.round(Number(value) * 100);
        if (
          !value ||
          !Number.isSafeInteger(net) ||
          net < 1 ||
          net > Math.round(publicRates[j].prices[i] * 100)
        )
          redirect(back + "&error=rate");
        rows.push({ service: v.label, band, net });
      }
    const json = JSON.stringify(rows);
    await db.batch([
      db
        .prepare("DELETE FROM partner_prices WHERE org=? AND slug=?")
        .bind(key, slug),
      db
        .prepare(
          "INSERT INTO partner_prices SELECT ?,?,json_extract(value,'$.service'),json_extract(value,'$.band'),json_extract(value,'$.net') FROM json_each(?)",
        )
        .bind(key, slug, json),
      logChange(key, user.email, "rates", { slug, rows }),
    ]);
  }
  redirect(back + "&saved=rates");
}
export async function Contracts({
  people,
  org,
  slug,
  error,
  saved,
}: {
  people: { email: string; name: string | null }[];
  org?: string;
  slug?: string;
  error?: string;
  saved?: string;
}) {
  const items = await programs(true),
    account = people.find((g) => g.email === org) || people[0],
    p = items.find((x) => x.slug === slug) || items[0];
  if (!account || !p)
    return <p>Add an active reseller and a program to set rates.</p>;
  const t = await agreement(account.email),
    pub = retail(p).group!.variants;
  const original = (
    await (
      await partnerDB()
    )
      .prepare(
        "SELECT service,band,net FROM partner_prices WHERE org=? AND slug=?",
      )
      .bind(t.plan === "Preferred" ? "Preferred" : account.email, p.slug)
      .all<{ service: string; band: string; net: number }>()
  ).results;
  const planRates = new Map(
    original.map((r) => [priceKey(p.slug, r.service, r.band), r.net]),
  );
  const hidden = (
    <>
      <input type="hidden" name="org" value={account.email} />
      <input type="hidden" name="slug" value={p.slug} />
    </>
  );
  return (
    <section className="space-y-4 rounded-2xl border p-4">
      <h2 className="text-lg font-semibold">Rate agreements</h2>
      <a
        className="underline"
        href={"/programs?at=" + encodeURIComponent(p.slug) + "&panel=Partners"}
      >
        View program overrides →
      </a>
      <p>Program overrides take priority over these agreement rates.</p>
      <form className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="view" value="rates" />
        <label className="grid min-w-0 flex-1 gap-1 basis-60">
          Partner
          <select
            className="w-full rounded-full border bg-background p-3"
            name="org"
            defaultValue={account.email}
          >
            {people.map((g) => (
              <option key={g.email} value={g.email}>
                {g.name} · {g.email}
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 flex-1 gap-1 basis-60">
          Program
          <select
            className="w-full rounded-full border bg-background p-3"
            name="program"
            defaultValue={p.slug}
          >
            {items.map((x) => (
              <option key={x.slug} value={x.slug}>
                {x.title}
              </option>
            ))}
          </select>
        </label>
        <Button>Open agreement</Button>
      </form>
      <p className="break-all font-semibold">
        {account.name || account.email} · {t.plan} · Client discount{" "}
        {t.promo / 100}%
      </p>
      {error && (
        <p role="alert">
          Refresh the agreement and check the net price against retail.
        </p>
      )}
      {saved === "rates" && <p role="status">Agreement saved</p>}
      <form
        key={account.email + t.plan}
        action={save}
        className="flex flex-wrap gap-3"
      >
        {hidden}
        <select
          className="rounded-full border bg-background p-2"
          aria-label="Plan for all programs"
          name="plan"
          defaultValue={t.plan}
        >
          <option>Standard</option>
          <option>Preferred</option>
          <option>Custom</option>
        </select>
        <Button name="assign" value="yes">
          Apply to all programs
        </Button>
      </form>
      <p>
        Standard uses program defaults. Preferred shares one rate sheet. Custom
        applies only to this partner. Blank prices use defaults. Existing
        bookings keep their agreed rates.
      </p>
      <form
        key={account.email + t.plan + p.slug}
        action={save}
        className="space-y-3"
      >
        {hidden}
        <input type="hidden" name="revision" value={p.revision} />
        <input type="hidden" name="plan" value={t.plan} />
        <h3 className="font-semibold">{p.title} · THB per person</h3>
        {p.variants.map((v, j) => (
          <fieldset
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
            key={j}
          >
            <legend>{v.label}</legend>
            {v.bands.map((b, i) =>
              v.prices[i] > 0 ? (
                <label
                  className="grid min-w-0 gap-1 rounded-xl bg-muted p-3"
                  key={b}
                >
                  {b} guests · Retail ฿{pub[j].prices[i]} · Default ฿
                  {v.prices[i]}
                  {t.plan !== "Standard" && (
                    <input
                      type="number"
                      step=".01"
                      min=".01"
                      max={pub[j].prices[i]}
                      className="w-full rounded-full border bg-background p-2"
                      name={j + "-" + i}
                      placeholder={"Default ฿" + v.prices[i]}
                      defaultValue={
                        (planRates.get(priceKey(p.slug, v.label, b)) || 0) /
                          100 || ""
                      }
                    />
                  )}
                </label>
              ) : null,
            )}
          </fieldset>
        ))}
        {t.plan === "Preferred" && (
          <label className="flex items-center gap-2">
            <input required type="checkbox" name="shared" />
            Change this program for every Preferred partner
          </label>
        )}
        {t.plan !== "Standard" && <Button>Save {t.plan} prices</Button>}
      </form>
    </section>
  );
}
