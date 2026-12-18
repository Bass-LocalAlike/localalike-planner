"use client";
import {WebsiteSource} from '@/app/website/source';
import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, RefreshCw, Save } from "lucide-react";
import type { PaymentSetup } from "@/lib/website/stripe";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import type { HandlingState, Order as RawOrder, PaymentState } from "@/lib/website/orders";

const PAYMENT_LABEL: Record<PaymentState, string> = { pending: "Awaiting payment", paid: "Paid", failed: "Payment failed", expired: "Checkout expired", review: "Paid, needs review" };
const HANDLING: { key: HandlingState; label: string }[] = [{ key: "new", label: "New" }, { key: "contacted", label: "Contacted" }, { key: "confirmed", label: "Confirmed" }, { key: "cancelled", label: "Cancelled" }];
const FILTERS: { key: "open" | "paid" | "all"; label: string }[] = [{ key: "open", label: "To follow up" }, { key: "paid", label: "Paid" }, { key: "all", label: "All" }];
const KEY_STATE: Record<PaymentSetup["secretKey"], string> = { missing: "not added yet", invalid: "added, but it is not a Stripe secret key (it should start with sk_test_ or sk_live_)", test: "added (test mode)", live: "added (live mode)" };
const HOOK_STATE: Record<PaymentSetup["webhookSecret"], string> = { missing: "not added yet", invalid: "added, but it is not a signing secret (it should start with whsec_)", set: "added" };
const money =(order: Order) => `${(order.amount / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ${order.currency.toUpperCase()}`;
const when = (iso: string) => iso ? new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

