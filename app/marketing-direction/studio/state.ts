// Client document store: saved records and unsaved edits are kept apart, so undo, drafts, partial saves and conflicts
// all work on single records. Nothing here reaches other people until Save.
import { useSyncExternalStore } from "react";
import { type Basis, type Bodies, type Change, type Component, type Content, type Dataset, type Entity, type Kind, type Metric, type Section, type Source, type Value, BASES, newId, valueId } from "@/lib/marketing-direction/workspace/model";
import { type Level, LEVELS } from "@/lib/marketing-direction/workspace/permissions";
import { get as definition } from "@/lib/marketing-direction/workspace/registry";

export type Doc<K extends Kind = Kind> = Entity<K>;
export type IndexRow = { id: string; section: string; type: string; title: string; archived: boolean; status: string; filled: boolean; updatedAt: string };
export type Rights = { level: Level; sensitive: boolean; agent: boolean; owner: boolean; sections: Record<string, Level> };
export type Me = { email: string; owner: boolean; manage: boolean; approve: boolean; sensitive?: boolean };
export type Home = { open: boolean; me: Me; years: Doc<"plan">[]; legacy: { year: number; rev: number; updated: string; actor: string }[] };
export type Conflict = { id: string; mine: Doc; theirs: Doc | null };
type Patch = { label: string; key: string; at: number; before: Record<string, Doc | undefined>; after: Record<string, Doc | undefined> };

export class ApiError extends Error { constructor(message: string, public status: number, public detail?: { id?: string; kind?: Kind; revision?: number }) { super(message); } }
const API = "/api/marketing-direction/workspace";
async function answer<T>(r: Response): Promise<T> { const j = await r.json().catch(() => ({})) as { error?: string; detail?: ApiError["detail"] }; if (!r.ok) throw new ApiError(j.error || "Marketing Direction did not answer. Your edits are kept in this browser.", r.status, j.detail); return j as T; }
export const api = {
  get: async <T,>(params: Record<string, string | number>) => answer<T>(await fetch(API + "?" + new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])), { cache: "no-store" })),
  post: async <T,>(body: Record<string, unknown>) => answer<T>(await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })),
};
const same = (a: Doc | undefined, b: Doc | undefined) => a === b || (!!a && !!b && a.archived === b.archived && JSON.stringify(a.body) === JSON.stringify(b.body));
const asChange = (d: Doc): Change => ({ kind: d.kind, id: d.id, year: d.year, base: d.revision, body: d.body, archived: d.archived });

export class Workspace {
  saved = new Map<string, Doc>(); local = new Map<string, Doc>(); index: IndexRow[] = []; rights: Rights | null = null;
  undos: Patch[] = []; redos: Patch[] = []; conflicts: Conflict[] = [];
  ready = false; error = ""; saving = false; draftAt = ""; draftError = ""; savedAt = ""; recovered = 0; loaded = new Set<string>();
  private listeners = new Set<() => void>(); private version = 0; private timer?: ReturnType<typeof setTimeout>; private slow?: ReturnType<typeof setTimeout>; private waiting = new Map<string, Promise<void>>(); private closed = false;
  constructor(public year: number, public me: Me) {}
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  stamp = () => this.version;
  private tell() { this.version++; for (const f of this.listeners) f(); }
  private get key() { return `mdx-draft:${this.me.email}:${this.year}`; }

