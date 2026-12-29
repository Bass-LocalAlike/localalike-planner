"use client";
import {DateInput} from '@/components/ui/date-input';
import { Measures } from "@/app/performance/panel";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogTitle, DialogDescription } from "@/components/ui/dialog";
import RecordPopup, { RecordPopupHeader } from "@/app/studio/record-popup";
import { ACTIVITY_KINDS, ACTIVITY_LABELS, CHANNELS, CLASS_LABELS, ORG_TYPES, ORG_TYPE_LABELS, PERSON_CLASSES, RELATION_LABELS, RELATION_ROLES } from "@/lib/crm/model";

export async function crmPost(body: Record<string, unknown>) {
  const r = await fetch("/api/crm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await r.json().catch(() => ({}))) as { error?: string; id?: string; merge?: string };
  if (!r.ok) throw new Error(data.error || "Reload and try again.");
  return data as { id: string; merge?: string };
}

type Profile = {
  party: { id: string; kind: "person" | "organization"; name: string; legalName: string; orgType: string; classes: string[]; tags: string[]; preferences: { interests?: string[]; destinations?: string[]; channels?: string[]; requirements?: string }; language: string; owner: string; taxId: string; branch: string; billing: string; acquiredAt: string; acquisition: Record<string, string>; createdAt: string; updatedAt: string; revision: number };
  contacts: { id: string; channel: string; value: string; label: string; primary: boolean; source: string }[];
  relations: { id: string; role: string; primary: boolean; started: string; ended: string; personId: string; personName: string; orgId: string; orgName: string; orgType: string }[];
  requests: { id: string; kind: string; slug: string; title: string; day: string; guests: number; amount: number; share: boolean; confirmed: boolean; orderId: string; created: string; owner: string; cancelled: boolean; role: string }[];
  orders: { id: string; created: string; payment: string; handling: string; trip: string; travelDate: string; quantity: number; amount: number; currency: string; paidAt: string; role: string }[];
  itineraries: { bookingId: string; id: string; title: string; status: string; updatedAt: string }[];
  timeline: { key: string; at: string; kind: string; title: string; detail: string; by?: string; manual?: boolean; outcome?: string; nextAction?: string; nextDate?: string; visibility?: string }[];
  lifecycle: { stage: string; label: string; reasons: string[]; upcoming: number; trips: number; travelled: number; lastActivity: string };
  spend: Record<string, number> | null;
  nextAction: { action: string; date: string; by: string } | null;
  duplicates: { id: string; name: string; reason: string }[];
  merges: { id: string; kept: string; merged: string; by: string; at: string; undone_at: string }[];
  access: { edit: boolean; money: boolean; merge: boolean };
};
type Tab = "performance" | "overview" | "activity" | "trips" | "opportunities" | "finance" | "contacts" | "preferences";
const money = (minor: number, currency = "THB") => `${currency} ${(minor / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const date = (v: string) => (/^\d{4}-\d\d-\d\d/.test(v) ? new Date(v.length > 10 ? v : v + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" }) : v || "—");
const PAYMENT: Record<string, string> = { paid: "Paid", review: "Paid · in review", pending: "Waiting for payment", failed: "Payment failed", expired: "Not paid", unpaid: "Not paid", contract: "Partner pays later" };
const CHANNEL_LABELS: Record<string, string> = { email: "Email", phone: "Phone", line: "LINE", address: "Address", website: "Website" };

/** The one Customer 360. Every surface that opens a customer or organisation opens this. */
export default function CustomerProfile({ id, onClose, onOpen }: { id: string; onClose: () => void; onOpen?: (id: string) => void }) {
  const [data, setData] = useState<Profile>(), [error, setError] = useState(""), [tab, setTab] = useState<Tab>("overview");
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/crm?party=" + encodeURIComponent(id), { cache: "no-store" });
      const d = (await r.json().catch(() => ({}))) as Profile & { error?: string };
      if (!r.ok) throw new Error(d.error || "This customer could not be loaded.");
      setData(d); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "This customer could not be loaded."); }
  }, [id]);
  useEffect(() => { setData(undefined); setTab("overview"); void load(); }, [load]);
  async function run(body: Record<string, unknown>, done: string) {
    try { const r = await crmPost(body); toast.success(done); if (r.id && r.id !== id && onOpen) onOpen(r.id); else await load(); return true; }
    catch (e) { toast.error("Not saved", { description: e instanceof Error ? e.message : "Try again." }); return false; }
  }
  const p = data?.party, org = p?.kind === "organization";
  const tabs: [Tab, string][] = [["overview", "Overview"], ["activity", "Activity"], ["trips", "Trips"], ["performance", "Performance"], ["opportunities", org ? "Requests" : "Opportunities"], ...(data?.access.money ? [["finance", "Finance"] as [Tab, string]] : []), ["contacts", org ? "People" : "Contacts & organisations"], ["preferences", org ? "Details" : "Preferences"]];
  return <RecordPopup onClose={onClose} className="crm-profile" aria-describedby={undefined}>
    <RecordPopupHeader>
      <DialogTitle>{p ? p.name || "(no name)" : error ? "Customer" : "Loading…"}</DialogTitle>
      {p && <DialogDescription className="crm-subtitle">
        <span>{p.id}</span><span>{org ? ORG_TYPE_LABELS[p.orgType as keyof typeof ORG_TYPE_LABELS] || "Organisation" : data!.relations.filter((r) => !r.ended).map((r) => r.orgName).join(", ") || "Individual"}</span>
        <span className={"crm-stage crm-" + data!.lifecycle.stage} title={data!.lifecycle.reasons.join(" ")}>{data!.lifecycle.label}</span>
        {p.owner && <span>Owner {p.owner}</span>}{p.language && <span>{p.language.toUpperCase()}</span>}
      </DialogDescription>}
    </RecordPopupHeader>
    {error && <div className="wm-empty" role="alert"><strong>{error}</strong><Button size="sm" variant="outline" onClick={() => void load()}>Try again</Button></div>}
    {data && p && <>
      <dl className="sj-insight crm-summary">
        <div><dt>Trips</dt><dd>{data.lifecycle.trips}</dd></div>
        <div><dt>Upcoming</dt><dd>{data.lifecycle.upcoming}</dd></div>
        <div><dt>Open requests</dt><dd>{data.requests.filter((r) => !r.cancelled && !r.orderId).length}</dd></div>
        {data.spend && <div><dt title="Verified payments less refunds recorded from Stripe. Cash received, not accounting revenue.">Net payments</dt><dd>{Object.entries(data.spend).map(([c, v]) => money(v, c)).join(" · ") || "—"}</dd></div>}
        <div><dt>Last activity</dt><dd className="crm-small">{date(data.lifecycle.lastActivity)}</dd></div>
      </dl>
      <div className="wm-tabs crm-tabs" role="tablist" aria-label="Customer sections">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "active" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div className="crm-body">
        {tab === "overview" && <Overview data={data} onTab={setTab} onOpen={onOpen} run={run} />}
        {tab === "activity" && <Activity data={data} run={run} />}
        {tab === "trips" && <Trips data={data} />}
        {tab === "opportunities" && <Opportunities data={data} />}
        {tab === "performance" && <CustomerPerformance data={data} />}
        {tab === "finance" && <Finance data={data} />}
        {tab === "contacts" && <Contacts data={data} run={run} onOpen={onOpen} />}
        {tab === "preferences" && <Preferences data={data} run={run} />}
      </div>
    </>}
  </RecordPopup>;
}

type Run = (body: Record<string, unknown>, done: string) => Promise<boolean>;

function Overview({ data, onTab, onOpen, run }: { data: Profile; onTab: (t: Tab) => void; onOpen?: (id: string) => void; run: Run }) {
  const upcoming = data.orders.filter((o) => ["paid", "review", "contract"].includes(o.payment) && o.handling !== "cancelled" && o.travelDate >= new Date().toISOString().slice(0, 10));
  return <div className="crm-stack">
    {data.nextAction && <p className="sj-next"><b>Next:</b> {data.nextAction.action}{data.nextAction.date ? ` · by ${date(data.nextAction.date)}` : ""}</p>}
    {data.duplicates.length > 0 && <div className="crm-alert"><strong>Possible duplicate</strong>{data.duplicates.map((d) => <span key={d.id}>{d.reason}: <button type="button" className="crm-link" onClick={() => onOpen?.(d.id)}>{d.name || d.id}</button></span>)}</div>}
    {data.party.preferences.requirements && <p className="crm-note"><b>Requirements:</b> {data.party.preferences.requirements}</p>}
    <section><h3 className="sj-title">Upcoming travel</h3>{upcoming.length ? <ul className="crm-lines">{upcoming.map((o) => <li key={o.id}><strong>{o.trip}</strong><span>{date(o.travelDate)} · {o.quantity} traveller{o.quantity === 1 ? "" : "s"} · {o.id}</span></li>)}</ul> : <p className="wm-hint">No upcoming trips.</p>}</section>
    <section><h3 className="sj-title">Recent activity</h3><Timeline items={data.timeline.slice(0, 5)} />{data.timeline.length > 5 && <Button size="sm" variant="ghost" onClick={() => onTab("activity")}>All activity</Button>}</section>
    <p className="wm-hint">Stage: {data.lifecycle.label}. {data.lifecycle.reasons.join(" ")} {data.party.acquisition.source ? `First known from ${data.party.acquisition.source.toLowerCase()} on ${date(data.party.acquiredAt)}.` : ""}</p>
    {data.access.merge && data.merges.filter((m) => !m.undone_at).map((m) => <p key={m.id} className="wm-hint">Merged {m.merged} into this record on {date(m.at)} by {m.by}. <button type="button" className="crm-link" onClick={() => void run({ action: "merge.undo", merge: m.id }, "Merge undone")}>Undo</button></p>)}
  </div>;
}

function Timeline({ items }: { items: Profile["timeline"] }) {
  if (!items.length) return <p className="wm-hint">Nothing recorded yet.</p>;
  return <ol className="crm-timeline">{items.map((t) => <li key={t.key} className={"crm-ev crm-ev-" + t.kind}>
    <time>{date(t.at)}</time>
    <div><strong>{t.manual ? (ACTIVITY_LABELS[t.kind as keyof typeof ACTIVITY_LABELS] || "Note") + ": " : ""}{t.title}</strong>
      {t.detail && <span>{t.detail}</span>}
      {t.outcome && <span>Outcome: {t.outcome}</span>}
      {t.nextAction && <span>Next: {t.nextAction}{t.nextDate ? " · " + date(t.nextDate) : ""}</span>}
      {t.by && <small>{t.by}{t.visibility === "restricted" ? " · restricted" : ""}</small>}
    </div>
  </li>)}</ol>;
}

function Activity({ data, run }: { data: Profile; run: Run }) {
  const [saving, setSaving] = useState(false);
  return <div className="crm-stack">
    {data.access.edit && <form className="crm-inline-form" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget, f = new FormData(form);
      setSaving(true);
      const ok = await run({ action: "activity.add", party: data.party.id, kind: f.get("kind"), summary: f.get("summary"), outcome: f.get("outcome"), nextAction: f.get("nextAction"), nextDate: f.get("nextDate"), visibility: f.get("restricted") ? "restricted" : "team" }, "Activity recorded");
      setSaving(false);
      if (ok) form.reset();
    }}>
      <label className="wm-field"><span>Type</span><select name="kind" defaultValue="call">{ACTIVITY_KINDS.map((k) => <option key={k} value={k}>{ACTIVITY_LABELS[k]}</option>)}</select></label>
      <label className="wm-field wide"><span>What happened</span><textarea name="summary" required rows={2} maxLength={2000} placeholder="A short summary. Don't paste whole conversations or sensitive details." /></label>
      <label className="wm-field"><span>Outcome (optional)</span><input name="outcome" maxLength={500} /></label>
      <label className="wm-field"><span>Next action (optional)</span><input name="nextAction" maxLength={300} /></label>
      <label className="wm-field"><span>By (optional)</span><DateInput name="nextDate" type="date" /></label>
      <label className="crm-check"><input type="checkbox" name="restricted" /> Only me and Sales heads</label>
      <div className="sj-actions"><Button size="sm" type="submit" disabled={saving}>{saving ? "Saving…" : "Record activity"}</Button></div>
    </form>}
    <Timeline items={data.timeline} />
  </div>;
}

function Trips({ data }: { data: Profile }) {
  const interest = data.requests.filter((r) => r.kind === "interest");
  const itinerary = (id: string) => data.itineraries.find((i) => i.bookingId === id);
  return <div className="crm-stack">
    <section><h3 className="sj-title">Bookings</h3>{data.orders.length ? <ul className="crm-lines">{data.orders.map((o) => <li key={o.id}>
      <strong>{o.trip}</strong>
      <span>{o.travelDate ? date(o.travelDate) : "Date to agree"} · {o.quantity} traveller{o.quantity === 1 ? "" : "s"} · {o.handling === "cancelled" ? "Cancelled" : PAYMENT[o.payment] || o.payment}{o.role === "organization" ? " · organisation booking" : ""}</span>
      <a className="crm-link" href={"/bookings?booking=" + encodeURIComponent(o.id)}>{o.id}</a>{itinerary(o.id) && <span>Itinerary: {itinerary(o.id)!.title || itinerary(o.id)!.status}</span>}
    </li>)}</ul> : <p className="wm-hint">No bookings yet.</p>}</section>
    <section><h3 className="sj-title">Registered interest</h3>{interest.length ? <ul className="crm-lines">{interest.map((r) => <li key={r.id}><strong>{r.title || r.slug}</strong><span>{date(r.day)} · {r.guests} interested{r.cancelled ? " · withdrawn" : r.orderId ? " · booked" : ""}</span></li>)}</ul> : <p className="wm-hint">No join-tour interest.</p>}</section>
  </div>;
}

function Opportunities({ data }: { data: Profile }) {
  const asks = data.requests.filter((r) => r.kind !== "interest");
  if (!asks.length) return <p className="wm-hint">No private or corporate requests.</p>;
  const stage = (r: Profile["requests"][number]) => r.cancelled ? "Lost · withdrawn" : r.orderId ? "Won · booked" : r.confirmed ? "Customer confirmed" : r.share && r.amount ? "Quotation sent" : r.share ? "Proposal sent" : r.owner ? "Assigned" : "New";
  return <ul className="crm-lines">{asks.map((r) => <li key={r.id}>
    <strong>{r.title || (r.kind === "corporate" ? "Corporate request" : "Private trip request")}</strong>
    <span>{stage(r)} · {r.day ? date(r.day) : "Date open"} · {r.guests} traveller{r.guests === 1 ? "" : "s"}{data.access.money && r.amount ? " · " + money(r.amount) : ""}{r.owner ? " · " + r.owner : " · unassigned"}</span>
    <span className="sj-id">Sent {date(r.created)} · {r.id}</span>
  </li>)}</ul>;
}

function Finance({ data }: { data: Profile }) {
  const paid = data.orders.filter((o) => o.payment === "paid" && o.handling !== "cancelled");
  return <div className="crm-stack">
    <p className="wm-hint">Payment states come from the booking engine and Stripe. Refunds and invoices stay in Finance.</p>
    {data.orders.length ? <table className="master-table crm-table"><thead><tr><th>Booking</th><th>Trip</th><th>Status</th><th className="num">Amount</th></tr></thead><tbody>{data.orders.map((o) => <tr key={o.id}><td data-label="Booking">{o.id}</td><td data-label="Trip">{o.trip}</td><td data-label="Status">{o.handling === "cancelled" ? "Cancelled" : PAYMENT[o.payment] || o.payment}{o.paidAt ? " · " + date(o.paidAt) : ""}</td><td data-label="Amount" className="num">{money(o.amount, o.currency)}</td></tr>)}</tbody></table> : <p className="wm-hint">No bookings.</p>}
    <p className="wm-hint">{paid.length} paid booking{paid.length === 1 ? "" : "s"}.</p>
  </div>;
}

function Contacts({ data, run, onOpen }: { data: Profile; run: Run; onOpen?: (id: string) => void }) {
  const org = data.party.kind === "organization", [orgs, setOrgs] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    if (!data.access.edit) return;
    void fetch("/api/crm?view=" + (org ? "customers" : "organizations"), { cache: "no-store" }).then((r) => r.json() as Promise<{ items?: { id: string; name: string }[] }>).then((d) => setOrgs((d.items || []).map((i: { id: string; name: string }) => ({ id: i.id, name: i.name })))).catch(() => {});
  }, [data.access.edit, org]);
  return <div className="crm-stack">
    <section><h3 className="sj-title">Contact details</h3>
      {data.contacts.length ? <ul className="crm-lines">{data.contacts.map((c) => <li key={c.id}><strong>{CHANNEL_LABELS[c.channel] || c.channel}{c.label ? " · " + c.label : ""}{c.primary ? " · primary" : ""}</strong><span>{c.value}</span><small className="sj-id">From {c.source || "—"}</small>
        {data.access.edit && <span className="sj-actions">{!c.primary && <Button size="sm" variant="ghost" onClick={() => void run({ action: "contact.primary", contact: c.id }, "Primary contact set")}>Make primary</Button>}<Button size="sm" variant="ghost" onClick={() => void run({ action: "contact.remove", contact: c.id }, "Removed")}>Remove</Button></span>}
      </li>)}</ul> : <p className="wm-hint">No contact details.</p>}
      {data.access.edit && <form className="crm-inline-form" onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget, f = new FormData(form); if (await run({ action: "contact.add", party: data.party.id, channel: f.get("channel"), value: f.get("value"), label: f.get("label") }, "Contact added")) form.reset(); }}>
        <label className="wm-field"><span>Type</span><select name="channel">{CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>)}</select></label>
        <label className="wm-field"><span>Value</span><input name="value" required maxLength={300} /></label>
        <label className="wm-field"><span>Label (optional)</span><input name="label" maxLength={40} placeholder="Work, billing…" /></label>
        <div className="sj-actions"><Button size="sm" type="submit">Add contact</Button></div>
      </form>}
    </section>
    <section><h3 className="sj-title">{org ? "People" : "Organisations"}</h3>
      {data.relations.length ? <ul className="crm-lines">{data.relations.map((r) => <li key={r.id} className={r.ended ? "crm-ended" : ""}>
        <button type="button" className="crm-link" onClick={() => onOpen?.(org ? r.personId : r.orgId)}><strong>{org ? r.personName : r.orgName}</strong></button>
        <span>{RELATION_LABELS[r.role as keyof typeof RELATION_LABELS] || r.role}{r.primary ? " · primary contact" : ""} · since {date(r.started)}{r.ended ? " · until " + date(r.ended) : ""}</span>
        {data.access.edit && !r.ended && <Button size="sm" variant="ghost" onClick={() => void run({ action: "relation.end", relation: r.id }, "Relationship ended")}>End</Button>}
      </li>)}</ul> : <p className="wm-hint">{org ? "No people linked yet." : "Not linked to an organisation."}</p>}
      {data.access.edit && <form className="crm-inline-form" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const other = String(f.get("other") || ""); if (!other) return; await run({ action: "relation.add", person: org ? other : data.party.id, org: org ? data.party.id : other, role: f.get("role"), primary: !!f.get("primary"), from: data.party.id }, "Linked"); }}>
        <label className="wm-field"><span>{org ? "Person" : "Organisation"}</span><select name="other" required defaultValue=""><option value="" disabled>Choose…</option>{orgs.filter((o) => o.id !== data.party.id).map((o) => <option key={o.id} value={o.id}>{o.name} · {o.id}</option>)}</select></label>
        <label className="wm-field"><span>Role</span><select name="role" defaultValue="main">{RELATION_ROLES.map((r) => <option key={r} value={r}>{RELATION_LABELS[r]}</option>)}</select></label>
        <label className="crm-check"><input type="checkbox" name="primary" /> Primary contact</label>
        <div className="sj-actions"><Button size="sm" type="submit">Link</Button></div>
      </form>}
    </section>
  </div>;
}

function Preferences({ data, run }: { data: Profile; run: Run }) {
  const p = data.party, org = p.kind === "organization", [saving, setSaving] = useState(false);
  const csv = (v: FormDataEntryValue | null) => String(v || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!data.access.edit) return <dl className="crm-facts">
    <div><dt>Classification</dt><dd>{p.classes.map((c) => (CLASS_LABELS as Record<string, string>)[c] || (ORG_TYPE_LABELS as Record<string, string>)[c] || c).join(", ") || "—"}</dd></div>
    <div><dt>Interests</dt><dd>{p.preferences.interests?.join(", ") || "—"}</dd></div>
    <div><dt>Destinations</dt><dd>{p.preferences.destinations?.join(", ") || "—"}</dd></div>
    <div><dt>Tags</dt><dd>{p.tags.join(", ") || "—"}</dd></div>
  </dl>;
  return <form className="crm-inline-form crm-edit" onSubmit={async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSaving(true);
    await run({ action: "update", id: p.id, revision: p.revision, name: f.get("name"), legalName: f.get("legalName"), orgType: f.get("orgType"), classes: f.getAll("classes"), tags: csv(f.get("tags")), language: f.get("language"), owner: f.get("owner"), taxId: f.get("taxId"), branch: f.get("branch"), billing: f.get("billing"), preferences: { interests: csv(f.get("interests")), destinations: csv(f.get("destinations")), channels: f.getAll("channels"), requirements: f.get("requirements") } }, "Saved");
    setSaving(false);
  }}>
    <label className="wm-field"><span>Name</span><input name="name" required maxLength={160} defaultValue={p.name} /></label>
    {org && <label className="wm-field"><span>Legal name</span><input name="legalName" maxLength={200} defaultValue={p.legalName} /></label>}
    {org && <label className="wm-field"><span>Type</span><select name="orgType" defaultValue={p.orgType}>{ORG_TYPES.map((t) => <option key={t} value={t}>{ORG_TYPE_LABELS[t]}</option>)}</select></label>}
    <fieldset className="wm-field wide"><legend>Classification</legend><div className="crm-checks">{(org ? ORG_TYPES : PERSON_CLASSES).map((c) => <label key={c} className="crm-check"><input type="checkbox" name="classes" value={c} defaultChecked={p.classes.includes(c)} /> {(org ? ORG_TYPE_LABELS : CLASS_LABELS)[c as never]}</label>)}</div></fieldset>
    <label className="wm-field"><span>Relationship owner (staff email)</span><input name="owner" type="email" maxLength={200} defaultValue={p.owner} /></label>
    <label className="wm-field"><span>Preferred language</span><input name="language" maxLength={10} defaultValue={p.language} placeholder="en, th…" /></label>
    {!org && <label className="wm-field wide"><span>Travel interests (customer said, comma separated)</span><input name="interests" defaultValue={p.preferences.interests?.join(", ")} placeholder="Food, Culture, Nature" /></label>}
    {!org && <label className="wm-field wide"><span>Preferred destinations</span><input name="destinations" defaultValue={p.preferences.destinations?.join(", ")} placeholder="Chiang Mai, Southern Thailand" /></label>}
    {!org && <fieldset className="wm-field wide"><legend>Preferred channels</legend><div className="crm-checks">{["email", "phone", "line"].map((c) => <label key={c} className="crm-check"><input type="checkbox" name="channels" value={c} defaultChecked={p.preferences.channels?.includes(c)} /> {CHANNEL_LABELS[c]}</label>)}</div></fieldset>}
    <label className="wm-field wide"><span>{org ? "Notes on requirements" : "Requirements (diet, access)"}</span><textarea name="requirements" rows={2} maxLength={1000} defaultValue={p.preferences.requirements} /></label>
    <label className="wm-field wide"><span>Tags (comma separated)</span><input name="tags" defaultValue={p.tags.join(", ")} /></label>
    {org && <label className="wm-field"><span>Tax ID</span><input name="taxId" inputMode="numeric" maxLength={20} defaultValue={p.taxId} /></label>}
    {org && <label className="wm-field"><span>Branch</span><input name="branch" maxLength={40} defaultValue={p.branch} placeholder="Head office" /></label>}
    {org && <label className="wm-field wide"><span>Billing address</span><textarea name="billing" rows={2} maxLength={600} defaultValue={p.billing} /></label>}
    <p className="wm-hint wide">Marketing consent is recorded separately and is not changed here.</p>
    <div className="sj-actions"><Button size="sm" type="submit" disabled={saving}>{saving ? "Saving…" : "Save"}</Button></div>
  </form>;
}

function CustomerPerformance({ data }: {data:Profile}) {
 const requests=data.requests.filter(r=>!r.cancelled);
 const paid=data.orders.filter(o=>o.payment==="paid"&&o.handling!=="cancelled").sort((a,b)=>a.paidAt.localeCompare(b.paidAt));
 const converted=requests.filter(r=>paid.some(o=>o.id===r.orderId)).length;
 return <section className="crm-stack">
  <h3 className="sj-title">Customer history · All time</h3>
  <Measures items={[["Active requests",requests.length],["Paid bookings",data.lifecycle.trips],["Upcoming",data.lifecycle.upcoming],["Repeat bookings",Math.max(0,data.lifecycle.trips-1)]]}/>
  {data.access.money&&<Measures items={[["Requests paid",requests.length?converted+" / "+requests.length:"—"],["Booked travellers",paid.reduce((n,o)=>n+o.quantity,0)],["First payment",paid[0]?.paidAt?date(paid[0].paidAt):"—"],["Latest payment",paid.at(-1)?.paidAt?date(paid.at(-1)!.paidAt):"—"],["Verified spend",Object.entries(data.spend??{}).map(([c,n])=>money(n,c)).join(" · ")||"—"]]}/>}
  <p className="wm-hint">Linked records only. Cancelled bookings and payment reviews are excluded. Net payments are verified payments less refunds recorded from Stripe, per currency; they are cash received, not accounting revenue.</p>
 </section>
}
