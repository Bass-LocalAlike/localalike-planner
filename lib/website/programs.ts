import {runsOn} from "./group-price";
import {contractPrice,retailRate,type Policy} from "./group-price";
import { env } from "cloudflare:workers";
import type { Trip } from "./model";
export type Variant = { staffConfirmation?: boolean; label: string; bands: string[]; prices: number[]; retailSatang?:number[]; /** The Products & Pricing variant that holds this service's costs. Never sent to the website. */ pricingId?:string };
export type Program = Pick<
  Trip,
  "slug" | "title" | "place" | "region" | "description" | "images"
> & import("./group-price").Availability & { defaultMarkup?:number; bookingMethod?:"confirm"|"instant"|"enquiry"; pricing?:Policy; variants: Variant[]; start: string; end: string; source?: string };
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
  // Trip classification belongs to Sales. Missing classification must never enable payment.
  const types = new Map<string,string>();
  if(!staff){
    const saved=await env.DB!.prepare("SELECT trip_slug,type FROM trip_types").all<{trip_slug:string;type:string}>().catch(()=>null);
    for(const row of saved?.results||[]) types.set(row.trip_slug,row.type);
  }
  return rows.results
    .map((r) => {
      const program=JSON.parse(r.record) as Program;
      return {
      ...program,
      ...(!staff?{classification:types.get(program.slug)||"unknown"}:{}),
      revision: r.revision,
      published: !!r.published,
    };})
    // The public site never lists a program without confirmed rates, even if it was marked published.
    .filter((p) => staff || (p.end >= dateTH() && rated(p)));
}
export function retail(p: Program & {classification?:string}): Trip {
  const method=p.classification==="private"||p.classification==="join"||p.bookingMethod==="enquiry"?"enquiry":p.bookingMethod==="instant"&&p.classification==="standard"?"instant":"confirm";
  const variants = p.variants.map((v) => ({
    label: v.label,
    ...(v.staffConfirmation ? {staffConfirmation:true} : {}),
    bands: v.bands,
    prices: v.prices.map((net,j)=>v.retailSatang?.[j] ? v.retailSatang[j]/100 : retailRate(net)),
  }));
  return {
    ...(p.pricing?{pricing:p.pricing}:{}),
    slug: p.slug,
    title: p.title,
    place: p.place,
    region: p.region,
    description: p.description,
    images: p.images,
    kind: p.classification==="private"?"Private tour":p.classification==="join"?"Join tour":"Standard trip",
    options: [],
    optionName: "",
    priceFrom: rated(p) ? Math.min(...variants.flatMap((v) => v.prices)) : 0,
    currency: "THB",
    bookingUrl: "",
    booking: method==="instant"?"online":"enquiry",
    perPerson: true,
    published: true,
    order: 100,
    group: { ...(p.classification==="standard"?{travelDays:p.travelDays,offDates:p.offDates,leadDays:p.leadDays,dailyCap:p.dailyCap}:{}), method, variants, start: p.start, end: p.end },
  };
}
export function groupQuote(
  t: Trip,
  option: string,
  guests: number,
  day: string,
  today=dateTH(),
) {
  if (
    !t.group ||
    !runsOn(t,day,today) || day < t.group.start ||
    day > t.group.end ||
    !/^\d+$/.test(option) ||
    !Number.isInteger(guests)
  )
    return;
  const v = t.group.variants[Number(option)];
  if (!v) return;
  const result=contractPrice(v,guests,day,t.pricing);
  if(!result)return;
  const {index:i,deal,amount}=result;
  return {
    ...(deal?{deal}:{}),
    amount,
    label: v.label + " · THB " + (deal?deal.amount/guests/100:v.prices[i]) + " per person"+(deal?.label||""),
  };
}
