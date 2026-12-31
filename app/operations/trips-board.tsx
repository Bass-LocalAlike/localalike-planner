"use client";
import {Performance} from "@/app/performance/panel";
import { useCallback, useEffect, useRef, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FLOWS } from "@/lib/website/journey-model";
import { STAGES, tripReport, type DeliveryTrip, type TripStage } from "@/lib/website/delivery-model";
import "../website/website.css";
import "../sales/journey-board.css";

type View = "operation" | "projects" | "reports";
type Reply = { trips: DeliveryTrip[]; today: string };
const money = (amount: number) => (amount / 100).toLocaleString("en-US", { maximumFractionDigits: 0 });
const day = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" }) : value || "Date to agree");
const projectHref = (id: string) => "/studio?item=" + encodeURIComponent("Project:" + id);
const FILTERS: { key: string; label: string; stages: TripStage[] }[] = [
  { key: "coming", label: "Coming up", stages: ["confirm", "ready", "today"] },
  { key: "confirm", label: "To confirm", stages: ["confirm"] },
  { key: "feedback", label: "Just finished", stages: ["feedback"] },
  { key: "all", label: "All", stages: ["confirm", "ready", "today", "feedback", "done"] },
];
const TITLES: Record<View, [string, string]> = {
  operation: ["Tour operations", "Every paid trip, soonest first. Plan each one in its Project; customer details are on the booking."],
  projects: ["Project portfolio", "Paid trips and the Project each one runs in."],
  reports: ["Project reports", "Paid trips by month and by the person who sold them."],
};

