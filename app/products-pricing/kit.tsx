"use client";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Plus, Search, Trash2 } from "lucide-react";
import { ChevronDown, ChevronUp } from "@/components/ui/chevron";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DEFAULTS, today, type Caps, type CostItem, type FileRef, type Kind, type Price, type Product, type ProjectCost, type Quote, type Rec, type Settings, type Status, type Template, type Variant, type World } from "@/lib/pricing/model";

export type Db = { can: Caps; actor: string; today: string; settings: Rec<Settings>; records: Rec[] };
type Popup = { key: number; title: string; note?: string; size: "s" | "m" | "l" | "xl"; render: () => ReactNode };
export type Go = (to: Record<string, string>) => void;
type Ctx = {
  db: Db; world: World; can: Caps; set: Settings; byId: Map<string, Rec>; of: <T>(k: Kind, archived?: boolean) => Rec<T>[]; get: <T>(id: string) => Rec<T> | undefined;
  act: (body: Record<string, unknown>) => Promise<Rec[]>; reload: () => Promise<void>; open: (p: Omit<Popup, "key">) => void; close: () => void; dirty: (on: boolean) => void; go: Go; query: URLSearchParams;
};
const Pricing = createContext<Ctx | null>(null), Loading = createContext<{ error: string; retry: () => void }>({ error: "", retry: () => undefined });
/** For a screen that also works without pricing: null while it loads, or when this account may not open it. */
export const usePricingMaybe = () => useContext(Pricing);
export const usePricingState = () => useContext(Loading);
export const usePricing = () => { const c = useContext(Pricing); if (!c) throw new Error("Products & Pricing context missing"); return c; };
const API = "/api/pricing";
export async function api<T>(path = "", init?: RequestInit): Promise<T> { const r = await fetch(API + path, { cache: "no-store", ...init }), j = (await r.json().catch(() => ({}))) as T & { error?: string }; if (!r.ok) throw Object.assign(new Error(j.error || "Products & Pricing could not be reached. Try again."), { status: r.status }); return j; }
export const say = (m: string) => { toast.success(m); };
export const oops = (e: unknown) => { toast.error(e instanceof Error ? e.message : "Something went wrong. Try again."); };

