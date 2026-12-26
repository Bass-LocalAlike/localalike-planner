"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ORG_TYPES, ORG_TYPE_LABELS } from "@/lib/crm/model";
import CustomerProfile, { crmPost } from "./customer-profile";
import "../website/website.css";
import "./crm.css";

type View = "customers" | "organizations" | "duplicates";
type Item = { id: string; kind: string; name: string; orgType: string; classes: string[]; owner: string; email: string; phone: string; related: string; lifecycle: string; stage: string; trips: number; upcoming: number; requests: number; lastActivity: string };
type Card = { id: string; name: string; createdAt: string; source: string; contacts: string[]; records: Record<string, number> };
type Pair = { reason: string; at: string; a: Card; b: Card };
type Counts = { customers: number; organizations: number; duplicates: number };
type Value = import("@/lib/crm/customer-value").CustomerValue;
const minor = (n: number, code: string) => code.toUpperCase() + " " + (n / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const RECORD_LABELS: Record<string, string> = { website_order: "bookings", website_request: "requests", website_account: "sign-ins", website_profile: "devices", organization: "organisation records" };
const day = (v: string) => (/^\d{4}-\d\d-\d\d/.test(v) ? new Date(v.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }) : "—");

/** Sales › Customers & Contacts: one list of people and organisations, each opening the same Customer 360. */
export default function CrmWorkspace() {
  const [view, setView] = useState<View>("customers"), [q, setQ] = useState(""), [page, setPage] = useState(1);
  const [items, setItems] = useState<Item[]>([]), [pairs, setPairs] = useState<Pair[]>([]), [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Counts>({ customers: 0, organizations: 0, duplicates: 0 }), [value, setValue] = useState<Value | null>(null);
  const [access, setAccess] = useState({ edit: false, merge: false, money: false });
  const [loading, setLoading] = useState(true), [error, setError] = useState(""), [open, setOpen] = useState(""), [creating, setCreating] = useState(false);
  const turn = useRef(0);
  const load = useCallback(async (sync = false) => {
    const mine = ++turn.current;
    setLoading(true);
    try {
      const params = new URLSearchParams({ view, page: String(page), q });
      if (sync) params.set("sync", "1");
      const r = await fetch("/api/crm?" + params, { cache: "no-store" });
      const data = (await r.json().catch(() => ({}))) as { error?: string; counts: Counts; access: Partial<typeof access>; pairs?: Pair[]; items?: Item[]; total?: number; value?: Value | null };
      if (!r.ok) throw new Error(data.error || "Customers could not be loaded.");
      if (mine !== turn.current) return;
      setCounts(data.counts); setAccess((a) => ({ ...a, ...data.access })); if (view === "customers") setValue(data.value ?? null);
      if (view === "duplicates") setPairs(data.pairs || []);
      else { setItems(data.items || []); setTotal(data.total || 0); }
      setError("");
    } catch (e) { if (mine === turn.current) setError(e instanceof Error ? e.message : "Customers could not be loaded."); }
    finally { if (mine === turn.current) setLoading(false); }
  }, [view, page, q]);
  useEffect(() => { const t = setTimeout(() => void load(), q ? 250 : 0); return () => clearTimeout(t); }, [load, q]);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("customer");
    if (id && /^(CUS|ORG)-[A-Z0-9]{10}$/.test(id)) setOpen(id);
  }, []);
  const pages = Math.max(1, Math.ceil(total / 50));

  return <section className="website-manager crm">
    <div className="wm-bar">
      <div className="wm-tabs" role="tablist" aria-label="Customer views">
        {([["customers", "Customers", counts.customers], ["organizations", "Organisations", counts.organizations], ["duplicates", "Possible duplicates", counts.duplicates]] as const).map(([key, label, n]) =>
          <button key={key} role="tab" aria-selected={view === key} className={view === key ? "active" : ""} onClick={() => { setView(key); setPage(1); }}>{label} <span>{n}</span></button>)}
      </div>
      <div className="wm-bar-actions">
        {view !== "duplicates" && <input type="search" className="sj-search" aria-label="Search customers" placeholder="Name, email, phone or ID" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />}
        <Button variant="ghost" size="icon" aria-label="Refresh" title="Refresh and link new website records" onClick={() => void load(true)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : ""} /></Button>
        {access.edit && view !== "duplicates" && <Button size="sm" onClick={() => setCreating(true)}><Plus />{view === "organizations" ? "New organisation" : "New customer"}</Button>}
      </div>
    </div>
    {creating && <CreateParty kind={view === "organizations" ? "organization" : "person"} onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); setOpen(id); void load(); }} />}
    {error && <div className="wm-empty" role="alert"><strong>{error}</strong><Button size="sm" variant="outline" onClick={() => void load()}>Try again</Button></div>}
    {!error && view === "customers" && value && <section className="crm-value" aria-label="Repeat customers and lifetime value">
      <dl className="sj-insight">
        <div><dt>Paying customers</dt><dd>{value.payingCustomers}</dd></div>
        <div><dt>Repeat customers</dt><dd>{value.repeatCustomers}{value.repeatRate !== null ? ` (${value.repeatRate}%)` : ""}</dd></div>
        {Object.entries(value.byCurrency).map(([code, c]) => <div key={code}><dt>Lifetime net payments, {code.toUpperCase()}</dt><dd>{minor(c.net, code)}<small className="sj-id">{c.bookings} bookings · avg {minor(c.averageNetPerCustomer, code)} per customer{c.refunded ? " · refunds " + minor(c.refunded, code) : ""}</small></dd></div>)}
      </dl>
      <p className="wm-hint">{value.basis} Repeat: two or more distinct paid bookings.</p>
    </section>}
    {!error && view !== "duplicates" && <>
      {!loading && !items.length && <div className="wm-empty"><strong>{q ? "Nothing matches." : view === "organizations" ? "No organisations yet." : "No customers yet."}</strong><span className="wm-hint">{view === "organizations" ? "Add an organisation, then link its contacts from their customer record." : "Website enquiries, bookings and sign-ins appear here on their own."}</span></div>}
      {!!items.length && <div className="crm-table-wrap"><table className="master-table crm-table">
        <thead><tr><th>{view === "organizations" ? "Organisation" : "Customer"}</th><th>{view === "organizations" ? "Type" : "Stage"}</th><th>Contact</th><th>{view === "organizations" ? "Contacts" : "Organisation"}</th><th className="num">Trips</th><th>Last activity</th></tr></thead>
        <tbody>{items.map((it) => <tr key={it.id} tabIndex={0} onClick={() => setOpen(it.id)} onKeyDown={(e) => { if (e.key === "Enter") setOpen(it.id); }}>
          <td data-label={view === "organizations" ? "Organisation" : "Customer"}><strong>{it.name}</strong><span className="sj-id">{it.id}{it.owner ? " · " + it.owner : ""}</span></td>
          <td data-label={view === "organizations" ? "Type" : "Stage"}>{view === "organizations" ? ORG_TYPE_LABELS[it.orgType as keyof typeof ORG_TYPE_LABELS] || "—" : <span className={"crm-stage crm-" + it.stage}>{it.lifecycle}</span>}{it.upcoming > 0 && <span className="crm-chip">Upcoming trip</span>}</td>
          <td data-label="Contact">{it.email || it.phone || "—"}</td>
          <td data-label={view === "organizations" ? "Contacts" : "Organisation"}>{it.related || "—"}</td>
          <td data-label="Trips" className="num">{it.trips}{it.requests ? <span className="sj-id">{it.requests} request{it.requests === 1 ? "" : "s"}</span> : null}</td>
          <td data-label="Last activity">{day(it.lastActivity)}</td>
        </tr>)}</tbody>
      </table></div>}
      {pages > 1 && <div className="crm-pager"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><span>Page {page} of {pages}</span><Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button></div>}
    </>}
    {!error && view === "duplicates" && <Duplicates pairs={pairs} access={access} onOpen={setOpen} onDone={() => void load()} loading={loading} />}
    {open && <CustomerProfile id={open} onClose={() => { setOpen(""); void load(); }} onOpen={setOpen} />}
  </section>;
}

