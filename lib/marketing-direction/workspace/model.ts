// Marketing Direction workspace: the annual plan as separate, versioned records.
// Business data (datasets, metric values), presentation (components, layout), media, access and revisions each have
// their own record, so one edit writes one row and never the whole year. See docs/marketing-direction-foundation.

export const KINDS = ["plan", "section", "component", "dataset", "metric", "value", "media", "template"] as const;
export type Kind = (typeof KINDS)[number];
export const STATUSES = ["draft", "review", "changes", "approved", "active", "archived"] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_LABEL: Record<Status, string> = { draft: "Draft", review: "In review", changes: "Changes requested", approved: "Approved", active: "Active", archived: "Archived" };

export type Verification = "unverified" | "verified" | "disputed";
export type Source = { type: "manual" | "dataset" | "record" | "csv" | "calculated" | "api"; provider?: string; owner?: string; updated?: string; period?: string; verification?: Verification; note?: string };
export type Plan = { year: number; title: string; subtitle: string; label: string; locked: boolean };
export type Section = { key: string; parent: string; name: string; intro: string; ord: number; hidden: boolean; sensitive: boolean };
export type Layout = { span: number; gap?: number; height?: number };
export type Appearance = { tone?: string; align?: "left" | "center"; frame?: boolean; dense?: boolean };
export type Content = Record<string, unknown>;
export type Component = { section: string; parent: string; type: string; version: number; title: string; note: string; content: Content; dataset: string; layout: Layout; appearance: Appearance; source: Source; ord: number; hidden: boolean; sensitive: boolean };
export type ColumnKind = "text" | "number" | "currency" | "percent" | "date" | "select" | "status";
export type Rule = { op: ">" | "<" | "=" | "contains" | "empty"; value: string; color: string };
export type Column = { id: string; name: string; kind: ColumnKind; currency?: string; decimals?: number; options?: string[]; width?: number; total?: "sum" | "average" | "count" | "min" | "max"; rules?: Rule[]; frozen?: boolean };
export type Cell = string | number | null;
export type Row = { id: string; cells: Record<string, Cell> };
export type Dataset = { name: string; columns: Column[]; rows: Row[]; groupBy?: string; source: Source; sensitive: boolean };
export type Metric = { key: string; name: string; unit: string; decimals: number; group: string; better: "up" | "down"; sensitive: boolean };
export type Basis = "target" | "actual" | "forecast";
export const BASES: Basis[] = ["target", "actual", "forecast"];
/** missing: nobody has a figure. na: the measure does not apply. pending: a figure exists and is being verified. */
export type ValueState = "recorded" | "na" | "pending";
export type Value = { metric: string; period: string; basis: Basis; value: number | null; state: ValueState; partial: boolean; source: Source; note: string };
export type Media = { name: string; mime: string; bytes: number; width: number; height: number; sha256: string; store: { kind: "legacy"; year: number; rev: number; page: number } | { kind: "blob"; key: string; display?: string; thumb?: string } | { kind: "link"; url: string }; alt: string; description: string; attribution: string; rights: "unknown" | "owned" | "licensed" | "restricted"; approval: "unreviewed" | "approved" | "rejected" };
export type Template = { name: string; description: string; components: Component[]; datasets: Record<string, Dataset> };
export type Bodies = { plan: Plan; section: Section; component: Component; dataset: Dataset; metric: Metric; value: Value; media: Media; template: Template };
export type Entity<K extends Kind = Kind> = { kind: K; id: string; year: number; body: Bodies[K]; status: Status; approvedRev: number; archived: boolean; revision: number; updatedAt: string; updatedBy: string };
export type Change = { kind: Kind; id: string; year: number; base: number; body?: unknown; archived?: boolean };

export class WorkspaceError extends Error { constructor(message: string, public status = 400, public detail?: unknown) { super(message); } }

