import "server-only";
import { env } from "cloudflare:workers";
import { oncePerDatabase } from "@/lib/once-per-database";
import { TripLinkError, validDay, validTripSlug, type TripType } from "./trip-links-model";
import { departureAt, ensureTripLinks, tripTypes } from "./trip-links-store";

// Stage 3: work that staff add to Sales gets its Project. Runs only from the existing "Add to Sales" step, never
// from a payment or a public form, and only for types whose switch is on. A Project's type comes from the
// Project Sheet's own dropdown, chosen by staff, so nothing outside that list is ever written. A failure here
// never undoes or blocks the Sales booking: it is reported back and staff can link the Project by hand.

type Db = NonNullable<typeof env.DB>;
export const AUTO_TYPES = ["standard", "private"] as const;
export type AutoType = (typeof AUTO_TYPES)[number];
export type AutoSetting = { type: AutoType; enabled: boolean; projectType: string; updatedBy: string; updatedAt: string };
export type AutoResult = { projectId: string; created: boolean; kind: TripType } | { skipped: string } | { warning: string };
type Studio = (body: Record<string, unknown>) => Promise<unknown>;

function database(): Db {
  if (!env.DB) throw new TripLinkError("Trip link storage is unavailable.");
  return env.DB;
}
export function ensureAutoSettings(db: Db = database()) {
  return oncePerDatabase(db, "trip_project_settings_v1", async () => {
    await ensureTripLinks(db);
    await db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS trip_project_settings (type TEXT PRIMARY KEY CHECK (type IN ('standard','private')), enabled INTEGER NOT NULL DEFAULT 0, project_type TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)"),
      // One Project per website order or request, even if two people add it to Sales at once.
      db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS project_trip_links_source ON project_trip_links(type, request_id) WHERE request_id<>''"),
    ]);
  });
}
export async function autoSettings(db: Db = database()): Promise<Record<AutoType, AutoSetting>> {
  await ensureAutoSettings(db);
  const { results } = await db.prepare("SELECT type, enabled, project_type, updated_by, updated_at FROM trip_project_settings").all<{ type: AutoType; enabled: number; project_type: string; updated_by: string; updated_at: string }>();
  const off = (type: AutoType): AutoSetting => ({ type, enabled: false, projectType: "", updatedBy: "", updatedAt: "" });
  const out = { standard: off("standard"), private: off("private") };
  for (const row of results || []) if (row.type in out) out[row.type] = { type: row.type, enabled: !!row.enabled && !!row.project_type, projectType: row.project_type, updatedBy: row.updated_by, updatedAt: row.updated_at };
  return out;
}

/** Only someone who may create Projects in Studio gets one created for them. */
export async function mayCreateProjects(email: string) {
  const { pageAccess } = await import("@/lib/access");
  const [org, projects] = await Promise.all([pageAccess(email, "workspace.projects"), pageAccess(email, "marketing.projects")]);
  return org.edit || projects.edit;
}

/** The Project Sheet's "Project Type" choices, read live. */
export async function projectTypeChoices(studio: Studio): Promise<string[]> {
  const schema = (await studio({ action: "v3.schema", sheet: "Project" })) as { fields?: Array<{ name: string; options?: string[] }> };
  const options = schema?.fields?.find((field) => field.name === "Project Type")?.options || [];
  return [...new Set(options.map((option) => String(option).trim()).filter(Boolean))];
}

/** Turns a switch on or off. Turning it on needs a Project type that is in the Sheet's dropdown now. */
export async function saveAutoSetting(type: unknown, input: { enabled?: unknown; projectType?: unknown }, actor: string, studio: Studio, db: Db = database()) {
  if (!AUTO_TYPES.includes(type as AutoType)) throw new TripLinkError("Only Standard trips and Private tours have this switch.");
  const projectType = String(input.projectType ?? "").trim(), enabled = input.enabled === true;
  if (enabled || projectType) {
    const choices = await projectTypeChoices(studio);
    if (!projectType) throw new TripLinkError("Choose the Project type these Projects get before turning this on.");
    if (!choices.includes(projectType)) throw new TripLinkError(`“${projectType}” is not in the Project Sheet's Project Type list.`);
    if (/^join tour$/i.test(projectType)) throw new TripLinkError("Join Tour is kept for join-tour departures.");
  }
  await ensureAutoSettings(db);
  await db.prepare("INSERT INTO trip_project_settings (type, enabled, project_type, updated_by, updated_at) VALUES (?,?,?,?,?) ON CONFLICT(type) DO UPDATE SET enabled=excluded.enabled, project_type=excluded.project_type, updated_by=excluded.updated_by, updated_at=excluded.updated_at")
    .bind(type, enabled ? 1 : 0, projectType, actor, new Date().toISOString()).run();
  return (await autoSettings(db))[type as AutoType];
}

const clean = (value: string, max = 120) => value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/^[=+@-]+/, "").trim().slice(0, max);
const longDay = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** After linking: if someone else linked this order or request a moment earlier, theirs stands and ours is named. */
async function settled(db: Db, type: "standard" | "private", source: string, projectId: string): Promise<AutoResult> {
  const linked = await db.prepare("SELECT project_id FROM project_trip_links WHERE type=? AND request_id=?").bind(type, source).first<{ project_id: string }>();
  if (linked && linked.project_id !== projectId) return { warning: `This was linked to ${linked.project_id} a moment earlier. ${projectId} was also created and is not linked; you can delete it.` };
  return { projectId, created: true, kind: type };
}

