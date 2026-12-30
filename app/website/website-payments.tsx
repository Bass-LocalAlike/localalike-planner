"use client";
import { askConfirm } from "@/components/ui/ask";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Banknote, Copy, RefreshCw, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import WebsiteBookings from "./website-bookings";
import StripeSales from "./stripe-sales";
import "./website.css";
import type { KeySet, PaymentMode, PaymentStatus, SetStatus } from "@/lib/website/payment-keys";
import type { Amount, Balance, Move, Payout } from "@/lib/website/stripe-money";

type Tab = "money" | "trips" | "keys";
type TripSwitch = { slug: string; title: string; on: boolean; group: boolean };
/** `money`: may see the Stripe balance, bank transfers and movements (Finance and Admins). */
type Settings = { payments: PaymentStatus; manage: boolean; money?: boolean; trips: TripSwitch[] };
type OrderRef = { id: string; customer: string; trip: string };
type Money = { set: KeySet; manage: boolean; balance: Balance; payouts: Payout[]; moves: Move[]; more: boolean; orders: Record<string, OrderRef>; ordered: Record<string, { by: string; at: string }> };
type PayoutDetail = { payout: Payout; moves: Move[]; more: boolean; orders: Record<string, OrderRef> };

const TABS: { key: Tab; label: string }[] = [{ key: "money", label: "Money" }, { key: "trips", label: "Per trip" }, { key: "keys", label: "Keys and mode" }];
const MODES: { key: PaymentMode; label: string; note: string }[] = [
  { key: "off", label: "Off", note: "The website takes no payment. Trips show their booking link or request form." },
  { key: "test", label: "Test", note: "Only Stripe test payments work. No real money moves." },
  { key: "live", label: "Live", note: "Visitors pay for real." },
];
const KIND: Record<string, string> = { charge: "Payment", payment: "Payment", refund: "Refund", payment_refund: "Refund", payout: "Sent to bank", payout_failure: "Bank transfer returned", payout_cancel: "Bank transfer cancelled", stripe_fee: "Stripe fee", adjustment: "Adjustment" };
const PAYOUT: Record<string, string> = { paid: "Arrived", pending: "Waiting", in_transit: "On the way", failed: "Failed", canceled: "Cancelled" };
const cash = (amount: number, currency: string) => `${(amount / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency.toUpperCase()}`;
const date = (iso: string) => iso ? new Date(iso).toLocaleDateString("en-GB", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" }) : "-";
const kind = (value: string) => KIND[value] || value.replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase());

async function ask<T>(url: string, body?: Record<string, unknown>): Promise<T> {
  const response = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  const reply = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(reply.error || "Try again.");
  return reply;
}
const failed = (title: string) => (problem: unknown) => { toast.error(title, { description: problem instanceof Error ? problem.message : "Try again." }); };

function MoveRows({ moves, orders, onOrder }: { moves: Move[]; orders: Record<string, OrderRef>; onOrder: (id: string) => void }) {
  return <div className="wp-table" role="table" aria-label="Money in and out">
    <div className="wp-tr wp-th" role="row"><span role="columnheader">Date</span><span role="columnheader">What</span><span role="columnheader">Amount</span><span role="columnheader">Fee</span><span role="columnheader">Net</span><span role="columnheader">In balance from</span></div>
    {moves.map((move) => { const order = orders[move.paymentIntent]; return <div className="wp-tr" role="row" key={move.id}>
      <span role="cell" data-label="Date">{date(move.created)}</span>
      <span role="cell" data-label="What" className="wp-what"><strong>{kind(move.kind)}</strong>{order ? <button type="button" className="wp-link" onClick={() => onOrder(order.id)}>{order.id} · {order.customer || "Name not given"} · {order.trip}</button> : ["charge", "payment"].includes(move.kind) ? <small>Not a booking from this website{move.description ? ` · ${move.description}` : ""}</small> : move.description && <small>{move.description}</small>}</span>
      <span role="cell" data-label="Amount">{cash(move.amount, move.currency)}</span>
      <span role="cell" data-label="Fee">{move.fee ? cash(-move.fee, move.currency) : "-"}</span>
      <span role="cell" data-label="Net">{cash(move.net, move.currency)}</span>
      <span role="cell" data-label="In balance from">{date(move.available)}</span>
    </div>; })}
  </div>;
}

