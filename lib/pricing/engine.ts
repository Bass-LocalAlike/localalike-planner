// The one calculation used everywhere: cost editor, price matrix, simulator, quotations, project budgets, server validation and tests.
// Pure functions with no imports, so the browser preview and the authoritative server save run the same code.
// Amounts are held to 4 decimals with decimal (not binary) rounding. null always means "not known", never zero.

export const METHODS = {
  tier: "Bundled cost per person, by group size", person: "Per person", paying: "Per paying person", trip: "Per trip", group: "Per group", vehicle: "Per vehicle", room: "Per room, per night", night: "Per night", day: "Per day",
  meal: "Per meal, per person", activity: "Per activity", hour: "Per hour", km: "Per kilometre", capacity: "Per unit, when full add another", percent: "Percentage of other costs", fixed: "Fixed amount", manual: "Quantity entered by hand",
} as const;
export type Method = keyof typeof METHODS;
export const PEOPLE = { adult: "Paying adults", child: "Children", free: "Free places", leader: "Tour leaders", guide: "Guides", driver: "Drivers", staff: "Staff" } as const;
export type Who = keyof typeof PEOPLE;
export const TRAVELLERS: Who[] = ["adult", "child", "free"];
/** How a price for a range such as 10–14 is worked out from itemised costs. */
export const BASES = { highest: "Highest cost in the range", min: "Smallest group in the range", max: "Largest group in the range", at: "A chosen group size" } as const;
export type Basis = keyof typeof BASES;
export type Tier = { id: string; label: string; min: number; max: number; at?: number; basis?: Basis };
export type CostLine = {
  id: string; name: string; category: string; method: Method; rate: number | null; currency?: string; /** THB for one unit of the currency. */ fx?: number;
  quantity?: number; times?: number; capacity?: number; minimum?: number; /** Cost per person for each tier id. */ tiers?: Record<string, number | null>;
  /** Who this cost is counted for. Empty = travellers. */ who?: Who[]; /** One free for every n counted. */ freeEvery?: number;
  minPax?: number; maxPax?: number; onlyTiers?: string[]; /** Price books this cost belongs to. Empty = all. */ books?: string[];
  off?: boolean; /** Part of the bundled cost: shown for reconciliation, counted only once the bundle is switched off. */ part?: boolean;
  paidBy?: "company" | "customer" | "complimentary"; community?: string; supplier?: string; expires?: string; taxIncluded?: boolean; note?: string;
};
export type Policy = {
  /** Profit added on cost, 0.3 = 30%. Ignored when targetMargin is set. */ markup: number | null; /** Gross profit ÷ net sales. */ targetMargin?: number | null;
  vat: number | null; round: number | null; roundMode?: "up" | "nearest" | "none"; /** Added on the base price for this price book, 0.1 = 10%. */ uplift: number | null;
  commission?: number | null; minimumPrice?: number | null; serviceFee?: number | null; withholding?: number | null; /** Below this gross margin a price needs approval. */ approvalMargin?: number | null; /** Largest discount without approval. */ maxDiscount?: number | null;
};
export type Trip = {
  pax: number; free?: number; children?: number; leaders?: number; guides?: number; drivers?: number; staff?: number; days?: number; nights?: number; tier?: Tier; book?: string;
  discount?: { kind: "percent" | "amount"; value: number } | null; /** Price per paying person entered by hand. */ override?: number | null; date?: string;
};
export type Step = { key: string; label: string; rule: string; value: number | null; unit: "THB" | "%" };
export type LineResult = { id: string; name: string; category: string; method: Method; units: number | null; unitLabel: string; rate: number | null; total: number | null; why: string; skipped: boolean };
export type Result = {
  pax: number; paying: number; lines: LineResult[]; cost: number | null; costPerPerson: number | null; fixed: number; stepped: number; variable: number; bundled: number; vehicles: number;
  /** Before rounding, before VAT. */ sell: number | null; vatAdded: number | null; base: number | null; /** Per paying person, VAT included, before discount. */ list: number | null; price: number | null; total: number | null; discount: number | null; vat: number | null; net: number | null; commission: number | null;
  profit: number | null; /** Profit ÷ cost. The source sheets label this "Profit Margin %". */ markupOnCost: number | null; /** Profit ÷ net sales. */ grossMargin: number | null;
  withheld: number | null; received: number | null; community: number | null; steps: Step[]; warnings: string[]; blocked: string[];
};

