import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { readDocs } from "@/lib/website/store";
import type { Trip } from "@/lib/website/model";
import { activationProblems, checkDepartureTarget, departureWarnings, goSuggestion, suggestTripType, TripLinkError, tripOptionDays, validProjectId, validTripSlug } from "@/lib/projects/trip-links-model";
import { addDeparture, departureAt, departuresForTrip, linkFor, setTripType, tripTypes, updateDeparture } from "@/lib/projects/trip-links-store";
import { autoSettings, projectTypeChoices, saveAutoSetting } from "@/lib/projects/trip-auto";
import { callStudio } from "@/lib/studio/server";
import { liveSeatsOn, setLiveSeats } from "@/lib/projects/trip-live-seats";

const headers = { "Cache-Control": "no-store" };
const today = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);

async function access() {
  const user = await getChatGPTUser();
  if (!user) throw new TripLinkError("Sign in required.");
  const [website, sales, projects] = await Promise.all([pageAccess(user.email, "marketing.website"), pageAccess(user.email, "sales.pipeline"), pageAccess(user.email, "workspace.projects")]);
  return { user, view: website.view || sales.view || projects.view, editDepartures: sales.edit, editType: sales.edit };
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
  return (await departuresForTrip(slug)).map((item) => ({ ...item, suggestion: goSuggestion(item, item.paid + item.contract, today()), warnings: departureWarnings(item), activation: item.stage === "draft" ? activationProblems(item, today()) : [] }));
}
/** The trip must be a confirmed join tour and the date one of its dated options. Throws with the reason. */
async function checkTarget(tripSlug: unknown, date: unknown) {
  if (!validTripSlug(tripSlug)) throw new TripLinkError("A departure needs a website trip.");
  const [types, all] = await Promise.all([tripTypes(), trips()]), info = all.find((item) => item.slug === tripSlug);
  if (!info) throw new TripLinkError("Unknown trip.");
  checkDepartureTarget({ type: types[tripSlug], optionDays: info.days, date: String(date || "") });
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
        if (!who.editType) return refuse("Sales edit access is needed to set a trip's type.");
        if (body.type !== "join" && (await departuresForTrip(String(body.tripSlug))).length) throw new TripLinkError("This trip has existing departures.");
        await setTripType(String(body.tripSlug || ""), body.type, actor);
        return NextResponse.json({ ok: true, types: await tripTypes() }, { headers });
      case "checkDeparture": {
        if (!who.editDepartures) return refuse("Sales edit access is needed to add a departure.");
        await checkTarget(body.tripSlug, body.date);
        const date = String(body.date), existing = await departureAt(String(body.tripSlug), date);
        return NextResponse.json({ existing: existing?.projectId || null }, { headers });
      }
      case "addDeparture": {
        if (!who.editDepartures) return refuse("Sales edit access is needed to add a departure.");
        await checkTarget(body.tripSlug, body.date);
        if (body.projectId != null) throw new TripLinkError("Refresh and add this departure in Sales.");
        const result = await addDeparture({ projectId: "DEP" + crypto.randomUUID().replaceAll("-", ""), tripSlug: body.tripSlug, date: body.date, seatsMax: body.seatsMax, seatsMin: body.seatsMin, deadline: body.deadline }, actor, undefined, today());
        return NextResponse.json(result, { headers });
      }
      case "updateDeparture": {
        if (!who.editDepartures) return refuse("Sales edit access is needed to change a departure.");
        const departure = await updateDeparture(String(body.projectId || ""), (body.changes || {}) as Record<string, unknown>, Number(body.expectedRevision), actor, undefined, today());
        return NextResponse.json({ departure }, { headers });
      }
      case "setAutoSetting": {
        if (!(await pageAccess(actor, "workspace.projects")).edit) return refuse("Organisation project edit access is needed to change this switch.");
        const setting = await saveAutoSetting(body.type, { enabled: body.enabled, projectType: body.projectType }, actor, (b) => callStudio(b, 1));
        return NextResponse.json({ setting }, { headers });
      }
      case "setLiveSeats": {
        // Sales owns availability and type.
        if (!who.editType) return refuse("Sales edit access is needed to show seats on the website.");
        return NextResponse.json({ liveSeats: await setLiveSeats(String(body.tripSlug || ""), body.enabled === true, actor) }, { headers });
      }
      default:
        throw new TripLinkError("Unknown action.");
    }
  } catch (error) {
    return failure(error instanceof SyntaxError ? new TripLinkError("Invalid request.") : error, /changed this departure/.test(String((error as Error)?.message)) ? 409 : 400);
  }
}