  async open() {
    this.closed = false;
    try {
      const y = await api.get<{ plan: Doc<"plan"> | null; sections: Doc<"section">[]; index: IndexRow[]; metrics: Doc<"metric">[]; values: Doc<"value">[]; rights: Rights; draft: { at: string; changes: Change[] } | null }>({ view: "year", year: this.year });
      if (this.closed) return;
      for (const d of [...(y.plan ? [y.plan] : []), ...y.sections, ...y.metrics, ...y.values]) this.saved.set(d.id, d);
      this.index = y.index; this.rights = y.rights; this.ready = true; this.error = "";
      await this.recover(y.draft);
      void this.values([this.year - 1]);
    } catch (e) { this.error = e instanceof Error ? e.message : "Could not open this year."; }
    this.tell();
  }
  close() { this.closed = true; clearTimeout(this.slow); if (this.timer) { clearTimeout(this.timer); this.keep(); } }
  private async recover(server: { at: string; changes: Change[] } | null) {
    let own: { at: string; changes: Change[] } | null = null;
    try { own = JSON.parse(localStorage.getItem(this.key) || "null"); } catch { /* unreadable draft */ }
    const draft = own && (!server || own.at >= server.at) ? own : server;
    if (!draft?.changes.length) return;
    await this.ensure([...new Set(draft.changes.filter((c) => c.kind === "component").map((c) => (c.body as Component).section))].filter((s) => this.saved.has(s)));
    for (const c of draft.changes) {
      const s = this.saved.get(c.id), mine = { ...(s || {}), kind: c.kind, id: c.id, year: c.year, body: c.body, archived: !!c.archived, revision: c.base, status: s?.status || "draft", approvedRev: s?.approvedRev || 0, updatedAt: s?.updatedAt || "", updatedBy: s?.updatedBy || "" } as Doc;
      if ((s?.revision || 0) === c.base) { if (!same(mine, s)) this.local.set(c.id, mine); } else if (s && !same(mine, s)) this.conflicts.push({ id: c.id, mine, theirs: s });
    }
    this.recovered = this.local.size; this.draftAt = draft.at;
  }
  /** Loads the content of sections once; navigation asks for one section at a time. */
  ensure(ids: string[]): Promise<void> {
    const need = ids.filter((i) => !this.loaded.has(i) && !this.waiting.has(i) && this.saved.has(i));
    if (need.length) {
      const job = (async () => { for (let i = 0; i < need.length; i += 40) { const r = await api.get<{ components: Doc[]; datasets: Doc[]; media: Doc[] }>({ view: "sections", year: this.year, ids: need.slice(i, i + 40).join(",") }); for (const d of [...r.components, ...r.datasets, ...r.media]) this.saved.set(d.id, d); } for (const i of need) this.loaded.add(i); })()
        .catch((e) => { this.error = e instanceof Error ? e.message : "Could not load this section."; }).finally(() => { for (const i of need) this.waiting.delete(i); this.tell(); });
      for (const i of need) this.waiting.set(i, job);
    }
    return Promise.all(ids.map((i) => this.waiting.get(i))).then(() => undefined);
  }
  async values(years: number[]) { try { const r = await api.get<{ values: Doc<"value">[] }>({ view: "values", years: years.join(",") }); for (const v of r.values) this.saved.set(v.id, v); this.tell(); } catch { /* the previous year is optional context */ } }

  get<K extends Kind>(id: string): Doc<K> | undefined { return (this.local.get(id) || this.saved.get(id)) as Doc<K> | undefined; }
  all<K extends Kind>(kind: K): Doc<K>[] { const out = new Map<string, Doc>(); for (const d of this.saved.values()) if (d.kind === kind) out.set(d.id, d); for (const d of this.local.values()) if (d.kind === kind) out.set(d.id, d); return [...out.values()] as Doc<K>[]; }
  plan() { return this.get<"plan">("PLAN-" + this.year); }
  sections(parent?: string, archived = false) { return this.all("section").filter((s) => s.year === this.year && s.archived === archived && (parent === undefined || s.body.parent === parent)).sort((a, b) => a.body.ord - b.body.ord); }
  components(section: string, parent = "", archived = false) { return this.all("component").filter((c) => c.body.section === section && c.body.parent === parent && c.archived === archived).sort((a, b) => a.body.ord - b.body.ord); }
  family(id: string): string[] { return [id, ...this.sections(id).flatMap((s) => this.family(s.id))]; }
  top(id: string): string { let s = this.get<"section">(id); for (let i = 0; s?.body.parent && i < 6; i++) s = this.get<"section">(s.body.parent); return s?.id || id; }
  metric(id: unknown) { return typeof id === "string" ? this.get<"metric">(id) : undefined; }
  value(year: number, metric: string, period: string, basis: Basis) { return this.get<"value">(valueId(year, metric, period, basis)); }
  can(section: string, need: Level) { const r = this.rights; return !!r && !r.agent && !this.plan()?.body.locked && LEVELS.indexOf(r.owner ? "manage" : r.sections[section] || r.sections[this.top(section)] || r.level) >= LEVELS.indexOf(need); }
  dirty(id: string) { return this.local.has(id); }

