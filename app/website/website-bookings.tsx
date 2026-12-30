"use client";
import { askConfirm } from "@/components/ui/ask";
import {WebsiteSource} from '@/app/website/source';
import { showProjectResult, type ProjectResult } from "./project-notice";
import { useCallback, useEffect, useRef, useState } from "react";
import { ListPager } from "@/components/list-pager";
import { useFilteredPage, useServerPage, useSettled } from "@/components/use-server-page";
import { pageWindow } from "@/lib/list-pager";
import { RefreshCw, Save } from "lucide-react";
import type { PaymentDetail } from "@/lib/website/stripe-money";
import type { PaymentStatus } from "@/lib/website/payment-keys";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DialogTitle } from "@/components/ui/dialog";
import RecordPopup from "@/app/studio/record-popup";
import PaymentLink, { canTakePayment } from "./payment-link";
import { Badge } from "@/components/ui/badge";
import type { HandlingState, Order as RawOrder, PaymentState } from "@/lib/website/orders";
import type { TravellerForm } from "@/lib/website/travellers";
import type { StaffSale } from "@/lib/website/staff-sales";
import { EXTRAS } from "@/lib/website/extras";
import { ownerName } from "@/lib/website/journey-model";

const PAYMENT_LABEL: Record<PaymentState, string> = { pending: "Awaiting payment", paid: "Paid", failed: "Payment failed", expired: "Checkout expired", review: "Paid, needs review", contract: "Partner pays later" };
const HANDLING: { key: HandlingState; label: string }[] = [{ key: "new", label: "New" }, { key: "contacted", label: "Contacted" }, { key: "confirmed", label: "Confirmed" }, { key: "cancelled", label: "Cancelled" }];
type Filter = "open" | "paid" | "partner" | "all";
const FILTERS: { key: Filter; label: string }[] = [{ key: "open", label: "To follow up" }, { key: "paid", label: "Paid" }, { key: "partner", label: "Partner API" }, { key: "all", label: "All" }];
const money =(order: Order) => `${(order.amount / 100).toLocaleString("en-US", { minimumFractionDigits: order.amount % 100 ? 2 : 0, maximumFractionDigits: 2 })} ${order.currency.toUpperCase()}`;
/** 2027-01-20 becomes 20 Jan 2027; anything else is shown as it is. */
export const shortDate = (value?: string) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }) : value || "";
const when = (iso: string) => iso ? new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

/** Sent by the customer after paying. Loaded only when a booking is opened, because it holds health notes. */
function Travellers({ order }: { order: string }) {
  const [state, setState] = useState<{ data?: (TravellerForm & { updated: number }) | null; error?: boolean }>({});
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/website/orders?travellers=" + encodeURIComponent(order), { cache: "no-store", signal: controller.signal })
      .then(async (response) => { if (!response.ok) throw new Error(); setState({ data: (await response.json() as { travellers: (TravellerForm & { updated: number }) | null }).travellers }); })
      .catch(() => { if (!controller.signal.aborted) setState({ error: true }); });
    return () => controller.abort();
  }, [order]);
  const { data, error } = state;
  return <section className="wm-travellers"><h3>Traveller details</h3>
    {error ? <p className="wm-hint" role="alert">Traveller details could not be loaded. Reopen the booking to try again.</p> : data === undefined ? <p className="wm-hint">Loading…</p> : !data ? <p className="wm-hint">Not sent yet. The customer fills these in after paying, or later from My trips.</p> : <>
      <ol>{data.people.map((person, index) => <li key={index}><strong>{person.first} {person.last}</strong><span>Food: {person.diet || "none given"}</span><span>Health: {person.health || "none given"}</span>{person.answers?.map((answer) => <span key={answer.id} className="wm-lines">{answer.label}: {answer.value}</span>)}{person.link && <span className="wm-hint">Sent by the traveller through their own link</span>}</li>)}</ol>
      <dl className="wm-facts">{data.email ? <div><dt>Email</dt><dd><a href={`mailto:${data.email}`}>{data.email}</a></dd></div> : <div><dt>Contact</dt><dd>Not sent yet by the person who booked</dd></div>}{data.phone && <div><dt>WhatsApp or phone</dt><dd><a href={`tel:${data.phone.replace(/[^+\d]/g, "")}`}>{data.phone}</a></dd></div>}{(!!data.extra?.length || !!data.extraDetail) && <div className="wide"><dt>Extra services to quote</dt><dd>{[EXTRAS.filter(([key]) => data.extra?.includes(key)).map(([, name]) => name).join(", "), data.extraDetail].filter(Boolean).join(" · ")}</dd></div>}{data.remarks && <div className="wide"><dt>Remarks</dt><dd>{data.remarks}</dd></div>}{data.answers?.map((answer) => <div key={answer.id} className="wide"><dt>{answer.label}</dt><dd className="wm-lines">{answer.value}</dd></div>)}</dl>
      <p className="wm-hint">Sent {when(new Date(data.updated).toISOString())}. Share with the guide and insurer for this trip only.</p></>}
  </section>;
}