/** Decimal rounding: 1.005 → 1.01, never 1.00, because the shift happens on the decimal text. */
const dec = (n: number, d: number) => { if (!Number.isFinite(n)) return n; const s = Number(Math.abs(n).toPrecision(14)) + ""; const v = s.includes("e") ? Math.round(Math.abs(n) * 10 ** d) / 10 ** d : Number(Math.round(Number(s + "e" + d)) + "e-" + d); return n < 0 ? -v || 0 : v; };
export const r4 = (n: number) => dec(n, 4);
export const r2 = (n: number) => dec(n, 2);
/** Same as the sheets' CEILING. */
export const roundTo = (n: number, step: number, mode: "up" | "nearest" | "none" = "up") => { if (!step || mode === "none") return r4(n); const q = dec(n / step, 8); return r4((mode === "up" ? Math.ceil(q) : Math.round(q)) * step); };
export const known = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const WHOLE = new Intl.NumberFormat("en-US"), CENTS = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); // Kept: making one for every figure was most of the calculation time.
const money = (n: number) => (Number.isInteger(n) ? WHOLE : CENTS).format(n);
const pct = (n: number) => `${r4(n * 100)}%`;

export function tierFor(tiers: Tier[], pax: number): Tier | undefined { return tiers.find((t) => pax >= t.min && pax <= t.max); }
/** Overlaps, gaps and reversed ranges, in words. */
export function tierProblems(tiers: Tier[]): string[] {
  const out: string[] = [], s = [...tiers].sort((a, b) => a.min - b.min);
  s.forEach((t, i) => { if (!Number.isInteger(t.min) || !Number.isInteger(t.max) || t.min < 1 || t.max < t.min) out.push(`${t.label || "A group size"} is not a valid range.`); const p = s[i - 1]; if (p && t.min <= p.max) out.push(`${p.label} and ${t.label} overlap.`); else if (p && t.min > p.max + 1) out.push(`No price covers ${p.max + 1}${t.min - 1 > p.max + 1 ? "–" + (t.min - 1) : ""} people.`); });
  return out;
}
const heads = (l: CostLine, t: Trip) => {
  const n: Record<Who, number> = { adult: Math.max(0, t.pax - (t.free || 0) - (t.children || 0)), child: t.children || 0, free: t.free || 0, leader: t.leaders || 0, guide: t.guides || 0, driver: t.drivers || 0, staff: t.staff || 0 };
  const c = (l.who?.length ? l.who : TRAVELLERS).reduce((a, w) => a + (n[w] || 0), 0); return l.freeEvery && l.freeEvery > 1 ? c - Math.floor(c / l.freeEvery) : c;
};
export const applies = (l: CostLine, t: Trip) => !l.off && (!l.minPax || t.pax >= l.minPax) && (!l.maxPax || t.pax <= l.maxPax) && (!l.onlyTiers?.length || (!!t.tier && l.onlyTiers.includes(t.tier.id))) && (!l.books?.length || !t.book || l.books.includes(t.book));