/** Operations, Project portfolio and Project reports: paid website trips, read from the bookings themselves. */
export default function TripsBoard({ view = "operation" }: { view?: View }) {
  const [data, setData] = useState<Reply>(), [error, setError] = useState(""), [loading, setLoading] = useState(false), [filter, setFilter] = useState("coming");
  const turn = useRef(0);
  const load = useCallback(async () => {
    const mine = ++turn.current;
    setLoading(true);
    try {
      const response = await fetch("/api/operations/trips?view=" + view, { cache: "no-store" });
      const reply = (await response.json().catch(() => ({}))) as Reply & { error?: string };
      if (mine !== turn.current) return;
      if (!response.ok) throw new Error(reply.error || "Trips could not be loaded. Try again.");
      setData(reply); setError("");
    } catch (problem) { if (mine === turn.current) setError(problem instanceof Error ? problem.message : "Try again."); }
    finally { if (mine === turn.current) setLoading(false); }
  }, [view]);
  useEffect(() => { void load(); }, [load]);

  const [title, help] = TITLES[view];
  const head = <div className="wm-bar"><div><h2 className="sj-title">{title}</h2><p className="sj-flow">{help}</p></div>
    <div className="wm-bar-actions">{view === "reports" && data && <Button variant="outline" size="sm" onClick={() => csv(data.trips)}><Download /> Export CSV</Button>}<Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className={loading ? "spin" : ""} /> Reload</Button></div></div>;
  if (!data) return <section className="website-manager sj">{head}<Performance/>{error ? <div className="wm-empty"><strong>{error}</strong><Button variant="outline" size="sm" onClick={() => void load()}>Try again</Button></div> : <div className="wm-empty" role="status">Loading trips…</div>}</section>;

  const soon = new Date(Date.parse(data.today + "T00:00:00Z") + 7 * 86_400_000).toISOString().slice(0, 10);
  const upcoming = data.trips.filter((t) => ["confirm", "ready", "today"].includes(t.stage));
  const insight = <dl className="sj-insight">
    <div><dt>To confirm</dt><dd>{data.trips.filter((t) => t.stage === "confirm").length}</dd></div>
    <div><dt>Travelling in 7 days</dt><dd>{upcoming.filter((t) => t.date && t.date <= soon).length}</dd></div>
    <div><dt>Travellers coming up</dt><dd>{upcoming.reduce((n, t) => n + t.people, 0)}</dd></div>
    <div><dt>Coming up without a Project</dt><dd>{upcoming.filter((t) => !t.projectId).length}</dd></div>
  </dl>;

  if (view === "reports") {
    const report = tripReport(data.trips);
    const table = (caption: string, first: string, count: string, rows: typeof report.owners) => <section><h3 className="sj-title">{caption}</h3>
      <div className="master-table-wrap"><table className="master-table stack-table"><thead><tr><th>{first}</th><th>{count}</th><th>Travellers</th><th>Paid (THB)</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.name}><td data-label={first}>{/^\d{4}-\d{2}$/.test(r.name) ? r.name.split("-").reverse().join("/") : r.name}</td><td data-label={count}>{r.count}</td><td data-label="Travellers">{r.travellers}</td><td data-label="Paid (THB)">{money(r.amount)}</td></tr>)}
          {!rows.length && <tr><td colSpan={4}>No paid trips yet.</td></tr>}</tbody></table></div></section>;
    return <section className="website-manager sj">{head}<Performance/>{error && <p className="wm-notice" role="alert">{error}</p>}{insight}
      {table("By month travelled", "Month", "Trips", report.months)}{table("By person who sold it", "Sold by", "Bookings", report.owners)}
      <p className="wm-hint">Costs and profit are in each trip's Project, under Finance.</p></section>;
  }

  const stages = FILTERS.find((f) => f.key === filter)!.stages;
  const trips = data.trips.filter((t) => stages.includes(t.stage) && (view !== "projects" || !!t.projectId));
  return <section className="website-manager sj">{head}<Performance/>{error && <p className="wm-notice" role="alert">{error}</p>}{insight}
    <div className="wm-tabs" role="tablist" aria-label="Which trips">{FILTERS.map((f) => <button key={f.key} role="tab" aria-selected={filter === f.key} className={filter === f.key ? "active" : ""} onClick={() => setFilter(f.key)}>{f.label} <span>{data.trips.filter((t) => f.stages.includes(t.stage) && (view !== "projects" || !!t.projectId)).length}</span></button>)}</div>
    {!trips.length && <div className="wm-empty"><strong>No trips here.</strong><span className="wm-hint">{view === "projects" ? "Trips appear here once they have a Project." : "Paid bookings from the website appear here on their own."}</span></div>}
    <ul className="sj-list">{trips.map((t) => <li key={t.key} className={t.stage === "confirm" || t.stage === "today" ? "sj-row sj-act" : "sj-row"}>
      <div className="sj-head">
        <div><strong>{t.title}</strong><small>{FLOWS[t.flow].label}{t.unconfirmed ? " (type not confirmed)" : ""} · {STAGES[t.stage]}</small></div>
        <small className="sj-facts">{day(t.date)} · {t.people}{t.seatsMax ? ` of ${t.seatsMax}` : ""} traveller{t.people === 1 ? "" : "s"} · THB {money(t.amount)}{t.owners.length ? ` · ${t.owners.join(", ")}` : ""}</small>
      </div>
      <ul className="sj-bookings">{t.bookings.map((b) => <li key={b.id}><a href={"/bookings?order=" + encodeURIComponent(b.id)}>{b.customer}</a> · {b.people} · {b.check ? "check payment" : b.confirmed ? "confirmed" : "to confirm"}</li>)}</ul>
      <p className="sj-next"><b>Next:</b> {t.next}</p>
      <div className="sj-actions">
        {t.projectId && <Button size="sm" variant={t.stage === "ready" ? "default" : "outline"} onClick={() => window.location.assign(projectHref(t.projectId))}>Open Project {t.projectId}</Button>}
        {t.bookings.length === 1 && <Button size="sm" variant="outline" onClick={() => window.location.assign("/bookings?order=" + encodeURIComponent(t.bookings[0].id))}>Open booking</Button>}
      </div>
    </li>)}</ul>
  </section>;
}

function csv(trips: DeliveryTrip[]) {
  const rows = [["Date", "Trip", "Type", "Stage", "Travellers", "Paid (THB)", "Sold by", "Project", "Bookings"],
    ...trips.map((t) => [t.date, t.title, FLOWS[t.flow].label, STAGES[t.stage], String(t.people), String(t.amount / 100), t.owners.join(" / "), t.projectId, t.bookings.map((b) => b.id).join(" ")])];
  // A leading = + - @ would run as a formula in a spreadsheet.
  const cell = (v: string) => '"' + v.replace(/^[=+\-@]/, "'$&").replaceAll('"', '""') + '"';
  const blob = new Blob([rows.map((r) => r.map(cell).join(",")).join("\n")], { type: "text/csv" }), a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "trips-report.csv"; a.click(); URL.revokeObjectURL(a.href);
}
