import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { readDocs } from "@/lib/website/store";
import type { Trip } from "@/lib/website/model";
import { activationProblems, checkDepartureTarget, departureWarnings, goSuggestion, suggestTripType, TripLinkError, tripOptionDays, validProjectId, validTripSlug } from "@/lib/projects/trip-links-model";
import { addDeparture, departureAt, departuresForTrip, linkFor, setTripType, tripTypes, unlinkProject, updateDeparture } from "@/lib/projects/trip-links-store";
import { autoSettings, projectTypeChoices, saveAutoSetting } from "@/lib/projects/trip-auto";
import { callStudio } from "@/lib/studio/server";
import { applyMigration, migrationPlan, selection } from "@/lib/projects/trip-migration";
import { liveSeatsOn, setLiveSeats } from "@/lib/projects/trip-live-seats";

// Trips and their Projects, for the trip editor (Website → Trips) and the Project popup. Departures are
// operations, so changing them needs the same access as editing a Join Tour Project in Studio. The trip type
// is website content, so confirming it needs website edit access.

const headers = { "Cache-Control": "no-store" };
const today = () => new Date().toISOString().slice(0, 10);

async function access() {
  const user = await getChatGPTUser();
  if (!user) throw new TripLinkError("Sign in required.");
  const [website, joinTour, projects] = await Promise.all([pageAccess(user.email, "marketing.website"), pageAccess(user.email, "marketing.join_tour"), pageAccess(user.email, "workspace.projects")]);
  return { user, view: website.view || joinTour.view || projects.view, editDepartures: joinTour.edit || projects.edit, editType: website.edit };
}
function failure(error: unknown, status = 400) {
  const known = error instanceof TripLinkError;
  const message = known ? error.message : "Trip links are unavailable. Try again.";
  return NextResponse.json({ error: message }, { status: known ? (message === "Sign in required." ? 401 : status) : 503, headers });
}
const refuse = (message: string) => NextResponse.json({ error: message }, { status: 403, headers });

async function trips() {
  const docs = (await readDocs()).filter((doc) => doc.kind === "trip");
  return docs.map((doc) => doc.data as Trip).map((trip) => ({ slug: trip.slug, title: trip.title, published: trip.published, suggested: suggestTripType(trip), days: tripOptionDays(trip.options) }));
}
async function withSuggestion(slug: string) {
  return (await departuresForTrip(slug)).map((item) => ({ ...item, suggestion: goSuggestion(item, item.paid, today()), warnings: departureWarnings(item), activation: item.stage === "draft" ? activationProblems(item, today()) : [] }));
}
/** The trip must be a confirmed join tour and the date one of its dated options. Throws with the reason. */
async function checkTarget(tripSlug: unknown, date: unknown) {
  if (!validTripSlug(tripSlug)) throw new TripLinkError("A departure needs a website trip.");
  const [types, all] = await Promise.all([tripTypes(), trips()]), info = all.find((item) => item.slug === tripSlug);
  if (!info) throw new TripLinkError("Unknown trip.");
  checkDepartureTarget({ type: types[tripSlug], optionDays: info.days, date: String(date || "") });
}
/** Join Tour Projects in the Studio Sheet with no link, on this date: link one of these instead of creating another. */
async function unlinkedStudioProjectsOn(date: string) {
  const data = (await callStudio({ action: "v4.studio", sheets: ["Project"] }, 1)) as { tables?: { Project?: { schema: { headers: string[] }; rows: Array<{ id: string; values: unknown[] }> } } };
  const table = data?.tables?.Project;
  if (!table) throw new TripLinkError("Could not check the Project Sheet for an existing Project on this date. Try again.");
  const headers = table.schema.headers, typeCol = headers.indexOf("Project Type"), nameCol = headers.indexOf("Project Name"), dateCol = headers.indexOf("Departure Date");
  const out: Array<{ projectId: string; name: string }> = [];
  for (const row of table.rows) {
    if (typeCol < 0 || String(row.values[typeCol] || "").trim().toLowerCase() !== "join tour" || String(row.values[dateCol] ?? "").slice(0, 10) !== date) continue;
    if (await linkFor(row.id)) continue;
    out.push({ projectId: row.id, name: String(row.values[nameCol] ?? "") });
  }
  return out;
}