/** Bookings made on the public website. Payment state comes from Stripe and is read-only here. */
type Order=RawOrder & {booking?:string}
export default function WebsiteBookings({sales=false}:{sales?:boolean}) {
  const [canLink,allowLink]=useState(false),[search,query]=useState("");
  async function accept(id:string){
    setSaving(true);
    try{
      const r=await fetch("/api/website/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"accept",id})})
      const data=await r.json() as {error?:string,booking?:string}
      if(!r.ok || !data.booking)throw Error(data.error||"Check the pipeline before retrying.")
      setOrders(rows=>rows.map(o=>o.id===id?{...o,booking:data.booking}:o))
    }catch(e){toast.error(e instanceof Error?e.message:"Check the pipeline before retrying.")}
    finally{setSaving(false)}
  }
  const [orders, setOrders] = useState<Order[]>([]), [canEdit, setCanEdit] = useState(false), [setup, setSetup] = useState<PaymentSetup | null>(null);
  const webhookUrl = typeof location === "undefined" ? "" : `${location.origin}/api/stripe/webhook`;
  const [loading, setLoading] = useState(true), [error, setError] = useState(""), [filter, setFilter] = useState<"open" | "paid" | "all">(sales?"all":"open");
  const [openId, setOpenId] = useState(""), [handling, setHandling] = useState<HandlingState>("new"), [note, setNote] = useState(""), [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const id=new URLSearchParams(location.search).get("order");
      const response = await fetch("/api/website/orders"+(id?"?order="+encodeURIComponent(id):""), { cache: "no-store" }), body = await response.json() as { orders?: Order[]; canLink?:boolean; canEdit?: boolean; payments?: PaymentSetup; error?: string };
      if (!response.ok || !body.orders) throw new Error(body.error || "Bookings could not be loaded.");
      allowLink(!!body.canLink);
      const selected=body.orders.find(o=>o.id===id);
      if(selected){setOpenId(selected.id);setHandling(selected.handling);setNote(selected.staffNote)}
      setOrders(body.orders); setCanEdit(!!body.canEdit); setSetup(body.payments || null);
    } catch (problem) { setError(problem instanceof Error ? problem.message : "Bookings could not be loaded."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const shown = useMemo(() => orders.filter(o=>[o.id,o.tripTitle,o.customerName,o.travelDate,o.customerEmail].join(" ").toLowerCase().includes(search.trim().toLowerCase())).filter((order) => filter === "all" || (filter === "paid" ? order.payment === "paid" || order.payment === "review" : (order.payment === "paid" || order.payment === "review") && (order.handling === "new" || order.handling === "contacted"))), [orders, filter, search]);
  const current = orders.find((order) => order.id === openId) || null;
  const dirty = !!current && (handling !== current.handling || note !== current.staffNote);
  function open(order: Order) { if (dirty && !window.confirm("Discard the changes you have not saved?")) return; setOpenId(order.id); setHandling(order.handling); setNote(order.staffNote); }

  async function save() {
    if (!current || saving) return;
    setSaving(true);
    try {
      const response = await fetch("/api/website/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: current.id, revision: current.revision, handling, staffNote: note }) });
      const body = await response.json() as { order?: Order; error?: string };
      if (!response.ok || !body.order) throw new Error(body.error || "The change could not be saved.");
      const saved = body.order;
      setOrders((list) => list.map((order) => order.id === saved.id ? {...order,...saved} : order)); setHandling(saved.handling); setNote(saved.staffNote);
      toast.success("Saved");
    } catch (problem) { toast.error("Not saved", { description: problem instanceof Error ? problem.message : "Try again." }); }
    finally { setSaving(false); }
  }

  if (error) return <div className="wm-empty"><strong>{error}</strong><Button variant="outline" size="sm" onClick={() => void load()}>Try again</Button></div>;
  if (loading && !orders.length) return <div className="wm-empty">Loading bookings…</div>;
  return <>
    {setup && (!setup.ready || setup.webhookSecret === "invalid") && <section className="wm-notice wm-setup" aria-label="Online payment setup">
      <strong>{setup.ready ? "Check the webhook signing secret" : "Online payment is off"}</strong>
      <p>{setup.ready ? "Payments can start, but bookings will not be marked Paid until the signing secret is corrected." : "Until both Stripe settings are added, the website shows each trip's booking link instead of the payment form."}</p>
      <ol>
        <li>In Stripe › Developers › Webhooks, add this endpoint for the four <code>checkout.session</code> events (completed, async_payment_succeeded, async_payment_failed, expired): <code>{webhookUrl}</code> <Button variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(webhookUrl).then(() => toast.success("Copied"), () => toast.error("Could not copy"))}><Copy/> Copy</Button></li>
        <li><code>STRIPE_SECRET_KEY</code> — {KEY_STATE[setup.secretKey]}</li>
        <li><code>STRIPE_WEBHOOK_SECRET</code> — {HOOK_STATE[setup.webhookSecret]}</li>
      </ol>
      <p className="wm-hint">Add both as secrets on the Cloudflare Worker (Settings › Variables and Secrets), then press Reload here. Keys are never entered or shown in Planner.</p>
    </section>}
    {setup?.ready && setup.secretKey === "test" && <p className="wm-notice">Stripe is in test mode: only test cards work and no real money moves. Replace both settings with the live ones to take real payments.</p>}
    <div className="wm-grid">
      <aside className="wm-list" aria-label="Bookings">
        <input type="search" aria-label="Search orders" className="rounded-lg border p-2" placeholder="Order, trip, date or customer" value={search} onChange={e=>query(e.target.value)}/>
        <div className="wm-filters">{FILTERS.map((item) => <button key={item.key} className={filter === item.key ? "active" : ""} aria-pressed={filter === item.key} onClick={() => setFilter(item.key)}>{item.label}</button>)}<Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className={loading ? "spin" : ""}/> Reload</Button></div>
        {shown.map((order) => <button key={order.id} className={`wm-row ${openId === order.id ? "active" : ""}`} onClick={() => open(order)}><strong>{order.customerName}</strong><small>{order.tripTitle}</small><small>{order.travelDate || order.optionLabel} · {money(order)} <Badge variant={order.payment === "paid" ? "default" : "secondary"}>{PAYMENT_LABEL[order.payment]}</Badge></small></button>)}
        {!shown.length && <p className="wm-hint">{filter === "open" ? "No paid bookings are waiting for follow-up." : "No bookings here yet."}</p>}
      </aside>
      <section className="wm-editor">
        {!current ? <div className="wm-empty">Choose a booking to see its details.</div> : <>
          <header className="wm-editor-head"><div><h2>{current.customerName}</h2><small>{current.id} · booked {when(current.createdAt)}</small></div>
            {canEdit && <div className="wm-bar-actions"><Button size="sm" onClick={() => void save()} disabled={saving || !dirty}><Save/> {saving ? "Saving…" : "Save"}</Button></div>}</header>
          {current.payment === "review" && <p className="wm-notice">Stripe reported a payment that does not match this booking's amount. Check it in the Stripe dashboard before confirming the trip.</p>}
          {current.booking?<a className="la-web-source" href={"/pipeline?booking="+encodeURIComponent(current.booking)}>Open Sales booking · {current.booking}</a>:canLink&&current.payment==="paid"&&current.handling!=="cancelled"&&<Button disabled={saving||dirty} onClick={()=>void accept(current.id)}>Add paid order to pipeline</Button>}
          <dl className="wm-facts">
            <div><dt>Source</dt><dd><WebsiteSource label="Website · Order"/></dd></div><div><dt>Trip</dt><dd>{["corporate","private"].includes(current.tripSlug)?current.tripTitle:<a href={`/site/trips/p/${current.tripSlug}` } target="_blank" rel="noreferrer">{current.tripTitle}</a>}</dd></div>
            <div><dt>Option</dt><dd>{current.optionLabel || "-"}</dd></div>
            <div><dt>Travel date</dt><dd>{current.travelDate || "-"}</dd></div>
            <div><dt>Guests</dt><dd>{current.quantity}</dd></div>
            <div><dt>Amount</dt><dd>{money(current)}</dd></div>
            <div><dt>Payment</dt><dd>{PAYMENT_LABEL[current.payment]}{current.paidAt ? ` · ${when(current.paidAt)}` : ""}</dd></div>
            <div><dt>Email</dt><dd><a href={`mailto:${current.customerEmail}`}>{current.customerEmail}</a></dd></div>
            <div><dt>Phone</dt><dd><a href={`tel:${current.customerPhone.replace(/[^+\d]/g, "")}`}>{current.customerPhone}</a></dd></div>
            {current.customerNote && <div className="wide"><dt>Customer note</dt><dd>{current.customerNote}</dd></div>}
            {current.stripePaymentIntent && <div className="wide"><dt>Stripe payment</dt><dd>{current.stripePaymentIntent}</dd></div>}
          </dl>
          <fieldset disabled={!canEdit || saving} className="wm-form">
            <label className="wm-field"><span>Follow-up</span><select value={handling} onChange={(event) => setHandling(event.target.value as HandlingState)}>{HANDLING.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
            <label className="wm-field wide"><span>Team note</span><Textarea value={note} maxLength={2000} rows={3} onChange={(event) => setNote(event.target.value)}/></label>
          </fieldset>
          <p className="wm-hint">{current.handledBy ? `Last updated by ${current.handledBy}. ` : ""}Refunds and payment changes are made in the Stripe dashboard; cancelling here does not refund the customer.</p>
        </>}
      </section>
    </div>
  </>;
}
