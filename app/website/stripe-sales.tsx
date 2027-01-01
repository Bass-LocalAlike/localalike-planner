"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { DialogTitle } from "@/components/ui/dialog";
import RecordPopup from "@/app/studio/record-popup";
import type { SaleRow, Source, Sums } from "@/lib/finance/stripe-sales";
import type { KeySet } from "@/lib/website/payment-keys";

type Report = { canEdit: boolean; sync: { at: string; unfinished: boolean }; rows: SaleRow[]; totals: Sums[]; months: (Sums & { month: string })[]; sellers: (Sums & { seller: string; source: Source })[]; total: number; page: number };
const API = "/api/finance/stripe-sales", PAGE = 50, HOUR = 3600_000;
const SOURCES: [Source | "all", string][] = [["outside", "Outside website"], ["sales", "Sales links"], ["website", "Website"], ["all", "All"]];
const SOURCE_NAME: Record<Source, string> = { outside: "Outside website", sales: "Sales link", website: "Website" };
export const cash = (amount: number, currency: string) => `${(amount / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency.toUpperCase()}`;
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Bangkok", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const monthName = (value: string) => new Date(value + "-01T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", month: "long", year: "numeric" });
const kindName = (kind: string) => (kind === "charge" || kind === "payment" ? "Payment" : kind === "adjustment" ? "Adjustment" : "Refund");
async function ask<T>(url: string, body?: object): Promise<T> {
  const response = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  const reply = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(reply.error || "Try again.");
  return reply;
}
const problemText = (problem: unknown) => (problem instanceof Error ? problem.message : "Try again.");

/** Says which trip, seller and customer a payment outside the website was for. */
function Details({ row, set, canEdit, onClose, onSaved }: { row: SaleRow; set: KeySet; canEdit: boolean; onClose: () => void; onSaved: () => void }) {
  const [trip, setTrip] = useState(row.trip), [seller, setSeller] = useState(row.seller), [customer, setCustomer] = useState(row.customer), [note, setNote] = useState(row.note), [busy, setBusy] = useState(false);
  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true);
    try { await ask(API, { action: "note", set, intent: row.intent, trip, seller, customer, note }); toast.success("Saved"); onSaved(); }
    catch (problem) { toast.error("Not saved", { description: problemText(problem) }); setBusy(false); }
  }
  const field = (label: string, input: React.ReactNode, wide = false) => <label className={"wm-field" + (wide ? " wide" : "")}><span>{label}</span>{input}</label>;
  return <RecordPopup onClose={onClose} className="studio-task-editor wm-booking-popup"><section className="wm-editor website-manager">
    <header className="wm-editor-head"><div><DialogTitle asChild><h2>{cash(row.amount, row.currency)}</h2></DialogTitle><small>Paid outside the website · {when(row.created)}</small></div></header>
    <dl className="wm-facts">{([["Email", row.email], ["Phone", row.phone], ["Paid with", row.method], ["Note in Stripe", row.description]] as const).filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <form className="wm-form" onSubmit={(event) => void save(event)}><fieldset className="wm-fields" disabled={!canEdit || busy}>
      {field("Trip", <input maxLength={160} value={trip} onChange={(event) => setTrip(event.target.value)}/>, true)}
      {field("Seller", <input maxLength={80} value={seller} onChange={(event) => setSeller(event.target.value)}/>)}
      {field("Customer", <input maxLength={160} value={customer} onChange={(event) => setCustomer(event.target.value)}/>)}
      {field("Note", <input maxLength={500} value={note} onChange={(event) => setNote(event.target.value)}/>, true)}
    </fieldset>{canEdit && <div className="wm-record-actions"><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button></div>}</form>
  </section></RecordPopup>;
}

