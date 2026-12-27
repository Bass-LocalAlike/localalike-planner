import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getRole } from "@/lib/access";
import { partnerDB, logChange, priceKey } from "@/lib/promotions/agreements";
import { rules } from "@/lib/promotions/channels";
import { programs, retail, dateTH } from "@/lib/website/programs";
import { listAffiliates } from "@/lib/promotions/affiliates";
import { PartnerGrid, type Grid } from "./partner-grid";

type Sheet = Awaited<ReturnType<typeof programs>>[number];
async function read(p: Sheet) {
  return (await grids([p]))[0];
}
async function grids(sheets: Sheet[], org?: string): Promise<Grid[]> {
  const scope = org ? "org IN (?, 'Preferred')" : "slug=?";
  const keyValue = org || sheets[0].slug;
  const db = await partnerDB();
  const allowed = await rules();
  const [accounts, plans, overrides] = await Promise.all([
    db
      .prepare(
        `SELECT a.email,a.audience,n.name,d.organization,d.contact,t.plan,t.promo FROM tour_partners a
 LEFT JOIN reseller_names n ON n.email=a.email LEFT JOIN partner_directory d ON d.account=a.email
 LEFT JOIN partner_terms t ON t.org=a.email WHERE a.expires>=? AND a.audience IN ('Hotel','Partner') ${org ? "AND a.email=?" : ""} ORDER BY a.email`,
      )
      .bind(dateTH(), ...(org ? [org] : []))
      .all<{
        email: string;
        audience: string;
        name: string;
        organization: string;
        contact: string;
        plan: string;
        promo: number;
      }>(),
    db
      .prepare(
        `SELECT slug,org,service,band,net FROM partner_prices WHERE ${scope}`,
      )
      .bind(keyValue)
      .all<{
        slug: string;
        org: string;
        service: string;
        band: string;
        net: number;
      }>(),
    db
      .prepare(
        `SELECT slug,org,service,band,net FROM program_partner_net WHERE ${scope}`,
      )
      .bind(keyValue)
      .all<{
        slug: string;
        org: string;
        service: string;
        band: string;
        net: number;
      }>(),
  ]);
  return sheets.map((p) => {
    const saved = allowed.get(p.slug);
    const index = (rows: typeof plans.results) =>
      new Map(
        rows
          .filter((r) => r.slug === p.slug)
          .map((r) => [priceKey(r.org, r.service, r.band), r.net]),
      );
    const rates = index(plans.results),
      local = index(overrides.results),
      pub = retail(p).group!.variants;
    const bands = p.variants.flatMap((v, j) =>
      v.bands.flatMap((b, i) =>
        v.prices[i] > 0
          ? [
              {
                service: v.label,
                band: b,
                base: Math.round(v.prices[i] * 100),
                retail: Math.round(pub[j].prices[i] * 100),
              },
            ]
          : [],
      ),
    );
    return {
      slug: p.slug,
      revision: p.revision,
      bands,
      all: !saved,
      rows: accounts.results.map((a) => {
        const plan = a.plan || "Standard",
          key = plan === "Preferred" ? "Preferred" : a.email;
        return {
          email: a.email,
          title: a.organization || a.name || a.contact || a.audience,
          ready: !!a.name,
          plan,
          promo: a.promo || 0,
          on: !saved || saved.includes(a.email),
          rates: bands.map((b) => ({
            inherited:
              plan === "Standard"
                ? b.base
                : (rates.get(priceKey(key, b.service, b.band)) ?? b.base),
            override: local.get(priceKey(a.email, b.service, b.band)) ?? null,
          })),
        };
      }),
    };
  });
}
async function save(
  previous: Grid,
  next: { all: boolean; rows: { on: boolean; prices: (number | null)[] }[] },
) {
  "use server";
  const user = await getChatGPTUser();
  if (!user || (await getRole(user.email)) !== "owner")
    throw Error("Owner required");
  const p = (await programs(true)).find((x) => x.slug === previous.slug);
  if (!p) throw Error("Program missing");
  const current = await read(p);
  if (JSON.stringify(current) !== JSON.stringify(previous))
    return { error: "Rates or permissions changed. Reload before saving." };
  const db = await partnerDB(),
    edits: {
      org: string;
      service: string;
      band: string;
      net: number | null;
    }[] = [];
  const access = await rules(),
    prior = access.get(p.slug);
  const allowed = new Set(prior || []);
  let accessChanged = current.all !== next.all;
  if (typeof next.all !== "boolean" || next.rows.length !== current.rows.length)
    throw Error("Invalid change");
  for (const [i, r] of current.rows.entries()) {
    const edit = next.rows[i];
    if (
      typeof edit.on !== "boolean" ||
      (next.all && !edit.on) ||
      edit.prices.length !== current.bands.length
    )
      throw Error("Invalid row");
    if (r.on !== edit.on) accessChanged = true;
    if (edit.on) allowed.add(r.email);
    else allowed.delete(r.email);
    for (const [k, b] of current.bands.entries()) {
      const net = edit.prices[k];
      if (net === r.rates[k].override) continue;
      if (
        net !== null &&
        (!Number.isSafeInteger(net) ||
          net <= 0 ||
          net > Math.round((b.retail * (10000 - r.promo)) / 10000))
      )
        return {
          error: "Net must be positive and no higher than the client price.",
        };
      edits.push({ org: r.email, service: b.service, band: b.band, net });
    }
  }
  const batch = [];
  if (accessChanged) {
    if (!prior && !next.all)
      for (const a of await listAffiliates())
        if (a.status === "approved") allowed.add("aff:" + a.code);
    batch.push(
      next.all
        ? db.prepare("DELETE FROM channel_rules WHERE slug=?").bind(p.slug)
        : db
            .prepare(
              "INSERT OR REPLACE INTO channel_rules(slug,allowed) VALUES(?,?)",
            )
            .bind(p.slug, JSON.stringify([...allowed])),
    );
  }
  if (edits.length) {
    const data = JSON.stringify(edits);
    batch.push(
      db
        .prepare(
          `DELETE FROM program_partner_net WHERE slug=? AND (org,service,band) IN (SELECT json_extract(value,'$.org'),json_extract(value,'$.service'),json_extract(value,'$.band') FROM json_each(?))`,
        )
        .bind(p.slug, data),
      db
        .prepare(
          `INSERT INTO program_partner_net SELECT json_extract(value,'$.org'),?,json_extract(value,'$.service'),json_extract(value,'$.band'),json_extract(value,'$.net') FROM json_each(?) WHERE json_extract(value,'$.net') IS NOT NULL`,
        )
        .bind(p.slug, data),
    );
  }
  if (batch.length)
    await db.batch([
      ...batch,
      logChange(p.slug, user.email, "program-partners", {
        edits,
        allowed: accessChanged ? (next.all ? "all" : [...allowed]) : undefined,
      }),
    ]);
  return { grid: await read(p) };
}
export async function ProgramPartners({ program }: { program: Sheet }) {
  return <PartnerGrid initial={await read(program)} save={save} />;
}

