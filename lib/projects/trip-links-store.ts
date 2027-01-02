import "server-only";
import { env } from "cloudflare:workers";
import { oncePerDatabase } from "@/lib/once-per-database";
import {
  activationProblems, cleanDeparture, DEPARTURE_STAGES, GO_STATUSES, initialStage, isTripType, seatsFor, seatsLeft, TripLinkError, validProjectId, validTripSlug,
  type Departure, type DepartureInput, type DepartureStage, type GoStatus, type OrderSeat, type TripType,
} from "./trip-links-model";

// Links between Projects (Studio Sheet, permanent Project IDs) and website trips, dates and requests. Only new
// tables: no Sheet column, formula or existing row is changed, and removing a link leaves the Project and the
// bookings as they were. One join-tour departure per trip and date, enforced by the database.

type Db = NonNullable<typeof env.DB>;
type LinkRow = { project_id: string; type: string; trip_slug: string; travel_date: string; request_id: string; revision: number; updated_by: string; updated_at: string };
type DepartureRow = LinkRow & { seats_max: number | null; seats_min: number | null; booking_deadline: string; go_status: string; stage: string | null };
export type ProjectLink = { projectId: string; type: TripType; tripSlug: string; date: string; requestId: string; revision: number; updatedBy: string; updatedAt: string };

export function database(): Db {
  if (!env.DB) throw new TripLinkError("Trip link storage is unavailable.");
  return env.DB;
}
export function ensureTripLinks(db: Db = database()) {
  return oncePerDatabase(db, "project_trip_links_v2", () =>
    db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS project_trip_links (project_id TEXT PRIMARY KEY, type TEXT NOT NULL CHECK (type IN ('standard','join','private')), trip_slug TEXT NOT NULL DEFAULT '', travel_date TEXT NOT NULL DEFAULT '', request_id TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)"),
      db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS project_trip_links_departure ON project_trip_links(trip_slug, travel_date) WHERE type='join'"),
      db.prepare("CREATE INDEX IF NOT EXISTS project_trip_links_trip ON project_trip_links(trip_slug, travel_date)"),
      db.prepare("CREATE TABLE IF NOT EXISTS project_departures (project_id TEXT PRIMARY KEY, seats_max INTEGER, seats_min INTEGER, booking_deadline TEXT NOT NULL, go_status TEXT NOT NULL DEFAULT 'open' CHECK (go_status IN ('open','go','no_go','moved')))"),
      db.prepare("CREATE TABLE IF NOT EXISTS project_proposals (project_id TEXT PRIMARY KEY, request_id TEXT NOT NULL, quote_amount INTEGER, accepted_at TEXT)"),
      db.prepare("CREATE TABLE IF NOT EXISTS trip_types (trip_slug TEXT PRIMARY KEY, type TEXT NOT NULL CHECK (type IN ('standard','join','private')), confirmed_by TEXT NOT NULL, confirmed_at TEXT NOT NULL)"),
      // Draft, active or history (see DEPARTURE_STAGES). A departure with no row here predates stages and counts as active.
      db.prepare("CREATE TABLE IF NOT EXISTS project_departure_stages (project_id TEXT PRIMARY KEY, stage TEXT NOT NULL CHECK (stage IN ('draft','active','historical')), updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)"),
    ]),
  );
}

const now = () => new Date().toISOString();
const link = (row: LinkRow): ProjectLink => ({ projectId: row.project_id, type: row.type as TripType, tripSlug: row.trip_slug, date: row.travel_date, requestId: row.request_id, revision: Number(row.revision), updatedBy: row.updated_by, updatedAt: row.updated_at });
const departure = (row: DepartureRow): Departure => ({
  projectId: row.project_id, tripSlug: row.trip_slug, date: row.travel_date, seatsMax: row.seats_max ?? null, seatsMin: row.seats_min ?? null,
  deadline: row.booking_deadline, goStatus: (GO_STATUSES as readonly string[]).includes(row.go_status) ? (row.go_status as GoStatus) : "open",
  stage: (DEPARTURE_STAGES as readonly string[]).includes(row.stage || "") ? (row.stage as DepartureStage) : "active",
  revision: Number(row.revision), updatedBy: row.updated_by, updatedAt: row.updated_at,
});
const DEPARTURE_SELECT = "SELECT l.*, d.seats_max, d.seats_min, d.booking_deadline, d.go_status, s.stage FROM project_trip_links l JOIN project_departures d ON d.project_id=l.project_id LEFT JOIN project_departure_stages s ON s.project_id=l.project_id";
const utcToday = () => new Date().toISOString().slice(0, 10);