export async function GET(request: Request) {
  try {
    const who = await access();
    if (!who.view) return refuse("You do not have access to trips or join tours.");
    const query = new URL(request.url).searchParams, can = { editDepartures: who.editDepartures, editType: who.editType };
    const project = query.get("project"), trip = query.get("trip");
    if (query.has("settings")) {
      const manage = (await pageAccess(who.user.email, "workspace.projects")).edit;
      const settings = await autoSettings();
      // The live dropdown is read only for people who may change the switches.
      const choices = manage ? await projectTypeChoices((b) => callStudio(b, 1)).catch(() => [] as string[]) : [];
      return NextResponse.json({ settings, choices: choices.filter((c) => !/^join tour$/i.test(c)), canManage: manage }, { headers });
    }
    if (project) {
      if (!validProjectId(project)) throw new TripLinkError("Unknown Project.");
      const link = await linkFor(project);
      const departure = link?.type === "join" ? (await withSuggestion(link.tripSlug)).find((item) => item.projectId === project) || null : null;
      const all = await trips(), title = link?.tripSlug ? all.find((item) => item.slug === link.tripSlug)?.title || link.tripSlug : "";
      const types = await tripTypes();
      return NextResponse.json({ link, departure, tripTitle: title, trips: all.map((item) => ({ ...item, type: types[item.slug] || null })), ...can }, { headers });
    }
    if (trip) {
      if (!validTripSlug(trip)) throw new TripLinkError("Unknown trip.");
      const types = await tripTypes(), info = (await trips()).find((item) => item.slug === trip);
      return NextResponse.json({ type: types[trip] || null, suggested: info?.suggested || null, departures: await withSuggestion(trip), liveSeats: await liveSeatsOn(trip), ...can }, { headers });
    }
    throw new TripLinkError("Ask for a trip or a Project.");
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    if (request.headers.get("origin") !== new URL(request.url).origin) return refuse("Open this from Planner.");
    const who = await access();
    const body = (await request.json()) as Record<string, unknown>, actor = who.user.email;
    switch (body.action) {
      case "setType":
        if (!who.editType) return refuse("Website edit access is needed to set a trip's type.");
        await setTripType(String(body.tripSlug || ""), body.type, actor);
        return NextResponse.json({ ok: true, types: await tripTypes() }, { headers });
      case "checkDeparture": {
        // Before "Add date" creates a new Project: the same checks as addDeparture, plus any existing departure and
        // any unlinked Join Tour Project on that date, so an existing Project is linked instead of duplicated.
        if (!who.editDepartures) return refuse("Join tour edit access is needed to add a departure.");
        await checkTarget(body.tripSlug, body.date);
        const date = String(body.date), existing = await departureAt(String(body.tripSlug), date);
        return NextResponse.json({ existing: existing?.projectId || null, studio: existing ? [] : await unlinkedStudioProjectsOn(date) }, { headers });
      }
      case "addDeparture": {
        if (!who.editDepartures) return refuse("Join tour edit access is needed to add a departure.");
        await checkTarget(body.tripSlug, body.date);
        const result = await addDeparture({ projectId: body.projectId, tripSlug: body.tripSlug, date: body.date, seatsMax: body.seatsMax, seatsMin: body.seatsMin, deadline: body.deadline }, actor, undefined, today());
        return NextResponse.json(result, { headers });
      }
      case "updateDeparture": {
        if (!who.editDepartures) return refuse("Join tour edit access is needed to change a departure.");
        const departure = await updateDeparture(String(body.projectId || ""), (body.changes || {}) as Record<string, unknown>, Number(body.expectedRevision), actor, undefined, today());
        return NextResponse.json({ departure }, { headers });
      }
      case "setAutoSetting": {
        if (!(await pageAccess(actor, "workspace.projects")).edit) return refuse("Organisation project edit access is needed to change this switch.");
        const setting = await saveAutoSetting(body.type, { enabled: body.enabled, projectType: body.projectType }, actor, (b) => callStudio(b, 1));
        return NextResponse.json({ setting }, { headers });
      }
      case "setLiveSeats": {
        // What the public trip page shows, so it needs website edit access.
        if (!who.editType) return refuse("Website edit access is needed to show seats on the website.");
        return NextResponse.json({ liveSeats: await setLiveSeats(String(body.tripSlug || ""), body.enabled === true, actor) }, { headers });
      }
      case "migration": {
        // Stage 4: always shows the plan; writes only with apply:true. Organisation project edit access only.
        if (!(await pageAccess(actor, "workspace.projects")).edit) return refuse("Organisation project edit access is needed to review the migration.");
        const all = (await readDocs()).filter((doc) => doc.kind === "trip").map((doc) => doc.data as Trip), studio = (b: Record<string, unknown>) => callStudio(b, 1);
        if (body.apply === true) {
          // Apply saves only the trips staff ticked, so a decided trip can be left without a type.
          const only = selection(body.only);
          if (!only || !only.length) return NextResponse.json({ error: "Tick the trips to save." }, { status: 400, headers });
          return NextResponse.json(await applyMigration(all, studio, today(), actor, only), { headers });
        }
        return NextResponse.json({ written: [], plan: await migrationPlan(all, studio, today()) }, { headers });
      }
      case "unlink":
        if (!who.editDepartures) return refuse("Join tour edit access is needed to unlink a Project.");
        return NextResponse.json({ removed: await unlinkProject(String(body.projectId || "")) }, { headers });
      default:
        throw new TripLinkError("Unknown action.");
    }
  } catch (error) {
    return failure(error instanceof SyntaxError ? new TripLinkError("Invalid request.") : error, /changed this departure/.test(String((error as Error)?.message)) ? 409 : 400);
  }
}