/** With `inRow`, the parent shows the live/test switch on its own tab row and remounts this view when it changes. */
function MoneyView({ start, onOrder, inRow = false }: { start: KeySet; onOrder: (id: string) => void; inRow?: boolean }) {
  const [set, setSet] = useState<KeySet>(start), [data, setData] = useState<Money | null>(null), [error, setError] = useState(""), [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<PayoutDetail | null>(null), [opening, setOpening] = useState("");
  const [sending, setSending] = useState<{ amount: string; currency: string; request: string } | null>(null), [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    setLoading(true); setError("");
    void ask<Money>("/api/website/payments?view=money&set=" + set).then(setData, (problem) => { setData(null); setError(problem instanceof Error ? problem.message : "Try again."); }).finally(() => setLoading(false));
  }, [set]);
  useEffect(load, [load]);
  const choose = (next: KeySet) => { if (next === set) return; setData(null); setDetail(null); setSending(null); setSet(next); };
  async function more() {
    if (!data?.moves.length || loading) return;
    setLoading(true);
    try { const page = await ask<{ moves: Move[]; more: boolean; orders: Record<string, OrderRef> }>(`/api/website/payments?view=moves&set=${set}&after=${data.moves[data.moves.length - 1].id}`); setData({ ...data, moves: [...data.moves, ...page.moves], more: page.more, orders: { ...data.orders, ...page.orders } }); }
    catch (problem) { failed("Not loaded")(problem); } finally { setLoading(false); }
  }
  async function open(payout: Payout) {
    setOpening(payout.id);
    try { setDetail(await ask<PayoutDetail>(`/api/website/payments?view=payout&set=${set}&id=${payout.id}`)); }
    catch (problem) { failed("Bank transfer not opened")(problem); } finally { setOpening(""); }
  }
  async function send() {
    if (!sending || busy) return;
    const amount = Math.round(Number(sending.amount.replace(/,/g, "")) * 100);
    if (!Number.isFinite(amount) || amount <= 0) { toast.error("Enter an amount above zero."); return; }
    if (!await askConfirm(`Send ${cash(amount, sending.currency)} to the company bank account${set === "test" ? " (test mode, no real money)" : ""}? Stripe cannot take it back once it is sent.`, "Send money", true)) return;
    setBusy(true);
    try { await ask("/api/website/payments", { action: "payout", set, amount, currency: sending.currency, request: sending.request }); toast.success("Sent to the bank", { description: "It appears under Sent to the bank with its arrival date." }); setSending(null); load(); }
    catch (problem) { failed("Not sent")(problem); } finally { setBusy(false); }
  }
  const sets = <div className="wp-seg" role="group" aria-label="Stripe mode shown">{(["live", "test"] as const).map((item) => <button key={item} type="button" className={set === item ? "active" : ""} aria-pressed={set === item} onClick={() => choose(item)}>{item === "live" ? "Live money" : "Test money"}</button>)}</div>;
  if (detail) return <section className="wp-panel">
    <header className="wp-head"><Button variant="outline" size="sm" onClick={() => setDetail(null)}><ArrowLeft/> All bank transfers</Button><div><h2>{cash(detail.payout.amount, detail.payout.currency)} sent to the bank</h2><small>Ordered {date(detail.payout.created)} · arrives {date(detail.payout.arrival)} · {PAYOUT[detail.payout.status] || detail.payout.status}{detail.payout.bank ? ` · ${detail.payout.bank}` : ""}</small></div></header>
    {detail.payout.failure && <p className="wm-notice" role="alert">{detail.payout.failure}</p>}
    {detail.moves.length ? <><MoveRows moves={detail.moves} orders={detail.orders} onOrder={onOrder}/>{detail.more && <p className="wm-hint">Only the first 100 lines are shown. The Stripe dashboard has the full list.</p>}</> : <p className="wm-hint">{detail.payout.automatic ? "Stripe has not listed what this transfer carried yet." : "This transfer was ordered by hand, so Stripe does not tie it to particular payments. It took the amount from the available balance."}</p>}
  </section>;
  return <>
    <div className={inRow ? "wp-bar wp-bar-end" : "wp-bar"}>{!inRow && sets}<Button variant="outline" size="sm" onClick={load} disabled={loading}><RefreshCw className={loading ? "spin" : ""}/> Reload</Button></div>
    {error ? <div className="wm-empty"><strong>{error}</strong><Button variant="outline" size="sm" onClick={load}>Try again</Button></div> : !data ? <div className="wm-empty" role="status">Reading Stripe…</div> : <>
      {set === "test" && <p className="wm-notice warn">Test mode figures. None of this is real money.</p>}
      <div className="wp-cards">
        {(data.balance.available.length ? data.balance.available : [{ amount: 0, currency: "thb" }] as Amount[]).map((item) => <article key={"a" + item.currency}><small>Available to send to the bank</small><strong>{cash(item.amount, item.currency)}</strong>
          {data.manage && item.amount > 0 && !sending && <Button size="sm" onClick={() => setSending({ amount: (item.amount / 100).toFixed(2), currency: item.currency, request: crypto.randomUUID() })}><Banknote/> Send to bank</Button>}{item.amount <= 0 && <span>{item.amount < 0 ? "Refunds and fees are ahead of the money released so far, so there is nothing to send. The button appears when this figure is above zero." : "Nothing to send yet. The button appears when Stripe releases a payment."}</span>}</article>)}
        {(data.balance.pending.length ? data.balance.pending : [{ amount: 0, currency: "thb" }] as Amount[]).map((item) => <article key={"p" + item.currency}><small>Paid, not yet available</small><strong>{cash(item.amount, item.currency)}</strong><span>Stripe releases each payment on the date in “In balance from”.</span></article>)}
        <article><small>Last sent to the bank</small><strong>{data.payouts[0] ? cash(data.payouts[0].amount, data.payouts[0].currency) : "Nothing yet"}</strong>{data.payouts[0] && <span>{PAYOUT[data.payouts[0].status] || data.payouts[0].status} · arrives {date(data.payouts[0].arrival)}</span>}</article>
      </div>
      {sending && <form className="wp-send" onSubmit={(event) => { event.preventDefault(); void send(); }}>
        <label>Amount to send ({sending.currency.toUpperCase()})<input inputMode="decimal" autoComplete="off" value={sending.amount} onChange={(event) => setSending({ ...sending, amount: event.target.value })}/></label>
        <div><Button type="submit" size="sm" disabled={busy}><Banknote/> {busy ? "Sending…" : "Send to bank"}</Button><Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setSending(null)}>Cancel</Button></div>
        <p className="wm-hint">The money goes to the bank account set as default in the Stripe account. The bank account is changed in Stripe, not here.</p>
      </form>}
      {!data.manage && <p className="wm-hint">An administrator can send the available balance to the bank from this page.</p>}
      <section className="wp-panel"><h2>Sent to the bank</h2>
        {data.payouts.length ? <div className="wp-table wp-payouts" role="table" aria-label="Sent to the bank">
          <div className="wp-tr wp-th" role="row"><span role="columnheader">Ordered</span><span role="columnheader">Arrives</span><span role="columnheader">Amount</span><span role="columnheader">Status</span><span role="columnheader">Bank account</span><span role="columnheader">Ordered by</span><span role="columnheader"><span className="sr-only">Open</span></span></div>
          {data.payouts.map((payout) => <div className="wp-tr" role="row" key={payout.id}>
            <span role="cell" data-label="Ordered">{date(payout.created)}</span><span role="cell" data-label="Arrives">{date(payout.arrival)}</span><span role="cell" data-label="Amount">{cash(payout.amount, payout.currency)}</span>
            <span role="cell" data-label="Status">{PAYOUT[payout.status] || payout.status}</span><span role="cell" data-label="Bank account">{payout.bank || "-"}</span>
            <span role="cell" data-label="Ordered by">{data.ordered[payout.id]?.by || (payout.automatic ? "Stripe, automatic" : "In Stripe")}</span>
            <span role="cell"><Button variant="outline" size="sm" disabled={!!opening} onClick={() => void open(payout)}>{opening === payout.id ? "Opening…" : "What it carried"}</Button></span>
          </div>)}
        </div> : <p className="wm-hint">No money has been sent to the bank in this mode yet.</p>}
      </section>
      <section className="wp-panel"><h2>Money in and out</h2>
        {data.moves.length ? <MoveRows moves={data.moves} orders={data.orders} onOrder={onOrder}/> : <p className="wm-hint">Nothing has moved in this mode yet.</p>}
        {data.more && <div className="wp-more"><Button variant="outline" size="sm" disabled={loading} onClick={() => void more()}>{loading ? "Loading…" : "Show older"}</Button></div>}
        <p className="wm-hint">Every payment on the Stripe account is listed, including ones taken outside this website. Refunds are made in the Stripe dashboard.</p>
      </section>
    </>}
  </>;
}

