import type { Policy } from "../website/group-price";
export type Offer = {
  name: string;
  starts: string;
  ends: string;
  from: number;
  percent: number;
  travel: string;
  targets: string[];
};
export type EventRow = Offer & {
  seq: number;
  id: string;
  state: "live" | "pending" | "declined" | "cancelled";
  actor: string;
  at: string;
};
export type Product = {
  slug: string;
  title: string;
  contract?: boolean;
  policy?: Policy;
  single: boolean;
  services: {
    label: string;
    bands: string[];
    prices: number[];
    net?: number[];
  }[];
};
export type Board = {
  items: Product[];
  events: EventRow[];
  version: number;
  edit: boolean;
  approve: boolean;
};
export const bangkok = (now = Date.now()) =>
  new Date(now + 7 * 3600000).toISOString().slice(0, 16);
export function validDate(s: string, time = false) {
  const iso = s + (time ? ":00.000Z" : "T00:00:00.000Z");
  return (
    typeof s === "string" &&
    Number.isFinite(Date.parse(iso)) &&
    new Date(iso).toISOString() === iso
  );
}
export function clean(o: Offer, items: Product[], now = bangkok()): Offer {
  if (
    typeof o?.name !== "string" ||
    !o.name.trim() ||
    o.name.length > 90 ||
    !validDate(o.starts, true) ||
    !validDate(o.ends, true) ||
    o.starts > o.ends ||
    o.ends < now ||
    (o.travel !== "" && !validDate(o.travel))
  )
    throw Error("Check the name, start and deadline in Bangkok time.");
  if (
    !Number.isInteger(o.from) ||
    o.from < 1 ||
    o.from > 10000 ||
    !Number.isFinite(o.percent) ||
    o.percent <= 0 ||
    o.percent >= 100 ||
    Math.round(o.percent * 100) / 100 !== o.percent
  )
    throw Error("Enter a valid group size and discount below 100%.");
  const index = new Map(items.map((x) => [x.slug, x]));
  if (
    !Array.isArray(o.targets) ||
    !o.targets.length ||
    o.targets.some((s) => !index.has(s) || (index.get(s)?.single && o.from > 1))
  )
    throw Error(
      "Check the selected programs. Per-booking offers require a minimum of 1.",
    );
  return {
    name: o.name.trim(),
    starts: o.starts,
    ends: o.ends,
    travel: o.travel,
    from: o.from,
    percent: o.percent,
    targets: [...new Set(o.targets)],
  };
}
// Newest decision first. A pending edit never displaces the previous published version.
export function current(rows: EventRow[]) {
  const seen = new Set<string>();
  return rows.filter((r) => {
    if (r.state === "declined" || seen.has(r.id)) return false;
    if (r.state !== "pending") seen.add(r.id);
    return r.state !== "cancelled";
  });
}
export function conflicts(
  o: Offer,
  rows: EventRow[],
  items: Product[],
  id = "",
) {
  const selected = new Set(o.targets);
  const hits = current(rows)
    .filter(
      (r) =>
        r.id !== id &&
        r.starts <= o.ends &&
        o.starts <= r.ends &&
        (!r.travel || !o.travel || r.travel === o.travel) &&
        r.targets.some((s) => selected.has(s)),
    )
    .map((r) => r.name);
  const legacy = items.filter(
    (p) =>
      selected.has(p.slug) &&
      p.policy?.tiers.some(
        (t) =>
          (!o.travel || !t.date || t.date === o.travel) &&
          (t.mode === "price" ||
            t.mode === "quote" ||
            (t.mode === "percent" && t.value > 0)),
      ),
  );
  if (legacy.length)
    hits.push("Existing group rules · " + legacy.length + " programs");
  return hits;
}
export function active(rows: EventRow[], now = bangkok()) {
  const map = new Map<string, Offer[]>();
  for (const r of current(rows))
    if (r.state === "live" && r.starts <= now && now <= r.ends)
      for (const s of r.targets) {
        const list = map.get(s) || [];
        list.push(r);
        map.set(s, list);
      }
  return map;
}
export function withOffers(
  policy: Policy | undefined,
  offers?: Offer[],
): Policy | undefined {
  if (!offers?.length) return policy;
  return {
    ...(policy || { tiers: [], floor: 0, cap: 99.99, stack: false }),
    specials: offers.map(({ from, travel, percent }) => ({
      from,
      travel,
      percent,
    })),
    scheduledOnly: !policy,
  };
}