// ---------- Data, one popup, navigation ----------
/** `embedded`: inside another screen, such as a tour program. The screen shows at once, its data loads when `active`, and links to Products & Pricing open in a new tab. */
export function PricingProvider({ children, embedded = false, active = true }: { children: ReactNode; embedded?: boolean; active?: boolean }) {
  const [db, setDb] = useState<Db | null>(null), [error, setError] = useState(""), [stack, setStack] = useState<Popup[]>([]), [ask, setAsk] = useState(false), [query, setQuery] = useState(() => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search)), dirt = useRef(new Set<number>()), n = useRef(1), top = stack.at(-1);
  const reload = useCallback(async () => { try { setDb(await api<Db>()); setError(""); } catch (e) { setError(e instanceof Error ? e.message : "Products & Pricing could not be loaded."); } }, []);
  useEffect(() => { if (!active) return; let on = true; void api<Db>().then((d) => { if (on) setDb(d); }).catch((e: Error) => { if (on) setError(e.message); }); const pop = () => { if (window.location.pathname === "/products-pricing") setQuery(new URLSearchParams(window.location.search)); }; window.addEventListener("popstate", pop); return () => { on = false; window.removeEventListener("popstate", pop); }; }, [active]);
  const go = useCallback<Go>((to) => { const q = new URLSearchParams(to), s = q.toString(); if (embedded) { window.open("/products-pricing" + (s ? "?" + s : ""), "_blank", "noopener"); return; } window.history.pushState(window.history.state, "", "/products-pricing" + (s ? "?" + s : "")); setQuery(q); window.scrollTo({ top: 0 }); }, [embedded]);
  const act = useCallback(async (body: Record<string, unknown>) => {
    const text = JSON.stringify({ ...body, mutation: "pp-" + crypto.randomUUID() }), send = () => api<{ records: Rec[] }>("", { method: "POST", headers: { "Content-Type": "application/json" }, body: text });
    let r; try { r = await send(); } catch (e) { if ((e as { status?: number }).status) throw e; r = await send(); } // The same request id, so a lost reply can never save twice.
    setDb((d) => { if (!d) return d; const m = new Map(d.records.map((x) => [x.id, x])); let settings = d.settings; for (const x of r.records) if (x.kind === "settings") settings = x as Rec<Settings>; else m.set(x.id, x); return { ...d, settings, records: [...m.values()] }; }); return r.records;
  }, []);
  const drop = useCallback(() => { setAsk(false); setStack((s) => { const t = s.at(-1); if (t) dirt.current.delete(t.key); return s.slice(0, -1); }); }, []);
  const open = useCallback((p: Omit<Popup, "key">) => { setAsk(false); setStack((s) => [...s, { ...p, key: n.current++ }]); }, []);
  const tryClose = () => { if (top && dirt.current.has(top.key)) setAsk(true); else drop(); };
  const dirty = useCallback((on: boolean) => { setStack((s) => { const t = s.at(-1); if (t) { if (on) dirt.current.add(t.key); else dirt.current.delete(t.key); } return s; }); }, []);
  const value = useMemo<Ctx | null>(() => {
    if (!db) return null; const byId = new Map(db.records.map((r) => [r.id, r])), of = <T,>(k: Kind, archived = false) => db.records.filter((r) => r.kind === k && (archived || r.status !== "archived")) as Rec<T>[], d = db.settings.data, set: Settings = { ...DEFAULTS, ...d, policy: { ...DEFAULTS.policy, ...d.policy } };
    return { db, can: db.can, set, byId, of, get: <T,>(id: string) => byId.get(id) as Rec<T> | undefined, act, reload, open, close: drop, dirty, go, query, world: { settings: set, costs: new Map(of<CostItem>("cost", true).map((c) => [c.id, c])), templates: new Map(of<Template>("template", true).map((t) => [t.id, t])) } };
  }, [db, act, reload, open, drop, dirty, go, query]);
  if (!embedded && error && !db) return <div className="pp"><p className="pp-note is-bad" role="alert">{error}</p><button className="pp-btn" onClick={() => void reload()}>Try again</button></div>;
  if (!embedded && !value) return <div className="pp" aria-busy="true"><p className="pp-empty">Loading Products &amp; Pricing…</p></div>;
  return <Loading.Provider value={{ error: db ? "" : error, retry: () => void reload() }}><Pricing.Provider value={value}>
    {children}
    {/* A change in a popup is not a change in the form around it. */}
    <div style={{ display: "contents" }} onChange={(e) => e.stopPropagation()}><Dialog open={!!top} onOpenChange={(o) => { if (!o) tryClose(); }}>
      {top && <DialogContent className={`pp pp-popup is-${top.size}`} onOpenAutoFocus={(e) => e.preventDefault()}>
        <header className="pp-pop-head">{stack.length > 1 && <button type="button" className="pp-icon" onClick={tryClose} aria-label={`Back to ${stack.at(-2)!.title}`}><ArrowLeft size={17} /></button>}<div><DialogTitle>{top.title}</DialogTitle><DialogDescription className={top.note ? "" : "sr-only"}>{top.note || top.title}</DialogDescription></div></header>
        {ask && <div className="pp-ask" role="alert"><span>You have changes that are not saved.</span><button type="button" className="pp-btn is-small" onClick={() => setAsk(false)} autoFocus>Keep editing</button><button type="button" className="pp-btn is-small" onClick={drop}>Discard changes</button></div>}
        {stack.map((p) => <PopLayer key={p.key} hidden={p !== top}>{p.render()}</PopLayer>)}
      </DialogContent>}
    </Dialog></div>
  </Pricing.Provider></Loading.Provider>;
}
/** Shows a popup form, such as the cost editor, as part of the page. `onClose` runs when it is saved or cancelled. */
export function PricingInline({ onDirty, onClose, children }: { onDirty: (on: boolean) => void; onClose: () => void; children: ReactNode }) {
  const c = usePricing(), value = useMemo(() => ({ ...c, dirty: onDirty, close: onClose }), [c, onDirty, onClose]);
  return <Pricing.Provider value={value}>{children}</Pricing.Provider>;
}
/** Popups under the current one stay mounted, so a parent draft survives adding a missing record. */
function PopLayer({ hidden, children }: { hidden: boolean; children: ReactNode }) { return <div className="pp-pop-layer" hidden={hidden}>{children}</div>; }