const travelDay = (iso: string) => iso ? new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }) : "-";
const inBaht = (satang: number) => `${(satang / 100).toLocaleString("en-US", { minimumFractionDigits: satang % 100 ? 2 : 0, maximumFractionDigits: 2 })} THB`;
/** Who sold it, the company, and each trip with its price and discount, for a booking Sales recorded. */
function SaleFacts({ order }: { order: string }) {
  const [sale, setSale] = useState<StaffSale | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/website/orders?order=" + encodeURIComponent(order), { cache: "no-store", signal: controller.signal })
      .then((response) => response.json() as Promise<{ sale?: StaffSale | null }>).then((reply) => { if (!controller.signal.aborted) setSale(reply.sale || null); }).catch(() => {});
    return () => controller.abort();
  }, [order]);
  if (!sale) return null;
  return <section className="wm-travellers"><h3>Sold by Sales</h3><dl className="wm-facts"><div><dt>Seller</dt><dd>{sale.sellerName || sale.seller}</dd></div>{sale.company && <div><dt>Company</dt><dd>{sale.company}</dd></div>}</dl>
    {sale.trips.map((trip, n) => <dl className="wm-facts wm-sale-trip" key={n}>
      <div className="wide"><dt>{sale.trips.length > 1 ? "Trip " + (n + 1) : "Trip"}</dt><dd><strong>{trip.title}</strong></dd></div>
      {trip.optionLabel && <div><dt>Option</dt><dd>{trip.optionLabel}</dd></div>}
      <div><dt>Travel date</dt><dd>{travelDay(trip.travelDate)}</dd></div><div><dt>Guests</dt><dd>{trip.guests}</dd></div>
      <div><dt>Price</dt><dd>{inBaht(trip.list)}</dd></div>{trip.discount > 0 && <><div><dt>Discount</dt><dd>-{inBaht(trip.discount)}</dd></div><div><dt>To pay</dt><dd>{inBaht(trip.amount)}</dd></div></>}
      {trip.slug !== "private" && <div><dt>Website seats</dt><dd>{trip.holds ? "Taken off" : "Not taken off"}</dd></div>}
      {trip.details && <div className="wide"><dt>Trip details on the link</dt><dd className="wm-lines">{trip.details}</dd></div>}
    </dl>)}
  </section>;
}