const SECRET: Record<SetStatus["secretKey"], string> = { missing: "Not added", invalid: "Not a secret key", test: "Added", live: "Added" };
const OTHER: Record<"missing" | "invalid" | "set", string> = { missing: "Not added", invalid: "Not valid", set: "Added" };
function KeyCard({ set, status, manage, webhookUrl, onSaved }: { set: KeySet; status: SetStatus; manage: boolean; webhookUrl: string; onSaved: (next: PaymentStatus) => void }) {
  const [secretKey, setSecret] = useState(""), [publishableKey, setPublic] = useState(""), [webhookSecret, setHook] = useState(""), [busy, setBusy] = useState(false);
  const entered = [secretKey, publishableKey, webhookSecret].some((value) => value.trim()), stored = Object.values(status.stored).some(Boolean);
  async function send(body: Record<string, unknown>, done: string) {
    setBusy(true);
    try { const reply = await ask<{ payments: PaymentStatus }>("/api/website/payments", { set, ...body }); onSaved(reply.payments); setSecret(""); setPublic(""); setHook(""); toast.success(done); }
    catch (problem) { failed("Not saved")(problem); } finally { setBusy(false); }
  }
  const from = (field: keyof SetStatus["stored"], state: string) => state === "missing" ? "" : status.stored[field] ? " · entered here" : " · from the deployment settings";
  return <article className="wp-keycard">
    <h3>{set === "live" ? "Live keys" : "Test keys"}<span className={status.ready ? "ok" : ""}>{status.ready ? "Ready" : "Not ready"}</span></h3>
    <dl>
      <div><dt>Secret key</dt><dd>{SECRET[status.secretKey]}{from("secretKey", status.secretKey)}</dd></div>
      <div><dt>Publishable key</dt><dd>{OTHER[status.publishableKey]}{from("publishableKey", status.publishableKey)}</dd></div>
      <div><dt>Webhook signing secret</dt><dd>{OTHER[status.webhookSecret]}{from("webhookSecret", status.webhookSecret)}</dd></div>
    </dl>
    {manage && <form onSubmit={(event) => { event.preventDefault(); void send({ ...(secretKey.trim() ? { secretKey: secretKey.trim() } : {}), ...(publishableKey.trim() ? { publishableKey: publishableKey.trim() } : {}), ...(webhookSecret.trim() ? { webhookSecret: webhookSecret.trim() } : {}) }, "Keys saved"); }}>
      <label>Secret key<input type="password" autoComplete="off" spellCheck={false} placeholder={`sk_${set}_…`} value={secretKey} onChange={(event) => setSecret(event.target.value)}/></label>
      <label>Publishable key<input type="text" autoComplete="off" spellCheck={false} placeholder={`pk_${set}_…`} value={publishableKey} onChange={(event) => setPublic(event.target.value)}/></label>
      <label>Webhook signing secret<input type="password" autoComplete="off" spellCheck={false} placeholder="whsec_…" value={webhookSecret} onChange={(event) => setHook(event.target.value)}/></label>
      <p className="wm-hint">In Stripe › Developers › Webhooks ({set} mode), add <code>{webhookUrl}</code> for the four <code>checkout.session</code> events, then paste that endpoint’s signing secret.</p>
      <div className="wp-actions"><Button type="submit" size="sm" disabled={busy || !entered}><Save/> {busy ? "Saving…" : "Save keys"}</Button>{stored && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={async () => { if (await askConfirm(`Remove the ${set} keys entered here?${set === "live" ? " Live payment stops if no keys are set on the deployment." : ""}`, "Remove keys", true)) void send({ action: "clear" }, "Keys removed"); }}>Remove keys</Button>}</div>
    </form>}
  </article>;
}