export async function linkFor(projectId: string, db: Db = database()): Promise<ProjectLink | null> {
  if (!validProjectId(projectId)) return null;
  await ensureTripLinks(db);
  const row = await db.prepare("SELECT * FROM project_trip_links WHERE project_id=?").bind(projectId).first<LinkRow>();
  return row ? link(row) : null;
}

export async function departureAt(tripSlug: string, date: string, db: Db = database()): Promise<Departure | null> {
  await ensureTripLinks(db);
  const row = await db.prepare(`${DEPARTURE_SELECT} WHERE l.type='join' AND l.trip_slug=? AND l.travel_date=?`).bind(tripSlug, date).first<DepartureRow>();
  return row ? departure(row) : null;
}

/**
 * Adds a join-tour departure, from the trip editor or the Projects page alike. If the trip already has a
 * departure on that date, that one is returned and nothing is written: one date, one Project.
 */
export async function addDeparture(input: Partial<Record<keyof DepartureInput, unknown>>, actor: string, db: Db = database(), today: string = utcToday()): Promise<{ departure: Departure; created: boolean }> {
  const clean = cleanDeparture(input);
  // Never active on creation: a past date is history, a future date a draft until its capacity is confirmed.
  const stage = initialStage(clean.date, today);
  await ensureTripLinks(db);
  const existing = await departureAt(clean.tripSlug, clean.date, db);
  if (existing) return { departure: existing, created: false };
  if (clean.projectId.startsWith("DEP")) {
    const pending = await db.prepare("SELECT 1 FROM website_orders WHERE trip_slug=? AND travel_date=? AND payment='pending' LIMIT 1").bind(clean.tripSlug,clean.date).first();
    if (pending) throw new TripLinkError("Review the pending payment before adding this departure.");
  }
  const linked = await linkFor(clean.projectId, db);
  if (linked) throw new TripLinkError(`Project ${clean.projectId} is already linked to ${linked.tripSlug || "a request"}${linked.date ? " on " + linked.date : ""}.`);
  const at = now();
  try {
    await db.batch([
      db.prepare("INSERT INTO project_trip_links (project_id,type,trip_slug,travel_date,request_id,revision,updated_by,updated_at) VALUES (?,'join',?,?,'',1,?,?)").bind(clean.projectId, clean.tripSlug, clean.date, actor, at),
      db.prepare("INSERT INTO project_departures (project_id,seats_max,seats_min,booking_deadline,go_status) VALUES (?,?,?,?,'open')").bind(clean.projectId, clean.seatsMax, clean.seatsMin, clean.deadline),
      db.prepare("INSERT INTO project_departure_stages (project_id,stage,updated_by,updated_at) VALUES (?,?,?,?)").bind(clean.projectId, stage, actor, at),
    ]);
  } catch (error) {
    // Someone added the same date a moment earlier: theirs stands.
    const raced = await departureAt(clean.tripSlug, clean.date, db);
    if (raced) return { departure: raced, created: false };
    throw error;
  }
  return { departure: (await departureAt(clean.tripSlug, clean.date, db))!, created: true };
}

/**
 * Changes seats, deadline, the go decision or the stage (draft or active). Refused when someone else changed the
 * departure first. History never changes. Active needs a future date and both seat numbers, and stays complete:
 * clearing a seat number on an active departure is refused. "Going ahead" needs an active departure.
 */
