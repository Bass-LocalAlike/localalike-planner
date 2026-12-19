// Which province a trip belongs to, for the Thailand map.
import provinces from "./thailand.json";
import type { Attraction, Site, Trip } from "./model";

export type Province = { id: string; en: string; th: string; x: number; y: number; d: string };
export const PROVINCES = provinces as Province[];
const flat = (value: string) => value.toLowerCase().replace(/[^a-z\u0e00-\u0e7f]/g, "");
const names = new Map(PROVINCES.flatMap((p) => [[flat(p.en), p], [flat(p.th), p]] as [string, Province][]));
for (const [other, id] of [["nakhonsrithammarat", "nrt"], ["phangnga", "pna"], ["ayutthaya", "aya"], ["กรุงเทพมหานคร", "bkk"]]) names.set(other, PROVINCES.find((p) => p.id === id)!);

/** Province from the community or region field, then a "Province:" line in the text, then the title. */
export function provinceOf(trip: Pick<Trip, "place" | "region" | "title" | "description">): Province | undefined {
  // Imported programs spell the line "Province:" or "Provide:".
  const line = /\*\*Provi(?:nce|de):?\*\*:?\s*([^\n*]+)/i.exec(trip.description)?.[1] || "";
  for (const value of [trip.region, trip.place, line]) { const found = names.get(flat(value)); if (found) return found; }
  const title = flat(trip.title);
  for (const [name, province] of names) if (name.length > 4 && title.includes(name)) return province;
  return undefined;
}
export function tripsByProvince(trips: Trip[]) {
  const groups = new Map<string, Trip[]>();
  for (const trip of trips) { const id = provinceOf(trip)?.id; if (id) groups.set(id, [...(groups.get(id) || []), trip]); }
  return groups;
}
/** What a province has: trips that can be booked, and places the team can take people to. */
export type Place = { trips: Trip[]; attractions: Attraction[] };
export function placesByProvince(site: Pick<Site, "trips" | "attractions">) {
  const places = new Map<string, Place>([...tripsByProvince(site.trips)].map(([id, trips]) => [id, { trips, attractions: [] }]));
  for (const a of site.attractions) { const place = places.get(a.province) || { trips: [], attractions: [] }; place.attractions.push(a); places.set(a.province, place); }
  return places;
}