/** Online payment for the public website: money in and out, per-trip switches, and the Stripe keys with the off, test or live switch. */
/** Finance's own door to the same money view: the balance, what was sent to the bank, and the button that sends it. Keys and switches stay under Website. */
export function BankTransfers() {
  const [view, setView] = useState<"transfers" | "sales">("transfers"), [start, setStart] = useState<KeySet | null>(null), [error, setError] = useState(""), [order, setOrder] = useState("");
  const load = useCallback(() => { setError(""); void ask<Settings>("/api/website/payments?view=settings").then((reply) => reply.money === false ? setError("Only Finance and Admins can see the Stripe balance and bank transfers.") : setStart(reply.payments.mode === "test" ? "test" : "live"), (problem) => setError(problem instanceof Error ? problem.message : "Try again.")); }, []);
  useEffect(load, [load]);
  const show = (id: string) => { history.replaceState(null, "", location.pathname + "?order=" + encodeURIComponent(id)); setOrder(id); };
  if (order) return <div className="website-manager"><div className="wp-bar"><Button variant="outline" size="sm" onClick={() => { history.replaceState(null, "", location.pathname); setOrder(""); }}><ArrowLeft/> {view === "sales" ? "Sales report" : "Bank transfers"}</Button></div><WebsiteBookings/></div>;
  return <div className="website-manager"><div className="wp">{start && <div className="wp-seg" role="tablist" aria-label="Stripe money">{([["transfers", "Bank transfers"], ["sales", "Sales report"]] as const).map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={view === key} className={view === key ? "active" : ""} onClick={() => setView(key)}>{label}</button>)}</div>}{start ? view === "sales" ? <StripeSales start={start} onOrder={show}/> : <MoneyView start={start} onOrder={show}/> : error ? <div className="wm-empty"><strong>{error}</strong><Button variant="outline" size="sm" onClick={load}>Try again</Button></div> : <div className="wm-empty" role="status">Loading payments…</div>}</div></div>;
}