export async function updateDeparture(projectId: string, changes: { seatsMax?: unknown; seatsMin?: unknown; deadline?: unknown; goStatus?: unknown; stage?: unknown }, expectedRevision: number, actor: string, db: Db = database(), today: string = utcToday()): Promise<Departure> {
  const current = (await linkFor(projectId, db))?.type === "join" ? await departureAtProject(projectId, db) : null;
  if (!current) throw new TripLinkError("This Project is not a join-tour departure.");
  if (current.revision !== expectedRevision) throw new TripLinkError("Someone else changed this departure. Reload it and try again.");
  if (current.stage === "historical") throw new TripLinkError("A past departure is kept as history and cannot be changed.");
  const goStatus = changes.goStatus === undefined ? current.goStatus : changes.goStatus;
  if (!(GO_STATUSES as readonly unknown[]).includes(goStatus)) throw new TripLinkError("Unknown departure status.");
  const stage = changes.stage === undefined ? current.stage : changes.stage;
  if (stage !== "draft" && stage !== "active") throw new TripLinkError("A departure can be a draft or active.");
  const next = cleanDeparture({ ...current, ...Object.fromEntries(Object.entries({ seatsMax: changes.seatsMax, seatsMin: changes.seatsMin, deadline: changes.deadline }).filter(([, v]) => v !== undefined)) });
  if (stage === "active") {
    const problems = activationProblems({ ...next, stage: "draft" }, today);
    if (problems.length) throw new TripLinkError(`Not active yet: ${problems.join(" ")}`);
  }
  if (goStatus === "go" && stage !== "active") throw new TripLinkError("Only an active departure can go ahead. Confirm its seats and make it active first.");
  const at = now();
  // Every statement checks the same revision in one batch, so either all apply or none does.
  const [bumped] = await db.batch([
    db.prepare("UPDATE project_departures SET seats_max=?, seats_min=?, booking_deadline=?, go_status=? WHERE project_id=? AND (SELECT revision FROM project_trip_links WHERE project_id=?)=?").bind(next.seatsMax, next.seatsMin, next.deadline, goStatus, projectId, projectId, expectedRevision),
    db.prepare("INSERT INTO project_departure_stages (project_id,stage,updated_by,updated_at) SELECT ?,?,?,? WHERE (SELECT revision FROM project_trip_links WHERE project_id=?)=? ON CONFLICT(project_id) DO UPDATE SET stage=excluded.stage, updated_by=excluded.updated_by, updated_at=excluded.updated_at").bind(projectId, stage, actor, at, projectId, expectedRevision),
    db.prepare("UPDATE project_trip_links SET revision=revision+1, updated_by=?, updated_at=? WHERE project_id=? AND revision=?").bind(actor, at, projectId, expectedRevision),
  ]);
  if (!bumped?.meta?.changes) throw new TripLinkError("Someone else changed this departure. Reload it and try again.");
  return (await departureAtProject(projectId, db))!;
}

async function departureAtProject(projectId: string, db: Db) {
  const row = await db.prepare(`${DEPARTURE_SELECT} WHERE l.project_id=?`).bind(projectId).first<DepartureRow>();
  return row ? departure(row) : null;
}

/** All departures of a trip, soonest first, with seats counted from bookings. */
export async function departuresForTrip(tripSlug: string, db: Db = database()) {
  if (!validTripSlug(tripSlug)) return [];
  await ensureTripLinks(db);
  const { results } = await db.prepare(`${DEPARTURE_SELECT} WHERE l.type='join' AND l.trip_slug=? ORDER BY l.travel_date`).bind(tripSlug).all<DepartureRow>();
  return Promise.all((results || []).map(async (row) => {
    const item = departure(row), orders = await ordersAt(db, item.tripSlug, item.date);
    // Everyone travelling is counted; only those Sales did not keep off the website's count take seats from it.
    return { ...item, ...seatsFor(orders), left: seatsLeft(item.seatsMax, seatsFor(orders.filter((order) => order.holds !== 0))) };
  }));
}

