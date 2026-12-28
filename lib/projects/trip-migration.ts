import "server-only";
import { env } from "cloudflare:workers";
import type { Trip } from "@/lib/website/model";
import { TRIP_TYPE_LABEL, validDay, validTripSlug, type TripType } from "./trip-links-model";
import { ensureTripLinks, setTripType, tripTypes } from "./trip-links-store";
import { optionStartDay } from "@/lib/website/option-dates";

// Stage 4: bringing what already exists onto the model. Always a dry run first. Applying writes one thing only:
// the trip types decided on 24 December 2026, for trips that have no confirmed type yet. A type staff already
// confirmed is never overwritten. Everything else (Join Tour Projects without a link, upcoming bookings with no
// departure, dates still written in trip options) is reported for staff to act on in the screens, because
// matching them automatically would be guesswork. Past trips are left alone. Nothing is sent to anyone.

type Db = NonNullable<typeof env.DB>;
type Studio = (body: Record<string, unknown>) => Promise<unknown>;

/** The types the user chose from the 24 December 2026 inventory. Trips added later are not swept in. */
export const DECIDED_TYPES: Readonly<Record<string, TripType>> = {
  "bangkok-chinatown-and-yaowarat-street-food-tuk-tuk-tour": "standard",
  "bangkok-kudeejeen-heritage-tour-thai-portuguese-culture-and-food": "standard",
  "bangkok-night-walk-perfect-strangers-tuk-tuk-and-secret-bar": "standard",
  "bangkok-uncovered-hidden-gems-of-biggest-slum-in-bangkok": "standard",
  "chiang-rai-akha-village-private-tour-cooking-and-cultural-experience": "standard",
  "chiang-rai-akha-village-private-tour-cooking-and-cultural-experience-3k7jx": "standard",
  "chiang-rai-akha-village-private-tour-cooking-and-cultural-experience-3k7jx-nnh9t": "standard",
  "chiang-rai-akha-village-private-tour-cooking-and-cultural-experience-3k7jx-nnh9t-a3mtw": "standard",
  "chiang-rai-akha-village-private-tour-cooking-and-cultural-experience-3k7jx-nnh9t-a3mtw-8ff39": "standard",
  "chiang-rai-akha-village-private-tour-cooking-and-cultural-experience-3k7jx-nnh9t-a3mtw-pb9mf": "standard",
  "chiang-rai-akha-village-private-tour-cooking-and-cultural-experience-3k7jx-nnh9t-a3mtw-x2gc3": "standard",
  "doi-tung-starry-night": "join",
  "join-tour-ban-chulabhorn-phatthana-12-from-jungle-to-peace-3-days-2-nights": "join",
  "join-tour-chulabhorn-phatthana-9-community-based-tourism-nature-mist-and-forest-adventure": "join",
  "join-tour-mae-sa-noi-dong-seng-sacred-forest": "join",
};

export type TypeStep = { slug: string; title: string; current: TripType | null; proposed: TripType | null; action: "set" | "keep" | "differs" | "not_decided" };
export type MigrationPlan = {
  today: string;
  types: TypeStep[];
  /** Join Tour Projects in the Sheet with no website trip linked. Link each from its popup. */
  unlinkedJoinProjects: Array<{ projectId: string; name: string; departureDate: string }>;
  /** Paid, upcoming bookings of join tours whose date has no departure Project yet. */
  ordersWithoutDeparture: Array<{ tripSlug: string; title: string; date: string; orders: number; travellers: number }>;
  /** Dates written in a join tour's options that are not departures yet. Add them in Website › Trips. */
  optionDates: Array<{ tripSlug: string; title: string; dates: string[] }>;
};

/** The start day of an option label ("9-11 January 2027" is 9 January), or null. Same reading as checkout. */
export function optionDay(label: string): string | null {
  return optionStartDay(label);
}

function database(): Db {
  if (!env.DB) throw new Error("Trip link storage is unavailable.");
  return env.DB;
}