/** How Stripe took the money for one booking. Read from Stripe when the booking is opened. */
function Payment({ order }: { order: string }) {
  const [state, setState] = useState<{ data?: PaymentDetail; test?: boolean; money?: boolean; error?: string }>({});
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/website/payments?view=payment&order=" + encodeURIComponent(order), { cache: "no-store", signal: controller.signal })
      .then(async (response) => { const reply = await response.json() as { payment?: PaymentDetail; money?: boolean; test?: boolean; error?: string }; if (!response.ok || !reply.payment) throw new Error(reply.error || "Try again."); setState({ data: reply.payment, test: reply.test, money: reply.money !== false }); })
      .catch((problem) => { if (!controller.signal.aborted) setState({ error: problem instanceof Error ? problem.message : "Try again." }); });
    return () => controller.abort();
  }, [order]);
  const { data, error } = state, cash = (amount: number) => data ? `${(amount / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${data.currency.toUpperCase()}` : "";
  return <section className="wm-travellers"><h3>Payment details{state.test ? " (test mode)" : ""}</h3>
    {error ? <p className="wm-hint" role="alert">Payment details could not be read from Stripe: {error}</p> : !data ? <p className="wm-hint">Reading Stripe…</p> : <dl className="wm-facts">
      <div><dt>Paid with</dt><dd>{data.method || "-"}</dd></div><div><dt>Paid on</dt><dd>{when(data.paid) || "-"}</dd></div>
      <div><dt>Customer paid</dt><dd>{cash(data.amount)}</dd></div>{/* Stripe's fee and what reaches the company's balance are for Finance and Admins. */}{state.money && <><div><dt>Stripe fee</dt><dd>{data.fee ? cash(data.fee) : "-"}</dd></div>
      <div><dt>Company receives</dt><dd>{data.net ? cash(data.net) : "-"}</dd></div><div><dt>In balance from</dt><dd>{data.available ? when(data.available).split(",")[0] : "-"}</dd></div></>}
      {data.refunded > 0 && <div><dt>Refunded</dt><dd>{cash(data.refunded)}</dd></div>}
      {data.receipt && <div><dt>Receipt</dt><dd><a href={data.receipt} target="_blank" rel="noreferrer">Open Stripe receipt</a></dd></div>}
    </dl>}
  </section>;
}

