"use client";
import {Performance} from "@/app/performance/panel";
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AwaitingRow, PaymentRow } from "@/lib/website/delivery-model";
import "../website/website.css";
import "../sales/journey-board.css";

type Refund = { paid: number; refunded: number; net: number; state: "none" | "partial" | "full"; rows: { id: string; amount: number; currency: string; status: string; created: string }[] };
type Reply = { received: PaymentRow[]; awaiting: AwaitingRow[]; totals: { thisMonth: number; awaiting: number; toCheck: number; noProject: number }; today: string; refunds?: Record<string, Refund>; canRecordRefunds?: boolean };
const money = (amount: number) => (amount / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (value: string) => (value ? new Date(value.length === 10 ? value + "T00:00:00Z" : value).toLocaleDateString("en-GB", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" }) : "-");
const STATE: Record<PaymentRow["state"], string> = { paid: "Paid", check: "Check in Stripe: the amount differed", cancelled: "Booking cancelled: refund in Stripe" };

/** Finance: what customers paid through the website, and what they still have to pay. */
export default function PaymentsBoard() {
  const [data, setData] = useState<Reply>(), [error, setError] = useState(""), [loading, setLoading] = useState(false), [tab, setTab] = useState<"received" | "awaiting">("received");
  const turn = useRef(0);
  const load = useCallback(async () => {
    const mine = ++turn.current;
    setLoading(true);
    try {
      const response = await fetch("/api/finance/payments", { cache: "no-store" });
      const reply = (await response.json().catch(() => ({}))) as Reply & { error?: string };
      if (mine !== turn.current) return;
      if (!response.ok) throw new Error(reply.error || "Payments could not be loaded. Try again.");
      setData(reply); setError("");
    } catch (problem) { if (mine === turn.current) setError(problem instanceof Error ? problem.message : "Try again."); }
    finally { if (mine === turn.current) setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const [checking, setChecking] = useState(false), [note, setNote] = useState("");
  /** Reads refunds already made in Stripe and records them against their bookings. Never makes a refund. */
  async function checkRefunds() {
    setChecking(true); setNote("");
    try {
      const response = await fetch("/api/finance/payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "refunds" }) });
      const reply = (await response.json().catch(() => ({}))) as { checked?: number; refunds?: number; problems?: string[]; error?: string };
      if (!response.ok) throw new Error(reply.error || "Refunds could not be checked.");
      setNote(`Checked ${reply.checked || 0} booking${reply.checked === 1 ? "" : "s"} in Stripe; ${reply.refunds || 0} refund${reply.refunds === 1 ? "" : "s"} on record.${reply.problems?.length ? " To look at: " + reply.problems.join("; ") : ""}`);
      await load();
    } catch (problem) { setNote(problem instanceof Error ? problem.message : "Try again."); } finally { setChecking(false); }
  }

  const head = <div className="wm-bar"><div><h2 className="sj-title">Invoices & payments</h2><p className="sj-flow">Customers pay online by card. Money moves to the bank on Bank Transfers.</p></div>
    <div className="wm-bar-actions">{data?.canRecordRefunds && <Button variant="outline" size="sm" disabled={checking} onClick={() => void checkRefunds()}>{checking ? "Checking…" : "Record refunds from Stripe"}</Button>}<Button variant="outline" size="sm" onClick={() => window.location.assign("/bank-transfers")}>Bank transfers</Button><Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className={loading ? "spin" : ""} /> Reload</Button></div></div>;
  if (!data) return <section className="website-manager sj">{head}<Performance/>{error ? <div className="wm-empty"><strong>{error}</strong><Button variant="outline" size="sm" onClick={() => void load()}>Try again</Button></div> : <div className="wm-empty" role="status">Loading payments…</div>}</section>;

  return <section className="website-manager sj">{head}<Performance/>{error && <p className="wm-notice" role="alert">{error}</p>}
    {note && <p className="wm-notice" role="status">{note}</p>}
    <dl className="sj-insight">
      <div><dt>Paid this month</dt><dd>THB {money(data.totals.thisMonth)}</dd></div>
      <div><dt>Waiting for payment</dt><dd>THB {money(data.totals.awaiting)}</dd></div>
      <div><dt>To check</dt><dd>{data.totals.toCheck}</dd></div>
      <div><dt>Paid, no Project yet</dt><dd>{data.totals.noProject}</dd></div>
    </dl>
    <div className="wm-tabs" role="tablist" aria-label="Payments">
      <button role="tab" aria-selected={tab === "received"} className={tab === "received" ? "active" : ""} onClick={() => setTab("received")}>Received <span>{data.received.length}</span></button>
      <button role="tab" aria-selected={tab === "awaiting"} className={tab === "awaiting" ? "active" : ""} onClick={() => setTab("awaiting")}>Waiting for payment <span>{data.awaiting.length}</span></button>
    </div>
    <div className="master-table-wrap">{tab === "received" ? <table className="master-table stack-table">
      <thead><tr><th>Paid on</th><th>Customer</th><th>Trip</th><th>Travel date</th><th>Amount</th><th>Status</th><th>Project</th></tr></thead>
      <tbody>{data.received.map((r) => <tr key={r.id} className={r.state === "paid" ? "" : "sj-flag"}>
        <td data-label="Paid on">{day(r.date)}</td>
        <td data-label="Customer"><a href={"/bookings?order=" + encodeURIComponent(r.id)}>{r.customer}</a><small className="sj-id">{r.id}</small></td>
        <td data-label="Trip">{r.trip}</td><td data-label="Travel date">{day(r.travel)}</td>
        <td data-label="Amount">{r.currency.toUpperCase()} {money(r.amount)}{data.refunds?.[r.id] && data.refunds[r.id].state !== "none" && <small className="sj-id">{data.refunds[r.id].state === "full" ? "Fully refunded" : "Refunded " + money(data.refunds[r.id].refunded)} · net {money(data.refunds[r.id].net)}</small>}</td>
        <td data-label="Status">{STATE[r.state]}</td>
        <td data-label="Project">{r.projectId ? <a href={"/studio?item=" + encodeURIComponent("Project:" + r.projectId)}>{r.projectId}</a> : "Not linked"}</td>
      </tr>)}{!data.received.length && <tr><td colSpan={7}>No website payments yet.</td></tr>}</tbody>
    </table> : <table className="master-table stack-table">
      <thead><tr><th>Customer</th><th>Trip</th><th>Travel date</th><th>Amount</th><th>Where it is</th></tr></thead>
      <tbody>{data.awaiting.map((r) => <tr key={r.key}>
        <td data-label="Customer"><a href={r.href}>{r.customer}</a></td><td data-label="Trip">{r.trip}</td><td data-label="Travel date">{day(r.travel)}</td>
        <td data-label="Amount">THB {money(r.amount)}</td><td data-label="Where it is">{r.state}</td>
      </tr>)}{!data.awaiting.length && <tr><td colSpan={5}>Nothing waiting for payment.</td></tr>}</tbody>
    </table>}</div>
    <p className="wm-hint">To count a payment in a Project's revenue, open the Project, then Finance › Receipts. Refunds are made in Stripe; recording them here only shows them against the booking (net payment, not accounting revenue).</p>
  </section>;
}