export async function migrationPlan(trips: Trip[], studio: Studio, today: string, db: Db = database()): Promise<MigrationPlan> {
  await ensureTripLinks(db);
  const confirmed = await tripTypes(db);
  const types: TypeStep[] = trips.map((trip) => {
    const current = confirmed[trip.slug] || null, proposed = DECIDED_TYPES[trip.slug] || null;
    const action = !proposed ? (current ? "keep" : "not_decided") : !current ? "set" : current === proposed ? "keep" : "differs";
    return { slug: trip.slug, title: trip.title, current, proposed, action };
  });
  const typeOf = (slug: string) => confirmed[slug] || DECIDED_TYPES[slug] || null;
  const title = (slug: string) => trips.find((trip) => trip.slug === slug)?.title || slug;

  // Join Tour Projects with no link.
  const { results: linked } = await db.prepare("SELECT project_id FROM project_trip_links").all<{ project_id: string }>();
  const linkedIds = new Set((linked || []).map((row) => row.project_id));
  const data = (await studio({ action: "v4.studio", sheets: ["Project"] })) as { tables?: { Project?: { schema: { headers: string[] }; rows: Array<{ id: string; values: unknown[] }> } } };
  const table = data?.tables?.Project, headers = table?.schema.headers || [];
  const col = (name: string) => headers.indexOf(name), typeCol = col("Project Type"), nameCol = col("Project Name"), dateCol = col("Departure Date");
  const unlinkedJoinProjects = (table?.rows || [])
    .filter((row) => typeCol >= 0 && String(row.values[typeCol] || "").trim().toLowerCase() === "join tour" && !linkedIds.has(row.id))
    .map((row) => ({ projectId: row.id, name: String(row.values[nameCol] ?? ""), departureDate: String(row.values[dateCol] ?? "").slice(0, 10) }))
    .filter((row) => !validDay(row.departureDate) || row.departureDate >= today);

  // Upcoming paid or contract join-tour bookings with no departure.
  let orders: Array<{ trip_slug: string; travel_date: string; n: number; pax: number }> = [];
  try {
    orders = (await db.prepare("SELECT trip_slug, travel_date, COUNT(*) n, SUM(quantity) pax FROM website_orders WHERE payment IN ('paid','review','contract') AND handling<>'cancelled' AND travel_date>=? GROUP BY trip_slug, travel_date").bind(today).all<{ trip_slug: string; travel_date: string; n: number; pax: number }>()).results || [];
  } catch { orders = []; }
  const { results: departures } = await db.prepare("SELECT trip_slug, travel_date FROM project_trip_links WHERE type='join'").all<{ trip_slug: string; travel_date: string }>();
  const hasDeparture = new Set((departures || []).map((row) => row.trip_slug + "|" + row.travel_date));
  const ordersWithoutDeparture = orders.filter((row) => typeOf(row.trip_slug) === "join" && !hasDeparture.has(row.trip_slug + "|" + row.travel_date))
    .map((row) => ({ tripSlug: row.trip_slug, title: title(row.trip_slug), date: row.travel_date, orders: Number(row.n), travellers: Number(row.pax) || 0 }));

  // Dates still written in join tours' options.
  const optionDates = trips.filter((trip) => typeOf(trip.slug) === "join").map((trip) => ({
    tripSlug: trip.slug, title: trip.title,
    dates: [...new Set((trip.options || []).map((option) => optionDay(option.label)).filter((d): d is string => !!d && d >= today && !hasDeparture.has(trip.slug + "|" + d)))].sort(),
  })).filter((row) => row.dates.length);

  return { today, types, unlinkedJoinProjects, ordersWithoutDeparture, optionDates };
}

/** Checks a selection sent to Apply: a list of trip slugs, nothing else. */
export function selection(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > 200 || !value.every(validTripSlug)) return null;
  return [...new Set(value as string[])];
}
/**
 * Writes the decided types for trips with no confirmed type, for the trips in `only` (the ones staff ticked).
 * A trip left out keeps no type. Safe to run again: the second run writes nothing.
 */
export async function applyMigration(trips: Trip[], studio: Studio, today: string, actor: string, only: readonly string[] | null = null, db: Db = database()) {
  const plan = await migrationPlan(trips, studio, today, db);
  const chosen = only ? new Set(only) : null;
  const written: Array<{ slug: string; type: TripType; label: string }> = [];
  for (const step of plan.types) {
    if (step.action !== "set" || !step.proposed) continue;
    if (chosen && !chosen.has(step.slug)) continue;
    await setTripType(step.slug, step.proposed, actor, db);
    written.push({ slug: step.slug, type: step.proposed, label: TRIP_TYPE_LABEL[step.proposed] });
  }
  return { written, plan: await migrationPlan(trips, studio, today, db) };
}
