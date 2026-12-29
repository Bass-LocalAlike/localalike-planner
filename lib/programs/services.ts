import type { Variant } from "@/lib/website/programs";

// Services, group sizes and prices of a tour program, as edited in the program popup.
// The popup and the server both use applyServices, so the popup shows the same problem the server would refuse.

export type BandInput = { /** Place in the saved service, or null for a new group size. */ was: number | null; band: string; /** Whole baht. */ net: number; /** Satang. */ retail: number };
export type ServiceInput = { was: number | null; label: string; pricingId?: string; bands: BandInput[] };
type Key = { service: string; band: string };
export type ServiceChange = { variants: Variant[]; /** Agreed partner prices are kept by service name and group size, so a new name takes them along. */ moves: { from: Key; to: Key }[]; drops: Key[] };

export function bandRange(band: string): [number, number] | null {
  const found = /^\s*([1-9]\d{0,2})\s*(?:[-–]\s*([1-9]\d{0,2})\s*)?$/.exec(band);
  if (!found) return null;
  const from = Number(found[1]), to = Number(found[2] || found[1]);
  return from <= to ? [from, to] : null;
}

export function applyServices(saved: Variant[], raw: unknown): ServiceChange {
  if (!Array.isArray(raw) || raw.length > 30) throw Error("Check the services");
  const input = raw as ServiceInput[], moves: ServiceChange["moves"] = [], drops: Key[] = [], names = new Set<string>();
  // Rates that are not confirmed yet stay empty, for the whole program or not at all.
  const held = input.every((s) => Array.isArray(s?.bands) && s.bands.every((b) => !b?.net && !b?.retail));
  let last = -1, added = false;
  const variants = input.map((s, i) => {
    const old = s.was === null ? undefined : saved[s.was];
    if (s.was !== null) {
      // The website and pay links point to a service by its place in the list.
      if (!old || added || s.was <= last) throw Error("Keep the saved services in their order and add new ones at the end");
      last = s.was;
    } else added = true;
    const label = String(s.label || "").replace(/\s+/g, " ").trim(), name = label || `Service ${i + 1}`;
    if (!label || label.length > 300) throw Error(`Name service ${i + 1}, using up to 300 characters`);
    if (names.has(label.toLowerCase())) throw Error(`Two services are called “${label}”. Give each its own name`);
    names.add(label.toLowerCase());
    if (!Array.isArray(s.bands) || !s.bands.length || s.bands.length > 60) throw Error(`${name}: add at least one group size`);
    const seen = new Set<number>(), rows = s.bands.map((b) => {
      const range = bandRange(String(b.band ?? ""));
      if (!range) throw Error(`${name}: write group sizes like 4 or 4-6`);
      const band = range[0] === range[1] ? String(range[0]) : range.join("-"), at = `${name}, ${band} travellers`;
      if (b.was !== null && (!old || !Number.isInteger(b.was) || old.bands[b.was] === undefined || seen.has(b.was))) throw Error(`${at}: reload the program and try again`);
      if (b.was !== null) seen.add(b.was);
      if (!held) {
        if (!Number.isSafeInteger(b.net) || b.net < 1 || b.net > 500000) throw Error(`${at}: enter a whole partner net from ฿1 to ฿500,000`);
        if (!Number.isSafeInteger(b.retail) || b.retail < b.net * 100 || b.retail > b.net * 10100) throw Error(`${at}: retail must cover the partner net`);
      }
      return { ...b, band, range };
    }).sort((a, b) => a.range[0] - b.range[0]);
    rows.forEach((b, j) => { if (j && b.range[0] <= rows[j - 1].range[1]) throw Error(`${name}: group sizes ${rows[j - 1].band} and ${b.band} overlap`); });
    if (old) {
      for (const b of rows) if (b.was !== null && (old.label !== label || old.bands[b.was] !== b.band)) moves.push({ from: { service: old.label, band: old.bands[b.was] }, to: { service: label, band: b.band } });
      old.bands.forEach((band, j) => { if (!seen.has(j)) drops.push({ service: old.label, band }); });
    }
    if (s.pricingId && !/^[\w.:-]{1,80}$/.test(s.pricingId)) throw Error(`${name}: choose the costing again`);
    return { ...(old?.staffConfirmation ? {staffConfirmation:true} : {}), label, bands: rows.map((b) => b.band), prices: rows.map((b) => (held ? 0 : b.net)), ...(held ? {} : { retailSatang: rows.map((b) => b.retail) }), ...(s.pricingId ? { pricingId: s.pricingId } : {}) };
  });
  saved.forEach((v, i) => { if (!input.some((s) => s.was === i)) v.bands.forEach((band) => drops.push({ service: v.label, band })); });
  return { variants, moves, drops };
}

/**
 * Statements that take agreed partner prices along with a renamed service or group size, and drop those of a removed one.
 * Run them in one batch BEFORE the program is updated: they do nothing when someone else saved the program first.
 */
export function partnerPriceStatements(db: D1Database, slug: string, revision: number, change: Pick<ServiceChange, "moves" | "drops">, actor: string): D1PreparedStatement[] {
  const now = "EXISTS(SELECT 1 FROM tour_programs WHERE slug=? AND revision=?)", out: D1PreparedStatement[] = [];
  for (const table of ["partner_prices", "program_partner_net"]) {
    const move = (from: Key, to: Key) => out.push(db.prepare(`UPDATE OR REPLACE ${table} SET service=?,band=? WHERE slug=? AND service=? AND band=? AND ${now}`).bind(to.service, to.band, slug, from.service, from.band, slug, revision));
    for (const k of change.drops) {
      out.push(db.prepare(`INSERT INTO partner_log(org,actor,action,details) SELECT org,?,'group size removed',json_object('program',slug,'service',service,'band',band,'net',net) FROM ${table} WHERE slug=? AND service=? AND band=? AND ${now}`).bind(actor, slug, k.service, k.band, slug, revision));
      out.push(db.prepare(`DELETE FROM ${table} WHERE slug=? AND service=? AND band=? AND ${now}`).bind(slug, k.service, k.band, slug, revision));
    }
    // Through a holding name, so two services or sizes can swap names.
    change.moves.forEach((m, i) => move(m.from, { service: "moving:" + i, band: "" }));
    change.moves.forEach((m, i) => move({ service: "moving:" + i, band: "" }, m.to));
  }
  return out;
}