function CreateParty({ kind, onClose, onCreated }: { kind: "person" | "organization"; onClose: () => void; onCreated: (id: string) => void }) {
  const [saving, setSaving] = useState(false);
  return <form className="crm-inline-form" onSubmit={async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSaving(true);
    try {
      const r = await crmPost({ action: kind === "person" ? "person.create" : "organization.create", name: f.get("name"), email: f.get("email"), phone: f.get("phone"), orgType: f.get("orgType") });
      toast.success(kind === "person" ? "Customer added" : "Organisation added");
      onCreated(r.id);
    } catch (err) { toast.error("Not added", { description: err instanceof Error ? err.message : "Try again." }); }
    finally { setSaving(false); }
  }}>
    <label className="wm-field"><span>{kind === "person" ? "Name" : "Organisation name"}</span><input name="name" required maxLength={160} autoFocus /></label>
    {kind === "organization" && <label className="wm-field"><span>Type</span><select name="orgType" defaultValue="corporate">{ORG_TYPES.map((t) => <option key={t} value={t}>{ORG_TYPE_LABELS[t]}</option>)}</select></label>}
    <label className="wm-field"><span>Email (optional)</span><input name="email" type="email" maxLength={200} /></label>
    <label className="wm-field"><span>Phone (optional)</span><input name="phone" type="tel" maxLength={40} /></label>
    <div className="sj-actions"><Button size="sm" type="submit" disabled={saving}>{saving ? "Adding…" : "Add"}</Button><Button size="sm" type="button" variant="ghost" onClick={onClose}>Cancel</Button></div>
  </form>;
}

