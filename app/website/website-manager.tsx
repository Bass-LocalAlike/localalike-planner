"use client";
import { showCell } from "@/lib/date-text";
import { askConfirm } from "@/components/ui/ask";
import ItineraryEditor from "../programs/itinerary-editor";
import GroupPricing from "../programs/group-pricing";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { JOURNAL_CATEGORIES, journalCategories, DEFAULT_LANGUAGES, LANGUAGES, MAILING_ADDRESS, topicOf, type Attraction, type AttractionTranslation, type Block, type DocData, type DocKind, type LanguageCode, type LanguageSetting, type Page, type Post, type Settings, type SiteDoc, type Trip } from "@/lib/website/model";
import { CATEGORIES, provinceById } from "@/lib/website/attractions";
import { PROVINCES } from "@/lib/website/map";
import { HERO_PHOTOS, IMPACTS, SERVICES } from "@/lib/website/home-content";
import type { DocPage, DocSummary } from "@/lib/website/store";
import { ListPager } from "@/components/list-pager";
import { useFilteredPage, useServerPage, useSettled } from "@/components/use-server-page";
import { pageWindow } from "@/lib/list-pager";
import {WebsiteSource} from "./source";
import { shortDate } from "./website-bookings";
import { TripOperations, TripTypeReview } from "./trip-departures";
import "./website.css";
// The same names the website reads as a child type when nobody has chosen (lib/website/model.ts isChildRate).
const CHILD_NAME = /child|kid|infant|baby|toddler|teen|junior|youth|เด็ก|ทารก|เยาวชน/i;

type Tab = DocKind;
/** Each part of the website is its own menu item; they share this one page. */
export type WebsiteView = "overview" | Tab;
type Draft = { id: string; kind: DocKind; revision: number; data: DocData; isNew: boolean; wasPublished: boolean };
const TABS: { key: Tab; label: string; one: string }[] = [
  { key: "settings", label: "Home & contact", one: "home page" },
  { key: "trip", label: "Trips", one: "trip" },
  { key: "attraction", label: "Attractions", one: "attraction" },
  { key: "post", label: "Articles", one: "article" },
  { key: "page", label: "Pages", one: "page" },
];
const SITE_PREVIEW = "/site";
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100);
const previewPath = (kind: DocKind, data: DocData) => kind === "settings" ? SITE_PREVIEW : kind === "trip" ? `${SITE_PREVIEW}/trips/p/${(data as Trip).slug}` : kind === "attraction" ? `${SITE_PREVIEW}/attractions/${(data as Attraction).slug}` : kind === "post" ? `${SITE_PREVIEW}/update/${(data as Post).slug}` : `${SITE_PREVIEW}/${(data as Page).slug}`;
const titleOf = (doc: { kind: DocKind; data: DocData }) => doc.kind === "settings" ? "Home page, contact details" : (doc.data as Trip | Attraction | Post | Page).title || "Untitled";
export function blank(kind: Exclude<DocKind, "settings">): DocData {
  if (kind === "trip") return { slug: "", title: "", kind: "Join Tour", region: "", place: "", optionName: "Dates", options: [], priceFrom: 0, currency: "THB", description: "", images: [], bookingUrl: "", booking: "online", perPerson: true, published: false, order: 0 } satisfies Trip;
  if (kind === "attraction") return { slug: "", title: "", province: "", categories: [], bestTime: "", excerpt: "", image: "", sections: [[]], published: false, order: 0 } satisfies Attraction;
  if (kind === "post") return { slug: "", title: "", date: new Date().toISOString().slice(0, 10), excerpt: "", image: "", sections: [[]], published: false, order: 0 } satisfies Post;
  return { slug: "", title: "", group: "main", sections: [[]], published: false, order: 0 } satisfies Page;
}