export function costLine(l: CostLine, t: Trip): LineResult {
  const times = l.times ?? 1, q = l.quantity ?? 1, cap = l.capacity || 0, days = t.days ?? 1, nights = t.nights ?? Math.max(0, days - 1), n = heads(l, t), out = (units: number | null, unitLabel: string, rate: number | null, total: number | null, why: string, skipped = false): LineResult => ({ id: l.id, name: l.name, category: l.category, method: l.method, units, unitLabel, rate, total, why, skipped });
  if (!applies(l, t)) return out(0, "", l.rate, 0, "Does not apply to this group size", true);
  if (l.paidBy === "customer") return out(null, "", l.rate, 0, "Paid by the customer", false);
  if (l.paidBy === "complimentary") return out(null, "", l.rate, 0, "No charge", false);
  let units: number | null = null, label = "", why = "", rate = l.method === "tier" ? (t.tier && l.tiers ? l.tiers[t.tier.id] ?? null : null) : l.rate;
  if (known(rate) && l.currency && l.currency !== "THB") { if (!known(l.fx) || l.fx <= 0) { why = `No exchange rate for ${l.currency}`; rate = null; } else rate = r4(rate * l.fx); }
  const full = (what: string) => { if (cap > 0) return Math.ceil(n / cap); why = `Set how many people one ${what} takes`; return null; };
  switch (l.method) {
    case "tier": units = t.pax; label = "people"; if (!known(rate)) why ||= "No recorded cost for this group size"; break;
    case "person": units = n * q * times; label = "people"; break;
    case "paying": units = (t.pax - (t.free || 0)) * q * times; label = "paying"; break;
    case "meal": units = n * times; label = "meals"; break;
    case "trip": case "group": case "activity": units = q * times; label = l.method === "activity" ? "activities" : l.method + "s"; break;
    case "manual": units = q * times; label = "units"; break;
    case "hour": units = q * times; label = "hours"; break;
    case "km": units = q * times; label = "km"; break;
    case "day": units = q * days; label = "days"; break;
    case "night": units = q * nights; label = "nights"; break;
    case "vehicle": { const v = full("vehicle"); units = v === null ? null : v * times; label = times > 1 ? "vehicle days" : "vehicles"; break; }
    case "capacity": { const v = full("unit"); units = v === null ? null : v * times; label = "units"; break; }
    case "room": { const v = full("room"); units = v === null ? null : v * nights; label = "room nights"; break; }
    case "fixed": units = 1; label = "amount"; break;
    case "percent": label = "of other costs"; break;
  }
  if (!known(rate) && !why) why = "No rate yet";
  let total = known(rate) && units !== null && l.method !== "percent" ? r4(rate * units) : null;
  if (total !== null && known(l.minimum) && total < l.minimum) { why = `Minimum charge ${money(l.minimum)}`; total = l.minimum; }
  return out(units, label, rate, total, why);
}
const FIXED = new Set<Method>(["trip", "group", "activity", "day", "night", "hour", "km", "fixed", "manual"]), STEPPED = new Set<Method>(["vehicle", "room", "capacity"]);
/** Lines that count: a breakdown of a bundled cost waits until the bundle is switched off, so nothing is counted twice. */
export const counted = <T extends CostLine>(costs: T[]): T[] => { const bundle = costs.some((c) => c.method === "tier" && !c.off); return costs.filter((c) => !c.off && !(c.part && bundle)); };

export function costOf(costs: CostLine[], t: Trip) {
  const on = counted(costs), lines = on.map((c) => costLine(c, t)), warnings: string[] = []; let cost: number | null = null;
  const plain = lines.filter((l) => l.method !== "percent"), missing = plain.filter((l) => l.total === null); for (const m of missing) warnings.push(`${m.name || "A cost"}: ${m.why || "no amount"}.`);
  const sub = plain.reduce((n, l) => n + (l.total ?? 0), 0);
  lines.forEach((l, i) => { if (l.method !== "percent" || l.skipped) return; if (!known(on[i].rate)) { l.why = "No percentage yet"; warnings.push(`${l.name}: no percentage.`); return; } l.total = r4(sub * (on[i].rate! / 100)); l.why = `${on[i].rate}% of ${money(sub)}`; });
  if (on.length && lines.every((l) => l.total !== null)) cost = r4(lines.reduce((n, l) => n + l.total!, 0));
  const sum = (f: (m: Method) => boolean) => r4(lines.reduce((n, l) => n + (f(l.method) ? l.total ?? 0 : 0), 0));
  if (t.date) for (const c of on) if (c.expires && c.expires < t.date) warnings.push(`${c.name}: the rate ended on ${c.expires}.`);
  return { on, lines, cost, warnings, fixed: sum((m) => FIXED.has(m)), stepped: sum((m) => STEPPED.has(m)), bundled: sum((m) => m === "tier"), variable: sum((m) => !FIXED.has(m) && !STEPPED.has(m) && m !== "tier"), vehicles: lines.reduce((n, l, i) => n + (l.method === "vehicle" && l.units ? l.units / (on[i].times ?? 1) : 0), 0), community: on.length ? r4(lines.reduce((n, l, i) => n + (on[i].community ? l.total ?? 0 : 0), 0)) : null };
}

