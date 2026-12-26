"use client";
import { useCallback, useEffect, useState } from "react";
import { CalendarPlus, ExternalLink, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DEPARTURE_STAGE_LABEL, TRIP_TYPE_LABEL, TRIP_TYPES, type DepartureStage, type Suggestion, type TripType } from "@/lib/projects/trip-links-model";
import "./trip-departures.css";

// One trip, its Projects. Shown in the trip editor (Website → Trips) and in a Join Tour Project's popup.
// A departure can be added from either place; both end in the same Project and the same link.

type GoStatus = "open" | "go" | "no_go" | "moved";
export type DepartureRow = { projectId: string; tripSlug: string; date: string; seatsMax: number | null; seatsMin: number | null; deadline: string; goStatus: GoStatus; stage: DepartureStage; revision: number; paid: number; held: number; left: number | null; suggestion: Suggestion; warnings: string[]; activation: string[] };
type TripChoice = { slug: string; title: string; published: boolean; suggested: TripType; type: TripType | null; days: string[] };

const STATUS_LABEL: Record<GoStatus, string> = { open: "Open", go: "Going ahead", no_go: "Not going ahead", moved: "Moved" };
const SUGGESTION_LABEL: Record<Suggestion, string> = { minimum_reached: "Minimum reached", below_minimum_after_deadline: "Below minimum after the booking deadline. Decide go or no-go.", waiting: "Waiting for bookings", decided: "", minimum_missing: "No minimum set, so go or no-go cannot be suggested.", draft: "", historical: "Kept as a record of a past date. Not on sale; it does not show that the trip ran." };
const day = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : iso || "Not set");
const projectHref = (id: string) => "/studio?item=" + encodeURIComponent("Project:" + id);
const isoDay = (value: string) => (/^\d{4}-\d{2}-\d{2}/.test(value || "") ? value.slice(0, 10) : "");

async function post<T>(body: Record<string, unknown>): Promise<T> {
  const response = await fetch("/api/trip-links", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await response.json().catch(() => ({}))) as { error?: string; ok?: boolean; id?: unknown };
  if (!response.ok) throw new Error(data.error || "Could not save. Try again.");
  return data as T;
}
async function read<T>(query: string): Promise<T> {
  const response = await fetch("/api/trip-links?" + query, { cache: "no-store" });
  const data = (await response.json().catch(() => ({}))) as { error?: string; ok?: boolean; id?: unknown };
  if (!response.ok) throw new Error(data.error || "Could not load departures.");
  return data as T;
}

/** Creates the departure's Project through the same Studio save as the Projects page. Null when the save was queued. */
async function createDepartureProject(title: string, date: string, deadline: string): Promise<string | null> {
  const response = await fetch("/api/studio", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sheet: "Project", changes: { "Project Name": `${title} · ${day(date)}`, "Project Type": "Join Tour", "Departure Date": date, "Booking Deadline": deadline }, requestId: crypto.randomUUID() }),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string; ok?: boolean; id?: unknown };
  if (!response.ok || data.ok === false) throw new Error(data.error || "Could not create the departure's Project.");
  return typeof data.id === "string" && /^PRJ/.test(data.id) ? data.id : null;
}

type Draft = { date: string; seatsMax: string; seatsMin: string; deadline: string };
function DepartureFields({ value, onChange, dateLocked }: { value: Draft; onChange: (next: Draft) => void; dateLocked?: boolean }) {
  const set = (key: keyof Draft) => (event: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [key]: event.target.value });
  return <div className="td-fields">
    <label><span>Travel date</span><Input type="date" required value={value.date} disabled={dateLocked} onChange={set("date")}/></label>
    <label><span>Booking deadline</span><Input type="date" value={value.deadline} max={value.date || undefined} onChange={set("deadline")}/><small>Empty: the travel date.</small></label>
    <label><span>Maximum seats</span><Input type="number" min={1} max={999} inputMode="numeric" value={value.seatsMax} onChange={set("seatsMax")}/></label>
    <label><span>Minimum to go ahead</span><Input type="number" min={1} max={999} inputMode="numeric" value={value.seatsMin} onChange={set("seatsMin")}/></label>
  </div>;
}
const numberOrNull = (value: string) => (value.trim() === "" ? null : Number(value));
const emptyDraft = (date = "", deadline = ""): Draft => ({ date, seatsMax: "", seatsMin: "", deadline });

