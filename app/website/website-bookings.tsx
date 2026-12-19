"use client";
import {WebsiteSource} from '@/app/website/source';
import { useCallback, useEffect, useRef, useState } from "react";
import { ListPager } from "@/components/list-pager";
import { useFilteredPage, useServerPage, useSettled } from "@/components/use-server-page";
import { pageWindow } from "@/lib/list-pager";
import { ArrowLeft, Copy, RefreshCw, Save } from "lucide-react";
import type { PaymentSetup } from "@/lib/website/stripe";
import type { PaymentStatus } from "@/lib/website/payment-keys";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import type { HandlingState, Order as RawOrder, PaymentState } from "@/lib/website/orders";
import type { TravellerForm } from "@/lib/website/travellers";
import { EXTRAS } from "@/lib/website/extras";

const PAYMENT_LABEL: Record<PaymentState, string> = { pending: "Awaiting payment", paid: "Paid", failed: "Payment failed", expired: "Checkout expired", review: "Paid, needs review" };
const HANDLING: { key: HandlingState; label: string }[] = [{ key: "new", label: "New" }, { key: "contacted", label: "Contacted" }, { key: "confirmed", label: "Confirmed" }, { key: "cancelled", label: "Cancelled" }];
const FILTERS: { key: "open" | "paid" | "all"; label: string }[] = [{ key: "open", label: "To follow up" }, { key: "paid", label: "Paid" }, { key: "all", label: "All" }];
const KEY_STATE: Record<PaymentSetup["secretKey"], string> = { missing: "not added yet", invalid: "not a Stripe secret key (it should start with sk_test_ or sk_live_)", test: "added, test mode", live: "added, live mode" };
const HOOK_STATE: Record<PaymentSetup["webhookSecret"], string> = { missing: "not added yet", invalid: "not a signing secret (it should start with whsec_)", set: "added" };
const METHOD_LABEL: Record<string, string> = { card: "Cards", promptpay: "PromptPay", apple_pay: "Apple Pay", google_pay: "Google Pay", link: "Link", alipay: "Alipay", wechat_pay: "WeChat Pay", grabpay: "GrabPay" };
const methodName = (key: string) => METHOD_LABEL[key] || key.replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase());
const money =(order: Order) => `${(order.amount / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ${order.currency.toUpperCase()}`;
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
      <ol>{data.people.map((person, index) => <li key={index}><strong>{person.first} {person.last}</strong><span>Food: {person.diet || "none given"}</span><span>Health: {person.health || "none given"}</span></li>)}</ol>
      <dl className="wm-facts"><div><dt>Email</dt><dd><a href={`mailto:${data.email}`}>{data.email}</a></dd></div><div><dt>WhatsApp or phone</dt><dd><a href={`tel:${data.phone.replace(/[^+\d]/g, "")}`}>{data.phone}</a></dd></div>{(!!data.extra?.length || !!data.extraDetail) && <div className="wide"><dt>Extra services to quote</dt><dd>{[EXTRAS.filter(([key]) => data.extra?.includes(key)).map(([, name]) => name).join(", "), data.extraDetail].filter(Boolean).join(" · ")}</dd></div>}{data.remarks && <div className="wide"><dt>Remarks</dt><dd>{data.remarks}</dd></div>}</dl>
      <p className="wm-hint">Sent {when(new Date(data.updated).toISOString())}. Share with the guide and insurer for this trip only.</p></>}
  </section>;
}