export function calculate(costs: CostLine[], p: Policy, t: Trip): Result {
  const steps: Step[] = [], blocked: string[] = [], add = (key: string, label: string, rule: string, value: number | null, unit: Step["unit"] = "THB") => { steps.push({ key, label, rule, value, unit }); return value; };
  const pax = t.pax, paying = pax - (t.free || 0); if (!Number.isInteger(pax) || pax < 1) blocked.push("Enter at least 1 traveller."); if (!Number.isInteger(paying) || paying < 1 || (t.free || 0) < 0) blocked.push("At least one traveller must pay."); if ((t.children || 0) < 0 || (t.children || 0) + (t.free || 0) > pax) blocked.push("Children and free places cannot be more than the travellers.");
  const c = costOf(costs, t), warnings = c.warnings, cost = c.cost; if (!c.on.length) warnings.push("No costs yet, so no price can be calculated.");
  add("cost", "Total cost", c.lines.length ? c.lines.filter((l) => !l.skipped).map((l) => `${l.name} ${l.total === null ? "–" : money(l.total)}`).join(" + ") : "No cost lines", cost);
  // Free places are carried by the people who pay.
  const cpp = add("costPerPerson", "Cost per paying person", `Total cost ÷ ${paying}`, cost === null || blocked.length ? null : r4(cost / paying));
  const tm = known(p.targetMargin) ? p.targetMargin : null; if (tm !== null && (tm >= 1 || tm < 0)) blocked.push("Target margin must be from 0% to below 100%."); if (!known(p.vat)) blocked.push("VAT rate is not set."); if (tm === null && !known(p.markup)) blocked.push("Markup is not set.");
  let sell: number | null = null, base: number | null = null, list: number | null = null, vatAdded: number | null = null;
  if (cpp !== null && !blocked.length) {
    sell = add("sell", "Price before VAT", tm !== null ? `Cost ÷ (1 − ${pct(tm)} target margin)` : `Cost + ${pct(p.markup!)} markup`, r4(tm !== null ? cpp / (1 - tm) : cpp + cpp * p.markup!));
    vatAdded = add("vatAdded", "VAT added", `Price before VAT × ${pct(p.vat!)}`, r4(sell! * p.vat!));
    const mode = p.roundMode || "up"; base = add("base", "Base selling price", mode === "none" || !p.round ? "Price before VAT + VAT" : `Rounded ${mode === "up" ? "up to the next" : "to the nearest"} ${money(p.round)}`, roundTo(sell! + vatAdded!, p.round || 0, mode));
    list = base; if (known(p.uplift) && p.uplift) list = add("uplift", "Price for this price book", `Base price + ${pct(p.uplift)}`, r4(base! * (1 + p.uplift)));
    if (known(p.serviceFee) && p.serviceFee) list = add("serviceFee", "With service fee", `+ ${money(p.serviceFee)} per person`, r4(list! + p.serviceFee));
    if (known(p.minimumPrice) && list! < p.minimumPrice) list = add("minimum", "Minimum selling price", `Not below ${money(p.minimumPrice)}`, p.minimumPrice);
  }
  if (known(t.override)) { if (t.override < 0) blocked.push("A price cannot be below zero."); else list = add("override", "Price entered by hand", "Used in place of the calculated price", t.override); }
  let price = list, discount: number | null = list === null ? null : 0;
  if (list !== null && t.discount?.value) { const d = t.discount; if (d.value < 0 || (d.kind === "percent" && d.value > 100)) blocked.push("Discount must be from 0% to 100%."); else { discount = r4(d.kind === "percent" ? list * (d.value / 100) : d.value); if (discount > list) blocked.push("The discount is larger than the price."); price = add("discount", "Price after discount", d.kind === "percent" ? `− ${d.value}%` : `− ${money(d.value)} per person`, r4(list - discount)); if (known(p.maxDiscount) && list && discount / list > p.maxDiscount + 1e-9) warnings.push(`The discount is above the ${pct(p.maxDiscount)} limit and needs approval.`); } }
  const ok = price !== null && !blocked.length, total = ok ? add("total", "Total price", `${money(price!)} × ${paying} paying`, r2(price! * paying)) : null;
  const vat = total === null || !known(p.vat) ? null : add("vat", "VAT inside the price", `Total × ${r4(p.vat * 100)} ÷ ${r4(100 + p.vat * 100)}`, r4(total - total / (1 + p.vat)));
  const net = total === null || !known(p.vat) ? null : add("net", "Net sales, without VAT", `Total ÷ ${r4(1 + p.vat)}`, r4(total / (1 + p.vat)));
  const commission = net === null ? null : known(p.commission) && p.commission ? add("commission", "Commission", `Net sales × ${pct(p.commission)}`, r4(net * p.commission)) : 0;
  const profit = net === null || cost === null ? null : add("profit", "Gross profit", `Net sales${commission ? " − commission" : ""} − total cost`, r4(net - commission! - cost));
  const markupOnCost = profit === null || !cost ? null : add("markupOnCost", "Markup on cost", "Gross profit ÷ cost. The old sheets call this “Profit Margin %”.", r4((profit / cost) * 100), "%");
  const grossMargin = profit === null || !net ? null : add("grossMargin", "Gross margin", "Gross profit ÷ net sales", r4((profit / net) * 100), "%");
  const withheld = net === null ? null : known(p.withholding) && p.withholding ? add("withheld", "Withholding tax the customer keeps back", `Net sales × ${pct(p.withholding)}. It is a tax credit, not a cost.`, r4(net * p.withholding)) : 0;
  const received = net === null ? null : r4(total! - withheld!);
  if (profit !== null && profit < 0) warnings.push("This price is below cost."); if (grossMargin !== null && known(p.approvalMargin) && grossMargin / 100 < p.approvalMargin - 1e-9) warnings.push(`Gross margin is below ${pct(p.approvalMargin)} and needs approval.`);
  return { pax, paying, lines: c.lines, cost, costPerPerson: cpp, fixed: c.fixed, stepped: c.stepped, variable: c.variable, bundled: c.bundled, vehicles: c.vehicles, sell, vatAdded, base, list, price: ok ? price : null, total, discount, vat, net, commission, profit, markupOnCost, grossMargin, withheld, received, community: c.community, steps, warnings, blocked };
}