export const SECTIONS: { key: string; name: string; hint: string }[] = [
  { key: "executive", name: "Executive Overview", hint: "Annual direction, priorities, headline figures, risks and decisions." },
  { key: "business", name: "Business Direction", hint: "Vision, mission, positioning, business model and strategic initiatives." },
  { key: "market", name: "Market Intelligence", hint: "Trends, competitors, opportunities, research and SWOT." },
  { key: "audience", name: "Audience", hint: "Segments, personas, needs, journeys and channel preferences." },
  { key: "brand", name: "Brand Direction", hint: "Personality, voice, logo, typography, colour and brand files." },
  { key: "creative", name: "Creative Direction", hint: "Photography, composition, motion, sound and reference examples." },
  { key: "channels", name: "Channel Strategy", hint: "Purpose, audience, formats and measures for each channel." },
  { key: "content", name: "Content Strategy", hint: "Pillars, formats, distribution, themes and publishing rhythm." },
  { key: "campaigns", name: "Campaigns & Roadmap", hint: "Calendar, milestones, deliverables, owners and dependencies." },
  { key: "budget", name: "Budget & Forecast", hint: "Allocation, spending, forecast, revenue mix and assumptions." },
  { key: "performance", name: "Performance", hint: "Reach, enquiries, bookings, revenue, retention and community impact." },
  { key: "insights", name: "Insights & Learning", hint: "What worked, what did not, evidence and decisions." },
  { key: "workforce", name: "AI Workforce", hint: "Agent roles, instructions, approval rules and approved references." },
];
export const sectionId = (year: number, key: string) => `SEC-${year}-${key}`;
export const planId = (year: number) => `PLAN-${year}`;
export const valueId = (year: number, metric: string, period: string, basis: Basis) => `VAL-${year}-${metric}-${period}-${basis}`;
export const METRICS: Metric[] = ([
  ["revenue", "Revenue (THB)", "THB", 0, "Revenue", true], ["government", "Government programmes (THB)", "THB", 0, "Revenue", true], ["tours", "Tours (THB)", "THB", 0, "Revenue", true], ["direct", "Direct bookings (THB)", "THB", 0, "Revenue", true],
  ["spend", "Marketing spend (THB)", "THB", 0, "Marketing", true], ["bookings", "Bookings", "count", 0, "Sales", false], ["travellers", "Travellers", "count", 0, "Sales", false],
  ["communities", "Communities", "count", 0, "Impact", false], ["community-income", "Community income (THB)", "THB", 0, "Impact", true], ["jobs", "Local jobs", "count", 0, "Impact", false],
  ["visits", "Website visits", "count", 0, "Marketing", false], ["ig-reach", "Instagram reach", "count", 0, "Marketing", false], ["fb-reach", "Facebook reach", "count", 0, "Marketing", false],
  ["engagement", "Engagements", "count", 0, "Marketing", false], ["leads", "Leads", "count", 0, "Sales", false], ["enquiries", "Enquiries", "count", 0, "Sales", false], ["conversion", "Conversion rate", "%", 1, "Sales", false], ["cac", "Acquisition cost (THB)", "THB", 0, "Marketing", true], ["repeat", "Repeat customers", "count", 0, "Sales", false],
] as [string, string, string, number, string, boolean][]).map(([key, name, unit, decimals, group, sensitive]) => ({ key, name, unit, decimals, group, better: key === "cac" ? "down" as const : "up" as const, sensitive }));
export const metricId = (key: string) => "MET-" + key;

export const PERIODS = ["Y", "Q1", "Q2", "Q3", "Q4", ...Array.from({ length: 12 }, (_, i) => "M" + String(i + 1).padStart(2, "0"))];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const periodName = (p: string) => p === "Y" ? "Full year" : p[0] === "Q" ? p : p[0] === "T" ? "Jan–" + MONTHS[Number(p.slice(1)) - 1] : MONTHS[Number(p.slice(1)) - 1] || p;