type ListReply = DocPage;
const rowPath = (d: DocSummary) => d.kind === "settings" ? SITE_PREVIEW : d.kind === "trip" ? `${SITE_PREVIEW}/trips/p/${d.slug}` : d.kind === "attraction" ? `${SITE_PREVIEW}/attractions/${d.slug}` : d.kind === "post" ? `${SITE_PREVIEW}/update/${d.slug}` : `${SITE_PREVIEW}/${d.slug}`;
const published = (d: Pick<SiteDoc,"kind"|"data">) => d.kind==="settings" || ("published" in d.data && d.data.published);
import {useSalesFilter} from "../sales/workspace-nav";
export default function WebsiteManager({ catalog, canEdit: allowed, view = "overview", onView }: { catalog?: {account?:string;publish:boolean;trip?:string;create:boolean}; canEdit: boolean; view?: WebsiteView; onView?: (view: WebsiteView) => void }) {
  const [overview,show]=useState(view === "overview"), [tab, setTab] = useState<Tab>(view === "overview" ? "trip" : view);
  const [draft, setDraft] = useState<Draft | null>(null), [dirty, setDirty] = useState(false), [saving, setSaving] = useState(false);
  const [search,query]=useSalesFilter(catalog?.account?catalog.account+":programSearch":"",""), [status,filter]=useState("All"), [source,choose]=useState(""), q=useSettled(search.trim());
  const canEdit = allowed && (!catalog || catalog.publish || !draft?.wasPublished);
  const key=catalog?.account;
  const [journey,setJourney]=useSalesFilter(key?key+":journey":"",""),[region,setRegion]=useSalesFilter(key?key+":region":"",""),[visibility,setVisibility]=useSalesFilter(key?key+":visibility":"","");
  const labels:Record<string,string>={standard:"Standard trip",join:"Join tour",private:"Private tour",unclassified:"Unclassified"};
  const endpoint = catalog ? "/api/website?catalog=trips&" : "/api/website?";
  // Overview lists everything; a tab lists its own kind. Both read twenty rows at a time.
  const filters = new URLSearchParams(overview ? { q, status, source } : { kind: tab, q,...(catalog?{journey,region,status:visibility}:{}) }).toString();
  const [page, setPage] = useFilteredPage(filters), { body, error, loading, reload } = useServerPage<ListReply>(endpoint + filters + "&page=" + page, "Website content could not be loaded.");
  const [opening, setOpening] = useState(""), openTurn = useRef(0), listTop = useRef<HTMLDivElement & HTMLElement>(null);
  // Rows of the tab just left must not show under the new one while its own page loads.
  const rows = (body?.items || []).filter((doc) => overview || doc.kind === tab), pager = { ...pageWindow(body?.total || 0, page), total: body?.total || 0, setPage };
  useEffect(() => { if (!dirty) return; const warn = (event: BeforeUnloadEvent) => event.preventDefault(); window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn); }, [dirty]);

  const leave = async () => !dirty || askConfirm("Discard the changes you have not saved?", "Discard changes", true);
  const close = () => { openTurn.current++; setOpening(""); setDraft(null); setDirty(false); };
  /** Loads the whole document only when someone opens it. */
  async function fetchDoc(id: string) {
    const turn = ++openTurn.current;
    if (!catalog && id.startsWith("trip:")) { window.location.assign("/programs?trip="+encodeURIComponent(id.slice(5))); return; }
    setOpening(id);
    try {
      const response = await fetch(endpoint + "id=" + encodeURIComponent(id), { cache: "no-store" }), reply = await response.json() as { doc?: SiteDoc; error?: string };
      if (turn !== openTurn.current) return;
      if (!response.ok || !reply.doc) throw new Error(reply.error || "This item could not be opened.");
      const doc = reply.doc;
      setDraft({ id: doc.id, kind: doc.kind, revision: doc.revision, data: doc.data, isNew: false, wasPublished: published(doc) }); setDirty(false);
    } catch (problem) { if (turn === openTurn.current) toast.error("Not opened", { description: problem instanceof Error ? problem.message : "Try again." }); }
    finally { if (turn === openTurn.current) setOpening(""); }
  }
  async function open(id: string) { if ((opening || draft?.id) === id || !await leave()) return; void fetchDoc(id); }
  async function create() { if (tab === "settings" || !await leave()) return; if (!catalog && tab==="trip") { window.location.assign("/programs?create=1"); return; } close(); setDraft({ id: `new:${tab}`, kind: tab, revision: 0, data: blank(tab), isNew: true, wasPublished: false }); }
  async function switchTab(next: Tab) { if ((!overview && next === tab) || !await leave()) return false; show(false); query(""); setTab(next); close(); if (next === "settings") void fetchDoc("settings:main"); return true; }
  async function showOverview() { if (overview || !await leave()) return false; close(); query(""); show(true); return true; }
  function select(doc: DocSummary) { show(false); query(""); setTab(doc.kind); close(); void fetchDoc(doc.id); onView?.(doc.kind); }
  // The menu item chosen decides the part shown. With unsaved changes kept, the menu goes back to the part still open.
  const shown: WebsiteView = overview ? "overview" : tab, first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false;
      if (catalog?.create && allowed) create();
      else if (catalog?.trip) void fetchDoc("trip:"+catalog.trip);
      if (view === "settings") void fetchDoc("settings:main"); return; }
    if (view === shown) return;
    void (view === "overview" ? showOverview() : switchTab(view)).then((moved) => { if (!moved) onView?.(shown); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  async function refresh() { if (!await leave()) return; close(); reload(); if (!overview && tab === "settings") void fetchDoc("settings:main"); }
  const change = (data: DocData) => { setDraft((current) => current && { ...current, data }); setDirty(true); };
  const toTop = () => listTop.current?.scrollTo({ top: 0 });

  async function save() {
    if (!draft || saving) return;
    setSaving(true);
    try {
      const response = await fetch(catalog ? "/api/website?catalog=trips" : "/api/website", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: draft.kind, revision: draft.revision, data: draft.data, ...(draft.isNew || draft.kind === "settings" ? {} : { previous: draft.id.slice(draft.kind.length + 1) }) }) });
      const reply = await response.json() as { doc?: SiteDoc; error?: string };
      if (!response.ok || !reply.doc) throw new Error(reply.error || "The change could not be saved.");
      const saved = reply.doc;
      setDraft({ id: saved.id, kind: saved.kind, revision: saved.revision, data: saved.data, isNew: false, wasPublished: published(saved) }); setDirty(false); reload();
      toast.success("Saved", { description: !published(saved) ? "Hidden from the public website." : "The website updates automatically." });
    } catch (problem) { toast.error("Not saved", { description: problem instanceof Error ? problem.message : "Try again." }); }
    finally { setSaving(false); }
  }

  const searchBox = <Input type="search" aria-label="Search website" placeholder={catalog?"Search programs or destinations":"Search titles or addresses"} value={search} onChange={(event) => query(event.target.value)}/>;
  const failure = error && <p className="wm-notice" role="alert">{error} <Button variant="outline" size="sm" onClick={reload}>Try again</Button></p>;
  return <div className="website-manager">
    <div className="wm-bar">{catalog ? <strong>Standard, Join & Private tours</strong> : <a className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm" href="/programs" target="_blank" rel="noreferrer">Tour programs <ExternalLink size={14} aria-hidden/></a>}
      <div className="wm-bar-actions"><Button variant="outline" size="sm" onClick={refresh} disabled={loading}><RefreshCw className={loading ? "spin" : ""}/> Reload</Button><Button variant="outline" size="sm" asChild><a href={SITE_PREVIEW} target="_blank" rel="noreferrer"><ExternalLink/> Open website</a></Button></div>
    </div>
    {!body ? error ? <div className="wm-empty"><strong>{error}</strong><Button variant="outline" size="sm" onClick={reload}>Try again</Button></div> : <div className="wm-empty" role="status">Loading website content…</div> :
    overview ? <>
      <section className="wm-horizon">
        <div><h2>Website overview</h2><p>Publishing to /site</p></div>
        <div>{["All","Published","Hidden"].map((s,i)=><button key={s} aria-pressed={s===status} onClick={()=>filter(s)}><b>{[body.all,body.published,body.all-body.published][i]}</b>{s}</button>)}</div>
      </section>
      {failure}
      <section className="wm-index">
        <div className="wm-tools">{searchBox}
          <select aria-label="Last content source" value={source} onChange={e=>choose(e.target.value)}><option value="">All sources</option><option>Planner</option><option>Imported</option></select>
        </div>
        <div className="wm-results" ref={listTop} aria-busy={loading}>{rows.map(d=><div key={d.id}>
          <button onClick={()=>select(d)}><strong>{d.title}</strong><small>{TABS.find(t=>t.key===d.kind)?.label} · {rowPath(d)}</small></button>
          <span>{d.revision?"Planner edit":"Imported"}<small>{shortDate(d.updatedAt?.slice(0,10))}</small></span>
          <WebsiteSource label={d.published?"Published":"Hidden"}/>
          {d.published&&<a aria-label={"View "+d.title} href={rowPath(d)} target="_blank" rel="noreferrer"><ExternalLink size={16}/></a>}
        </div>)}
        {!rows.length && !loading && <p className="wm-empty">No matching content</p>}</div>
        <div className="wm-pager"><ListPager pager={pager} label="items" onChange={toTop}/></div>
      </section>
    </> :
    <div className="wm-grid single">
      {tab !== "settings" && !draft && !opening && <aside className="wm-list wm-list-full" ref={listTop} aria-busy={loading} aria-label={TABS.find((item) => item.key === tab)!.label}>
        <div className="wm-list-head">
          {!catalog && searchBox}
          {tab === "trip" && <TripTypeReview/>}
          {canEdit && <Button size="sm" onClick={create}><Plus/> New {TABS.find((item) => item.key === tab)!.one}</Button>}
        </div>
        {catalog&&<div className="trip-controls mx-3 my-3">
          {searchBox}
          <select aria-label="Trip category" value={journey} onChange={e=>setJourney(e.target.value)}><option value="">All categories</option>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
          <select aria-label="Region" value={region} onChange={e=>setRegion(e.target.value)}><option value="">All regions</option>{Array.from(new Set([...(body.regions||[]),region])).filter(Boolean).map(r=><option key={r}>{r}</option>)}</select>
          <select aria-label="Visibility" value={visibility} onChange={e=>setVisibility(e.target.value)}><option value="">All statuses</option><option>Published</option><option>Hidden</option></select>
          <Button variant="ghost" size="sm" onClick={()=>{query("");setJourney("");setRegion("");setVisibility("")}}>Reset</Button>
          <span role="status">{loading?"Filtering…":body.total+" programs"}</span>
        </div>}{failure}
        {rows.map((doc) => <button key={doc.id} className="wm-row" onClick={() => open(doc.id)}><strong>{doc.title}</strong><small>{doc.kind === "trip" ? [catalog?labels[body.journeys?.[doc.slug]||"unclassified"]:doc.tripKind, doc.region].filter(Boolean).join(" · ") : doc.kind === "attraction" ? provinceById(doc.region)?.en : doc.kind === "post" ? showCell(doc.date || "") : `/${doc.slug}`}{!doc.published && <Badge variant="secondary">Hidden</Badge>}</small></button>)}
        {!rows.length && <p className="wm-hint">{loading ? "Loading…" : q ? "No matching content" : "Nothing here yet."}</p>}
        <ListPager pager={pager} label="items" onChange={toTop}/>
      </aside>}
      {(tab === "settings" || !!draft || !!opening) && <section className="wm-editor" aria-busy={!!opening}>
        {!draft ? <div className="wm-empty">{opening ? "Opening…" : tab === "settings" ? <Button variant="outline" size="sm" onClick={() => void fetchDoc("settings:main")}>Open home page settings</Button> : `Choose an item to edit${canEdit ? ", or add a new one" : ""}.`}</div> : <>
          <header className="wm-editor-head">{tab !== "settings" && <Button variant="outline" size="sm" className="wm-back" onClick={async () => { if (await leave()) close(); }}><ArrowLeft/> All {TABS.find((item) => item.key === tab)!.label.toLowerCase()}</Button>}<div><h2>{draft.isNew ? `New ${TABS.find((item) => item.key === draft.kind)!.one}` : titleOf(draft)}</h2><small>{draft.isNew ? "Not on the website until you save it." : dirty ? "Unsaved changes" : "Saved"}</small></div>
            <div className="wm-bar-actions">{!draft.isNew && !dirty && published(draft) && <Button variant="outline" size="sm" asChild><a href={previewPath(draft.kind, draft.data)} target="_blank" rel="noreferrer"><ExternalLink/> View page</a></Button>}{canEdit && <Button size="sm" onClick={() => void save()} disabled={saving || !dirty}><Save/> {saving ? "Saving…" : published(draft) ? "Save & publish" : draft.wasPublished?"Save & hide":"Save hidden"}</Button>}</div></header>
          <fieldset disabled={!canEdit || saving || !!opening} className="wm-form">
            {draft.kind === "settings" && <SettingsForm value={draft.data as Settings} onChange={change}/>}
            {draft.kind === "trip" && <TripForm canPublish={catalog?.publish ?? true} value={draft.data as Trip} isNew={draft.isNew} onChange={change}/>}
            {draft.kind === "attraction" && <AttractionForm value={draft.data as Attraction} isNew={draft.isNew} onChange={change}/>}
            {draft.kind === "post" && <PostForm key={draft.id} value={draft.data as Post} isNew={draft.isNew} onChange={change}/>}
            {draft.kind === "page" && <PageForm value={draft.data as Page} isNew={draft.isNew} onChange={change}/>}
          </fieldset>
          {draft.kind === "trip" && !draft.isNew && draft.id.startsWith("trip:") && <TripOperations slug={draft.id.slice(5)} sales={!!catalog} title={(draft.data as Trip).title}/>}
          {!canEdit && <p className="wm-hint">{catalog && draft.wasPublished ? "Website publishing access is required to change a live trip." : "You have view access."}</p>}
        </>}
      </section>}
    </div>}
  </div>;
}

