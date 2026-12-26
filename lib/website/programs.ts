import {groupPrice,type Policy} from "./group-price";
import { env } from "cloudflare:workers";
import type { Trip } from "./model";
export type Variant = { label: string; bands: string[]; prices: number[] };
export type Program = Pick<
  Trip,
  "slug" | "title" | "place" | "region" | "description" | "images"
> & { pricing?:Policy; variants: Variant[]; start: string; end: string; source?: string };
/** Whether a program has confirmed rates. A draft made from a website trip has none: its rates are held until confirmed. */
export const rated = (p: Pick<Program, "variants">) =>
  p.variants.some((v) => v.prices.some((x) => x > 0));
export const dateTH = () =>
  new Date(Date.now() + 25200000).toISOString().slice(0, 10);
export async function partner(email: string) {
  return env
    .DB!.prepare(
      "SELECT audience FROM tour_partners WHERE email=? AND expires>=? AND audience IN ('Hotel','Partner')",
    )
    .bind(email.toLowerCase(), dateTH())
    .first<{ audience: string }>();
}
export async function programs(staff = false) {
  const rows = await env
    .DB!.prepare(
      "SELECT record,revision,published FROM tour_programs " +
        (staff ? "" : "WHERE published=1 ") +
        "ORDER BY slug",
    )
    .all<{ record: string; revision: number; published: number }>();
  return rows.results
    .map((r) => ({
      ...(JSON.parse(r.record) as Program),
      revision: r.revision,
      published: !!r.published,
    }))
    // The public site never lists a program without confirmed rates, even if it was marked published.
    .filter((p) => staff || (p.end >= dateTH() && rated(p)));
}
export function retail(p: Program): Trip {
  const variants = p.variants.map((v) => ({
    label: v.label,
    bands: v.bands,
    prices: v.prices.map((x) => Math.round(x * 120) / 100),
  }));
  return {
    ...(p.pricing?{pricing:p.pricing}:{}),
    slug: p.slug,
    title: p.title,
    place: p.place,
    region: p.region,
    description: p.description,
    images: p.images,
    kind: "Group Tour",
    options: [],
    optionName: "",
    priceFrom: rated(p) ? Math.min(...variants.flatMap((v) => v.prices)) : 0,
    currency: "THB",
    bookingUrl: "",
    booking: "enquiry",
    perPerson: true,
    published: true,
    order: 100,
    group: { variants, start: p.start, end: p.end },
  };
}
export function groupQuote(
  t: Trip,
  option: string,
  guests: number,
  day: string,
) {
  if (
    !t.group ||
    day < t.group.start ||
    day > t.group.end ||
    !/^\d+$/.test(option) ||
    !Number.isInteger(guests)
  )
    return;
  const v = t.group.variants[Number(option)];
  if (!v) return;
  const i = v.bands.findIndex((b) => {
    const [a, z = a] = b.split("-").map(Number);
    return a <= guests && guests <= z;
  });
  if (i < 0 || !(v.prices[i] > 0)) return;
  const base=Math.round(v.prices[i]*100)*guests;
  const deal=groupPrice(t.pricing,day,guests,base);
  return {
    ...(deal?{deal}:{}),
    amount: deal?.amount??base,
    label: v.label + " · THB " + (deal?deal.amount/guests/100:v.prices[i]) + " per person"+(deal?.label||""),
  };
}