type Seat = OrderSeat & { holds?: number | null };
async function ordersAt(db: Db, tripSlug: string, date: string): Promise<Seat[]> {
  // A table that does not exist yet in this database: no seats taken.
  const read = (sql: string) => db.prepare(sql).bind(tripSlug, date).all<Seat>().then(({ results }) => results || []);
  const none = () => [] as Seat[];
  return (await Promise.all([
    read("SELECT o.payment, o.handling, o.quantity, k.holds FROM website_orders o LEFT JOIN staff_sale_trips k ON k.order_id=o.id AND k.trip_slug=o.trip_slug WHERE o.trip_slug=? AND o.travel_date=?")
      .catch(() => read("SELECT payment, handling, quantity FROM website_orders WHERE trip_slug=? AND travel_date=?")).catch(none),
    // The trip inside a booking of several trips made by Sales (lib/website/staff-sales.ts).
    read("SELECT w.payment, w.handling, i.guests AS quantity, i.holds FROM staff_sale_trips i JOIN website_orders w ON w.id=i.order_id WHERE i.trip_slug=? AND i.travel_date=? AND w.trip_slug='private' AND i.trip_slug<>'private'").catch(none),
  ])).flat();
}

/** Links a private tour's proposal Project to the customer's request. */
export async function linkProposal(projectId: string, requestId: string, actor: string, db: Db = database()): Promise<ProjectLink> {
  if (!validProjectId(projectId)) throw new TripLinkError("A proposal needs a Project ID.");
  if (typeof requestId !== "string" || !/^[\w-]{1,80}$/.test(requestId)) throw new TripLinkError("A proposal needs a request.");
  await ensureTripLinks(db);
  const linked = await linkFor(projectId, db);
  if (linked) {
    if (linked.type === "private" && linked.requestId === requestId) return linked;
    throw new TripLinkError(`Project ${projectId} is already linked.`);
  }
  const at = now();
  await db.batch([
    db.prepare("INSERT INTO project_trip_links (project_id,type,trip_slug,travel_date,request_id,revision,updated_by,updated_at) VALUES (?,'private','','',?,1,?,?)").bind(projectId, requestId, actor, at),
    db.prepare("INSERT INTO project_proposals (project_id,request_id) VALUES (?,?)").bind(projectId, requestId),
  ]);
  return (await linkFor(projectId, db))!;
}

/** Removes a Project's link and its type details. The Project row in the Sheet and every booking stay as they are. */
export async function unlinkProject(projectId: string, db: Db = database()) {
  if (!validProjectId(projectId)) return false;
  await ensureTripLinks(db);
  const [removed] = await db.batch([
    db.prepare("DELETE FROM project_trip_links WHERE project_id=?").bind(projectId),
    db.prepare("DELETE FROM project_departures WHERE project_id=?").bind(projectId),
    db.prepare("DELETE FROM project_proposals WHERE project_id=?").bind(projectId),
    db.prepare("DELETE FROM project_departure_stages WHERE project_id=?").bind(projectId),
  ]);
  return Boolean(removed?.meta?.changes);
}

/** Staff-confirmed trip types (the review list). A trip with no row here has no confirmed type yet. */
export async function setTripType(tripSlug: string, type: unknown, actor: string, db: Db = database()) {
  if (!validTripSlug(tripSlug)) throw new TripLinkError("Unknown trip.");
  if (!isTripType(type)) throw new TripLinkError("Trip type must be standard, join or private.");
  await ensureTripLinks(db);
  await db.prepare("INSERT INTO trip_types (trip_slug,type,confirmed_by,confirmed_at) VALUES (?,?,?,?) ON CONFLICT(trip_slug) DO UPDATE SET type=excluded.type, confirmed_by=excluded.confirmed_by, confirmed_at=excluded.confirmed_at").bind(tripSlug, type, actor, now()).run();
}
export async function tripTypes(db: Db = database()): Promise<Record<string, TripType>> {
  await ensureTripLinks(db);
  const { results } = await db.prepare("SELECT trip_slug, type FROM trip_types").all<{ trip_slug: string; type: TripType }>();
  return Object.fromEntries((results || []).map((row) => [row.trip_slug, row.type]));
}

// Marketing reads dates without requesting orders, seat counts or staff identities.
export async function salesDates(db: Db = database()) {
  await ensureTripLinks(db);
  return (await db.prepare(
    "SELECT trip_slug AS slug, travel_date AS date, booking_deadline AS deadline, stage, go_status AS decision FROM (" +
    DEPARTURE_SELECT + " WHERE l.type='join') ORDER BY travel_date, trip_slug"
  ).all<{slug:string;date:string;deadline:string;stage:string;decision:string}>()).results;
}