/** Every payment on the Stripe account, from our own copy. New ones are fetched when the copy is over an hour old, or with the button. */
export default function StripeSales({ start, onOrder }: { start: KeySet; onOrder: (id: string) => void }) {
  const [set, setSet] = useState<KeySet>(start), [source, setSource] = useState<Source | "all">("outside"), [from, setFrom] = useState(""), [to, setTo] = useState(""), [typed, setTyped] = useState(""), [q, setQ] = useState(""), [page, setPage] = useState(0);
  const [data, setData] = useState<Report | null>(null), [error, setError] = useState(""), [syncing, setSyncing] = useState(false), [open, setOpen] = useState<SaleRow | null>(null), [turn, setTurn] = useState(0);
  const tried = useRef(new Set<KeySet>());
  useEffect(() => { const timer = setTimeout(() => { setQ(typed.trim()); setPage(0); }, 300); return () => clearTimeout(timer); }, [typed]);
  const query = new URLSearchParams({ set, source, ...(from ? { from } : {}), ...(to ? { to } : {}), ...(q ? { q } : {}) }).toString();
  const sync = useCallback(async (quiet: boolean) => {
    setSyncing(true);
    try {
      let added = 0;
      // A long history comes in parts. Each part is kept, so closing the page halfway loses nothing.
      for (let part = 0; part < 100; part++) { const reply = await ask<{ added: number; more: boolean }>(API, { action: "sync", set }); added += reply.added; if (!reply.more) break; }
      if (added || !quiet) toast.success(added ? `${added} new from Stripe` : "You're up to date");
      setTurn((now) => now + 1);
    } catch (problem) { toast.error("Couldn't reach Stripe", { description: problemText(problem) + " You're still seeing what we saved last time." }); }
    finally { setSyncing(false); }
  }, [set]);
  useEffect(() => {
    let live = true; setError("");
    void ask<Report>(`${API}?${query}&page=${page}`).then((reply) => {
      if (!live) return;
      setData(reply);
      const old = !reply.sync.at || reply.sync.unfinished || Date.now() - Date.parse(reply.sync.at) > HOUR;
      if (old && !tried.current.has(set)) { tried.current.add(set); void sync(true); }
    }, (problem) => { if (live) setError(problemText(problem)); });
    return () => { live = false; };
  }, [query, page, turn, set, sync]);
  const reset = <T,>(change: (value: T) => void) => (value: T) => { change(value); setPage(0); };
  const pages = Math.max(1, Math.ceil((data?.total || 0) / PAGE));
  return <>
    <div className="wp-bar"><div className="wp-tabsrow">
      <div className="wp-seg ss-sources" role="group" aria-label="Where it was sold">{SOURCES.map(([key, label]) => <button key={key} type="button" className={source === key ? "active" : ""} aria-pressed={source === key} onClick={() => reset(setSource)(key)}>{label}</button>)}</div>
      <div className="wp-seg" role="group" aria-label="Stripe mode shown">{(["live", "test"] as const).map((key) => <button key={key} type="button" className={set === key ? "active" : ""} aria-pressed={set === key} onClick={() => { if (key !== set) { setData(null); reset(setSet)(key); } }}>{key === "live" ? "Live money" : "Test money"}</button>)}</div></div></div>
    <div className="ss-filters">
      <label className="wm-field"><span>From</span><DateInput type="date" value={from} max={to || undefined} onChange={(event) => reset(setFrom)(event.target.value)}/></label>
      <label className="wm-field"><span>To</span><DateInput type="date" value={to} min={from || undefined} onChange={(event) => reset(setTo)(event.target.value)}/></label>
      <label className="wm-field ss-search"><span>Search</span><input type="search" placeholder="Customer, trip, seller or booking" value={typed} onChange={(event) => setTyped(event.target.value)}/></label>
      <div className="ss-actions"><Button variant="outline" size="sm" disabled={syncing} onClick={() => void sync(false)}><RefreshCw className={syncing ? "spin" : ""}/> {syncing ? "Reading Stripe…" : "Get new payments"}</Button><Button asChild variant="outline" size="sm"><a href={`${API}?${query}&csv=1`} download><Download/> Download CSV</a></Button></div>
    </div>
    {error ? <div className="wm-empty"><strong>{error}</strong><Button variant="outline" size="sm" onClick={() => setTurn((now) => now + 1)}>Try again</Button></div> : !data ? <div className="wm-empty" role="status">Loading the report…</div> : <>
      <p className="wm-hint">{data.sync.at ? `Last updated from Stripe on ${when(data.sync.at)}.` : "We haven't brought anything in from Stripe yet."}{set === "test" ? " This is test mode, so none of it is real money." : ""}</p>
      <div className="wp-cards">{(data.totals.length ? data.totals : [{ currency: "thb", sales: 0, paid: 0, refunded: 0, fee: 0, net: 0 }]).flatMap((sum) => [
        <article key={"p" + sum.currency}><small>Customers paid</small><strong>{cash(sum.paid, sum.currency)}</strong><span>{sum.sales} {sum.sales === 1 ? "payment" : "payments"}</span></article>,
        <article key={"r" + sum.currency}><small>Refunds and adjustments</small><strong>{cash(sum.refunded, sum.currency)}</strong></article>,
        <article key={"n" + sum.currency}><small>After Stripe fees</small><strong>{cash(sum.net, sum.currency)}</strong><span>Fees {cash(sum.fee, sum.currency)}</span></article>])}</div>
      {!!data.rows.length && <div className="ss-split">
        <section className="wp-panel"><h2>By month</h2><div className="ss-list">{data.months.map((row) => <p key={row.month + row.currency}><span>{monthName(row.month)}<small>{row.sales} {row.sales === 1 ? "payment" : "payments"}</small></span><strong>{cash(row.paid + row.refunded, row.currency)}</strong></p>)}</div></section>
        <section className="wp-panel"><h2>By seller</h2><div className="ss-list">{data.sellers.map((row) => <p key={row.seller + row.source + row.currency}><span>{row.seller || (row.source === "website" ? "Website, no seller" : "No seller yet")}<small>{SOURCE_NAME[row.source]} · {row.sales} {row.sales === 1 ? "payment" : "payments"}</small></span><strong>{cash(row.paid + row.refunded, row.currency)}</strong></p>)}</div></section></div>}
      <section className="wp-panel"><h2>Payments and refunds</h2>
        {data.rows.length ? <div className="wp-table ss-table" role="table" aria-label="Payments and refunds">
          <div className="wp-tr wp-th" role="row">{["Date", "Customer", "Trip", "Seller", "Amount", "Net"].map((name) => <span role="columnheader" key={name}>{name}</span>)}</div>
          {data.rows.map((row) => <div className="wp-tr" role="row" key={row.txn}>
            <span role="cell" data-label="Date">{when(row.created)}</span>
            <span role="cell" data-label="Customer" className="wp-what"><strong>{row.customer || "No name"}</strong><small>{[row.company, row.email].filter(Boolean).join(" · ")}</small></span>
            <span role="cell" data-label="Trip" className="wp-what">{row.order ? <button type="button" className="wp-link" onClick={() => onOrder(row.order)}>{row.trip || row.order}</button> : row.intent ? <button type="button" className="wp-link" onClick={() => setOpen(row)}>{row.trip || (data.canEdit ? "Add trip and seller" : "Not given")}</button> : row.trip || "-"}<small>{SOURCE_NAME[row.source]}{!row.order && row.description ? ` · ${row.description}` : ""}</small></span>
            <span role="cell" data-label="Seller">{row.seller || "-"}</span>
            <span role="cell" data-label="Amount" className="wp-what"><strong>{cash(row.amount, row.currency)}</strong><small>{[kindName(row.kind), row.method].filter(Boolean).join(" · ")}</small></span>
            <span role="cell" data-label="Net">{cash(row.net, row.currency)}</span></div>)}
        </div> : <p className="wm-hint">{syncing ? "Reading Stripe…" : "No payments here. Try other dates or another search."}</p>}
        {pages > 1 && <div className="wp-more ss-pages"><Button variant="outline" size="sm" disabled={!page} onClick={() => setPage(page - 1)}>Newer</Button><span>Page {page + 1} of {pages}</span><Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Older</Button></div>}
      </section>
    </>}
    {open && <Details key={open.txn} row={open} set={set} canEdit={!!data?.canEdit} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); setTurn((now) => now + 1); }}/>}
  </>;
}