/** Runs one save at a time and shows what went wrong in the popup itself. */
export function useSave() {
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), lock = useRef(false);
  const run = async (f: () => Promise<unknown>) => { if (lock.current) return; lock.current = true; setBusy(true); setError(""); try { await f(); } catch (e) { setError(e instanceof Error ? e.message : "This could not be saved. Your changes are still here."); } finally { lock.current = false; setBusy(false); } };
  return { busy, error, setError, run };
}
/** A form draft that marks the popup as unsaved. */
export function useDraft<T extends object>(first: T) {
  const { dirty } = usePricing(), [d, setD] = useState(first), touched = useRef(false);
  const set = (p: Partial<T>) => { if (!touched.current) { touched.current = true; dirty(true); } setD((x) => ({ ...x, ...p })); };
  return [d, set] as const;
}

// ---------- Numbers and words ----------
export const fmt = (n: number | null | undefined, d = 2) => (n === null || n === undefined || !Number.isFinite(n) ? "–" : n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(Math.round(n * 100) / 100) ? 0 : Math.min(2, d), maximumFractionDigits: d }));
export const pc = (n: number | null | undefined, d = 1) => (n === null || n === undefined ? "–" : `${n.toFixed(d)}%`);
export const signed = (n: number | null | undefined, d = 2) => (n === null || n === undefined ? "–" : Math.abs(n) < 0.005 ? "0" : (n > 0 ? "+" : "−") + fmt(Math.abs(n), d));
export const when = (s: string) => (s ? new Date(s.length === 10 ? s + "T12:00:00Z" : s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }) : "–");
/** Dates inside a saved sentence, written like every other date. */
export const said = (t: string) => t.replace(/\b\d{4}-\d\d-\d\d\b/g, (d) => when(d));
export const who = (e: string) => (e ? e.split("@")[0] : "–");
const STATUS: Record<Status, [string, string]> = { draft: ["Draft", ""], active: ["Active", "ok"], review: ["Waiting for approval", "wait"], approved: ["Approved", "ok"], imported: ["From the sheet", ""], issued: ["Issued", "info"], accepted: ["Accepted", "ok"], declined: ["Declined", "bad"], booked: ["Booked", "ok"], closed: ["Closed", ""], superseded: ["Replaced", ""], waiting: ["Waiting", "wait"], changes: ["Changes requested", "warn"], rejected: ["Declined", "bad"], cancelled: ["Cancelled", ""], open: ["Open", "warn"], resolved: ["Resolved", "ok"], dismissed: ["Not an issue", ""], archived: ["Archived", ""] };
export const statusWord = (s: Status) => STATUS[s]?.[0] || s;
export const Pill = ({ s }: { s: Status }) => <span className={`pp-pill is-${STATUS[s]?.[1] || "plain"}`}>{statusWord(s)}</span>;

