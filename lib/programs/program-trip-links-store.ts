import "server-only";
import { checkLink, LinkError, SLUG, type ProgramTripLink } from "./program-trip-links";

type Db = D1Database;

/** Made on first use (migration M-2026-12-26-07). trip_slug is unique: a website trip belongs to one program. */
export async function linkTable(db: Db) {
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS program_trip_links (program_slug TEXT NOT NULL, trip_slug TEXT NOT NULL PRIMARY KEY, linked_by TEXT NOT NULL, linked_at TEXT NOT NULL)"),
    db.prepare("CREATE INDEX IF NOT EXISTS program_trip_links_program ON program_trip_links(program_slug)"),
  ]);
}

export async function programTripLinks(db: Db): Promise<ProgramTripLink[]> {
  await linkTable(db);
  const rows = (await db.prepare("SELECT program_slug, trip_slug, linked_by, linked_at FROM program_trip_links ORDER BY program_slug, trip_slug").all<{ program_slug: string; trip_slug: string; linked_by: string; linked_at: string }>()).results || [];
  return rows.map((r) => ({ program: r.program_slug, trip: r.trip_slug, by: r.linked_by, at: r.linked_at }));
}

/** Website trips (not program pages), by slug. */
export async function websiteTrips(db: Db): Promise<string[]> {
  const rows = await db.prepare("SELECT substr(id,6) AS slug FROM website_content WHERE id LIKE 'trip:%' ORDER BY id").all<{ slug: string }>().then((r) => r.results || [], () => []);
  return rows.map((r) => r.slug).filter((s) => SLUG.test(s));
}

export async function linkProgramTrip(db: Db, program: string, trip: string, actor: string) {
  await linkTable(db);
  const [programs, trips, links] = await Promise.all([
    db.prepare("SELECT slug FROM tour_programs").all<{ slug: string }>().then((r) => new Set((r.results || []).map((x) => x.slug))),
    websiteTrips(db).then((t) => new Set(t)),
    programTripLinks(db),
  ]);
  checkLink(program, trip, { programs, trips }, links);
  // The unique key refuses a second program even if two people link at once.
  const r = await db.prepare("INSERT INTO program_trip_links (program_slug, trip_slug, linked_by, linked_at) VALUES (?,?,?,?) ON CONFLICT(trip_slug) DO NOTHING")
    .bind(program, trip, actor, new Date().toISOString()).run();
  if (!r.meta.changes && !links.some((l) => l.trip === trip && l.program === program)) throw new LinkError("That website trip was just linked to another program.", 409);
}

export async function unlinkProgramTrip(db: Db, program: string, trip: string) {
  await linkTable(db);
  if (!SLUG.test(program) || !SLUG.test(trip)) throw new LinkError("Unknown link.");
  await db.prepare("DELETE FROM program_trip_links WHERE program_slug=? AND trip_slug=?").bind(program, trip).run();
}