async function requireOwner() {
  const user = await getChatGPTUser();
  if (!user || (await getRole(user.email)) !== "owner")
    throw Error("Owner required");
}
export async function catalogue(email: string) {
  "use server";
  await requireOwner();
  if (!email) throw Error("Missing partner");
  const sheets = await programs(true);
  const data = await grids(sheets, email);
  return sheets
    .map((p, i) => ({
      title: p.title || p.slug,
      published: p.published,
      grid: data[i],
    }))
    .filter((x) => x.grid.rows.length)
    .sort((a, b) => a.title.localeCompare(b.title));
}
export async function saveProgramme(
  previous: Grid,
  on: boolean,
  prices: (number | null)[],
) {
  "use server";
  await requireOwner();
  const p = (await programs(true)).find((x) => x.slug === previous.slug);
  if (!p) return { error: "Program removed. Reload to refresh." };
  const current = await read(p);
  const email = previous.rows[0]?.email;
  const project = (g: Grid) => ({
    ...g,
    rows: g.rows.filter((r) => r.email === email),
  });
  if (!email || JSON.stringify(project(current)) !== JSON.stringify(previous))
    return { error: "Rates or permissions changed. Reload before saving." };
  const result = await save(current, {
    all: current.all && on,
    rows: current.rows.map((r) =>
      r.email === email
        ? { on, prices }
        : { on: r.on, prices: r.rates.map((x) => x.override) },
    ),
  });
  return result.grid ? { grid: project(result.grid) } : { error: result.error };
}