// ---------- Every group size at once ----------
export type Book = { id: string; name: string; policy: Policy };
export type Row = { tier: Tier; /** Group size the price is based on. */ at: number; basis: string; books: Record<string, Result>; /** Every group size in a range, at the range's one price. */ each: { pax: number; costPerPerson: number | null; cost: number | null; vehicles: number; margin: Record<string, number | null> }[]; worst: Record<string, number | null>; uneven: boolean };
export function matrix(costs: CostLine[], books: Book[], tiers: Tier[], trip: Omit<Trip, "pax" | "tier"> = {}, prices?: Record<string, Record<string, number>>): Row[] {
  return [...tiers].sort((a, b) => a.min - b.min).map((tier) => {
    const open = tier.max >= 999, sizes = open || tier.max === tier.min ? [tier.min] : Array.from({ length: tier.max - tier.min + 1 }, (_, i) => tier.min + i), T = (n: number, book?: string): Trip => ({ ...trip, pax: n, tier, book });
    const c = sizes.map((n) => ({ n, x: costOf(costs, T(n)) })), cpp = (i: number) => c[i].x.cost === null ? null : c[i].x.cost! / Math.max(1, c[i].n - (trip.free || 0));
    let i = 0, basis = ""; const b = tier.basis || "highest";
    if (sizes.length > 1) { if (b === "max") i = sizes.length - 1; else if (b === "at" && tier.at) i = Math.max(0, sizes.indexOf(tier.at)); else if (b === "highest") sizes.forEach((_, j) => { if ((cpp(j) ?? -1) > (cpp(i) ?? -1) + 1e-9) i = j; }); basis = `${BASES[b]}: ${sizes[i]} people`; } else if (open) basis = `Smallest group: ${tier.min} people`;
    const at = sizes[i], out: Record<string, Result> = {}; for (const k of books) out[k.id] = calculate(costs, k.policy, { ...T(at, k.id), ...(known(prices?.[k.id]?.[tier.id]) ? { override: prices![k.id][tier.id] } : {}) });
    const each = c.map(({ n, x }) => ({ pax: n, cost: x.cost, costPerPerson: x.cost === null ? null : r4(x.cost / Math.max(1, n - (trip.free || 0))), vehicles: x.vehicles, margin: Object.fromEntries(books.map((k) => { const pr = out[k.id].price, m = known(pr) ? calculate(costs, k.policy, { ...T(n, k.id), discount: null, override: pr }).grossMargin : null; return [k.id, m]; })) }));
    return { tier, at, basis, books: out, each, worst: Object.fromEntries(books.map((k) => { const m = each.map((e) => e.margin[k.id]).filter(known); return [k.id, m.length ? Math.min(...m) : null]; })), uneven: new Set(each.map((e) => e.vehicles)).size > 1 };
  });
}
/** Smallest paying group that covers its own cost at this price per person. */
export function breakEven(costs: CostLine[], p: Policy, t: Trip, price: number, tiers?: Tier[], limit = 200): number | null {
  if (!counted(costs).length || !known(p.vat)) return null; const each = (price / (1 + p.vat)) * (1 - (p.commission || 0));
  for (let n = 1 + (t.free || 0); n <= limit; n++) { const c = costOf(costs, { ...t, pax: n, tier: tiers ? tierFor(tiers, n) : undefined }).cost; if (c === null) continue; if (each * (n - (t.free || 0)) + 1e-6 >= c) return n; }
  return null;
}
/** Largest discount that keeps the approval margin (or cost, when no margin rule is set), in percent. */
export function largestDiscount(r: Result, p: Policy): number | null {
  if (r.cost === null || r.list === null || !r.list || !known(p.vat)) return null; const keep = known(p.approvalMargin) ? p.approvalMargin : 0, share = 1 - (p.commission || 0) - keep; if (share <= 0) return 0;
  const floor = ((r.cost / share) * (1 + p.vat)) / r.paying; return Math.floor(Math.min(Math.max(0, 1 - floor / r.list), known(p.maxDiscount) ? p.maxDiscount : 1) * 1e4) / 100;
}
/** Bundled cost against its itemised breakdown, per person, for each group size. */
export function bundleCheck(costs: CostLine[], tiers: Tier[], trip: Omit<Trip, "pax" | "tier"> = {}) {
  const bundle = costs.filter((c) => c.method === "tier"), parts = costs.filter((c) => c.part && !c.off); if (!bundle.length) return [];
  return tiers.map((tier) => { const t: Trip = { ...trip, pax: tier.at ?? tier.min, tier }, b = costOf(bundle.map((x) => ({ ...x, off: false })), t).cost, p = parts.length ? costOf(parts.map((x) => ({ ...x, part: false })), t).cost : null, n = t.pax; return { tier, bundled: b === null ? null : r4(b / n), itemised: p === null ? null : r4(p / n), difference: b === null || p === null ? null : r4((p - b) / n) }; });
}
/** Price structure of a project costing, plus the sheet's own profit (after withholding tax) kept for reconciliation only. */
export function projectMoney(price: number | null, vat: number, withholding: number, cost: number | null, pax: number | null) {
  if (!known(price)) return { price: null, vat: null, net: null, withheld: null, received: null, afterWithholding: null, cost, profit: null, margin: null, sheetProfit: null, sheetMargin: null, perPerson: null };
  const net = r4(price / (1 + vat)), withheld = r4(net * withholding), after = r4(net - withheld), profit = known(cost) ? r4(net - cost) : null, sheetProfit = known(cost) ? r4(after - cost) : null;
  return { price, vat: r4(price - net), net, withheld, received: r4(price - withheld), afterWithholding: after, cost, profit, margin: profit === null || !net ? null : r4((profit / net) * 100), sheetProfit, sheetMargin: sheetProfit === null || !after ? null : r4((sheetProfit / after) * 100), perPerson: pax ? r4(price / pax) : null };
}