/** Bookings made on the public website. Payment state comes from Stripe and is read-only here. */
type Order=RawOrder & {booking?:string;partner?:{name:string;reference:string;kind:"direct"|"contract";cancelRequested:boolean}}
type ListReply={orders:Order[];total:number;canLink?:boolean;canEdit?:boolean;payments?:PaymentStatus}
/** popupOnly: the Sales Bookings tab lists bookings by flow; this opens the one booking asked for (order) over it. */
export default function WebsiteBookings({sales=false,onPayments,order,popupOnly=false,onClose}:{sales?:boolean;onPayments?:()=>void;order?:string;popupOnly?:boolean;onClose?:()=>void}) {
  const [search,query]=useState("");
  async function accept(id:string){
    setSaving(true);
    try{
      const r=await fetch("/api/website/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"accept",id})})
      const data=await r.json() as {error?:string,booking?:string,project?:ProjectResult}
      if(!r.ok || !data.booking)throw Error(data.error||"Reload and try again.")
      setPicked(o=>o?.id===id?{...o,booking:data.booking}:o);reload();showProjectResult(data.project)
    }catch(e){toast.error(e instanceof Error?e.message:"Reload and try again.")}
    finally{setSaving(false)}
  }
  const [filter, setFilter] = useState<Filter>(sales?"all":"open"), q = useSettled(search.trim());
  const filters = new URLSearchParams({ filter, q }).toString(), [page, setPage] = useFilteredPage(filters);
  const { body, error, loading, reload } = useServerPage<ListReply>("/api/website/orders?" + filters + "&page=" + page, "Bookings could not be loaded.");
  const orders = body?.orders || [], canEdit = !!body?.canEdit, canLink = !!body?.canLink, setup = body?.payments || null;
  const pager = { ...pageWindow(body?.total || 0, page), total: body?.total || 0, setPage }, listTop = useRef<HTMLElement>(null);
  const [picked, setPicked] = useState<Order | null>(null), [handling, setHandling] = useState<HandlingState>("new"), [note, setNote] = useState(""), [saving, setSaving] = useState(false);
  const show = useCallback((order: Order) => { setPicked(order); setHandling(order.handling); setNote(order.staffNote); }, []);
  // A link from Sales opens one booking, whichever page it is on.
  useEffect(() => {
    const id = order ?? new URLSearchParams(location.search).get("order");
    if (!id) { if (popupOnly) setPicked(null); return; }
    const controller = new AbortController();
    void fetch("/api/website/orders?order=" + encodeURIComponent(id), { cache: "no-store", signal: controller.signal })
      .then(async (response) => { const reply = await response.json() as { order?: Order; error?: string }; if (!response.ok || !reply.order) throw new Error(reply.error || "Try again."); if (!controller.signal.aborted) show(reply.order); })
      .catch((problem) => { if (!controller.signal.aborted) toast.error("Booking not opened", { description: problem instanceof Error ? problem.message : "Try again." }); });
    return () => controller.abort();
  }, [show, order, popupOnly]);

  // The open booking stays open when the list moves on. Payment news for the same revision shows at once.
  const fresh = orders.find((order) => order.id === picked?.id), current = fresh && fresh.revision === picked?.revision ? fresh : picked;
  const dirty = !!current && (handling !== current.handling || note !== current.staffNote);
  async function closeBooking() { if (!dirty || await askConfirm("Discard the changes you have not saved?", "Discard changes", true)) { setPicked(null); if (new URLSearchParams(location.search).has("order")) history.replaceState(history.state, "", location.pathname); onClose?.(); } }
  async function open(order: Order) { if (dirty && (order.id === picked?.id || !await askConfirm("Discard the changes you have not saved?", "Discard changes", true))) return; show(order); }

  async function save() {
    if (!current || saving) return;
    setSaving(true);
    try {
      const response = await fetch("/api/website/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: current.id, revision: current.revision, handling, staffNote: note }) });
      const reply = await response.json() as { order?: Order; error?: string };
      if (!response.ok || !reply.order) throw new Error(reply.error || "The change could not be saved.");
      show({ ...current, ...reply.order }); reload();
      toast.success("Saved");
    } catch (problem) { toast.error("Not saved", { description: problem instanceof Error ? problem.message : "Try again." }); }
    finally { setSaving(false); }
  }

  if (!body) return popupOnly ? null : error ? <div className="wm-empty"><strong>{error}</strong><Button variant="outline" size="sm" onClick={reload}>Try again</Button></div> : <div className="wm-empty" role="status">Loading bookings…</div>;
  return <>
    {setup && (setup.mode !== "live" || !setup.ready || setup.webhookSecret === "invalid") && <section className="wm-notice wm-setup warn" aria-label="Online payment">
      <strong>{!setup.ready ? "Online payment is off" : setup.webhookSecret === "invalid" ? "Check the webhook signing secret" : "Online payment is on in test mode"}</strong>
      <p>{!setup.ready ? "The website shows each trip’s booking link instead of the payment form." : setup.webhookSecret === "invalid" ? "Payments can start, but bookings will not be marked Paid until the signing secret is corrected." : "Only Stripe test payments work and no real money moves."}{onPayments ? <> <button type="button" className="wp-link" onClick={onPayments}>Open Payments</button></> : " Keys and the mode are under Website › Payments."}</p>
    </section>}
    <div className="wm-grid single">
      {!popupOnly && <aside className="wm-list wm-list-full" ref={listTop} aria-busy={loading} aria-label="Bookings">
        <input type="search" aria-label="Search orders" className="rounded-lg border p-2" placeholder="Order, trip, date or customer" value={search} onChange={e=>query(e.target.value)}/>
        <div className="wm-filters">{FILTERS.map((item) => <button key={item.key} className={filter === item.key ? "active" : ""} aria-pressed={filter === item.key} onClick={() => setFilter(item.key)}>{item.label}</button>)}<Button variant="outline" size="sm" onClick={reload} disabled={loading}><RefreshCw className={loading ? "spin" : ""}/> Reload</Button></div>
        {error && <p className="wm-notice" role="alert">{error}</p>}{orders.map((order) => <button key={order.id} className={`wm-row ${picked?.id === order.id ? "active" : ""}`} onClick={() => open(order)}><strong>{order.customerName || "Name not given yet"}</strong><small>{order.tripTitle}</small><small>{shortDate(order.travelDate) || order.optionLabel} · {money(order)} <Badge variant={order.payment === "paid" ? "default" : "secondary"}>{PAYMENT_LABEL[order.payment]}</Badge></small></button>)}
        {!orders.length && <p className="wm-hint">{loading ? "Loading…" : q ? "No matching bookings." : filter === "open" ? "No bookings are waiting for follow-up." : "No bookings here yet."}</p>}
        <ListPager pager={pager} label="bookings" onChange={() => listTop.current?.scrollTo({ top: 0 })}/>
      </aside>}
      {/* A booking opens over the list, which stays where it was. */}
      {current && <RecordPopup onClose={closeBooking} className="studio-task-editor wm-booking-popup"><section className="wm-editor website-manager">
        {<>
          <header className="wm-editor-head"><div><DialogTitle asChild><h2>{current.customerName || "Name not given yet"}</h2></DialogTitle><small>{current.id} · booked {when(current.createdAt)}</small></div>
            {canEdit && <div className="wm-bar-actions"><Button size="sm" onClick={() => void save()} disabled={saving || !dirty}><Save/> {saving ? "Saving…" : "Save"}</Button></div>}</header>
          {current.payment === "review" && <p className="wm-notice">Stripe reported a payment that does not match this booking's amount. Check it in the Stripe dashboard before confirming the trip.</p>}
          {current.partner?.cancelRequested && current.handling !== "cancelled" && <p className="wm-notice">{current.partner.name} asked to cancel this booking. Decide with the partner, then set Follow-up to Cancelled if it is off. No refund is made automatically.</p>}
          {current.payment === "contract" && <p className="wm-notice">{current.partner?.name || "The partner"} pays for this booking later under its contract. No money has been received for it.</p>}
          {current.booking?<span className="la-web-source">Taken by {ownerName(current.booking)}</span>:canLink&&["paid","contract"].includes(current.payment)&&current.handling!=="cancelled"&&<Button disabled={saving||dirty} onClick={()=>void accept(current.id)}>Take it</Button>}
          <dl className="wm-facts">
            <div><dt>Source</dt><dd><WebsiteSource label={current.partner ? `Partner API · ${current.partner.name}` : "Website · Order"}/></dd></div>{current.partner?.reference && <div><dt>Partner reference</dt><dd>{current.partner.reference}</dd></div>}<div><dt>Trip</dt><dd>{["corporate","private"].includes(current.tripSlug)?current.tripTitle:<a href={`/site/trips/p/${current.tripSlug}` } target="_blank" rel="noreferrer">{current.tripTitle}</a>}</dd></div>
            <div><dt>Option</dt><dd>{current.optionLabel || "-"}</dd></div>
            <div><dt>Travel date</dt><dd>{shortDate(current.travelDate) || "-"}</dd></div>
            <div><dt>Guests</dt><dd>{current.quantity}</dd></div>
            <div><dt>Amount</dt><dd>{money(current)}</dd></div>
            <div><dt>Payment</dt><dd>{PAYMENT_LABEL[current.payment]}{current.paidAt ? ` · ${when(current.paidAt)}` : ""}</dd></div>
            <div><dt>Email</dt><dd>{current.customerEmail ? <a href={`mailto:${current.customerEmail}`}>{current.customerEmail}</a> : "-"}</dd></div>
            <div><dt>Phone</dt><dd>{current.customerPhone ? <a href={`tel:${current.customerPhone.replace(/[^+\d]/g, "")}`}>{current.customerPhone}</a> : "-"}</dd></div>
            {!!current.children?.length && <div className="wide"><dt>Children</dt><dd>{current.children.map((child, index) => <span key={index}>{index ? "; " : ""}{child.type}: age {child.age}, born {shortDate(child.born)}</span>)}</dd></div>}
            {current.customerNote && <div className="wide"><dt>Customer note</dt><dd>{current.customerNote}</dd></div>}
            {current.stripePaymentIntent && <div className="wide"><dt>Stripe payment</dt><dd>{current.stripePaymentIntent}</dd></div>}
          </dl>
          <SaleFacts key={"sale" + current.id} order={current.id}/>
          {canTakePayment(current) && <PaymentLink key={"link" + current.id} order={current} canEdit={canEdit}/>}
          {(current.payment === "paid" || current.payment === "review") && !!current.stripePaymentIntent && <Payment key={"p" + current.id} order={current.id}/>}
          {(current.payment === "paid" || current.payment === "review") && <Travellers key={current.id} order={current.id}/>}
          <fieldset disabled={!canEdit || saving} className="wm-form">
            <label className="wm-field"><span>Follow-up</span><select value={handling} onChange={(event) => setHandling(event.target.value as HandlingState)}>{HANDLING.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
            <label className="wm-field wide"><span>Team note</span><Textarea value={note} maxLength={2000} rows={3} onChange={(event) => setNote(event.target.value)}/></label>
          </fieldset>
          <p className="wm-hint">{current.handledBy ? `Last updated by ${current.handledBy}. ` : ""}Refunds and payment changes are made in the Stripe dashboard; cancelling here does not refund the customer.</p>
        </>}
      </section></RecordPopup>}
    </div>
  </>;
}