  // ---------- Editing ----------
  edit(label: string, docs: Doc[], key = "") {
    const before: Patch["before"] = {}, after: Patch["after"] = {};
    for (const d of docs) { before[d.id] = this.get(d.id); after[d.id] = d; this.put(d.id, d); }
    const last = this.undos.at(-1), now = Date.now();
    if (key && last?.key === key && now - last.at < 1500) { for (const id of Object.keys(after)) { if (!(id in last.before)) last.before[id] = before[id]; last.after[id] = after[id]; } last.at = now; }
    else { this.undos.push({ label, key, at: now, before, after }); if (this.undos.length > 200) this.undos.shift(); }
    this.redos = []; this.schedule(); this.tell();
  }
  private put(id: string, d: Doc | undefined) {
    const s = this.saved.get(id);
    if (!d) { if (s && !s.archived) this.local.set(id, { ...s, archived: true }); else this.local.delete(id); return; }
    const next = { ...d, revision: s?.revision || 0 };
    if (same(next, s)) this.local.delete(id); else this.local.set(id, next);
  }
  private replay(from: Patch[], to: Patch[], side: "before" | "after") { const p = from.pop(); if (!p) return ""; for (const [id, d] of Object.entries(p[side])) this.put(id, d); p.at = 0; to.push(p); this.schedule(); this.tell(); return p.label; }
  undo = () => this.replay(this.undos, this.redos, "before");
  redo = () => this.replay(this.redos, this.undos, "after");
  discard(ids: string[]) { this.edit("Cancel changes", []); const p = this.undos.at(-1)!; for (const id of ids) if (this.local.has(id)) { p.before[id] = this.local.get(id); p.after[id] = this.saved.get(id); this.local.delete(id); } this.schedule(); this.tell(); }
  body<K extends Kind>(d: Doc<K>, body: Partial<Bodies[K]>, label = "Edit", key = d.id) { this.edit(label, [{ ...d, body: { ...d.body, ...body } } as Doc], key); }
  make<K extends Kind>(kind: K, id: string, body: Bodies[K], year = this.year): Doc<K> { return { kind, id, year, body, status: "draft", approvedRev: 0, archived: false, revision: 0, updatedAt: "", updatedBy: "" }; }
  setValue(year: number, m: Metric, period: string, basis: Basis, patch: Partial<Value>) {
    const id = valueId(year, m.key, period, basis), old = this.get<"value">(id), blank: Value = { metric: m.key, period, basis, value: null, state: "recorded", partial: false, source: { type: "manual", verification: "unverified" }, note: "" };
    this.edit("Edit figure", [{ ...(old || this.make("value", id, blank, year)), body: { ...blank, ...old?.body, ...patch } }], id);
  }
  /** A position between two neighbours. */
  slot(list: Doc<"component" | "section">[], index: number) { const a = list[index - 1]?.body.ord, b = list[index]?.body.ord; return a === undefined ? (b ?? 10) - 10 : b === undefined ? a + 10 : (a + b) / 2; }
  add(type: string, section: string, index: number, parent = "", more: { body?: Partial<Component>; dataset?: Dataset } = {}) {
    const def = definition(type), list = this.components(section, parent), docs: Doc[] = [], data = more.dataset || def.data?.(), id = newId("CMP"); let dataset = more.body?.dataset || "";
    if (data && !dataset) { dataset = newId("DAT"); docs.push(this.make("dataset", dataset, data)); }
    const body: Component = { type, version: 1, title: "", note: "", content: def.make(), layout: { span: def.span }, appearance: {}, source: { type: "manual" } as Source, hidden: false, sensitive: false, ...more.body, section, parent, dataset, ord: this.slot(list, index) };
    if (data && !Array.isArray(body.content.series)) { const cols = data.columns; body.content = { ...body.content, category: cols[0]?.id, series: cols.slice(1).map((c) => c.id) }; for (const c of cols.slice(1)) if (def.group === "Charts" && c.kind === "text") c.kind = "number"; }
    this.edit("Add " + def.name.toLowerCase(), [...docs, this.make("component", id, body)]); return id;
  }
  copy(id: string) { const c = this.get<"component">(id); if (!c) return null; return { body: c.body, dataset: c.body.dataset ? this.get<"dataset">(c.body.dataset)?.body : undefined, children: this.components(c.body.section, id).map((k) => ({ body: k.body, dataset: k.body.dataset ? this.get<"dataset">(k.body.dataset)?.body : undefined })) }; }
  paste(clip: NonNullable<ReturnType<Workspace["copy"]>>, section: string, index: number, label = "Paste") {
    const id = newId("CMP"), docs: Doc[] = [], one = (c: { body: Component; dataset?: Dataset }, cid: string, more: Partial<Component>) => { let dataset = ""; if (c.dataset) { dataset = newId("DAT"); docs.push(this.make("dataset", dataset, structuredClone(c.dataset))); } docs.push(this.make("component", cid, { ...structuredClone(c.body), section, dataset, ...more })); };
    one(clip, id, { parent: "", ord: this.slot(this.components(section), index) }); for (const k of clip.children) one(k, newId("CMP"), { parent: id });
    this.edit(label, docs); return id;
  }
  move(id: string, section: string, index: number, parent = "") {
    const c = this.get<"component">(id); if (!c || parent === id) return;
    const list = this.components(section, parent).filter((x) => x.id !== id), docs: Doc[] = [{ ...c, body: { ...c.body, section, parent: c.body.type === "group" ? "" : parent, ord: this.slot(list, index) } }];
    if (c.body.section !== section) for (const k of this.components(c.body.section, id)) docs.push({ ...k, body: { ...k.body, section } });
    this.edit("Move", docs);
  }
  addSection(parent: string, name: string, index = this.sections(parent).length) { const id = newId("SEC"); this.edit("Add section", [this.make("section", id, { key: "custom", parent, name, intro: "", ord: this.slot(this.sections(parent), index), hidden: false, sensitive: false } satisfies Section)]); this.loaded.add(id); return id; }