async function createProject(studio: Studio, requestId: string, changes: Record<string, string>, actor: string) {
  const saved = (await studio({ action: "v4.writeRecord", sheet: "Project", changes, requestId, actorEmail: actor, actorName: actor })) as { ok?: boolean; id?: unknown; error?: string };
  if (saved?.ok === false || typeof saved?.id !== "string" || !/^PRJ[\w-]+$/.test(saved.id)) throw new TripLinkError(saved?.error || "The Project could not be created.");
  return saved.id;
}

/**
 * A paid website order added to Sales. Join tour: the order already counts towards its departure, so this only
 * names that Project. Standard trip with the switch on: one Project per order, created once.
 */
export async function projectForOrder(order: { id: string; tripSlug: string; tripTitle: string; travelDate: string; quantity: number; customerName: string }, actor: string, studio: Studio, db: Db = database()): Promise<AutoResult> {
  try {
    if (!validTripSlug(order.tripSlug)) return { skipped: "This booking is not for a website trip." };
    const type = (await tripTypes(db))[order.tripSlug];
    if (!type) return { skipped: "The trip's type is not confirmed yet (Sales › Tour programs › Operations)." };
    if (type === "join") {
      const departure = validDay(order.travelDate) ? await departureAt(order.tripSlug, order.travelDate, db) : null;
      return departure ? { projectId: departure.projectId, created: false, kind: "join" } : { skipped: "No departure for this trip and date yet. Add the date in Sales › Tour programs." };
    }
    if (type !== "standard") return { skipped: "Private tours get their Project from the request, not the order." };
    const setting = (await autoSettings(db)).standard;
    if (!setting.enabled) return { skipped: "Projects for Standard trip bookings are switched off." };
    await ensureTripLinks(db);
    const existing = await db.prepare("SELECT project_id FROM project_trip_links WHERE type='standard' AND request_id=?").bind(order.id).first<{ project_id: string }>();
    if (existing) return { projectId: existing.project_id, created: false, kind: "standard" };
    const projectId = await createProject(studio, "trip-order-" + order.id, {
      "Project Name": clean(`${clean(order.tripTitle)} · ${clean(order.customerName) || "Website customer"} · ${validDay(order.travelDate) ? longDay(order.travelDate) : order.travelDate}`),
      "Project Type": setting.projectType,
      ...(validDay(order.travelDate) ? { "Start Date": order.travelDate, "End Date": order.travelDate } : {}),
      Remarks: clean(`Website order ${order.id} · ${order.quantity} travellers`, 300),
    }, actor);
    await db.prepare("INSERT OR IGNORE INTO project_trip_links (project_id,type,trip_slug,travel_date,request_id,revision,updated_by,updated_at) VALUES (?,'standard',?,?,?,1,?,?)")
      .bind(projectId, order.tripSlug, validDay(order.travelDate) ? order.travelDate : "", order.id, actor, new Date().toISOString()).run();
    return await settled(db, "standard", order.id, projectId);
  } catch (error) {
    return { warning: `Added to Sales, but the Project was not created: ${error instanceof Error ? error.message : "unknown error"}` };
  }
}

/** A website request added to Sales. With the Private tour switch on, it gets one proposal Project, created once. */
export async function projectForRequest(request: { id: string; title: string; name: string; day: string; guests: number }, actor: string, studio: Studio, db: Db = database()): Promise<AutoResult> {
  try {
    const setting = (await autoSettings(db)).private;
    if (!setting.enabled) return { skipped: "Projects for Private tour requests are switched off." };
    await ensureTripLinks(db);
    const existing = await db.prepare("SELECT project_id FROM project_trip_links WHERE type='private' AND request_id=?").bind(request.id).first<{ project_id: string }>();
    if (existing) return { projectId: existing.project_id, created: false, kind: "private" };
    const projectId = await createProject(studio, "trip-request-" + request.id, {
      "Project Name": clean(`${clean(request.title)} · ${clean(request.name) || "Website customer"}`),
      "Project Type": setting.projectType,
      ...(validDay(request.day) ? { "Start Date": request.day } : {}),
      Remarks: clean(`Website request ${request.id} · ${request.guests} travellers`, 300),
    }, actor);
    await db.prepare("INSERT OR IGNORE INTO project_trip_links (project_id,type,trip_slug,travel_date,request_id,revision,updated_by,updated_at) VALUES (?,'private','','',?,1,?,?)").bind(projectId, request.id, actor, new Date().toISOString()).run();
    const result = await settled(db, "private", request.id, projectId);
    if ("created" in result && result.created) await db.prepare("INSERT OR IGNORE INTO project_proposals (project_id,request_id) VALUES (?,?)").bind(projectId, request.id).run();
    return result;
  } catch (error) {
    return { warning: `Added to Sales, but the Project was not created: ${error instanceof Error ? error.message : "unknown error"}` };
  }
}

