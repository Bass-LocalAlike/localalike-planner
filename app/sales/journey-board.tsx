"use client";
import {useSalesFilter} from "./workspace-nav";
import {Performance} from "@/app/performance/panel";
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { showProjectResult, type ProjectResult } from "@/app/website/project-notice";
import { FLOWS, type Flow, type Journey, type JourneyRow } from "@/lib/website/journey-model";
import "../website/website.css";
import "./journey-board.css";

type Reply = Journey & { revisions: Record<string, number>; edit: boolean };
const money = (amount: number) => (amount / 100).toLocaleString("en-US", { maximumFractionDigits: 0 });
const day = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }) : value || "Date to agree");

/** Sales: website and team requests not booked yet, each with the one next thing to do. Once the customer books (even before paying) the row leaves this list and shows under Bookings. */
export default function JourneyBoard({ account,stage = "requests", onOpen }: { account:string;stage?: "requests" | "bookings"; onOpen?: (href: string) => void }) {
  const [data, setData] = useState<Reply>(), [error, setError] = useState(""), [loading, setLoading] = useState(false);
  const [preference, remember] = useSalesFilter(account?account+":"+stage+":flow":"" ,""), [fallback,setFlow]=useState<Flow>("standard"), [done,setDone]=useSalesFilter(account?account+":"+stage+":done":"","0"), [busy, setBusy] = useState(""), [search, setSearch] = useSalesFilter(account?account+":"+stage+":search":"","");
  const showDone=done==="1", flow:Flow=preference==="standard"||preference==="join"||preference==="private"?preference:fallback;
  const ours = useCallback((row: JourneyRow) => (stage === "bookings" ? !!row.orderId : !row.orderId), [stage]);
  const turn = useRef(0);
  const load = useCallback(async () => {
    const mine = ++turn.current;
    setLoading(true);
    try {
      const response = await fetch("/api/sales/journey", { cache: "no-store" });
      if (mine !== turn.current) return;
      if (!response.ok) throw new Error(response.status === 403 ? "You need Sales and Website bookings access to see this list." : "The list could not be loaded. Try again.");
      const next = (await response.json()) as Reply;
      setData(next); setError("");
      // Open on the first flow that has something to do.
      const waiting = (f: Flow) => next.rows.some((row) => row.flow === f && ours(row) && !row.done);
      setFlow((current) => (waiting(current) ? current : (Object.keys(FLOWS) as Flow[]).find(waiting) || current));
    } catch (problem) { if (mine === turn.current) setError(problem instanceof Error ? problem.message : "Try again."); }
    finally { if (mine === turn.current) setLoading(false); }
  }, [ours]);
  useEffect(() => { void load(); }, [load]);

  async function take(row: JourneyRow) {
    setBusy(row.key);
    try {
      let project: ProjectResult | undefined;
      if (row.requestId) {
        const form = new FormData();
        form.set("id", row.requestId); form.set("revision", String(data?.revisions[row.requestId] ?? 0)); form.set("action", "accept");
        const response = await fetch("/api/website/requests", { method: "POST", body: form });
        const reply = (await response.json().catch(() => ({}))) as { error?: string; project?: ProjectResult };
        if (!response.ok) throw new Error(reply.error || "Reload and try again.");
        project = reply.project;
      } else if (row.orderId) {
        const response = await fetch("/api/website/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "accept", id: row.orderId }) });
        const reply = (await response.json().catch(() => ({}))) as { error?: string; project?: ProjectResult };
        if (!response.ok) throw new Error(reply.error || "Reload and try again.");
        project = reply.project;
      }
      toast.success("It's yours", { description: row.who + " · " + row.trip });
      showProjectResult(project);
      await load();
    } catch (problem) { toast.error("Not taken", { description: problem instanceof Error ? problem.message : "Try again." }); }
    finally { setBusy(""); }
  }

  if (!data) return <section className="website-manager">{error ? <div className="wm-empty"><strong>{error}</strong><Button variant="outline" size="sm" onClick={() => void load()}>Try again</Button></div> : <div className="wm-empty" role="status">Loading trips…</div>}</section>;
  const needle = search.trim().toLowerCase();
  const open = data.rows.filter((row) => ours(row) && (!needle || `${row.who} ${row.trip} ${row.orderId || ""}`.toLowerCase().includes(needle)));
  const rows = open.filter((row) => row.flow === flow && (showDone || !row.done));
  const doneCount = open.filter((row) => row.flow === flow && row.done).length;
  const count = (key: Flow) => open.filter((row) => row.flow === key && !row.done).length;
  return <section className="website-manager sj"><Performance/>
    <div className="wm-bar">
      <div className="wm-tabs" role="tablist" aria-label="Ways to travel">{(Object.keys(FLOWS) as Flow[]).map((key) => <button key={key} role="tab" aria-selected={flow === key} className={flow === key ? "active" : ""} onClick={() => remember(key)}>{FLOWS[key].label} <span>{count(key)}</span></button>)}</div>
      <div className="wm-bar-actions">
        <input type="search" className="sj-search" aria-label={stage === "bookings" ? "Search bookings" : "Search requests"} placeholder="Customer, trip or order" value={search} onChange={(event) => setSearch(event.target.value)} />
        {doneCount > 0 && <Button variant="ghost" size="sm" aria-pressed={showDone} onClick={() => setDone(showDone?"0":"1")}>{showDone ? "Hide finished" : `Show finished · ${doneCount}`}</Button>}
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className={loading ? "spin" : ""} /> Refresh</Button>
      </div>
    </div>
    {error && <p className="wm-notice" role="alert">{error}</p>}
    {!rows.length && !error && <div className="wm-empty sales-empty">
      <strong>{needle?"No matches in "+FLOWS[flow].label:stage==="bookings"?"No bookings in this view":"No requests in this view"}</strong>
      {needle&&<Button variant="outline" onClick={()=>setSearch("")}>Clear search</Button>}
      {!needle&&<span className="wm-hint">{stage==="bookings"?"Bookings appear as soon as customers book, even before payment.":"New website requests appear here automatically."}</span>}
      {(Object.keys(FLOWS) as Flow[]).filter(k=>k!==flow&&count(k)>0).map(k=><Button key={k} variant="outline" onClick={()=>remember(k)}>View {FLOWS[k].label} · {count(k)}</Button>)}
    </div>}
    <ul className="sj-list">{rows.map((row) => <li key={row.key} className={row.action ? "sj-row sj-act" : "sj-row"}>
      <div className="sj-head">
        <div><strong>{row.who}</strong><small>{row.trip}</small>{row.unconfirmed && <small className="sj-warn" title="This trip has no confirmed type in Website › Trips, so it is shown as a standard trip.">Trip type not confirmed</small>}</div>
        <small className="sj-facts">{day(row.date)} · {row.people} traveller{row.people === 1 ? "" : "s"}{row.minimum ? ` of ${row.minimum} needed` : ""}{row.amount ? ` · THB ${money(row.amount)}` : ""}{row.owner ? ` · ${row.owner}` : ""}</small>
      </div>
      <ol className="sj-steps">{FLOWS[row.flow].steps.map((name, index) => <li key={name} className={index < row.step || row.done ? "done" : index === row.step ? "now" : ""} aria-current={index === row.step ? "step" : undefined}>{name}</li>)}</ol>
      <p className="sj-next"><b>Next:</b> {row.next}{row.extras && " The customer also asked for extra services: quote them."}</p>
      <div className="sj-actions">
        {data.edit && (row.action === "take-request" || row.action === "take-order") && <Button size="sm" disabled={!!busy} onClick={() => void take(row)}>{busy === row.key ? "Taking…" : "Take it"}</Button>}
        {row.action === "publish-group" && data.edit && <PublishGroup row={row} onDone={load} />}
        <Button size="sm" variant="outline" onClick={() => (onOpen ? onOpen(row.open.href) : window.location.assign(row.open.href))}>{row.open.label}</Button>
      </div>
    </li>)}</ul>
  </section>;
}

/** One price per person, shared with every customer waiting on a join-tour date. */
function PublishGroup({ row, onDone }: { row: JourneyRow; onDone: () => Promise<void> }) {
  const [open, setOpen] = useState(false), [saving, setSaving] = useState(false);
  if (!open) return <Button size="sm" onClick={() => setOpen(true)}>Publish price</Button>;
  return <form className="sj-publish" onSubmit={async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      const response = await fetch("/api/sales/journey", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "publish-group", slug: row.slug, day: row.date, title: form.get("title"), price: Number(form.get("price")), note: form.get("note") }) });
      const reply = (await response.json().catch(() => ({}))) as { error?: string; published?: number };
      if (!response.ok) throw new Error(reply.error || "Try again.");
      toast.success(`Price sent to ${reply.published} customer${reply.published === 1 ? "" : "s"}`, { description: "Each sees it in My trips and can pay there." });
      await onDone();
    } catch (problem) { toast.error("Not published", { description: problem instanceof Error ? problem.message : "Try again." }); }
    finally { setSaving(false); }
  }}>
    <label className="wm-field"><span>Trip name the customer sees</span><input name="title" required maxLength={180} defaultValue={row.trip} /></label>
    <label className="wm-field"><span>Fallback THB per person · saved group prices stay unchanged</span><input name="price" type="number" required min={10} step="1" inputMode="numeric" /></label>
    <label className="wm-field wide"><span>What's included (optional)</span><textarea name="note" rows={3} maxLength={15000} /></label>
    <div className="sj-actions"><Button size="sm" type="submit" disabled={saving}>{saving ? "Publishing…" : "Publish to everyone waiting"}</Button><Button size="sm" type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
  </form>;
}
