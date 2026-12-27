// All amounts passed to the calculator are integer satang. Rules belong to an offer, never a booking.
export type Tier = {
  from: number;
  date: string;
  mode: "percent" | "price" | "quote" | "fixed";
  value: number;
};
export type Policy = {
  tiers: Tier[];
  specials?:{from:number;travel:string;percent:number}[];
  scheduledOnly?:boolean;
  cap: number;
  stack: boolean;
  floor: number;
};
export function validatePolicy(
  raw: unknown,
  limit = 20,
  mixed = false,
): Policy | undefined {
  if (raw == null) return;
  const p = raw as Policy;
  const money = (n: number) =>
    Number.isFinite(n) &&
    n >= 0 &&
    n <= 10000000 &&
    Math.round(n * 100) / 100 === n;
  if (
    !Array.isArray(p.tiers) ||
    !p.tiers.length ||
    p.tiers.length > 100 ||
    !money(p.cap) ||
    p.cap >= 100 ||
    !money(p.floor) ||
    typeof p.stack !== "boolean"
  )
    throw Error(
      "Set a maximum discount below 100%, a minimum price and at least one tier.",
    );
  const keys = new Set<string>();
  const tiers = p.tiers
    .map(({ from, date, mode, value }) => {
      if (
        !Number.isInteger(from) ||
        from < 1 ||
        from > limit ||
        typeof date !== "string" ||
        (date &&
          (!/^\d{4}-\d\d-\d\d$/.test(date) ||
            isNaN(Date.parse(date)) ||
            new Date(date).toISOString().slice(0, 10) !== date)) ||
        keys.has(date + ":" + from)
      )
        throw Error(
          "Use a unique starting group size for each date and a valid travel date.",
        );
      keys.add(date + ":" + from);
      if (
        !["fixed", "price", "percent", "quote"].includes(mode) ||
        !money(value) ||
        (mode === "percent" && value > p.cap) ||
        (mode === "price" && (mixed || value <= 0 || value < p.floor))
      )
        throw Error(
          "Check tier values and limits. Use percentages for traveller-type rates.",
        );
      return { from, date, mode, value };
    })
    .sort((a, b) => a.from - b.from);
  return { tiers, cap: p.cap, stack: p.stack, floor: p.floor };
}
export class QuoteRequired extends Error {
  constructor(public day = "") {
    super("Request a custom quotation for this group.");
  }
}
export function groupPrice(
  policy: Policy | undefined,
  date: string,
  count: number,
  base: number,
  mixed = false,
) {
  if (!policy) return;
  if (
    !Number.isSafeInteger(base) ||
    base < 1 ||
    !Number.isInteger(count) ||
    count < 1
  )
    throw new QuoteRequired();
  const specific = policy.tiers.filter((t) => t.date === date);
  const rows = specific.length ? specific : policy.tiers.filter((t) => !t.date);
  const tier = rows.filter((t) => t.from <= count).at(-1);
  if (tier?.mode === "quote") throw new QuoteRequired(date);
  const special=policy.specials?.find(s=>s.from<=count&&(!s.travel||s.travel===date));
  if(!special&&policy.scheduledOnly)return;
  const per = mixed ? base : Math.round(base / count);
  const units = mixed ? 1 : count;
  const factor = (pct: number) => 10000 - Math.round(pct * 100);
  const amount =
    special ? Math.ceil((per * factor(special.percent)) / 10000) * units :
    tier?.mode === "price"
      ? Math.round(tier.value * 100) * count
      : tier?.mode === "percent"
        ? Math.ceil((per * factor(tier.value)) / 10000) * units
        : base;
  const minimum = Math.max(
    Math.round(policy.floor * 100) * count,
    Math.ceil((per * factor(policy.cap)) / 10000) * units,
  );
  // Never raise a lower existing rate or silently exceed a Sales guardrail.
  if (amount > base || amount < minimum || amount < 1000)
    throw new QuoteRequired(date);
  const next = special ? undefined : rows.find((t) => t.from > count);
  const hint =
    next?.mode === "percent" &&
    tier?.mode !== "price" &&
    next.value > (tier?.mode === "percent" ? tier.value : 0) &&
    Math.ceil((per * factor(next.value)) / 10000) * units >= minimum
      ? { extra: next.from - count, percent: next.value }
      : undefined;
  return {
    amount,
    base,
    minimum,
    hint,
    stack: special ? false : policy.stack,
    save: base - amount,
    label:
      amount < base
        ? " · Group " + count + " · saved THB " + (base - amount) / 100
        : "",
  };
}
export function allowedTotal(
  deal: ReturnType<typeof groupPrice>,
  total: number,
) {
  return (
    !deal ||
    (total >= deal.minimum &&
      (!deal.save || deal.stack || total >= deal.amount))
  );
}

// Contract bands are exact, bounded rates. Optional promotions apply once, after markup.
export const retailRate = (net: number) => Math.round(net * 120) / 100;
export function contractPrice(
  v: { bands: string[]; prices: number[] },
  guests: number,
  day: string,
  policy?: Policy,
) {
  if (!Number.isSafeInteger(guests) || guests < 1) return;
  const index = v.bands.findIndex((b) => {
    const [from, to = from] = b.split("-").map(Number);
    return guests >= from && guests <= to;
  });
  const unit = Math.round(v.prices[index] * 100);
  if (
    !Number.isSafeInteger(unit) ||
    unit <= 0 ||
    !Number.isSafeInteger(unit * guests)
  )
    return;
  const base = unit * guests;
  const deal = groupPrice(policy, day, guests, base);
  return { index, amount: deal?.amount ?? base, deal };
}

export type Availability={travelDays?:number[];offDates?:string[];leadDays?:number;dailyCap?:number};
export function earliestDay(today:string,leadDays=1){
  return new Date(Date.parse(today)+Math.max(1,leadDays)*86400000).toISOString().slice(0,10);
}
export function runsOn(trip:{group?:Availability},date:string,today?:string){
  if(trip.group?.offDates?.includes(date) || (today && date<earliestDay(today,trip.group?.leadDays)))return false;
  const days=trip.group?.travelDays;
  return !days || days.includes(new Date(date).getUTCDay());
}