/** Bookings made on the public website. Payment state comes from Stripe and is read-only here. */
type Order=RawOrder & {booking?:string}
type ListReply={orders:Order[];total:number;canLink?:boolean;canEdit?:boolean;payments?:PaymentStatus;canSetKeys?:boolean}
export default function WebsiteBookings({sales=false}:{sales?:boolean}) {
  const [search,query]=useState("");
  async function accept(id:string){
    setSaving(true);
    try{
      const r=await fetch("/api/website/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"accept",id})})
      const data=await r.json() as {error?:string,booking?:string}
      if(!r.ok || !data.booking)throw Error(data.error||"Check the pipeline before retrying.")
      setPicked(o=>o?.id===id?{...o,booking:data.booking}:o);reload()
    }catch(e){toast.error(e instanceof Error?e.message:"Check the pipeline before retrying.")}
    finally{setSaving(false)}
  }
  // What saving the keys answered; it is newer than the list's copy.
  const [newSetup, setSetup] = useState<PaymentStatus | null>(null), [keysTurn, setKeysTurn] = useState(0);
  const [secretKey, setSecretKey] = useState(""), [webhookSecret, setWebhookSecret] = useState(""), [keysBusy, setKeysBusy] = useState(false);
  async function sendKeys(payload: Record<string, string>, done: string) {
    setKeysBusy(true);
    try {
      const response = await fetch("/api/website/payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }), body = await response.json() as { payments?: PaymentStatus; error?: string };
      if (!response.ok || !body.payments) throw new Error(body.error || "Payment settings could not be saved.");
      setSetup(body.payments); setMethods(undefined); setKeysTurn((value) => value + 1); setSecretKey(""); setWebhookSecret(""); toast.success(done);
    } catch (problem) { toast.error("Not saved", { description: problem instanceof Error ? problem.message : "Try again." }); }
    finally { setKeysBusy(false); }
  }
  const saveKeys = () => sendKeys({ ...(secretKey.trim() ? { secretKey: secretKey.trim() } : {}), ...(webhookSecret.trim() ? { webhookSecret: webhookSecret.trim() } : {}) }, "Stripe keys saved");
  const clearKeys = async () => { if (window.confirm("Remove the Stripe keys entered in Planner? Online payment stops unless keys are also set on the deployment.")) await sendKeys({ action: "clear" }, "Stripe keys removed"); };
  const webhookUrl = typeof location === "undefined" ? "" : `${location.origin}/api/stripe/webhook`;
  const [filter, setFilter] = useState<"open" | "paid" | "all">(sales?"all":"open"), q = useSettled(search.trim());
  const filters = new URLSearchParams({ filter, q }).toString(), [page, setPage] = useFilteredPage(filters);
  const { body, error, loading, reload } = useServerPage<ListReply>("/api/website/orders?" + filters + "&page=" + page, "Bookings could not be loaded.");
  const orders = body?.orders || [], canEdit = !!body?.canEdit, canLink = !!body?.canLink, canSetKeys = !!body?.canSetKeys, setup = newSetup || body?.payments || null;
  const pager = { ...pageWindow(body?.total || 0, page), total: body?.total || 0, setPage }, listTop = useRef<HTMLElement>(null);
  // undefined while loading; null when Stripe's settings could not be read.
  const [methods, setMethods] = useState<string[] | null | undefined>(undefined);
  const hasKey = setup?.secretKey === "test" || setup?.secretKey === "live";
  useEffect(() => {
    if (!hasKey) return;
    const controller = new AbortController();
    void fetch("/api/website/payments", { cache: "no-store", signal: controller.signal })
      .then(async (response) => response.ok ? (await response.json() as { methods?: string[] | null }).methods ?? null : null)
      .catch(() => null)
      .then((found) => { if (!controller.signal.aborted) setMethods(found); });
    return () => controller.abort();
  }, [hasKey, keysTurn]);
  const [picked, setPicked] = useState<Order | null>(null), [handling, setHandling] = useState<HandlingState>("new"), [note, setNote] = useState(""), [saving, setSaving] = useState(false);
  const show = useCallback((order: Order) => { setPicked(order); setHandling(order.handling); setNote(order.staffNote); }, []);
  // A link from Sales opens one booking, whichever page it is on.
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("order");
    if (!id) return;
    const controller = new AbortController();
    void fetch("/api/website/orders?order=" + encodeURIComponent(id), { cache: "no-store", signal: controller.signal })
      .then(async (response) => { const reply = await response.json() as { order?: Order; error?: string }; if (!response.ok || !reply.order) throw new Error(reply.error || "Try again."); if (!controller.signal.aborted) show(reply.order); })
      .catch((problem) => { if (!controller.signal.aborted) toast.error("Booking not opened", { description: problem instanceof Error ? problem.message : "Try again." }); });
    return () => controller.abort();
  }, [show]);

  // The open booking stays open when the list moves on. Payment news for the same revision shows at once.
  const fresh = orders.find((order) => order.id === picked?.id), current = fresh && fresh.revision === picked?.revision ? fresh : picked;
  const dirty = !!current && (handling !== current.handling || note !== current.staffNote);
  function open(order: Order) { if (dirty && (order.id === picked?.id || !window.confirm("Discard the changes you have not saved?"))) return; show(order); }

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

  if (!body) return error ? <div className="wm-empty"><strong>{error}</strong><Button variant="outline" size="sm" onClick={reload}>Try again</Button></div> : <div className="wm-empty" role="status">Loading bookings…</div>;
  return <>
    {setup && <section className={`wm-notice wm-setup ${setup.ready && setup.secretKey === "test" || setup.webhookSecret === "invalid" ? "warn" : ""}`} aria-label="Online payment setup">
      <strong>{!setup.ready ? "Online payment is off" : setup.webhookSecret === "invalid" ? "Check the webhook signing secret" : setup.secretKey === "test" ? "Online payment is on in test mode" : "Online payment is on"}</strong>
      <p>{!setup.ready ? "Until both Stripe keys are added, the website shows each trip’s booking link instead of the payment form." : setup.webhookSecret === "invalid" ? "Payments can start, but bookings will not be marked Paid until the signing secret is corrected." : setup.secretKey === "test" ? "Visitors see the payment form, but only Stripe test payments work and no real money moves. Enter the live keys before taking bookings." : "Visitors can pay for trips on the website."}</p>
      <details open={!setup.ready || setup.webhookSecret === "invalid" || undefined}>
      <summary>Payment settings</summary>
      <ul>
        <li>Secret key: {KEY_STATE[setup.secretKey]}{setup.secretKey !== "missing" && (setup.stored.secretKey ? ", entered in Planner" : ", from the deployment settings")}</li>
        <li>Webhook signing secret: {HOOK_STATE[setup.webhookSecret]}{setup.webhookSecret !== "missing" && (setup.stored.webhookSecret ? ", entered in Planner" : ", from the deployment settings")}</li>
        {hasKey && <li>Payment methods on in Stripe: {methods === undefined ? "checking…" : methods === null ? "could not be read. Check them in Stripe › Settings › Payment methods" : methods.map(methodName).join(", ") || "none"}</li>}
      </ul>
      {hasKey && methods && !methods.includes("promptpay") && <p>PromptPay is off. Turn it on in Stripe › Settings › Payment methods and it appears on the payment page. Test and live mode have separate settings.</p>}
      {hasKey && <p className="wm-hint">Stripe shows each visitor the methods that fit a payment in baht and their device, so some of these may not appear for everyone.</p>}
      {canSetKeys ? <div className="wm-keybox">
        <strong>{setup.ready ? "Change the Stripe keys" : "Enter the Stripe keys"}</strong>
        <ol>
          <li>In Stripe › Developers › Webhooks, add this endpoint for the four <code>checkout.session</code> events (completed, async_payment_succeeded, async_payment_failed, expired): <code>{webhookUrl}</code> <Button type="button" variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(webhookUrl).then(() => toast.success("Copied"), () => toast.error("Could not copy"))}><Copy/> Copy</Button></li>
          <li>Paste the secret key from Stripe › Developers › API keys and the signing secret of that endpoint below. Use the test keys first.</li>
        </ol>
        <form className="wm-keys" onSubmit={(event) => { event.preventDefault(); void saveKeys(); }}>
          <label>Secret key<input type="password" autoComplete="off" spellCheck={false} placeholder="sk_test_… or sk_live_…" value={secretKey} onChange={(event) => setSecretKey(event.target.value)}/></label>
          <label>Webhook signing secret<input type="password" autoComplete="off" spellCheck={false} placeholder="whsec_…" value={webhookSecret} onChange={(event) => setWebhookSecret(event.target.value)}/></label>
          <div><Button type="submit" size="sm" disabled={keysBusy || (!secretKey.trim() && !webhookSecret.trim())}><Save/> {keysBusy ? "Saving…" : "Save keys"}</Button>{(setup.stored.secretKey || setup.stored.webhookSecret) && <Button type="button" variant="outline" size="sm" disabled={keysBusy} onClick={() => void clearKeys()}>Remove keys entered here</Button>}</div>
        </form>
        <p className="wm-hint">Leave a box empty to keep the key that is already saved. Keys are stored encrypted and are never shown again, here or anywhere in Planner.</p>
      </div> : !setup.ready && <p className="wm-hint">An administrator can enter the Stripe keys on this page.</p>}
      </details>
    </section>}
    <div className="wm-grid single">
      {!current && <aside className="wm-list wm-list-full" ref={listTop} aria-busy={loading} aria-label="Bookings">
        <input type="search" aria-label="Search orders" className="rounded-lg border p-2" placeholder="Order, trip, date or customer" value={search} onChange={e=>query(e.target.value)}/>
        <div className="wm-filters">{FILTERS.map((item) => <button key={item.key} className={filter === item.key ? "active" : ""} aria-pressed={filter === item.key} onClick={() => setFilter(item.key)}>{item.label}</button>)}<Button variant="outline" size="sm" onClick={reload} disabled={loading}><RefreshCw className={loading ? "spin" : ""}/> Reload</Button></div>
        {error && <p className="wm-notice" role="alert">{error}</p>}{orders.map((order) => <button key={order.id} className={`wm-row ${picked?.id === order.id ? "active" : ""}`} onClick={() => open(order)}><strong>{order.customerName || "Name not given yet"}</strong><small>{order.tripTitle}</small><small>{shortDate(order.travelDate) || order.optionLabel} · {money(order)} <Badge variant={order.payment === "paid" ? "default" : "secondary"}>{PAYMENT_LABEL[order.payment]}</Badge></small></button>)}
        {!orders.length && <p className="wm-hint">{loading ? "Loading…" : q ? "No matching bookings." : filter === "open" ? "No paid bookings are waiting for follow-up." : "No bookings here yet."}</p>}
        <ListPager pager={pager} label="bookings" onChange={() => listTop.current?.scrollTo({ top: 0 })}/>
      </aside>}
      {current && <section className="wm-editor">
        {<>
          <header className="wm-editor-head"><Button variant="outline" size="sm" className="wm-back" onClick={() => { if (!dirty || window.confirm("Discard the changes you have not saved?")) setPicked(null); }}><ArrowLeft/> All bookings</Button><div><h2>{current.customerName || "Name not given yet"}</h2><small>{current.id} · booked {when(current.createdAt)}</small></div>
            {canEdit && <div className="wm-bar-actions"><Button size="sm" onClick={() => void save()} disabled={saving || !dirty}><Save/> {saving ? "Saving…" : "Save"}</Button></div>}</header>
          {current.payment === "review" && <p className="wm-notice">Stripe reported a payment that does not match this booking's amount. Check it in the Stripe dashboard before confirming the trip.</p>}
          {current.booking?<a className="la-web-source" href={"/pipeline?booking="+encodeURIComponent(current.booking)}>Open Sales booking · {current.booking}</a>:canLink&&current.payment==="paid"&&current.handling!=="cancelled"&&<Button disabled={saving||dirty} onClick={()=>void accept(current.id)}>Add paid order to pipeline</Button>}
          <dl className="wm-facts">
            <div><dt>Source</dt><dd><WebsiteSource label="Website · Order"/></dd></div><div><dt>Trip</dt><dd>{["corporate","private"].includes(current.tripSlug)?current.tripTitle:<a href={`/site/trips/p/${current.tripSlug}` } target="_blank" rel="noreferrer">{current.tripTitle}</a>}</dd></div>
            <div><dt>Option</dt><dd>{current.optionLabel || "-"}</dd></div>
            <div><dt>Travel date</dt><dd>{shortDate(current.travelDate) || "-"}</dd></div>
            <div><dt>Guests</dt><dd>{current.quantity}</dd></div>
            <div><dt>Amount</dt><dd>{money(current)}</dd></div>
            <div><dt>Payment</dt><dd>{PAYMENT_LABEL[current.payment]}{current.paidAt ? ` · ${when(current.paidAt)}` : ""}</dd></div>
            <div><dt>Email</dt><dd><a href={`mailto:${current.customerEmail}`}>{current.customerEmail}</a></dd></div>
            <div><dt>Phone</dt><dd><a href={`tel:${current.customerPhone.replace(/[^+\d]/g, "")}`}>{current.customerPhone}</a></dd></div>
            {current.customerNote && <div className="wide"><dt>Customer note</dt><dd>{current.customerNote}</dd></div>}
            {current.stripePaymentIntent && <div className="wide"><dt>Stripe payment</dt><dd>{current.stripePaymentIntent}</dd></div>}
          </dl>
          {(current.payment === "paid" || current.payment === "review") && <Travellers key={current.id} order={current.id}/>}
          <fieldset disabled={!canEdit || saving} className="wm-form">
            <label className="wm-field"><span>Follow-up</span><select value={handling} onChange={(event) => setHandling(event.target.value as HandlingState)}>{HANDLING.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
            <label className="wm-field wide"><span>Team note</span><Textarea value={note} maxLength={2000} rows={3} onChange={(event) => setNote(event.target.value)}/></label>
          </fieldset>
          <p className="wm-hint">{current.handledBy ? `Last updated by ${current.handledBy}. ` : ""}Refunds and payment changes are made in the Stripe dashboard; cancelling here does not refund the customer.</p>
        </>}
      </section>}
    </div>
  </>;
}