function Duplicates({ pairs, access, onOpen, onDone, loading }: { pairs: Pair[]; access: { edit: boolean; merge: boolean }; onOpen: (id: string) => void; onDone: () => void; loading: boolean }) {
  const [busy, setBusy] = useState("");
  if (!loading && !pairs.length) return <div className="wm-empty"><strong>No possible duplicates.</strong><span className="wm-hint">Records that share an email or phone but have different names show up here for a person to decide. Nothing is merged automatically.</span></div>;
  async function run(key: string, body: Record<string, unknown>, done: string) {
    setBusy(key);
    try { await crmPost(body); toast.success(done); onDone(); }
    catch (e) { toast.error("Not done", { description: e instanceof Error ? e.message : "Try again." }); }
    finally { setBusy(""); }
  }
  return <ul className="sj-list">{pairs.map((p) => {
    const key = p.a.id + p.b.id;
    const side = (c: Card) => <div className="crm-dup-side">
      <button type="button" className="crm-link" onClick={() => onOpen(c.id)}><strong>{c.name || "(no name)"}</strong></button>
      <span className="sj-id">{c.id} · added {day(c.createdAt)}{c.source ? " · " + c.source : ""}</span>
      <ul>{c.contacts.map((x) => <li key={x}>{x}</li>)}</ul>
      <small>{Object.entries(c.records).map(([k, n]) => `${n} ${RECORD_LABELS[k] || k}`).join(" · ") || "No linked records"}</small>
    </div>;
    return <li key={key} className="sj-row">
      <p className="sj-next"><b>Why:</b> {p.reason}. Check that these are the same person before merging.</p>
      <div className="crm-dup">{side(p.a)}{side(p.b)}</div>
      {access.edit && <div className="sj-actions">
        {access.merge && <Button size="sm" disabled={!!busy} onClick={() => void run(key, { action: "merge", keep: p.a.id, merge: p.b.id }, "Merged into " + (p.a.name || p.a.id))}>Keep left, merge right into it</Button>}
        {access.merge && <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void run(key, { action: "merge", keep: p.b.id, merge: p.a.id }, "Merged into " + (p.b.name || p.b.id))}>Keep right</Button>}
        <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => void run(key, { action: "duplicate.dismiss", a: p.a.id, b: p.b.id }, "Kept as two customers")}>Not the same person</Button>
        {!access.merge && <span className="wm-hint">A Sales head or admin can merge.</span>}
      </div>}
    </li>;
  })}</ul>;
}