// ---------- Cleaning. Every write goes through these; unknown fields are dropped and nothing is guessed. ----------
const text = (v: unknown, max: number) => typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, max) : "";
const need = (v: string, label: string) => { if (!v.trim()) throw new WorkspaceError(label + " is required."); return v.trim(); };
const one = <T extends string>(v: unknown, list: readonly T[], fallback: T) => list.includes(v as T) ? v as T : fallback;
const int = (v: unknown, lo: number, hi: number, fallback: number) => Number.isFinite(Number(v)) && v !== "" && v !== null && v !== undefined ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : fallback;
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
const ident = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(v) ? v : "";
const ord = (v: unknown) => Number.isFinite(Number(v)) ? Number(v) : 0;
export const newId = (prefix: string) => prefix + "-" + crypto.randomUUID().replace(/-/g, "").slice(0, 16).toUpperCase();
export const isId = (v: unknown): v is string => typeof v === "string" && /^[A-Z]{3,4}-[A-Za-z0-9_-]{1,90}$/.test(v);
export function cleanSource(v: unknown): Source {
  const s = obj(v);
  return { type: one(s.type, ["manual", "dataset", "record", "csv", "calculated", "api"] as const, "manual"), provider: text(s.provider, 60) || undefined, owner: text(s.owner, 160) || undefined, updated: text(s.updated, 40) || undefined, period: text(s.period, 60) || undefined, verification: one(s.verification, ["unverified", "verified", "disputed"] as const, "unverified"), note: text(s.note, 1000) || undefined };
}
export function cleanDataset(v: unknown): Dataset {
  const d = obj(v), columns = (Array.isArray(d.columns) ? d.columns : []).slice(0, 60).map((raw): Column => {
    const c = obj(raw), id = ident(c.id);
    if (!id) throw new WorkspaceError("A table column has no identifier.");
    return { id, name: text(c.name, 200), kind: one(c.kind, ["text", "number", "currency", "percent", "date", "select", "status"] as const, "text"), currency: text(c.currency, 8) || undefined, decimals: c.decimals === undefined ? undefined : int(c.decimals, 0, 6, 0), options: Array.isArray(c.options) ? c.options.map((o) => text(o, 80)).filter(Boolean).slice(0, 60) : undefined, width: c.width === undefined ? undefined : int(c.width, 60, 900, 160), total: ["sum", "average", "count", "min", "max"].includes(String(c.total)) ? c.total as Column["total"] : undefined, frozen: c.frozen === true || undefined,
      rules: Array.isArray(c.rules) ? c.rules.slice(0, 10).map((r) => { const x = obj(r); return { op: one(x.op, [">", "<", "=", "contains", "empty"] as const, "="), value: text(x.value, 100), color: /^#[0-9a-f]{6}$/i.test(String(x.color)) ? String(x.color) : "#F9644E" }; }) : undefined };
  });
  const ids = new Set(columns.map((c) => c.id));
  if (ids.size !== columns.length) throw new WorkspaceError("Two table columns share an identifier.");
  const seen = new Set<string>(), rawRows = Array.isArray(d.rows) ? d.rows : [];
  if (rawRows.length > 5000) throw new WorkspaceError("A table can hold up to 5,000 rows.");
  const rows = rawRows.map((raw): Row => {
    const r = obj(raw), id = ident(r.id), cells = obj(r.cells);
    if (!id || seen.has(id)) throw new WorkspaceError("A table row has no unique identifier.");
    seen.add(id);
    const out: Record<string, Cell> = {};
    for (const c of ids) { const x = cells[c]; if (typeof x === "number" && Number.isFinite(x)) out[c] = x; else if (typeof x === "string" && x !== "") out[c] = text(x, 4000); }
    return { id, cells: out };
  });
  return { name: need(text(d.name, 200), "Dataset name"), columns, rows, groupBy: ids.has(String(d.groupBy)) ? String(d.groupBy) : undefined, source: cleanSource(d.source), sensitive: d.sensitive === true };
}
export function cleanBody(kind: Kind, v: unknown, year: number, component: (raw: Record<string, unknown>) => { content: Content; version: number }): Bodies[Kind] {
  const b = obj(v);
  switch (kind) {
    case "plan": return { year, title: need(text(b.title, 200), "Plan title"), subtitle: text(b.subtitle, 1200), label: text(b.label, 180), locked: b.locked === true };
    case "section": {
      const key = ident(b.key);
      return { key: key || "custom", parent: ident(b.parent), name: need(text(b.name, 180), "Section name"), intro: text(b.intro, 6000), ord: ord(b.ord), hidden: b.hidden === true, sensitive: b.sensitive === true };
    }
    case "component": {
      const l = obj(b.layout), a = obj(b.appearance), section = ident(b.section), { content, version } = component(b);
      if (!section) throw new WorkspaceError("A component needs a section.");
      return { section, parent: ident(b.parent), type: String(b.type), version, title: text(b.title, 200), note: text(b.note, 3000), content, dataset: ident(b.dataset), layout: { span: int(l.span, 1, 12, 12), gap: l.gap === undefined ? undefined : int(l.gap, 0, 48, 16), height: l.height === undefined ? undefined : int(l.height, 0, 1200, 0) || undefined }, appearance: { tone: text(a.tone, 20) || undefined, align: a.align === "center" ? "center" : undefined, frame: a.frame === false ? false : undefined, dense: a.dense === true || undefined }, source: cleanSource(b.source), ord: ord(b.ord), hidden: b.hidden === true, sensitive: b.sensitive === true };
    }
    case "dataset": return cleanDataset(b);
    case "metric": return { key: need(ident(b.key), "Metric key"), name: need(text(b.name, 160), "Metric name"), unit: text(b.unit, 20), decimals: int(b.decimals, 0, 6, 0), group: text(b.group, 60) || "Other", better: b.better === "down" ? "down" : "up", sensitive: b.sensitive === true };
    case "value": {
      const period = String(b.period), n = b.value === null || b.value === undefined || b.value === "" ? null : Number(b.value);
      if (!PERIODS.includes(period)) throw new WorkspaceError("Choose a reporting period.");
      if (n !== null && (!Number.isFinite(n) || Math.abs(n) > 9e14)) throw new WorkspaceError("Enter a number.");
      return { metric: need(ident(b.metric), "Metric"), period, basis: one(b.basis, BASES, "actual"), value: b.state === "na" ? null : n, state: one(b.state, ["recorded", "na", "pending"] as const, "recorded"), partial: b.partial === true, source: cleanSource(b.source), note: text(b.note, 1500) };
    }
    case "media": {
      const s = obj(b.store);
      let store: Media["store"];
      if (s.kind === "legacy") store = { kind: "legacy", year: int(s.year, 2000, 2099, 2026), rev: int(s.rev, 1, 1e6, 1), page: int(s.page, 1, 1000, 1) };
      else if (s.kind === "blob" && /^marketing-direction\/[\w./-]+$/.test(String(s.key))) store = { kind: "blob", key: String(s.key), display: /^marketing-direction\/[\w./-]+$/.test(String(s.display)) ? String(s.display) : undefined, thumb: /^marketing-direction\/[\w./-]+$/.test(String(s.thumb)) ? String(s.thumb) : undefined };
      else if (s.kind === "link" && /^https:\/\/[^\s"'<>]{4,1500}$/.test(String(s.url))) store = { kind: "link", url: String(s.url) };
      else throw new WorkspaceError("This media item has no valid file.");
      return { name: need(text(b.name, 200), "File name"), mime: text(b.mime, 120), bytes: int(b.bytes, 0, 1e9, 0), width: int(b.width, 0, 50000, 0), height: int(b.height, 0, 50000, 0), sha256: /^[0-9a-f]{64}$/.test(String(b.sha256)) ? String(b.sha256) : "", store, alt: text(b.alt, 600), description: text(b.description, 15000), attribution: text(b.attribution, 400), rights: one(b.rights, ["unknown", "owned", "licensed", "restricted"] as const, "unknown"), approval: one(b.approval, ["unreviewed", "approved", "rejected"] as const, "unreviewed") };
    }
    case "template": {
      const datasets: Record<string, Dataset> = {};
      for (const [k, d] of Object.entries(obj(b.datasets)).slice(0, 40)) if (ident(k)) datasets[k] = cleanDataset(d);
      return { name: need(text(b.name, 160), "Template name"), description: text(b.description, 600), components: (Array.isArray(b.components) ? b.components : []).slice(0, 80).map((c) => cleanBody("component", { ...obj(c), section: "template" }, year, component) as Component), datasets };
    }
  }
}

// ---------- Figures ----------
export function formatNumber(n: number, unit = "", decimals = 0, compact = false) {
  if (unit === "%") return n.toLocaleString("en-US", { maximumFractionDigits: Math.max(1, decimals) }) + "%";
  const body = compact && Math.abs(n) >= 1e6 ? (n / 1e6).toLocaleString("en-US", { maximumFractionDigits: 1 }) + "M" : n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: Math.max(decimals, Number.isInteger(n) ? 0 : 2) });
  return unit === "THB" ? (n < 0 ? "-฿" + body.slice(1) : "฿" + body) : unit && unit !== "count" ? body + " " + unit : body;
}
export function showValue(v: Value | undefined, m?: Metric, compact = false) {
  if (!v) return "–";
  if (v.state === "na") return "Not applicable";
  if (v.value === null) return v.state === "pending" ? "Pending" : "–";
  return formatNumber(v.value, m?.unit, m?.decimals, compact);
}
