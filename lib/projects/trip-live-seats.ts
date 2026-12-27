import "server-only";
import { env } from "cloudflare:workers";
import { oncePerDatabase } from "@/lib/once-per-database";
import { TripLinkError, validDay, validTripSlug } from "./trip-links-model";
import { departureAt, departuresForTrip, ensureTripLinks } from "./trip-links-store";

// Stage 5: a join tour's public page shows seats left from its departure Projects, trip by trip, once staff
// switch it on. Off by default. With it off, or for a date that has no departure, the page and checkout behave
// exactly as before. A storage problem never blocks a booking: the page falls back to today's display.

type Db = NonNullable<typeof env.DB>;
export type PublicDeparture = { date: string; left: number | null; open: boolean; draft?: boolean };
export type SeatCheck = "ok" | "full" | "closed";

function database(): Db {
  if (!env.DB) throw new TripLinkError("Trip link storage is unavailable.");
  return env.DB;
}
function ensure(db: Db) {
  return oncePerDatabase(db, "trip_live_seats_v1", async () => {
    await ensureTripLinks(db);
    await db.prepare("CREATE TABLE IF NOT EXISTS trip_live_seats (trip_slug TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)").run();
  });
}

export async function liveSeatsOn(tripSlug: string, db: Db = database()) {
  if (!validTripSlug(tripSlug)) return false;
  await ensure(db);
  const row = await db.prepare("SELECT enabled FROM trip_live_seats WHERE trip_slug=?").bind(tripSlug).first<{ enabled: number }>();
  return !!row?.enabled;
}
export async function setLiveSeats(tripSlug: string, enabled: boolean, actor: string, db: Db = database()) {
  if (!validTripSlug(tripSlug)) throw new TripLinkError("Unknown trip.");
  await ensure(db);
  await db.prepare("INSERT INTO trip_live_seats (trip_slug, enabled, updated_by, updated_at) VALUES (?,?,?,?) ON CONFLICT(trip_slug) DO UPDATE SET enabled=excluded.enabled, updated_by=excluded.updated_by, updated_at=excluded.updated_at")
    .bind(tripSlug, enabled ? 1 : 0, actor, new Date().toISOString()).run();
  return enabled;
}

/**
 * Whether a departure can still be booked today: active (not a draft or history), open or going ahead, deadline not
 * passed, travel date ahead. A departure saved before stages existed has no stage and counts as active.
 */
export const bookable = (d: { goStatus: string; deadline: string; date: string; stage?: string }, today: string) => (d.stage === undefined || d.stage === "active") && (d.goStatus === "open" || d.goStatus === "go") && today <= d.deadline && today < d.date;

/** Departures for the public page, or null when the switch is off (the page then shows what it always has). */
export async function publicDepartures(tripSlug: string, today: string, db: Db = database()): Promise<PublicDeparture[] | null> {
  if (!(await liveSeatsOn(tripSlug, db))) return null;
  return (await departuresForTrip(tripSlug, db)).filter((d) => d.date >= today).map((d) => ({ date: d.date, left: d.left, ...(d.stage === "draft" ? { draft: true } : {}), open: bookable(d, today) && d.left !== 0 }));
}

/**
 * Trips with live seats switched on and no departure open to book today. A trip page with nothing to book suggests
 * other trips, and must not suggest one of these.
 */
export async function closedLiveSeatTrips(today: string, db: Db = database()): Promise<string[]> {
  await ensure(db);
  const on = ((await db.prepare("SELECT trip_slug FROM trip_live_seats WHERE enabled=1").all<{ trip_slug: string }>()).results || []).map((r) => r.trip_slug);
  const closed: string[] = [];
  for (const slug of on) {
    const open = (await departuresForTrip(slug, db)).some((d) => d.date >= today && bookable(d, today) && d.left !== 0);
    if (!open) closed.push(slug);
  }
  return closed;
}

/**
 * The most seats bookings may hold on this date, or null when nothing limits them: switch off, no departure, or no
 * maximum. The booking insert itself enforces it in one statement (lib/website/orders.ts), so two customers paying
 * for the last seat at the same moment cannot both get it.
 */
export async function seatLimit(tripSlug: string, date: string, db: Db = database()): Promise<number | null> {
  if (!validDay(date) || !(await liveSeatsOn(tripSlug, db))) return null;
  const departure = await departureAt(tripSlug, date, db);
  return departure && departure.stage === "active" && departure.seatsMax !== null ? departure.seatsMax : null;
}

/**
 * Checkout's last check. Only a date that has a departure, on a trip with the switch on, can be refused. With the
 * switch on, a draft or past departure is refused as closed: it is not on sale until it is active.
 */
export async function seatCheck(tripSlug: string, date: string, travellers: number, today: string, db: Db = database()): Promise<SeatCheck> {
  if (!validDay(date) || !(await liveSeatsOn(tripSlug, db))) return "ok";
  const departure = await departureAt(tripSlug, date, db);
  if (!departure) return "ok";
  if (!bookable(departure, today)) return "closed";
  const counted = (await departuresForTrip(tripSlug, db)).find((d) => d.projectId === departure.projectId);
  return counted && counted.left !== null && counted.left < travellers ? "full" : "ok";
}