  // ---------- Drafts ----------
  private schedule() { clearTimeout(this.timer); clearTimeout(this.slow); this.timer = setTimeout(() => this.keep(), 400); if (this.rights && !this.rights.agent) this.slow = setTimeout(() => void this.keepOnline(), 2500); }
  private keep() { this.timer = undefined; const at = new Date().toISOString(); try { if (this.local.size) localStorage.setItem(this.key, JSON.stringify({ at, changes: [...this.local.values()].map(asChange) })); else localStorage.removeItem(this.key); this.draftAt = at; this.draftError = ""; } catch { this.draftError = "This browser's storage is full. Save now to keep your work."; } if (!this.closed) this.tell(); }
  private async keepOnline() { try { await api.post({ op: "draft", year: this.year, changes: [...this.local.values()].map(asChange) }); } catch { /* the copy in this browser stays */ } }

  // ---------- Saving ----------
  /** Everything a record needs to be saved with: its data, new sections above it, and group members. */
  private bundle(ids: string[]) {
    const out = new Set<string>(), add = (id: string) => { if (!id || out.has(id)) return; const d = this.local.get(id); if (d) out.add(id); const x = this.get(id); if (x?.kind === "component") { const b = x.body as Component; add(b.dataset); if (!this.saved.has(b.section)) add(b.section); if (b.parent && !this.saved.has(b.parent)) add(b.parent); if (b.type === "group") for (const k of this.local.values()) if (k.kind === "component" && (k.body as Component).parent === id) add(k.id); for (const it of [b.content, ...((b.content.items as Content[]) || [])]) { const m = this.metric(it.metric)?.body; if (m) for (const p of BASES) for (const v of this.local.values()) if (v.kind === "value" && (v.body as Value).metric === m.key && (v.body as Value).basis === p) add(v.id); } } if (x?.kind === "section" && (x.body as Section).parent && !this.saved.has((x.body as Section).parent)) add((x.body as Section).parent); };
    ids.forEach(add); return [...out];
  }
  sectionIds(id: string) { const fam = new Set(this.family(id)); return [...this.local.values()].filter((d) => fam.has(d.id) || (d.kind === "component" && fam.has((d.body as Component).section))).map((d) => d.id); }
  async save(ids?: string[], reason = ""): Promise<string> {
    if (this.saving) return "Still saving the previous changes.";
    const chosen = (ids ? this.bundle(ids) : [...this.local.keys()]).map((id) => this.local.get(id)!).filter((d) => d && !this.conflicts.some((c) => c.id === d.id));
    if (!chosen.length) return this.conflicts.length ? "Resolve the conflict first." : "";
    // Records others depend on go first when a save needs more than one request.
    const rank: Partial<Record<Kind, number>> = { plan: 0, metric: 1, section: 2, media: 3, dataset: 4, component: 6 }; chosen.sort((a, b) => (rank[a.kind] ?? 5) - (rank[b.kind] ?? 5) || Number(!!(a.body as Component).parent) - Number(!!(b.body as Component).parent));
    this.saving = true; this.tell(); let problem = "";
    try {
      for (let i = 0; i < chosen.length; i += 150) {
        const part = chosen.slice(i, i + 150), requestId = crypto.randomUUID(), send = () => api.post<{ saved: { id: string; revision: number; status: Doc["status"] }[] }>({ op: "save", requestId, reason, changes: part.map(asChange) });
        // A lost answer is asked for again with the same number, so it can never be saved twice.
        const r = await send().catch((e) => { if (e instanceof ApiError && e.status < 500) throw e; return send(); }), at = new Date().toISOString();
        for (const s of r.saved) { const sent = part.find((d) => d.id === s.id)!, now = this.local.get(s.id), done = { ...sent, revision: s.revision, status: s.status, updatedAt: at, updatedBy: this.me.email }; this.saved.set(s.id, done); if (now && !same(now, done)) this.local.set(s.id, { ...now, revision: s.revision }); else this.local.delete(s.id); this.reindex(done); }
        this.savedAt = at;
      }
    } catch (e) {
      problem = e instanceof Error ? e.message : "Not saved.";
      if (e instanceof ApiError && e.status === 409 && e.detail?.id) await this.clash(e.detail.id);
    }
    this.saving = false; this.keep(); void this.keepOnline(); this.tell(); return problem;
  }
  private reindex(d: Doc) { if (d.kind !== "component") return; const b = d.body as Component; this.index = [...this.index.filter((i) => i.id !== d.id), { id: d.id, section: b.section, type: b.type, title: b.title, archived: d.archived, status: d.status, filled: true, updatedAt: d.updatedAt }]; }
  private async clash(id: string) {
    const mine = this.local.get(id); if (!mine) return;
    const v = await api.get<{ versions: { revision: number; body: Doc["body"]; archived: boolean; actor: string; at: string }[] }>({ view: "history", kind: mine.kind, id }).catch(() => null), t = v?.versions[0];
    this.conflicts = [...this.conflicts.filter((c) => c.id !== id), { id, mine, theirs: t ? { ...mine, body: t.body, archived: t.archived, revision: t.revision, updatedBy: t.actor, updatedAt: t.at, status: "draft" } : null }];
  }
  resolve(id: string, keep: "mine" | "theirs") { const c = this.conflicts.find((x) => x.id === id); if (!c) return; if (c.theirs) this.saved.set(id, c.theirs); if (keep === "mine") this.local.set(id, { ...c.mine, revision: c.theirs?.revision || 0 }); else this.local.delete(id); this.conflicts = this.conflicts.filter((x) => x.id !== id); this.schedule(); this.tell(); }
  /** Puts a record the server just returned (upload, approval) in the saved set. */
  accept(d: Doc) { this.saved.set(d.id, d); this.tell(); }
  async refresh(ids: string[]) { for (const i of ids) this.loaded.delete(i); const y = await api.get<{ sections: Doc<"section">[]; index: IndexRow[]; plan: Doc<"plan"> | null }>({ view: "year", year: this.year }); for (const s of [...y.sections, ...(y.plan ? [y.plan] : [])]) this.saved.set(s.id, s); this.index = y.index; await this.ensure(ids); this.tell(); }
}
export const useStore = (w: Workspace) => useSyncExternalStore(w.subscribe, w.stamp, w.stamp);