export default function WebsitePayments({ onOrder }: { onOrder: (id: string) => void }) {
  const [chosen, setTab] = useState<Tab | null>(null), [settings, setSettings] = useState<Settings | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(""), [shown, setShown] = useState<KeySet | null>(null);
  const load = useCallback(() => { setError(""); void ask<Settings>("/api/website/payments?view=settings").then(setSettings, (problem) => setError(problem instanceof Error ? problem.message : "Try again.")); }, []);
  useEffect(load, [load]);
  const webhookUrl = typeof location === "undefined" ? "" : `${location.origin}/api/stripe/webhook`;
  if (!settings) return error ? <div className="wm-empty"><strong>{error}</strong><Button variant="outline" size="sm" onClick={load}>Try again</Button></div> : <div className="wm-empty" role="status">Loading payments…</div>;
  // The Money tab is the company's Stripe account: only Finance and Admins get it. Everyone else starts on Per trip.
  const { payments, manage, trips } = settings, money = settings.money !== false, tabs = TABS.filter((item) => money || item.key !== "money"), tab: Tab = chosen && tabs.some((item) => item.key === chosen) ? chosen : tabs[0].key, mode = payments.mode, moneySet: KeySet = shown ?? (mode === "test" ? "test" : "live");
  async function switchMode(next: PaymentMode) {
    if (next === mode || busy) return;
    if (next === "live" && !await askConfirm("Switch to live? Visitors will pay real money from now on.", "Switch to live")) return;
    if (next === "off" && !await askConfirm("Switch online payment off? Visitors can no longer pay on the website.", "Switch off", true)) return;
    setBusy("mode");
    try { const reply = await ask<{ payments: PaymentStatus }>("/api/website/payments", { action: "mode", mode: next }); setSettings((now) => now && { ...now, payments: reply.payments }); toast.success(next === "off" ? "Online payment is off" : `Online payment is in ${next} mode`); }
    catch (problem) { failed("Not switched")(problem); } finally { setBusy(""); }
  }
  async function switchTrip(trip: TripSwitch) {
    if (busy) return;
    setBusy(trip.slug);
    try { const reply = await ask<{ off: string[] }>("/api/website/payments", { action: "trip", trip: trip.slug, on: !trip.on }); setSettings((now) => now && { ...now, trips: now.trips.map((item) => ({ ...item, on: !reply.off.includes(item.slug) })) }); }
    catch (problem) { failed("Not changed")(problem); } finally { setBusy(""); }
  }
  return <div className="wp">
    <div className="wp-bar"><div className="wp-tabsrow"><div className="wp-seg" role="tablist" aria-label="Payments">{tabs.map((item) => <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} className={tab === item.key ? "active" : ""} onClick={() => setTab(item.key)}>{item.label}</button>)}</div>
      {tab === "money" && <div className="wp-seg" role="group" aria-label="Stripe mode shown">{(["live", "test"] as const).map((item) => <button key={item} type="button" className={moneySet === item ? "active" : ""} aria-pressed={moneySet === item} onClick={() => setShown(item)}>{item === "live" ? "Live money" : "Test money"}</button>)}</div>}</div>
      <span className={`wp-mode ${mode}`}>{mode === "off" ? "Online payment is off" : mode === "test" ? "Test mode" : "Live"}</span></div>
    {tab === "money" && <MoneyView key={moneySet} start={moneySet} inRow onOrder={onOrder}/>}
    {tab === "trips" && <section className="wp-panel"><h2>Online payment for each trip</h2>
      <p className="wm-hint">A trip that is switched off shows its booking link or request form instead of the payment form. Changes reach the website within half a minute.{mode === "off" ? " Online payment is off for the whole website now, so these switches have no effect until it is on." : ""}</p>
      {trips.length ? <ul className="wp-trips">{trips.map((trip) => <li key={trip.slug}><span><strong>{trip.title}</strong>{trip.group && <small>Group trip: collects requests, payment starts after the team confirms</small>}</span>
        <button type="button" role="switch" aria-checked={trip.on} aria-label={`Online payment for ${trip.title}`} disabled={!manage || !!busy} className={trip.on ? "on" : ""} onClick={() => void switchTrip(trip)}><i/><b>{trip.on ? "On" : "Off"}</b></button></li>)}</ul> : <p className="wm-hint">No trip on the website is set to online booking.</p>}
      {!manage && <p className="wm-hint">Only an administrator can change these switches.</p>}
    </section>}
    {tab === "keys" && <>
      <section className="wp-panel"><h2>Mode</h2>
        <div className="wp-seg wp-modes" role="radiogroup" aria-label="Online payment mode">{MODES.map((item) => <button key={item.key} type="button" role="radio" aria-checked={mode === item.key} className={mode === item.key ? "active" : ""} disabled={!manage || !!busy || (item.key !== "off" && !payments.sets[item.key].ready)} onClick={() => void switchMode(item.key)}>{item.label}</button>)}</div>
        <p className="wm-hint">{MODES.find((item) => item.key === mode)?.note} Test and Live can be chosen once that mode’s secret key and webhook signing secret are added below.</p>
      </section>
      <div className="wp-keys">{(["test", "live"] as const).map((set) => <KeyCard key={set} set={set} status={payments.sets[set]} manage={manage} webhookUrl={webhookUrl} onSaved={(next) => setSettings((now) => now && { ...now, payments: next })}/>)}</div>
      <p className="wm-hint">Keys are stored encrypted and are never shown again, here or anywhere in the back office. Leave a box empty to keep what is saved.</p>
      <div className="wp-actions"><Button type="button" variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(webhookUrl).then(() => toast.success("Copied"), () => toast.error("Could not copy"))}><Copy/> Copy webhook address</Button></div>
      {!manage && <p className="wm-hint">Only an administrator can change the keys or the mode.</p>}
    </>}
  </div>;
}