// ---------- Form parts ----------
export function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) { return <label className={"pp-field" + (wide ? " is-wide" : "")}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>; }
export const Text = ({ value, onChange, ...x }: { value: string; onChange: (v: string) => void } & Omit<React.ComponentProps<"input">, "value" | "onChange">) => <input {...x} value={value} onChange={(e) => onChange(e.target.value)} />;
export const Area = ({ value, onChange, rows = 3, ...x }: { value: string; onChange: (v: string) => void } & Omit<React.ComponentProps<"textarea">, "value" | "onChange">) => <textarea {...x} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />;
/** Keeps what the person types, and hands on a number or null. Percentages are typed as 30 and stored as 0.3. */
export function Num({ value, onChange, percent, label, ...x }: { value: number | null | undefined; onChange: (v: number | null) => void; percent?: boolean; label?: string } & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  const show = value === null || value === undefined ? "" : String(percent ? Math.round(value * 1e6) / 1e4 : value), [draft, setDraft] = useState<string | null>(null), bad = draft !== null && draft.trim() !== "" && !/^-?\d*\.?\d*$/.test(draft.replaceAll(",", "").trim());
  return <input {...x} inputMode="decimal" aria-label={label} aria-invalid={bad || undefined} className={"pp-num " + (x.className || "")} value={draft ?? show} onFocus={(e) => e.target.select()} onBlur={() => setDraft(null)} onChange={(e) => { const t = e.target.value; setDraft(t); const c = t.replaceAll(",", "").trim(); if (c === "") onChange(null); else if (/^-?\d*\.?\d+\.?$|^-?\d+\.$/.test(c)) { const v = Number(c); if (Number.isFinite(v)) onChange(percent ? Math.round(v * 1e4) / 1e6 : v); } }} />;
}
export const Pick = ({ value, onChange, options, blank, ...x }: { value: string; onChange: (v: string) => void; options: readonly (string | [string, string])[]; blank?: string } & Omit<React.ComponentProps<"select">, "value" | "onChange">) => <select {...x} value={value} onChange={(e) => onChange(e.target.value)}>{blank !== undefined && <option value="">{blank}</option>}{options.map((o) => (typeof o === "string" ? <option key={o}>{o}</option> : <option key={o[0]} value={o[0]}>{o[1]}</option>))}{value && !options.some((o) => (typeof o === "string" ? o : o[0]) === value) && <option value={value}>{value}</option>}</select>;
/** Free typing with suggestions from what is already used. */
export function Suggest({ value, onChange, options, ...x }: { value: string; onChange: (v: string) => void; options: string[] } & Omit<React.ComponentProps<"input">, "value" | "onChange">) { const id = useId(); return <><input {...x} list={id} value={value} onChange={(e) => onChange(e.target.value)} /><datalist id={id}>{[...new Set(options)].filter(Boolean).sort().map((o) => <option key={o} value={o} />)}</datalist></>; }
export function Lines({ value, onChange, add = "Add" }: { value: string[]; onChange: (v: string[]) => void; add?: string }) { return <div className="pp-lines">{value.map((v, i) => <div key={i}><input value={v} aria-label={`Item ${i + 1}`} onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} /><button type="button" className="pp-icon" aria-label={`Remove item ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 size={15} /></button></div>)}<button type="button" className="pp-link" onClick={() => onChange([...value, ""])}><Plus size={14} />{add}</button></div>; }
export function Files({ value, onChange, image }: { value: FileRef[]; onChange: (v: FileRef[]) => void; image?: boolean }) { return <div className="pp-lines">{value.map((v, i) => <div key={i} className="is-file">{image && /^https:|^\//.test(v.url) && <img src={v.url} alt="" />}<input value={v.name} placeholder="Name" aria-label="File name" onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /><input value={v.url} placeholder="https://" aria-label="File link" onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} /><button type="button" className="pp-icon" aria-label="Remove file" onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 size={15} /></button></div>)}<button type="button" className="pp-link" onClick={() => onChange([...value, { name: "", url: "" }])}><Plus size={14} />Add a {image ? "picture" : "file"} link</button></div>; }
export function Foot({ busy, error, onSave, save = "Save", left, disabled }: { busy: boolean; error: string; onSave: () => void; save?: string; left?: ReactNode; disabled?: boolean }) { const { close } = usePricing(); return <footer className="pp-foot">{error && <p className="pp-note is-bad" role="alert">{error}</p>}<div>{left}<span className="pp-gap" /><button type="button" className="pp-btn" onClick={close} disabled={busy}>Cancel</button><button type="button" className="pp-btn is-primary" onClick={onSave} disabled={busy || disabled}>{busy ? "Saving…" : save}</button></div></footer>; }
export const SearchBox = ({ value, onChange, label = "Search" }: { value: string; onChange: (v: string) => void; label?: string }) => <label className="pp-search"><Search size={15} aria-hidden /><input data-plain="" type="search" value={value} placeholder={label} aria-label={label} onChange={(e) => onChange(e.target.value)} /></label>;
/** On a phone the row scrolls, so the open tab is kept in view. */
const inView = (b: HTMLButtonElement | null) => { const r = b?.parentElement; if (b && r && r.scrollWidth > r.clientWidth) r.scrollLeft = b.offsetLeft - r.offsetLeft - (r.clientWidth - b.clientWidth) / 2; };
export const Tabs = ({ items, value, onChange, small, label }: { items: [string, string, number?][]; value: string; onChange: (v: string) => void; small?: boolean; label: string }) => <div className={"pp-tabs" + (small ? " is-small" : "")} role="group" aria-label={label}>{items.map(([id, text, count]) => <button key={id} ref={value === id ? inView : undefined} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{text}{count ? <b>{count}</b> : null}</button>)}</div>;

// ---------- Tables ----------
export type Col<T> = { id: string; label: string; num?: boolean; value?: (r: T) => string | number | null; cell: (r: T) => ReactNode; off?: boolean };
const store = <T,>(k: string, d: T): T => { try { return (JSON.parse(localStorage.getItem("pp:" + k) || "null") as T) ?? d; } catch { return d; } };
export function useKept<T>(k: string, d: T) { const [v, setV] = useState<T>(() => store(k, d)); return [v, (x: T) => { setV(x); try { localStorage.setItem("pp:" + k, JSON.stringify(x)); } catch { /* Preferences are optional. */ } }] as const; }
/** Sorting, chosen columns, resizable columns, paging, favourites first and row selection, remembered per person and table. */
export function Table<T extends { id: string }>({ id, rows, cols, onOpen, empty, pick, picked, star, size = 25, group }: { id: string; rows: T[]; cols: Col<T>[]; onOpen?: (r: T) => void; empty: ReactNode; picked?: Set<string>; pick?: (s: Set<string>) => void; star?: boolean; size?: number; group?: (r: T) => string }) {
  const [sort, setSort] = useKept<{ col: string; down: boolean } | null>(id + ":sort", null), [hide, setHide] = useKept<string[]>(id + ":hide", cols.filter((c) => c.off).map((c) => c.id)), [wide, setWide] = useKept<Record<string, number>>(id + ":wide", {}), [fav, setFav] = useKept<string[]>(id + ":fav", []), [page, setPage] = useState(0), show = cols.filter((c) => !hide.includes(c.id));
  const list = useMemo(() => { const c = sort && cols.find((x) => x.id === sort.col), out = [...rows]; if (c?.value) out.sort((a, b) => { const x = c.value!(a), y = c.value!(b); if (x === y) return 0; if (x === null || x === "") return 1; if (y === null || y === "") return -1; return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * (sort!.down ? -1 : 1); }); if (group) out.sort((a, b) => group(a).localeCompare(group(b))); if (star && fav.length) out.sort((a, b) => Number(fav.includes(b.id)) - Number(fav.includes(a.id))); return out; }, [rows, cols, sort, fav, star, group]);
  const pages = Math.max(1, Math.ceil(list.length / size)), at = Math.min(page, pages - 1), part = list.slice(at * size, at * size + size); let last = "";
  const drag = (e: React.PointerEvent, col: string) => { e.preventDefault(); e.stopPropagation(); const th = (e.target as HTMLElement).closest("th")!, x = e.clientX, w = th.offsetWidth; let next = w; const move = (m: PointerEvent) => { next = Math.max(60, w + m.clientX - x); th.style.width = th.style.minWidth = next + "px"; }, up = () => { window.removeEventListener("pointermove", move); setWide({ ...wide, [col]: next }); }; window.addEventListener("pointermove", move); window.addEventListener("pointerup", up, { once: true }); };
  if (!rows.length) return <div className="pp-empty">{empty}</div>;
  return <div className="pp-tablebox">
    <div className="pp-scroll"><table className="pp-table"><thead><tr>{pick && <th className="is-pick"><input type="checkbox" aria-label="Choose all shown" checked={part.every((r) => picked!.has(r.id))} onChange={(e) => { const s = new Set(picked); part.forEach((r) => (e.target.checked ? s.add(r.id) : s.delete(r.id))); pick(s); }} /></th>}{star && <th className="is-pick"><span className="sr-only">Favourite</span></th>}{show.map((c) => <th key={c.id} className={c.num ? "is-num" : ""} style={wide[c.id] ? { width: wide[c.id], minWidth: wide[c.id] } : undefined} aria-sort={sort?.col === c.id ? (sort.down ? "descending" : "ascending") : undefined}>{c.value ? <button type="button" onClick={() => setSort(sort?.col === c.id ? (sort.down ? null : { col: c.id, down: true }) : { col: c.id, down: false })}>{c.label}{sort?.col === c.id && (sort.down ? <ChevronDown size={13} /> : <ChevronUp size={13} />)}</button> : c.label}<i className="pp-grip" onPointerDown={(e) => drag(e, c.id)} aria-hidden /></th>)}</tr></thead>
      <tbody>{part.map((r) => { const g = group?.(r) || "", head = group && g !== last; last = g; return [head && <tr key={"g" + g + r.id} className="pp-group"><th colSpan={show.length + (pick ? 1 : 0) + (star ? 1 : 0)}>{g || "Not set"}</th></tr>, <tr key={r.id} className={onOpen ? "is-click" : ""} onClick={(e) => { if (onOpen && !(e.target as HTMLElement).closest("button,a,input,select,label")) onOpen(r); }}>{pick && <td className="is-pick"><input type="checkbox" aria-label="Choose" checked={picked!.has(r.id)} onChange={(e) => { const s = new Set(picked); if (e.target.checked) s.add(r.id); else s.delete(r.id); pick(s); }} /></td>}{star && <td className="is-pick"><button type="button" className={"pp-star" + (fav.includes(r.id) ? " is-on" : "")} aria-pressed={fav.includes(r.id)} aria-label="Favourite" onClick={() => setFav(fav.includes(r.id) ? fav.filter((x) => x !== r.id) : [...fav, r.id])}><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z" /></svg></button></td>}{show.map((c, i) => <td key={c.id} className={c.num ? "is-num" : ""}>{i === 0 && onOpen ? <button type="button" className="pp-rowlink" onClick={() => onOpen(r)}>{c.cell(r)}</button> : c.cell(r)}</td>)}</tr>]; })}</tbody></table></div>
    <div className="pp-tablefoot"><span>{fmt(list.length)} {list.length === 1 ? "record" : "records"}</span>{pages > 1 && <span className="pp-pages"><button type="button" className="pp-btn is-small" disabled={!at} onClick={() => setPage(at - 1)}>Previous</button>Page {at + 1} of {pages}<button type="button" className="pp-btn is-small" disabled={at + 1 >= pages} onClick={() => setPage(at + 1)}>Next</button></span>}<Columns all={cols.map((c) => [c.id, c.label])} hide={hide} setHide={setHide} /></div>
  </div>;
}
export function Columns({ all, hide, setHide }: { all: [string, string][]; hide: string[]; setHide: (v: string[]) => void }) { return <details className="pp-menu"><summary className="pp-btn is-small">Columns</summary><div>{all.map(([id, label]) => <label key={id}><input type="checkbox" checked={!hide.includes(id)} onChange={(e) => setHide(e.target.checked ? hide.filter((x) => x !== id) : [...hide, id])} />{label}</label>)}</div></details>; }
type SavedView = { name: string; filters: Record<string, unknown>; sort: unknown; hide: unknown };
/** Named filters with the table's sorting and columns, kept for this person on this device. */
export function Views({ id, now, apply }: { id: string; now: Record<string, unknown>; apply: (f: Record<string, unknown>) => void }) {
  const [list, setList] = useKept<SavedView[]>(id + ":views", []), [name, setName] = useState(""), box = useRef<HTMLDetailsElement>(null), shut = () => { if (box.current) box.current.open = false; };
  const add = () => { const n = name.trim(); if (!n) return; setList([...list.filter((v) => v.name !== n), { name: n, filters: now, sort: store(id + ":sort", null), hide: store(id + ":hide", null) }]); setName(""); say(`View “${n}” saved on this device.`); shut(); };
  const use = (v: SavedView) => { try { for (const k of ["sort", "hide"] as const) if (v[k] === null) localStorage.removeItem(`pp:${id}:${k}`); else localStorage.setItem(`pp:${id}:${k}`, JSON.stringify(v[k])); } catch { /* Preferences are optional. */ } apply(v.filters); shut(); };
  return <details className="pp-menu is-down" ref={box}><summary className="pp-btn is-small">Views{list.length ? ` (${list.length})` : ""}</summary><div>{list.map((v) => <span key={v.name} className="pp-viewrow"><button type="button" className="pp-link" onClick={() => use(v)}>{v.name}</button><button type="button" className="pp-icon" aria-label={`Remove view ${v.name}`} onClick={() => setList(list.filter((x) => x.name !== v.name))}><Trash2 size={14} /></button></span>)}<span className="pp-viewrow"><input value={name} placeholder="Name this view" aria-label="Name this view" maxLength={40} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} /><button type="button" className="pp-btn is-small" disabled={!name.trim()} onClick={add}>Save</button></span></div></details>;
}
export function download(name: string, rows: (string | number | null)[][]) { const cell = (v: string | number | null) => { const s = String(v ?? ""), safe = typeof v === "string" && /^[=+\-@\t]/.test(s) ? "'" + s : s; return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe; }, a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
export const Facts = ({ items }: { items: [string, ReactNode][] }) => <dl className="pp-facts">{items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v === "" || v === null || v === undefined ? "–" : v}</dd></div>)}</dl>;

// ---------- Records from other parts of the Back Office, each behind its own access ----------
export type Option = { id: string; name: string; more?: string };
const kept = new Map<string, Promise<Option[] | null>>();
async function pull(kind: "suppliers" | "projects" | "customers", q = ""): Promise<Option[] | null> {
  if (kind === "suppliers") { const r = await fetch("/api/company?module=partners", { cache: "no-store" }); if (!r.ok) return null; const j = (await r.json()) as { records?: { id: string; title: string; status: string; fields: Record<string, string> }[] }; return (j.records || []).map((x) => ({ id: x.id, name: x.title, more: [x.fields.kind, x.fields.service].filter(Boolean).join(" · ") })); }
  if (kind === "projects") { const r = await fetch("/api/studio?mode=projects", { cache: "no-store" }); if (!r.ok) return null; const j = (await r.json()) as { tables?: { Project?: { schema: { headers: string[] }; rows: { id: string; values: unknown[] }[] } } }, t = j.tables?.Project, at = (h: string) => t!.schema.headers.findIndex((x) => x.trim().toLowerCase() === h.toLowerCase()); if (!t) return []; const nm = Math.max(at("Project Name"), at("Project"), at("Name"), 0), ty = at("Project Type"); return t.rows.map((x) => ({ id: x.id, name: String(x.values[nm] || x.id), more: ty >= 0 ? String(x.values[ty] || "") : "" })); }
  const r = await Promise.all(["organizations", "customers"].map((v) => fetch(`/api/crm?view=${v}&q=${encodeURIComponent(q)}`, { cache: "no-store" }))); if (!r[0].ok) return null; const j = (await Promise.all(r.map((x) => (x.ok ? x.json() : { items: [] })))) as { items?: { id: string; name: string; email?: string; related?: string }[] }[]; return j.flatMap((x) => x.items || []).map((x) => ({ id: x.id, name: x.name, more: [x.related, x.email].filter(Boolean).join(" · ") }));
}
/** null = this account cannot open that list, so the field stays a plain text field. */
export function useOptions(kind: "suppliers" | "projects" | "customers", q = "") { const [o, setO] = useState<Option[] | null | undefined>(undefined); useEffect(() => { let on = true; const k = kind + ":" + q, t = setTimeout(() => { if (!kept.has(k)) kept.set(k, pull(kind, q).catch(() => null)); void kept.get(k)!.then((v) => { if (v === null) kept.delete(k); if (on) setO(v); }); }, q ? 250 : 0); return () => { on = false; clearTimeout(t); }; }, [kind, q]); return o; }
export const forgetOptions = () => kept.clear();
export type { CostItem, Price, Product, ProjectCost, Quote, Rec, Settings, Template, Variant }; export { today };