// ---------- Figures shown on cards ----------
export type Figure = { label: string; value: number | null; target: number | null; forecast: number | null; previous: number | null; unit: string; decimals: number; shown: string; state: Value["state"] | "missing" | "restricted"; metric?: Doc<"metric">; period: string; basis: Basis; better: "up" | "down"; partial: boolean; source?: Value };
export function figure(w: Workspace, item: Content, period = "Y"): Figure {
  const m = w.metric(item.metric), basis = (BASES.includes(item.basis as Basis) ? item.basis : "actual") as Basis, per = item.period && item.period !== "Y" ? String(item.period) : period, n = (v: unknown) => typeof v === "number" ? v : null;
  if (!m) return { label: String(item.label || ""), value: n(item.value), target: n(item.target), forecast: null, previous: n(item.previous), unit: String(item.unit || ""), decimals: 2, shown: String(item.display || ""), state: n(item.value) === null && !item.display ? "missing" : "recorded", period: per, basis, better: "up", partial: false };
  const at = (y: number, b: Basis) => w.value(y, m.body.key, per, b)?.body, now = at(w.year, basis), locked = m.body.sensitive && !w.rights?.sensitive;
  return { label: String(item.label || m.body.name), value: now?.value ?? null, target: at(w.year, "target")?.value ?? null, forecast: at(w.year, "forecast")?.value ?? null, previous: at(w.year - 1, basis)?.value ?? null, unit: m.body.unit, decimals: m.body.decimals, shown: "", state: locked ? "restricted" : !now || (now.value === null && now.state === "recorded") ? "missing" : now.state, metric: m, period: per, basis, better: m.body.better, partial: !!now?.partial, source: now };
}

// ---------- Preferences ----------
export type Prefs = { nav: boolean; panel: boolean; panelWidth: number; dense: boolean; focus: boolean; favourites: string[]; recent: string[]; closed: string[]; period: string; section: Record<string, string>; scroll: Record<string, number> };
const PREFS = "mdx-prefs-v1", blank: Prefs = { nav: true, panel: true, panelWidth: 340, dense: false, focus: false, favourites: [], recent: [], closed: [], period: "Y", section: {}, scroll: {} };
export const readPrefs = (): Prefs => { try { return { ...blank, ...JSON.parse(localStorage.getItem(PREFS) || "{}") }; } catch { return blank; } };
export const keepPrefs = (p: Prefs) => { try { localStorage.setItem(PREFS, JSON.stringify(p)); } catch { /* private window */ } };