function Seats({ item }: { item: DepartureRow }) {
  return <span className="td-seats"><strong>{item.paid}</strong>{item.seatsMax !== null ? ` of ${item.seatsMax}` : ""} paid{item.held ? ` · ${item.held} at checkout` : ""}{item.seatsMin !== null ? ` · minimum ${item.seatsMin}` : ""}</span>;
}
function Status({ item }: { item: DepartureRow }) {
  return <span className="td-status">
    <span className={`td-pill td-stage-${item.stage}`}>{DEPARTURE_STAGE_LABEL[item.stage]}</span>
    {item.stage === "active" && <span className={`td-pill td-${item.goStatus}`}>{STATUS_LABEL[item.goStatus]}</span>}
    {SUGGESTION_LABEL[item.suggestion] && <small className={item.suggestion === "below_minimum_after_deadline" || item.suggestion === "minimum_missing" ? "td-warn" : ""}>{SUGGESTION_LABEL[item.suggestion]}</small>}
    {item.warnings.map((text) => <small key={text} className="td-warn">{text}</small>)}
  </span>;
}

/** Website → Trips: the trip's type and, for a join tour, its departures with Add date. */
export function TripOperations({ slug, title }: { slug: string; title: string }) {
  const [data, setData] = useState<{ type: TripType | null; suggested: TripType | null; departures: DepartureRow[]; liveSeats: boolean; editDepartures: boolean; editType: boolean } | null>(null);
  const [error, setError] = useState(""), [type, setType] = useState<TripType | "">(""), [adding, setAdding] = useState(false), [draft, setDraft] = useState<Draft>(emptyDraft()), [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError("");
    try { const next = await read<NonNullable<typeof data>>("trip=" + encodeURIComponent(slug)); setData(next); setType(next.type || ""); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load departures."); }
  }, [slug]);
  useEffect(() => { void load(); }, [load]);

  async function saveType() {
    if (!type) return;
    setBusy(true);
    try { await post({ action: "setType", tripSlug: slug, type }); toast.success(`Saved as ${TRIP_TYPE_LABEL[type]}.`); await load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not save the type."); } finally { setBusy(false); }
  }
  async function toggleLive(enabled: boolean) {
    setBusy(true);
    try { await post({ action: "setLiveSeats", tripSlug: slug, enabled }); toast.success(enabled ? "Seats now show on the trip page." : "The trip page is back to its options."); await load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not change this."); } finally { setBusy(false); }
  }
  async function addDate(event: React.FormEvent) {
    event.preventDefault();
    if (!data || !draft.date) return;
    const existing = data.departures.find((item) => item.date === draft.date);
    if (existing) { toast.info(`${day(draft.date)} already has a departure (${existing.projectId}).`); return; }
    setBusy(true);
    try {
      // Checked before any Project is created: a confirmed join tour, one of its dated options, and no Project already on that date.
      const check = await post<{ existing: string | null; studio: Array<{ projectId: string; name: string }> }>({ action: "checkDeparture", tripSlug: slug, date: draft.date });
      if (check.existing) { toast.info(`${day(draft.date)} already has a departure (${check.existing}).`); return; }
      if (check.studio.length) { toast.warning(`${check.studio.map((p) => p.projectId).join(", ")} is already a Join Tour Project on ${day(draft.date)}. Open it and link it from its Departure panel instead of adding a new one.`); return; }
      const deadline = draft.deadline || draft.date;
      const projectId = await createDepartureProject(title, draft.date, deadline);
      if (!projectId) { toast.info("The Project is queued and will be saved shortly. Link it from the Project once it appears."); setAdding(false); return; }
      const result = await post<{ created: boolean; departure: DepartureRow }>({ action: "addDeparture", projectId, tripSlug: slug, date: draft.date, seatsMax: numberOrNull(draft.seatsMax), seatsMin: numberOrNull(draft.seatsMin), deadline });
      if (result.created) toast.success(`Added ${day(draft.date)} as ${projectId}.`);
      else toast.warning(`Someone added ${day(draft.date)} a moment earlier (${result.departure.projectId}). ${projectId} was created but not linked; you can delete it.`);
      setAdding(false); setDraft(emptyDraft()); await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not add the date."); } finally { setBusy(false); }
  }

  const effective = data?.type || data?.suggested || null;
  return <section className="wm-group td-ops" aria-label="Operations">
    <div className="td-head"><h3>Operations</h3><Button type="button" variant="ghost" size="sm" onClick={() => void load()} aria-label="Reload operations"><RefreshCw/></Button></div>
    <p className="wm-hint">Each departure is a Project. Seats are counted from bookings. Dates, seats and go decisions are changed here or in the Project; the content above stays in this editor.</p>
    {error && <p className="wm-notice" role="alert">{error}</p>}
    {!data && !error && <p className="wm-hint">Loading…</p>}
    {data && <>
      <div className="td-type">
        <label><span>Trip type</span>
          <select className="td-select" value={type} disabled={!data.editType || busy} onChange={(event) => setType(event.target.value as TripType)}>
            <option value="" disabled>Not confirmed</option>
            {TRIP_TYPES.map((item) => <option key={item} value={item}>{TRIP_TYPE_LABEL[item]}</option>)}
          </select>
        </label>
        {data.editType && type && type !== data.type && <Button type="button" size="sm" onClick={() => void saveType()} disabled={busy}>Save type</Button>}
        {!data.type && data.suggested && <small className="wm-hint">Suggested: {TRIP_TYPE_LABEL[data.suggested]}. Confirm it to remove this note.</small>}
      </div>
      {effective === "join" && <div className="td-departures">
        <div className="td-head"><span className="wm-rows-label">Departures</span>{data.editDepartures && !adding && <Button type="button" variant="outline" size="sm" onClick={() => setAdding(true)}><CalendarPlus/> Add date</Button>}</div>
        {adding && <form className="td-add" onSubmit={(event) => void addDate(event)}>
          <DepartureFields value={draft} onChange={setDraft}/>
          <p className="wm-hint">Creates a Join Tour Project named “{title} · {draft.date ? day(draft.date) : "date"}” and links it to this trip as a draft. If the Project Sheet already has a Join Tour Project on that date, link that one instead. The date must be one of the trip’s dated options.</p>
          <div className="td-actions"><Button type="submit" size="sm" disabled={busy || !draft.date}>{busy ? "Adding…" : "Add date"}</Button><Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => { setAdding(false); setDraft(emptyDraft()); }}>Cancel</Button></div>
        </form>}
        <div className="td-live">
          <div className="td-when"><strong>Seats on the website: {data.liveSeats ? "On" : "Off"}</strong><small>{data.liveSeats ? "The trip page shows seats left for dates that are departures, and checkout refuses a full, closed, draft or past one." : "The trip page shows its options as it always has. Departures, drafts included, do not change what is on sale."}</small></div>
          {data.editType && <Button type="button" size="sm" variant={data.liveSeats ? "outline" : "default"} disabled={busy} onClick={() => void toggleLive(!data.liveSeats)}>{data.liveSeats ? "Turn off" : "Turn on"}</Button>}
        </div>
        {data.departures.length === 0 && !adding && <p className="wm-hint">No departures yet. Until one is added, the trip page keeps its current dates and options.</p>}
        {data.departures.some((item) => item.stage === "draft") && <p className="wm-hint">Drafts are not active: set the maximum and minimum seats, then make each active from its Project.</p>}
        {data.departures.length > 0 && <ul className="td-list">{data.departures.map((item) => <li key={item.projectId}>
          <div className="td-when"><strong>{day(item.date)}</strong><small>Booking closes {day(item.deadline)}</small></div>
          <Seats item={item}/><Status item={item}/>
          <a className="td-open" href={projectHref(item.projectId)}><ExternalLink aria-hidden="true"/>Open {item.projectId}</a>
        </li>)}</ul>}
      </div>}
      {effective === "standard" && <p className="wm-hint">Standard trip: a paid booking gets its own Project when staff add it to Sales, if the switch below is on.</p>}
      {effective === "private" && <p className="wm-hint">Private tour: a private request gets a proposal Project when staff add it to Sales, if the switch below is on.</p>}
      <SalesProjectSwitches/>
    </>}
  </section>;
}

type AutoSetting = { type: "standard" | "private"; enabled: boolean; projectType: string; updatedBy: string; updatedAt: string };
/** The two switches for Projects created from "Add to Sales". They apply to every trip. */
function SalesProjectSwitches() {
  const [data, setData] = useState<{ settings: Record<"standard" | "private", AutoSetting>; choices: string[]; canManage: boolean } | null>(null);
  const [picked, setPicked] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false);
  const load = useCallback(async () => { try { setData(await read("settings=1")); } catch { setData(null); } }, []);
  useEffect(() => { void load(); }, [load]);
  if (!data) return null;
  async function save(type: "standard" | "private", enabled: boolean) {
    setBusy(true);
    try {
      await post({ action: "setAutoSetting", type, enabled, projectType: picked[type] ?? data!.settings[type].projectType });
      toast.success(enabled ? "Switched on." : "Switched off."); await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not save the switch."); } finally { setBusy(false); }
  }
  const rows: Array<["standard" | "private", string]> = [["standard", "Standard trip bookings"], ["private", "Private tour requests"]];
  return <><details className="td-switches">
    <summary>Projects from Sales (all trips): {rows.map(([t]) => data.settings[t].enabled ? "on" : "off").join(" / ")}</summary>
    <p className="wm-hint">When on, “Add to Sales” on a paid booking or a private request also creates its Project. Join tour bookings never create Projects: they count towards their departure.</p>
    <ul>{rows.map(([type, label]) => { const s = data.settings[type], value = picked[type] ?? s.projectType; return <li key={type}>
      <div className="td-when"><strong>{label}</strong><small>{s.enabled ? `On · creates “${s.projectType}” Projects` : "Off"}{s.updatedBy ? ` · changed by ${s.updatedBy}` : ""}</small></div>
      {data.canManage ? <div className="td-actions">
        <label className="td-inline"><span>Project type</span>
          <select className="td-select" value={value} disabled={busy} onChange={(event) => setPicked({ ...picked, [type]: event.target.value })}>
            <option value="">Choose from the Project Sheet</option>
            {[...new Set([...data.choices, ...(s.projectType ? [s.projectType] : [])])].map((choice) => <option key={choice} value={choice}>{choice}</option>)}
          </select>
        </label>
        {s.enabled ? <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void save(type, false)}>Switch off</Button>
          : <Button type="button" size="sm" disabled={busy || !value} onClick={() => void save(type, true)}>Switch on</Button>}
      </div> : null}
    </li>; })}</ul>
    {data.canManage && data.choices.length === 0 && <p className="wm-hint">The Project Sheet's Project Type list could not be read. Try again later.</p>}
    {!data.canManage && <p className="wm-hint">Organisation project edit access is needed to change these switches.</p>}
  </details>{data.canManage && <MigrationReview/>}</>;
}

type Plan = { today: string; types: Array<{ slug: string; title: string; current: TripType | null; proposed: TripType | null; action: "set" | "keep" | "differs" | "not_decided" }>; unlinkedJoinProjects: Array<{ projectId: string; name: string; departureDate: string }>; ordersWithoutDeparture: Array<{ tripSlug: string; title: string; date: string; orders: number; travellers: number }>; optionDates: Array<{ tripSlug: string; title: string; dates: string[] }> };
/**
 * The same review on Website › Trips, above the list, so it is found without opening a trip. Shown only to people the
 * trip links settings call managers (organisation project edit access), as inside a trip; the server checks again on Apply.
 */
export function TripTypeReview() {
  const [canManage, setCanManage] = useState(false);
  useEffect(() => { read<{ canManage: boolean }>("settings=1").then((data) => setCanManage(!!data.canManage), () => setCanManage(false)); }, []);
  return canManage ? <MigrationReview/> : null;
}

/** Stage 4: a dry run of bringing existing trips onto the model, then one Apply that writes only the decided trip types. */
function MigrationReview() {
  const [plan, setPlan] = useState<Plan | null>(null), [busy, setBusy] = useState(false), [written, setWritten] = useState<number | null>(null);
  // Trips left unticked are not saved: a decided trip can stay without a type.
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  async function run(apply: boolean) {
    setBusy(true);
    try { const result = await post<{ written: unknown[]; plan: Plan }>(apply ? { action: "migration", apply, only: chosen.map((step) => step.slug) } : { action: "migration", apply }); setPlan(result.plan); if (apply) { setWritten(result.written.length); toast.success(`Saved ${result.written.length} trip type${result.written.length === 1 ? "" : "s"}.`); } }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not review the migration."); } finally { setBusy(false); }
  }
  const toSet = plan?.types.filter((step) => step.action === "set") || [], chosen = toSet.filter((step) => !skipped.has(step.slug));
  return <details className="td-switches" onToggle={(event) => { if ((event.currentTarget as HTMLDetailsElement).open && !plan && !busy) void run(false); }}>
    <summary>Bring existing trips onto Projects</summary>
    <p className="wm-hint">A dry run: nothing changes until you press Apply, and Apply only saves the ticked trips, as the types chosen on 24 December 2026, for trips with no confirmed type. Untick a trip to leave it without a type. The rest is a to-do list.</p>
    {!plan && <p className="wm-hint">{busy ? "Checking…" : "Open to check."}</p>}
    {plan && <div className="td-plan">
      <h4>Trip types</h4>
      {toSet.length ? <ul>{toSet.map((step) => <li key={step.slug}><label><input type="checkbox" checked={!skipped.has(step.slug)} disabled={busy} aria-label={"Save " + step.title + " as " + TRIP_TYPE_LABEL[step.proposed!]} onChange={(event) => setSkipped((now) => { const next = new Set(now); if (event.target.checked) next.delete(step.slug); else next.add(step.slug); return next; })} /> <span>{step.title}</span></label><small>{skipped.has(step.slug) ? "left without a type" : "will be saved as " + TRIP_TYPE_LABEL[step.proposed!]}</small></li>)}</ul> : <p className="wm-hint">{written !== null ? "Saved. " : ""}Nothing to save: every decided trip already has a type.</p>}
      {plan.types.filter((step) => step.action === "differs").map((step) => <p key={step.slug} className="td-warn">{step.title}: confirmed as {TRIP_TYPE_LABEL[step.current!]}, decided as {TRIP_TYPE_LABEL[step.proposed!]}. Kept as {TRIP_TYPE_LABEL[step.current!]}.</p>)}
      {plan.types.some((step) => step.action === "not_decided") && <p className="wm-hint">No type decided yet: {plan.types.filter((step) => step.action === "not_decided").map((step) => step.title).join(", ")}. Set these in each trip.</p>}
      <h4>Join Tour Projects without a trip</h4>
      {plan.unlinkedJoinProjects.length ? <ul>{plan.unlinkedJoinProjects.map((p) => <li key={p.projectId}><a className="td-open" href={projectHref(p.projectId)}>{p.projectId}</a><span>{p.name}</span><small>{p.departureDate ? day(p.departureDate) : "No departure date"} · link it from its Departure panel</small></li>)}</ul> : <p className="wm-hint">None.</p>}
      <h4>Paid upcoming bookings with no departure</h4>
      {plan.ordersWithoutDeparture.length ? <ul>{plan.ordersWithoutDeparture.map((o) => <li key={o.tripSlug + o.date}><span>{o.title} · {day(o.date)}</span><small>{o.orders} booking{o.orders === 1 ? "" : "s"}, {o.travellers} travellers · add this date in the trip</small></li>)}</ul> : <p className="wm-hint">None.</p>}
      <h4>Dates in join tour options that are not departures</h4>
      {plan.optionDates.length ? <ul>{plan.optionDates.map((o) => <li key={o.tripSlug}><span>{o.title}</span><small>{o.dates.map(day).join(", ")} · add them with Add date</small></li>)}</ul> : <p className="wm-hint">None.</p>}
      <div className="td-actions"><Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void run(false)}>Check again</Button>{toSet.length > 0 && <Button type="button" size="sm" disabled={busy || !chosen.length} onClick={() => void run(true)}>Apply: save {chosen.length} trip type{chosen.length === 1 ? "" : "s"}</Button>}</div>
    </div>}
  </details>;
}

/**
 * Read-only: what a Standard or Private Project is linked to from Sales (website trip, travel date, request). Shows
 * nothing when the Project has no such link or the viewer has no trip access. It never creates or changes a link.
 */
export function ProjectTripLink({ projectId }: { projectId: string }) {
  type Data = { link: { type: TripType; tripSlug: string; date: string; requestId: string } | null; tripTitle: string };
  const [data, setData] = useState<Data | null>(null);
  useEffect(() => { read<Data>("project=" + encodeURIComponent(projectId)).then(setData, () => setData(null)); }, [projectId]);
  const link = data?.link;
  if (!link || link.type === "join") return null;
  return <section className="td-project" aria-label="Linked trip">
    <div className="td-summary"><div className="td-when">
      <strong>{TRIP_TYPE_LABEL[link.type]}: {data!.tripTitle || (link.type === "private" ? "Private request" : link.tripSlug)}</strong>
      <small>{link.date ? "Travel " + day(link.date) : "Travel date to agree"}{link.requestId ? " · request " + link.requestId : ""}</small>
    </div></div>
  </section>;
}

/** A Join Tour Project's popup: its departure, or a form to link it to a website trip. */
export function ProjectDeparture({ projectId, departureDate, bookingDeadline }: { projectId: string; departureDate?: string; bookingDeadline?: string }) {
  type Data = { link: { type: TripType; tripSlug: string; date: string; requestId: string } | null; departure: DepartureRow | null; tripTitle: string; trips: TripChoice[]; editDepartures: boolean };
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [trip, setTrip] = useState(""), [draft, setDraft] = useState<Draft>(emptyDraft(isoDay(departureDate || ""), isoDay(bookingDeadline || ""))), [editing, setEditing] = useState(false), [confirmUnlink, setConfirmUnlink] = useState(false);
  const load = useCallback(async () => {
    setError("");
    try { setData(await read<Data>("project=" + encodeURIComponent(projectId))); } catch (e) { setError(e instanceof Error ? e.message : "Could not load the departure."); }
  }, [projectId]);
  useEffect(() => { void load(); }, [load]);

  async function run(body: Record<string, unknown>, done: string) {
    setBusy(true);
    try { await post(body); toast.success(done); setEditing(false); setConfirmUnlink(false); await load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not save."); await load(); } finally { setBusy(false); }
  }
  async function link(event: React.FormEvent) {
    event.preventDefault();
    if (!trip || !draft.date) return;
    setBusy(true);
    try {
      const result = await post<{ created: boolean; departure: DepartureRow }>({ action: "addDeparture", projectId, tripSlug: trip, date: draft.date, seatsMax: numberOrNull(draft.seatsMax), seatsMin: numberOrNull(draft.seatsMin), deadline: draft.deadline || draft.date });
      if (result.created) toast.success("Linked to the website trip.");
      else toast.warning(`That trip already has a departure on ${day(draft.date)}: ${result.departure.projectId}. Open that Project instead.`);
      await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not link."); } finally { setBusy(false); }
  }

  const departure = data?.departure;
  const sheetDate = isoDay(departureDate || "");
  // Only confirmed join tours can have departures; the server checks this and the date again.
  const joinTrips = (data?.trips || []).filter((item) => item.type === "join").sort((a, b) => a.title.localeCompare(b.title));
  const chosen = joinTrips.find((item) => item.slug === trip);
  return <section className="td-project" aria-label="Departure">
    <div className="td-head"><h3>Departure</h3><Button type="button" variant="ghost" size="sm" onClick={() => void load()} aria-label="Reload departure"><RefreshCw/></Button></div>
    {error && <p className="td-error" role="alert">{error}</p>}
    {!data && !error && <p className="td-hint">Loading…</p>}
    {data && departure && <>
      <div className="td-summary">
        <div className="td-when"><strong>{data.tripTitle}</strong><small>{day(departure.date)} · booking closes {day(departure.deadline)}</small></div>
        <Seats item={departure}/><Status item={departure}/>
      </div>
      {sheetDate && sheetDate !== departure.date && <p className="td-warn">The Project's Departure Date ({day(sheetDate)}) differs from the linked date ({day(departure.date)}). The linked date is what the website and bookings use.</p>}
      {data.editDepartures && departure.stage === "draft" && <div className="td-activate">
        {departure.activation.length
          ? <p className="td-hint">Draft, not active yet: {departure.activation.join(" ")}</p>
          : <p className="td-hint">Seats are set. Make it active once the capacity is confirmed with the community.</p>}
        <Button type="button" size="sm" disabled={busy || departure.activation.length > 0} onClick={() => void run({ action: "updateDeparture", projectId, expectedRevision: departure.revision, changes: { stage: "active" } }, "The departure is active.")}>Make active</Button>
      </div>}
      {data.editDepartures && departure.stage !== "historical" && <div className="td-actions">
        <label className="td-inline"><span>Decision</span>
          <select className="td-select" value={departure.goStatus} disabled={busy} onChange={(event) => void run({ action: "updateDeparture", projectId, expectedRevision: departure.revision, changes: { goStatus: event.target.value } }, "Decision saved.")}>
            {(Object.keys(STATUS_LABEL) as GoStatus[]).map((item) => <option key={item} value={item} disabled={item === "go" && departure.stage !== "active"}>{STATUS_LABEL[item]}</option>)}
          </select>
        </label>
        {departure.stage === "active" && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void run({ action: "updateDeparture", projectId, expectedRevision: departure.revision, changes: { stage: "draft" } }, "Back to draft.")}>Back to draft</Button>}
        {!editing && <Button type="button" variant="outline" size="sm" onClick={() => { setDraft({ date: departure.date, seatsMax: departure.seatsMax?.toString() || "", seatsMin: departure.seatsMin?.toString() || "", deadline: departure.deadline }); setEditing(true); }}>Change seats or deadline</Button>}
        {!confirmUnlink ? <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmUnlink(true)}>Unlink</Button>
          : <><Button type="button" variant="destructive" size="sm" disabled={busy} onClick={() => void run({ action: "unlink", projectId }, "Unlinked. The Project and its bookings are unchanged.")}>Confirm unlink</Button><Button type="button" variant="ghost" size="sm" onClick={() => setConfirmUnlink(false)}>Keep</Button></>}
      </div>}
      {data.editDepartures && departure.stage === "historical" && <div className="td-actions">
        {!confirmUnlink ? <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmUnlink(true)}>Unlink</Button>
          : <><Button type="button" variant="destructive" size="sm" disabled={busy} onClick={() => void run({ action: "unlink", projectId }, "Unlinked. The Project and its bookings are unchanged.")}>Confirm unlink</Button><Button type="button" variant="ghost" size="sm" onClick={() => setConfirmUnlink(false)}>Keep</Button></>}
      </div>}
      {editing && <form className="td-add" onSubmit={(event) => { event.preventDefault(); void run({ action: "updateDeparture", projectId, expectedRevision: departure.revision, changes: { seatsMax: numberOrNull(draft.seatsMax), seatsMin: numberOrNull(draft.seatsMin), deadline: draft.deadline || departure.date } }, "Departure saved."); }}>
        <DepartureFields value={draft} onChange={setDraft} dateLocked/>
        <p className="td-hint">To move the trip to another date, unlink it and link the new date, so bookings on the old date stay where they are.</p>
        <div className="td-actions"><Button type="submit" size="sm" disabled={busy}>Save</Button><Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancel</Button></div>
      </form>}
    </>}
    {data && data.link && data.link.type !== "join" && <p className="td-hint">Linked as {TRIP_TYPE_LABEL[data.link.type]}{data.link.requestId ? ` to request ${data.link.requestId}` : ""}.</p>}
    {data && !data.link && (data.editDepartures ? <form className="td-add" onSubmit={(event) => void link(event)}>
      <p className="td-hint">Not linked to a website trip yet. Link it so seats are counted from that trip's bookings on this date. It is saved as a draft (or as history for a past date) and is not active until its seats are confirmed.</p>
      <label className="td-wide"><span>Website trip</span>
        <select className="td-select" required value={trip} onChange={(event) => setTrip(event.target.value)}>
          <option value="" disabled>Choose a join tour</option>
          {joinTrips.map((item) => <option key={item.slug} value={item.slug}>{item.title}{item.published ? "" : " · hidden"}</option>)}
        </select>
      </label>
      {!joinTrips.length && <p className="td-hint">No trip is confirmed as a join tour yet. Confirm the type in Website › Trips first.</p>}
      {chosen && draft.date && !chosen.days.includes(draft.date) && <p className="td-warn">{day(draft.date)} is not one of this trip’s dated options{chosen.days.length ? ` (${chosen.days.map(day).join(", ")})` : ""}. Pick one of them, or add the date to the trip first.</p>}
      <DepartureFields value={draft} onChange={setDraft}/>
      <div className="td-actions"><Button type="submit" size="sm" disabled={busy || !trip || !draft.date || (!!chosen && !chosen.days.includes(draft.date))}>{busy ? "Linking…" : "Link to trip"}</Button></div>
    </form> : <p className="td-hint">Not linked to a website trip.</p>)}
  </section>;
}