// ---------- small form pieces ----------
function Field({ label, hint, wide, children }: { label: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return <label className={`wm-field ${wide ? "wide" : ""}`}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <section className="wm-group"><h3>{title}</h3>{hint && <p className="wm-hint">{hint}</p>}<div className="wm-fields">{children}</div></section>;
}
const FORMAT_HINT = "Leave a blank line between paragraphs. Start a line with “- ” for a bullet or “## ” for a heading. Use **bold** and [label](https://link).";
function Lines({ label, hint, value, onChange }: { label: string; hint?: string; value: string[]; onChange: (next: string[]) => void }) {
  return <Field label={label} hint={hint || "One per line."} wide><Textarea rows={Math.min(8, Math.max(3, value.length + 1))} value={value.join("\n")} onChange={(event) => onChange(event.target.value.split("\n"))} onBlur={() => onChange(value.map((line) => line.trim()).filter(Boolean))}/></Field>;
}
function Rows<T>({ label, items, onChange, make, addLabel, render }: { label: string; items: T[]; onChange: (next: T[]) => void; make: () => T; addLabel: string; render: (item: T, update: (next: T) => void, index: number) => ReactNode }) {
  const move = (index: number, by: number) => { const next = [...items], [item] = next.splice(index, 1); next.splice(index + by, 0, item); onChange(next); };
  return <div className="wm-rows wide"><span className="wm-rows-label">{label}</span>
    {items.map((item, index) => <div className="wm-rowitem" key={index}><div className="wm-rowfields">{render(item, (next) => onChange(items.map((old, i) => i === index ? next : old)), index)}</div>
      <div className="wm-rowtools"><button type="button" aria-label={`Move row ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp/></button><button type="button" aria-label={`Move row ${index + 1} down`} disabled={index === items.length - 1} onClick={() => move(index, 1)}><ArrowDown/></button><button type="button" aria-label={`Remove row ${index + 1}`} onClick={() => onChange(items.filter((_, i) => i !== index))}><Trash2/></button></div></div>)}
    <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, make()])}><Plus/> {addLabel}</Button></div>;
}
function Photo({ src }: { src: string }) { return /^https:\/\//.test(src) ? <img className="wm-thumb" src={src.includes("squarespace-cdn.com") ? `${src.split("?")[0]}?format=300w` : src} alt="" loading="lazy"/> : <span className="wm-thumb empty"/>; }
function Identity<T extends { title: string; slug: string; published: boolean }>({ value, isNew, prefix, onChange, canPublish=true }: { canPublish?:boolean; value: T; isNew: boolean; prefix: string; onChange: (next: T) => void }) {
  return <>
    <Field label="Title" wide><Input value={value.title} onChange={(event) => onChange({ ...value, title: event.target.value, slug: isNew && (!value.slug || value.slug === slugify(value.title)) ? slugify(event.target.value) : value.slug })}/></Field>
    <Field label="Web address" hint={`${prefix}${value.slug || "…"} — lowercase letters, numbers and hyphens.${isNew ? "" : " If you change it, the earlier address forwards here."}`}><Input disabled={!canPublish && !isNew} value={value.slug} maxLength={140} onChange={(event) => onChange({ ...value, slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })}/></Field>
    <label className="wm-check"><input type="checkbox" disabled={!canPublish} checked={value.published} onChange={(event) => onChange({ ...value, published: event.target.checked })}/> Show on the website</label>
  </>;
}

export function TripForm({ value, isNew, onChange, canPublish, panel }: { panel?:string; canPublish:boolean; value: Trip; isNew: boolean; onChange: (next: Trip) => void }) {
  const set = <K extends keyof Trip>(key: K, next: Trip[K]) => onChange({ ...value, [key]: next });
  return <>
    <div hidden={!!panel&&panel!=="Overview"}>
    <Group title="Trip"><Identity value={value} isNew={isNew} canPublish={canPublish} prefix="/trips/p/" onChange={onChange}/>
      <Field label="Website label" hint="Sales confirms the trip category separately."><Input value={value.kind} onChange={(event) => set("kind", event.target.value)}/></Field>
      <Field label="Region" hint="Used for the filter on the trips page."><Input value={value.region} onChange={(event) => set("region", event.target.value)}/></Field>
      <Field label="Community or place"><Input value={value.place} onChange={(event) => set("place", event.target.value)}/></Field>
      <Field label="Position in the list" hint="Lower numbers come first."><Input type="number" min={0} value={value.order} onChange={(event) => set("order", Math.max(0, Math.round(Number(event.target.value) || 0)))}/></Field>
    </Group>
    </div><div hidden={!!panel&&panel!=="Pricing"}>
    <Group title="Dates and prices" hint="The lowest price is shown as “from”. Dates written like “25 December 2026” also appear under upcoming departures on the home page.">
      <Field label="How people book" hint="Pay on the website uses Stripe and needs at least one priced option that has not passed."><select className="wm-select" value={value.booking} onChange={(event) => set("booking", event.target.value as Trip["booking"])}><option value="online">Pay on the website</option><option value="link">Send to the booking link</option><option value="enquiry">Enquiry only (LINE and email)</option></select></Field>
      <Field label="Booking link" hint="Used when booking is sent to a link, and as the fallback while online payment is unavailable."><Input value={value.bookingUrl} placeholder="https://" onChange={(event) => set("bookingUrl", event.target.value)}/></Field>
      <Field label="Heading above the options" hint="For example Dates or Group size."><Input value={value.optionName} onChange={(event) => set("optionName", event.target.value)}/></Field>
      <label className="wm-check"><input type="checkbox" checked={value.perPerson} onChange={(event) => set("perPerson", event.target.checked)}/> Price is per person (ask how many guests)</label>
      {(!panel||isNew)&&(value.pricing||value.booking==="online"&&(value.perPerson||!!value.rates?.length))&&<GroupPricing initial={value.pricing} mixed={!!value.rates?.length} onChange={v=>set("pricing",v)}/>}
      <Rows label="Options and prices in baht" items={value.options} onChange={(next) => set("options", next)} make={() => ({ label: "", price: 0 })} addLabel="Add option" render={(option, update) => <><Input aria-label="Option" placeholder="25 December 2026" value={option.label} onChange={(event) => update({ ...option, label: event.target.value })}/><Input aria-label="Price in baht" type="number" min={0} className="wm-narrow" value={option.price} onChange={(event) => update({ ...option, price: Number(event.target.value) || 0 })}/></>}/>
      <details className="wm-more wide" open={(value.minimum ?? 1) > 1 || !!value.rates?.length || undefined}>
        <summary>Group minimum and prices by traveller type</summary>
        <div className="wm-fields">
          <Field label="Minimum travellers per departure" hint="Above 1, the website collects interest first. Nobody pays until the group forms."><Input type="number" min={1} max={500} value={value.minimum ?? 1} onChange={(event) => set("minimum", Math.max(1, Math.round(Number(event.target.value) || 1)))}/></Field>
          <Rows label="Prices by traveller type" items={value.rates ?? []} onChange={(items) => set("rates", items)} make={(): { label: string; price: number; child?: boolean } => ({ label: "", price: 0 })} addLabel="Add traveller type" render={(rate, update) => <><Input aria-label="Traveller type" placeholder="Adult" value={rate.label} onChange={(event) => update({ ...rate, label: event.target.value })}/><Input aria-label="Baht per traveller" type="number" min={0} className="wm-narrow" value={rate.price} onChange={(event) => update({ ...rate, price: Number(event.target.value) || 0 })}/><select aria-label="Adult or child" value={(rate.child ?? CHILD_NAME.test(rate.label)) ? "child" : "adult"} onChange={(event) => update({ ...rate, child: event.target.value === "child" })}><option value="adult">Adult</option><option value="child">Child</option></select></>}/>
          <Field label="A traveller is a child until this age" hint="Counted on the travel date. 18 means a child is under 18."><Input type="number" min={1} max={25} value={value.childUnder ?? 18} onChange={(event) => set("childUnder", Math.min(25, Math.max(1, Math.round(Number(event.target.value) || 18))))}/></Field>
          <Field label="Adults needed on each booking" hint="0 lets children be booked without an adult."><Input type="number" min={0} max={20} value={value.minAdults ?? 1} onChange={(event) => { const n = Math.round(Number(event.target.value)); set("minAdults", Number.isFinite(n) ? Math.min(20, Math.max(0, n)) : 1); }}/></Field>
          <p className="wm-hint wide">When traveller types are filled in, they replace the option prices for every date. The website asks for each child’s date of birth and age before payment.</p>
        </div>
      </details>
    </Group>
    </div><div hidden={!!panel&&panel!=="Itinerary"}>
    {panel?<ItineraryEditor initial={value.description} onChange={v=>set("description",v)} edit/>:    <Group title="Description"><Field label="Programme details" hint={FORMAT_HINT} wide><Textarea rows={16} value={value.description} onChange={(event) => set("description", event.target.value)}/></Field></Group>}
    <Group title="Photos" hint="Paste the address of each photo. The first one is the cover.">
      <Rows label="Photos" items={value.images} onChange={(next) => set("images", next)} make={() => ""} addLabel="Add photo" render={(src, update) => <><Photo src={src}/><Input aria-label="Photo address" placeholder="https://" value={src} onChange={(event) => update(event.target.value)}/></>}/>
    </Group>
    </div>
  </>;
}

function SectionsEditor({ value, onChange }: { value: Block[][]; onChange: (next: Block[][]) => void }) {
  const make = (type: Block["type"]): Block => type === "heading" ? { type, level: 2, text: "" } : type === "text" ? { type, text: "" } : type === "image" ? { type, src: "", alt: "" } : { type, label: "", href: "" };
  return <div className="wm-sections wide">
    {value.map((section, s) => <div className="wm-section" key={s}>
      <div className="wm-section-head"><strong>Section {s + 1}</strong><div className="wm-rowtools"><button type="button" aria-label="Move section up" disabled={s === 0} onClick={() => { const next = [...value]; [next[s - 1], next[s]] = [next[s], next[s - 1]]; onChange(next); }}><ArrowUp/></button><button type="button" aria-label="Move section down" disabled={s === value.length - 1} onClick={() => { const next = [...value]; [next[s + 1], next[s]] = [next[s], next[s + 1]]; onChange(next); }}><ArrowDown/></button><button type="button" aria-label="Remove section" onClick={async () => { if (!section.length || await askConfirm("Remove this section and everything in it?", "Remove section", true)) onChange(value.filter((_, i) => i !== s)); }}><Trash2/></button></div></div>
      <Rows label="" items={section} onChange={(next) => onChange(value.map((old, i) => i === s ? next : old))} make={() => make("text")} addLabel="Add text" render={(block, update) => <>
        <select aria-label="Block type" value={block.type} onChange={(event) => update(make(event.target.value as Block["type"]))}><option value="heading">Heading</option><option value="text">Text</option><option value="image">Photo</option><option value="button">Button</option></select>
        {block.type === "heading" && <><Input aria-label="Heading" value={block.text} onChange={(event) => update({ ...block, text: event.target.value })}/><select aria-label="Size" value={block.level} onChange={(event) => update({ ...block, level: Number(event.target.value) as 2 | 3 | 4 })}><option value={2}>Large</option><option value={3}>Medium</option><option value={4}>Small</option></select></>}
        {block.type === "text" && <Textarea aria-label="Text" rows={Math.min(12, Math.max(2, Math.ceil(block.text.length / 90)))} value={block.text} onChange={(event) => update({ ...block, text: event.target.value })}/>}
        {block.type === "image" && <><Photo src={block.src}/><div className="wm-stack"><label className="wm-stackfield"><span>Photo address</span><Input aria-label="Photo address" placeholder="https://" value={block.src} onChange={(event) => update({ ...block, src: event.target.value })}/></label><label className="wm-stackfield"><span>Photo description</span><Input aria-label="Photo description" placeholder="Describe the photo for people who cannot see it" value={block.alt} onChange={(event) => update({ ...block, alt: event.target.value })}/></label></div></>}
        {block.type === "button" && <><Input aria-label="Button label" placeholder="Label" value={block.label} onChange={(event) => update({ ...block, label: event.target.value })}/><Input aria-label="Button link" placeholder="https:// or /trips" value={block.href} onChange={(event) => update({ ...block, href: event.target.value })}/></>}
      </>}/>
    </div>)}
    <Button type="button" variant="outline" size="sm" onClick={() => onChange([...value, []])}><Plus/> Add section</Button>
    <p className="wm-hint">{FORMAT_HINT} A photo followed by a heading, repeated, is shown as a row of cards.</p>
  </div>;
}

/** Finds articles by title; the chosen ones are kept by web address. */
function ArticlePicker({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const [search, setSearch] = useState(""), q = useSettled(search.trim()), [titles, remember] = useState<Record<string, string>>({});
  const { body, error, loading } = useServerPage<ListReply>("/api/website?" + new URLSearchParams({ kind: "post", q }) + "&page=0", "Articles could not be loaded.");
  const found = (body?.items || []).filter((doc) => doc.kind === "post"), name = (slug: string) => titles[slug] || found.find((doc) => doc.slug === slug)?.title || slug;
  return <div className="wm-rows wide">
    {value.map((slug) => <div className="wm-rowitem" key={slug}><div className="wm-rowfields"><span>{name(slug)}</span></div><div className="wm-rowtools"><button type="button" aria-label={"Remove " + name(slug)} onClick={() => onChange(value.filter((item) => item !== slug))}><Trash2/></button></div></div>)}
    <Input type="search" aria-label="Search articles" placeholder="Search articles by title" value={search} onChange={(event) => setSearch(event.target.value)}/>
    <div className="wm-found" aria-busy={loading}>{error ? <p className="wm-hint" role="alert">{error}</p> : found.filter((doc) => !value.includes(doc.slug)).slice(0, 6).map((doc) => <button type="button" key={doc.id} disabled={value.length >= 8} onClick={() => { remember({ ...titles, [doc.slug]: doc.title }); onChange([...value, doc.slug]); }}><Plus size={16} aria-hidden/><span>{doc.title}</span>{!doc.published && <Badge variant="secondary">Hidden</Badge>}</button>)}</div>
  </div>;
}
const BY_NAME = [...PROVINCES].sort((a, b) => a.en.localeCompare(b.en));
function AttractionForm({ value, isNew, onChange }: { value: Attraction; isNew: boolean; onChange: (next: Attraction) => void }) {
  const set = <K extends keyof Attraction>(key: K, next: Attraction[K]) => onChange({ ...value, [key]: next });
  const say = (code: LanguageCode, key: keyof AttractionTranslation, next: string) => set("translations", { ...value.translations, [code]: { ...value.translations?.[code], [key]: next } });
  return <>
    <Group title="Attraction" hint="A place we can take people to, even without a set programme there. It appears on the map, in search and on its own page."><Identity value={value} isNew={isNew} prefix="/attractions/" onChange={onChange}/>
      <Field label="Province"><select className="wm-select" value={value.province} onChange={(event) => set("province", event.target.value)}><option value="">Choose a province</option>{BY_NAME.map((p) => <option key={p.id} value={p.id}>{p.en} · {p.th}</option>)}</select></Field>
      <Field label="Position in the list" hint="Lower numbers come first."><Input type="number" min={0} value={value.order} onChange={(event) => set("order", Math.max(0, Math.round(Number(event.target.value) || 0)))}/></Field>
      <div className="wm-field wide" role="group" aria-label="Categories"><span>Categories</span><div className="wm-cats">{CATEGORIES.map((c) => <label key={c.id}><input type="checkbox" checked={value.categories.includes(c.id)} onChange={(event) => set("categories", event.target.checked ? [...value.categories, c.id] : value.categories.filter((id) => id !== c.id))}/> {c.names.en}</label>)}</div><small>Choose every one that fits.</small></div>
      <Field label="Best time to visit" hint="For example: December to February, early morning."><Input value={value.bestTime} maxLength={120} onChange={(event) => set("bestTime", event.target.value)}/></Field>
      <Field label="Cover photo address" hint="Use a photo we took or have permission to use."><Input value={value.image} placeholder="https://" onChange={(event) => set("image", event.target.value)}/></Field>
      <Field label="Photo credit" hint="Only for a photo that is not ours: the photographer and the licence."><Input value={value.imageCredit ?? ""} maxLength={160} onChange={(event) => set("imageCredit", event.target.value)}/></Field>
      <Field label="Photo source link"><Input value={value.imageLink ?? ""} placeholder="https://" onChange={(event) => set("imageLink", event.target.value)}/></Field>
      <Field label="Summary" hint="One or two sentences. Search engines show this under the title." wide><Textarea rows={3} value={value.excerpt} onChange={(event) => set("excerpt", event.target.value)}/></Field>
    </Group>
    <Group title="Content"><SectionsEditor value={value.sections} onChange={(next) => set("sections", next)}/></Group>
    <Group title="Featured articles" hint="Articles about this place. They appear on its page, and this place appears under each article. Nothing shows when the list is empty."><ArticlePicker value={value.posts ?? []} onChange={(next) => set("posts", next)}/></Group>
    <Group title="Other languages" hint="A language left empty shows the text above.">
      {LANGUAGES.map(({ code, englishName }) => { const said = value.translations?.[code]; return <details className="wm-more wide" key={code}><summary>{englishName}{said?.title ? " · " + said.title : ""}</summary><div className="wm-fields">
        <Field label="Title"><Input value={said?.title ?? ""} onChange={(event) => say(code, "title", event.target.value)}/></Field>
        <Field label="Best time to visit"><Input value={said?.bestTime ?? ""} maxLength={120} onChange={(event) => say(code, "bestTime", event.target.value)}/></Field>
        <Field label="Summary" wide><Textarea rows={3} value={said?.excerpt ?? ""} onChange={(event) => say(code, "excerpt", event.target.value)}/></Field>
        <Field label="Text" hint={FORMAT_HINT} wide><Textarea rows={10} value={said?.body ?? ""} onChange={(event) => say(code, "body", event.target.value)}/></Field>
      </div></details>; })}
    </Group>
  </>;
}
function PostForm({ value, isNew, onChange }: { value: Post; isNew: boolean; onChange: (next: Post) => void }) {
  const [thai,setThai] = useState(false);
  const translated = thai && value.thaiCopy;
  const copy = translated || value;
  const editCopy = (patch:Partial<Pick<Post,"title"|"excerpt"|"sections">>) =>
    onChange(translated ? {...value,thaiCopy:{...translated,...patch}} : {...value,...patch});
  return <>
    <Group title="Article"><Identity value={value} isNew={isNew} prefix="/update/" onChange={onChange}/>
      <Field label="Date"><Input type="date" value={value.date} onChange={(event) => onChange({ ...value, date: event.target.value })}/></Field>
      <Field label="Shown under" hint="Awards and partners use the cover photo as the logo. For a customer review, the title is the traveller’s name, the cover photo is their picture and the summary is what they said."><select className="wm-select" value={topicOf(value)} onChange={(event) => onChange({ ...value, topic: event.target.value as Post["topic"] })}><option value="story">Community stories</option><option value="news">News and awards</option><option value="review">Customer reviews</option><option value="award">Awards</option><option value="partner">Partners</option></select></Field>
      {["story","news"].includes(topicOf(value)) && <div className="wm-field wide" role="group" aria-label="Journal categories">
        <span>Journal categories</span>
        <div className="wm-cats">{JOURNAL_CATEGORIES.map(([id,label]) => {
          const selected = journalCategories(value);
          return <label key={id}><input type="checkbox" checked={selected.includes(id)} onChange={event=>onChange({...value, journalCategories:event.target.checked?[...selected,id]:selected.filter(key=>key!==id)})}/> {label}</label>;
        })}</div>
        <small>Choose all that apply. Categories appear in the Journal when an article is published.</small>
      </div>}
      {topicOf(value) === "review" && <><Field label="About the traveller" hint="For example: Family trip, Japan"><Input value={value.role ?? ""} maxLength={60} onChange={(event) => onChange({ ...value, role: event.target.value })}/></Field><Field label="Stars"><select className="wm-select" value={value.rating ?? ""} onChange={(event) => onChange({ ...value, rating: Number(event.target.value) || undefined })}><option value="">No stars</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}</select></Field></>}
      <Field label="Cover photo address"><Input value={value.image} placeholder="https://" onChange={(event) => onChange({ ...value, image: event.target.value })}/></Field>
    </Group>
    <Group title="Article language" hint="Both versions share the cover, web address and publication settings.">
      <div className="wm-rowtools wide">
        <Button type="button" variant={translated?"outline":"default"} onClick={()=>setThai(false)}>{value.thaiCopy?"English":"Original"}</Button>
        <Button type="button" variant={translated?"default":"outline"} onClick={()=>{
          if(!value.thaiCopy) onChange({...value,thaiCopy:{title:"",excerpt:"",sections:[[]]}});
          setThai(true);
        }}>{value.thaiCopy?"ไทย":"+ Thai version"}</Button>
        {translated && <Button type="button" variant="outline" onClick={async()=>{
          if(await askConfirm("Remove the Thai version from this edit?")) {
            onChange({...value,thaiCopy:undefined});setThai(false);
          }
        }}>Remove translation</Button>}
      </div>
      {translated && <Field label="Thai title" wide><Input value={copy.title} maxLength={200} onChange={event=>editCopy({title:event.target.value})}/></Field>}
      <Field label={translated?"Thai summary":"Summary"} hint="Shown on the list of articles." wide><Textarea rows={3} value={copy.excerpt} onChange={event=>editCopy({excerpt:event.target.value})}/></Field>
    </Group>
    <Group title={translated?"Thai content":"Content"}><SectionsEditor key={translated?"th":"original"} value={copy.sections} onChange={sections=>editCopy({sections})}/></Group>
    <details className="wm-reading">
      <summary>Preview · {translated?"ไทย":value.thaiCopy?"English":"Original"}</summary>
      <article lang={translated?"th":value.thaiCopy?"en":undefined}>
        <h1>{copy.title}</h1>
        {copy.sections.map((section,i)=><section key={i}>{section.map((b,j)=>{
          if(b.type==="image") return /^https:\/\//.test(b.src)?<img key={j} alt={b.alt} src={b.src} loading="lazy"/>:null;
          if(b.type==="button") return <strong key={j}>{b.label}</strong>;
          if(b.type==="heading"){const H = b.level===2?"h2":b.level===3?"h3":"h4";return <H key={j}>{b.text}</H>}
          return <p key={j}>{b.text}</p>;
        })}</section>)}
      </article>
    </details>
  </>;
}
function PageForm({ value, isNew, onChange }: { value: Page; isNew: boolean; onChange: (next: Page) => void }) {
  return <>
    <Group title="Page"><Identity value={value} isNew={isNew} prefix="/" onChange={onChange}/>
      <Field label="Position in the footer" hint="Lower numbers come first."><Input type="number" min={0} value={value.order} onChange={(event) => onChange({ ...value, order: Math.max(0, Math.round(Number(event.target.value) || 0)) })}/></Field>
    </Group>
    <Group title="Content"><SectionsEditor value={value.sections} onChange={(sections) => onChange({ ...value, sections })}/></Group>
  </>;
}

const formatOverrides = (map?: Record<string, string>) =>
  map ? Object.entries(map).map(([k, v]) => `${k} = ${v}`).join("\n") : "";
const parseOverrides = (text: string): Record<string, string> | undefined => {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const idx = line.indexOf("=");
    if (idx <= 0) continue;
    const k = line.slice(0, idx).trim(), v = line.slice(idx + 1).trim();
    if (k && v) out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
};

function SettingsForm({ value, onChange }: { value: Settings; onChange: (next: Settings) => void }) {
  const part = <K extends "hero" | "contact">(key: K, field: keyof Settings[K], next: string) => onChange({ ...value, [key]: { ...value[key], [field]: next } });
  return <>
    <Group title="Top of the home page">
      <Field label="Description for search engines" hint="One or two sentences shown under the website name in search results." wide><Textarea rows={2} value={value.hero.subtitle} onChange={(event) => part("hero", "subtitle", event.target.value)}/></Field>
      <Field label="Photo address"><Input value={value.hero.image} placeholder="https://" onChange={(event) => part("hero", "image", event.target.value)}/></Field>
      <Field label="Tagline in the footer"><Input value={value.tagline} onChange={(event) => onChange({ ...value, tagline: event.target.value })}/></Field>
    </Group>
    <Group title="Services" hint="The tabs on the home page. Each has one large photo and up to three options."><Rows label="Services" items={value.services ?? SERVICES} onChange={(services) => onChange({ ...value, services })} make={() => ({ name: "", image: "", options: [] })} addLabel="Add service" render={(service, update) => <><Photo src={service.image}/><div className="wm-stack"><label className="wm-stackfield"><span>Service name</span><Input aria-label="Service name" placeholder="For education" value={service.name} onChange={(event) => update({ ...service, name: event.target.value })}/></label><label className="wm-stackfield"><span>Service photo address</span><Input aria-label="Service photo address" placeholder="Photo https://" value={service.image} onChange={(event) => update({ ...service, image: event.target.value })}/></label>
      <Rows label="Options" items={service.options} onChange={(options) => update({ ...service, options })} make={() => ({ title: "", text: "", href: "/contact" })} addLabel="Add option" render={(option, update) => <div className="wm-stack"><label className="wm-stackfield"><span>Option name</span><Input aria-label="Option name" placeholder="Workshops" value={option.title} onChange={(event) => update({ ...option, title: event.target.value })}/></label><label className="wm-stackfield"><span>Option text</span><Input aria-label="Option text" placeholder="One short sentence" value={option.text} onChange={(event) => update({ ...option, text: event.target.value })}/></label><label className="wm-stackfield"><span>Option link</span><Input aria-label="Option link" placeholder="/contact" value={option.href} onChange={(event) => update({ ...option, href: event.target.value })}/></label></div>}/></div></>}/></Group>
    <Group title="Impact cards" hint="Six cards on the home page, each with a photo."><Rows label="Cards" items={value.impacts ?? IMPACTS} onChange={(impacts) => onChange({ ...value, impacts })} make={() => ({ value: "", label: "", image: "" })} addLabel="Add card" render={(card, update) => <><Photo src={card.image}/><div className="wm-stack"><label className="wm-stackfield"><span>Figure on the card</span><Input aria-label="Figure on the card" placeholder="300+" value={card.value} onChange={(event) => update({ ...card, value: event.target.value })}/></label><label className="wm-stackfield"><span>What the figure means</span><Input aria-label="What the figure means" placeholder="communities have…" value={card.label} onChange={(event) => update({ ...card, label: event.target.value })}/></label><label className="wm-stackfield"><span>Card photo address</span><Input aria-label="Card photo address" placeholder="Photo https://" value={card.image} onChange={(event) => update({ ...card, image: event.target.value })}/></label></div></>}/></Group>
    <Group title="Moving photos" hint="The photos that turn at the top of the home page. Use at least eight."><Rows label="Photos" items={value.heroPhotos ?? HERO_PHOTOS} onChange={(heroPhotos) => onChange({ ...value, heroPhotos })} make={() => ""} addLabel="Add photo" render={(src, update) => <><Photo src={src}/><Input aria-label="Moving photo address" placeholder="https://" value={src} onChange={(event) => update(event.target.value)}/></>}/></Group>
    <Group title="Partners"><Lines label="Partner names" value={value.partners} onChange={(partners) => onChange({ ...value, partners })}/></Group>
    <Group title="Contact details" hint="Used in the header, on every page and on trip pages.">
      <Field label="Email"><Input type="email" value={value.contact.email} onChange={(event) => part("contact", "email", event.target.value)}/></Field>
      <Field label="Phone" hint="With country code, for example +66645598636."><Input value={value.contact.phone} onChange={(event) => part("contact", "phone", event.target.value)}/></Field>
      <Field label="LINE link"><Input value={value.contact.line} placeholder="https://lin.ee/…" onChange={(event) => part("contact", "line", event.target.value)}/></Field>
      <Field label="Facebook link"><Input value={value.contact.facebook} placeholder="https://" onChange={(event) => part("contact", "facebook", event.target.value)}/></Field>
      <Field label="Instagram link"><Input value={value.contact.instagram} placeholder="https://" onChange={(event) => part("contact", "instagram", event.target.value)}/></Field>
      <Field label="Address" wide><Textarea rows={2} value={value.contact.address} onChange={(event) => part("contact", "address", event.target.value)}/></Field><Field label="Mailing address" wide><Textarea rows={2} value={value.contact.mailing ?? MAILING_ADDRESS} onChange={(event) => part("contact", "mailing", event.target.value)}/></Field>
    </Group>
    <Group title="Live chat" hint="Shown to visitors at the top of the chat. Leave the number empty to show no reply time.">
      <Field label="Reply within"><Input type="number" min={1} max={999} step={1} value={value.chatReply?.within || ""} onChange={(event) => onChange({ ...value, chatReply: { within: Number(event.target.value), unit: value.chatReply?.unit ?? "minutes" } })}/></Field>
      <Field label="Unit"><select className="wm-select" value={value.chatReply?.unit ?? "minutes"} onChange={(event) => onChange({ ...value, chatReply: { within: value.chatReply?.within ?? 0, unit: event.target.value as "minutes" | "hours" } })}><option value="minutes">Minutes</option><option value="hours">Hours</option></select></Field>
    </Group>
    <Group title="Languages (9 languages)" hint="Enable or disable each language shown in the website switcher, customize its label, or add custom text overrides (Original = Translated, one per line). Untranslated trips automatically fall back to English.">
      {LANGUAGES.map((meta) => {
        const list = value.languages?.length ? value.languages : DEFAULT_LANGUAGES;
        const current = list.find((l) => l.code === meta.code) || { code: meta.code, enabled: true };
        const updateLang = (patch: Partial<LanguageSetting>) => {
          const next = LANGUAGES.map((m) => {
            const existing = list.find((l) => l.code === m.code) || { code: m.code, enabled: true };
            return m.code === meta.code ? { ...existing, ...patch } : existing;
          });
          if (!next.some((l) => l.enabled)) next.find((l) => l.code === "en")!.enabled = true;
          onChange({ ...value, languages: next });
        };
        return <div key={meta.code} className="wm-rowitem wide">
          <div className="wm-rowfields">
            <label className="wm-check">
              <input type="checkbox" checked={current.enabled} onChange={(event) => updateLang({ enabled: event.target.checked })}/>
              <span>{meta.englishName} ({meta.nativeName} · {meta.short})</span>
            </label>
            <Field label="Display label (optional)">
              <Input value={current.label || ""} placeholder={meta.nativeName} onChange={(event) => updateLang({ label: event.target.value || undefined })}/>
            </Field>
            <Field label="Custom wording overrides (optional)" hint="One per line: Original = Translation" wide>
              <Textarea rows={2} value={formatOverrides(current.overrides)} placeholder="Book a trip = ..." onChange={(event) => updateLang({ overrides: parseOverrides(event.target.value) })}/>
            </Field>
          </div>
        </div>;
      })}
    </Group>
  </>;
}
