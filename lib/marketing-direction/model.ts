// Marketing Direction: the strategic layer over records that already exist elsewhere.
// Only strategy records (directions, audiences, pillars, milestones, reviews, decisions) live here.
// Projects, campaigns, Studio content and tasks stay in Studio; this module stores links to their ids.

export class DirectionError extends Error { constructor(message: string, public status = 400) { super(message); } }

export const KINDS = ["direction", "audience", "pillar", "milestone", "review", "decision", "settings"] as const;
export type Kind = (typeof KINDS)[number];
export const STATUSES = ["draft", "review", "approved", "active", "archived"] as const;
export type Status = (typeof STATUSES)[number];
/** Draft → In review → Approved → Active → Archived. Approving and activating need the approver capability. */
export const NEXT: Record<Status, Status[]> = { draft: ["review", "archived"], review: ["draft", "approved", "archived"], approved: ["active", "review", "archived"], active: ["archived", "review"], archived: ["draft"] };
export const NEEDS_APPROVER: Status[] = ["approved", "active"];
export const STATUS_LABEL: Record<Status, string> = { draft: "Draft", review: "In review", approved: "Approved", active: "Active", archived: "Archived" };

export const BRANDS = ["Local Alike", "Local Aroi", "Local Alot"] as const;
export const LINK_TYPES = ["content", "project", "task"] as const;
export type LinkType = (typeof LINK_TYPES)[number];

export type Kpi = { id: string; name: string; unit: string; method: string; baseline: number | null; target: number | null; actual: number | null; source: "manual" | "connected" | "not-connected"; evidence: string; period: string; responsible: string; frequency: string; better: "up" | "down" };
export type Direction = { name: string; objective: string; description: string; brand: string; priority: string; parent: string; owner: string; team: string; start: string; end: string; importance: "high" | "medium" | "low"; audiences: string[]; pillars: string[]; needs: string; keyMessage: string; valueProposition: string; approach: string; channels: string[]; cta: string; products: string; kpis: Kpi[]; budget: number | null };
export type Audience = { name: string; category: string; description: string; needs: string; motivations: string; painPoints: string; criteria: string; language: string; channels: string[]; journey: string; products: string; messages: string; pillars: string[]; ctas: string; research: string; evidence: "assumption" | "research" };
export type Pillar = { name: string; description: string; objective: string; brand: string; keyMessage: string; audiences: string[]; formats: string; platforms: string; target: number | null; color: string; responsible: string; period: string; order: number };
export type Milestone = { title: string; type: string; start: string; end: string; direction: string; project: string; note: string };
export type Review = { title: string; period: string; cadence: "monthly" | "quarterly"; answers: Record<(typeof REVIEW_QUESTIONS)[number][0], string>; actions: { text: string; owner: string; due: string; done: boolean }[]; snapshot: string; completed: boolean };
export type Decision = { decision: string; reason: string; direction: string; evidence: string; owner: string; date: string; effective: string; actions: string; outcome: string };
export type Settings = { coverageMin: number; pillarTolerance: number; ideaDays: number; leadTimes: { days: number; label: string }[] };
export type Data = Direction | Audience | Pillar | Milestone | Review | Decision | Settings;
export type DirectionRecord<T = Data> = { id: string; kind: Kind; status: Status; data: T; revision: number; createdAt: string; createdBy: string; updatedAt: string; updatedBy: string };
export type Link = { recordId: string; type: LinkType; targetId: string; title: string };

export const REVIEW_QUESTIONS = [["achieved", "What did we achieve?"], ["well", "What performed well?"], ["under", "What underperformed?"], ["learned", "What did we learn?"], ["continue", "What should we continue?"], ["stop", "What should we stop?"], ["change", "What should we change?"], ["next", "What are the next actions?"]] as const;
export const MILESTONE_TYPES = ["Marketing priority", "Campaign period", "Tourism season", "Holiday", "Festival", "Product launch", "Event or exhibition", "Partnership", "Booking window", "Content preparation", "Website launch", "Strategic review"] as const;
export const AUDIENCE_CATEGORIES = ["Travellers", "Corporate", "Partners", "Retail", "Education"] as const;
export const DEFAULT_SETTINGS: Settings = { coverageMin: 2, pillarTolerance: 5, ideaDays: 14, leadTimes: [{ days: 30, label: "Approve direction" }, { days: 21, label: "Finalise campaign concept" }, { days: 14, label: "Prepare content" }, { days: 7, label: "Review assets" }, { days: 0, label: "Campaign begins" }] };

/** Editable starting points. Adding one creates a draft with no targets: nothing here is an approved objective or a real figure. */
export const STARTER_PRIORITIES: [string, string, string][] = [["Brand Awareness", "Increase recognition", "Reach and branded searches"], ["Join Tour", "Generate bookings", "Paid travellers"], ["Private Tour", "Generate qualified enquiries", "Qualified leads"], ["Corporate & CSR", "Acquire corporate customers", "Pipeline and confirmed revenue"], ["Local Aroi", "Grow local food sales", "Product revenue"], ["Local Alot", "Grow merchandise sales", "Product revenue"], ["Community Impact", "Communicate verified impact", "Engagement and approved impact indicators"], ["Customer Retention", "Increase repeat business", "Repeat purchases and bookings"], ["Partnerships", "Expand distribution", "Partner-generated revenue"], ["Website Growth", "Improve direct conversion", "Website booking conversion"]];
export const STARTER_AUDIENCES: [string, string][] = [["International independent travellers", "Travellers"], ["Thai domestic travellers", "Travellers"], ["Families", "Travellers"], ["Couples", "Travellers"], ["Small private groups", "Travellers"], ["Corporate HR", "Corporate"], ["CSR and sustainability managers", "Corporate"], ["Schools and universities", "Education"], ["Hotels", "Partners"], ["Travel agents", "Partners"], ["Previous customers", "Travellers"], ["Local food customers", "Retail"], ["Gift and souvenir buyers", "Retail"], ["Corporate gift buyers", "Corporate"]];
export const STARTER_PILLARS = ["Experience and destinations", "Community stories", "Educational content", "Sales and promotions", "Sustainability and impact", "Customer reviews", "Behind the scenes", "Product storytelling", "Brand and company", "Partnerships"];
export const PILLAR_COLORS = ["#f07b64", "#2f8f5b", "#526b96", "#c9a227", "#7a5cc2", "#2b9aa6", "#b8577a", "#8a6d3b", "#5c6b7a", "#d0763a"];

// ---------- Validation ----------
const text = (v: unknown, max = 2000) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max) : "");
const list = (v: unknown, max = 40) => (Array.isArray(v) ? [...new Set(v.map((x) => text(x, 120)).filter(Boolean))].slice(0, max) : []);
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : null);
const day = (v: unknown) => { const s = text(v, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z")) ? s : ""; };
const pick = <T extends string>(v: unknown, options: readonly T[], fallback: T) => (options.includes(v as T) ? (v as T) : fallback);
const need = (value: string, label: string) => { if (!value) throw new DirectionError(`${label} is required.`); return value; };
const color = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : PILLAR_COLORS[0]);
export const id = (prefix: string) => prefix + "-" + crypto.randomUUID().replace(/-/g, "").slice(0, 16).toUpperCase();

function cleanKpi(v: Record<string, unknown>): Kpi {
  return { id: /^[\w-]{1,40}$/.test(String(v.id || "")) ? String(v.id) : id("KPI"), name: need(text(v.name, 160), "KPI name"), unit: text(v.unit, 40), method: text(v.method, 600), baseline: num(v.baseline), target: num(v.target), actual: num(v.actual), source: pick(v.source, ["manual", "connected", "not-connected"] as const, "not-connected"), evidence: text(v.evidence, 600), period: text(v.period, 60), responsible: text(v.responsible, 160), frequency: text(v.frequency, 60), better: pick(v.better, ["up", "down"] as const, "up") };
}
export function cleanData(kind: Kind, input: unknown): Data {
  const v = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  switch (kind) {
    case "direction": {
      const start = day(v.start), end = day(v.end);
      if (start && end && end < start) throw new DirectionError("End date is before the start date.");
      const kpis = Array.isArray(v.kpis) ? v.kpis.slice(0, 20).map((k) => cleanKpi((k || {}) as Record<string, unknown>)) : [];
      for (const k of kpis) if (k.actual !== null && k.source === "manual" && !k.evidence) throw new DirectionError(`Add the evidence for the manual result of “${k.name}”.`);
      return { name: need(text(v.name, 160), "Direction name"), objective: text(v.objective, 600), description: text(v.description, 4000), brand: text(v.brand, 60), priority: text(v.priority, 120), parent: text(v.parent, 40), owner: text(v.owner, 160), team: text(v.team, 120), start, end, importance: pick(v.importance, ["high", "medium", "low"] as const, "medium"), audiences: list(v.audiences), pillars: list(v.pillars), needs: text(v.needs), keyMessage: text(v.keyMessage, 600), valueProposition: text(v.valueProposition, 600), approach: text(v.approach), channels: list(v.channels, 20), cta: text(v.cta, 200), products: text(v.products, 600), kpis, budget: num(v.budget) };
    }
    case "audience": return { name: need(text(v.name, 160), "Audience name"), category: text(v.category, 60), description: text(v.description), needs: text(v.needs), motivations: text(v.motivations), painPoints: text(v.painPoints), criteria: text(v.criteria), language: text(v.language, 60), channels: list(v.channels, 20), journey: text(v.journey), products: text(v.products, 600), messages: text(v.messages), pillars: list(v.pillars), ctas: text(v.ctas, 600), research: text(v.research), evidence: pick(v.evidence, ["assumption", "research"] as const, "assumption") };
    case "pillar": {
      const target = num(v.target);
      if (target !== null && (target < 0 || target > 100)) throw new DirectionError("Target share is a percentage from 0 to 100.");
      return { name: need(text(v.name, 120), "Pillar name"), description: text(v.description), objective: text(v.objective, 600), brand: text(v.brand, 60), keyMessage: text(v.keyMessage, 600), audiences: list(v.audiences), formats: text(v.formats, 300), platforms: text(v.platforms, 300), target, color: color(v.color), responsible: text(v.responsible, 160), period: text(v.period, 60), order: Math.max(0, Math.min(999, Math.floor(Number(v.order) || 0))) };
    }
    case "milestone": {
      const start = need(day(v.start), "Start date"), end = day(v.end) || start;
      if (end < start) throw new DirectionError("End date is before the start date.");
      return { title: need(text(v.title, 160), "Milestone title"), type: pick(v.type, MILESTONE_TYPES, "Marketing priority"), start, end, direction: text(v.direction, 40), project: text(v.project, 120), note: text(v.note, 1000) };
    }
    case "review": {
      const raw = (v.answers && typeof v.answers === "object" ? v.answers : {}) as Record<string, unknown>;
      const answers = Object.fromEntries(REVIEW_QUESTIONS.map(([key]) => [key, text(raw[key], 4000)])) as Review["answers"];
      const actions = Array.isArray(v.actions) ? v.actions.slice(0, 30).map((a) => { const x = (a || {}) as Record<string, unknown>; return { text: need(text(x.text, 400), "Action"), owner: text(x.owner, 160), due: day(x.due), done: x.done === true }; }) : [];
      return { title: need(text(v.title, 160), "Review title"), period: text(v.period, 40), cadence: pick(v.cadence, ["monthly", "quarterly"] as const, "monthly"), answers, actions, snapshot: text(v.snapshot, 20000), completed: v.completed === true };
    }
    case "decision": return { decision: need(text(v.decision, 600), "Decision"), reason: text(v.reason), direction: text(v.direction, 40), evidence: text(v.evidence), owner: text(v.owner, 160), date: day(v.date), effective: text(v.effective, 60), actions: text(v.actions), outcome: text(v.outcome) };
    case "settings": {
      const lead = Array.isArray(v.leadTimes) ? v.leadTimes.slice(0, 10).map((l) => { const x = (l || {}) as Record<string, unknown>; return { days: Math.max(0, Math.min(365, Math.floor(Number(x.days) || 0))), label: need(text(x.label, 120), "Lead-time label") }; }).sort((a, b) => b.days - a.days) : DEFAULT_SETTINGS.leadTimes;
      return { coverageMin: Math.max(1, Math.min(50, Math.floor(Number(v.coverageMin) || DEFAULT_SETTINGS.coverageMin))), pillarTolerance: Math.max(0, Math.min(50, Number(v.pillarTolerance ?? DEFAULT_SETTINGS.pillarTolerance))), ideaDays: Math.max(1, Math.min(120, Math.floor(Number(v.ideaDays) || DEFAULT_SETTINGS.ideaDays))), leadTimes: lead };
    }
  }
}
/** What a person may see. Budget and KPI figures are removed on the server, never just hidden in the page. */
export function shapeFor<T extends DirectionRecord>(record: T, can: { kpi: boolean; budget: boolean }): T {
  if (record.kind !== "direction") return record;
  const d = record.data as Direction;
  return { ...record, data: { ...d, budget: can.budget ? d.budget : null, kpis: can.kpi ? d.kpis : [] } };
}

// ---------- Planning calculations (pure; the page runs them on Studio records it already loaded) ----------
/**
 * Counting method. One Studio content record is one creative concept, whatever number of platforms it goes to.
 * Each platform on that record is one destination publication. Planning shares use concepts; platform reports use destinations.
 */
export type ContentItem = { id: string; title: string; date: string; status: string; platforms: string[]; posted: boolean };
export const COUNTING_METHOD = "One Studio content record counts as one creative concept. Each platform it goes to counts as one destination publication. Pillar shares use concepts; content with no pillar is shown as Unclassified.";
export function inPeriod(date: string, from: string, to: string) { return !!date && (!from || date >= from) && (!to || date <= to); }
export type DistributionRow = { pillarId: string; name: string; color: string; planned: number | null; concepts: number; share: number | null; gap: number | null; destinations: number };
export function distribution(pillars: DirectionRecord<Pillar>[], links: Link[], content: ContentItem[], from = "", to = "") {
  const live = pillars.filter((p) => p.status !== "archived").sort((a, b) => a.data.order - b.data.order);
  const items = content.filter((c) => inPeriod(c.date, from, to)), ids = new Set(items.map((c) => c.id));
  const byPillar = new Map(live.map((p) => [p.id, new Set(links.filter((l) => l.recordId === p.id && l.type === "content" && ids.has(l.targetId)).map((l) => l.targetId))]));
  const classified = new Set([...byPillar.values()].flatMap((s) => [...s]));
  const total = items.length;
  const rows: DistributionRow[] = live.map((p) => {
    const mine = byPillar.get(p.id)!, concepts = mine.size, share = total ? Math.round((concepts / total) * 1000) / 10 : null;
    return { pillarId: p.id, name: p.data.name, color: p.data.color, planned: p.data.target, concepts, share, gap: share !== null && p.data.target !== null ? Math.round((share - p.data.target) * 10) / 10 : null, destinations: items.filter((c) => mine.has(c.id)).reduce((n, c) => n + Math.max(1, c.platforms.length), 0) };
  });
  const targets = live.map((p) => p.data.target).filter((t): t is number => t !== null);
  const targetTotal = Math.round(targets.reduce((a, b) => a + b, 0) * 10) / 10;
  return { rows, total, unclassified: items.filter((c) => !classified.has(c.id)).length, destinations: items.reduce((n, c) => n + Math.max(1, c.platforms.length), 0), targetTotal, targetWarning: targets.length > 0 && targetTotal !== 100 ? `Pillar targets add up to ${targetTotal}%, not 100%.` : "" };
}
export type CoverageState = "met" | "low" | "gap" | "unknown";
/** Content records linked to both the audience and the pillar. Grey when the audience does not plan to use that pillar. */
export function coverage(audiences: DirectionRecord<Audience>[], pillars: DirectionRecord<Pillar>[], links: Link[], content: ContentItem[], min: number, from = "", to = "") {
  const ids = new Set(content.filter((c) => inPeriod(c.date, from, to)).map((c) => c.id));
  const tagged = (recordId: string) => new Set(links.filter((l) => l.recordId === recordId && l.type === "content" && ids.has(l.targetId)).map((l) => l.targetId));
  const P = pillars.filter((p) => p.status !== "archived").sort((a, b) => a.data.order - b.data.order), A = audiences.filter((a) => a.status !== "archived");
  const pt = new Map(P.map((p) => [p.id, tagged(p.id)]));
  return { pillars: P.map((p) => ({ id: p.id, name: p.data.name, color: p.data.color })), rows: A.map((a) => { const at = tagged(a.id); return { id: a.id, name: a.data.name, cells: P.map((p) => { const count = [...at].filter((x) => pt.get(p.id)!.has(x)).length, planned = a.data.pillars.includes(p.id) || p.data.audiences.includes(a.id); const state: CoverageState = !planned ? "unknown" : count >= min ? "met" : count > 0 ? "low" : "gap"; return { pillarId: p.id, count, state }; }) }; }) };
}
export type Alert = { key: string; tone: "warn" | "bad" | "info"; text: string; action: string; target: { tab: string; id?: string; filter?: string } };
export type ProjectItem = { id: string; title: string; start: string; end: string; kind: string; owner: string | null };
/** Only what the records can actually show. A missing figure is never treated as zero. */
export function attention(input: { directions: DirectionRecord<Direction>[]; pillars: DirectionRecord<Pillar>[]; audiences: DirectionRecord<Audience>[]; links: Link[]; content: ContentItem[] | null; projects: ProjectItem[] | null; settings: Settings; today: string; dist: ReturnType<typeof distribution> | null; cover: ReturnType<typeof coverage> | null }): Alert[] {
  const out: Alert[] = [], { directions, links, settings, today } = input;
  const live = directions.filter((d) => d.status === "active" || d.status === "approved");
  for (const d of live) if (!links.some((l) => l.recordId === d.id && l.type === "project")) out.push({ key: "nocampaign:" + d.id, tone: "warn", text: `${d.data.name} has no campaign or project linked.`, action: "Link a campaign", target: { tab: "Strategy", id: d.id } });
  for (const d of live) if (!d.data.owner) out.push({ key: "noowner:" + d.id, tone: "warn", text: `${d.data.name} has no responsible person.`, action: "Assign owner", target: { tab: "Strategy", id: d.id } });
  for (const d of live) for (const k of d.data.kpis) if (k.target !== null && k.actual !== null && (k.better === "up" ? k.actual < k.target : k.actual > k.target)) out.push({ key: "kpi:" + d.id + k.id, tone: "bad", text: `${k.name} is below target (${k.actual} of ${k.target}${k.unit ? " " + k.unit : ""}).`, action: "Review performance", target: { tab: "Performance", id: d.id } });
  for (const d of directions.filter((x) => x.status === "review")) out.push({ key: "review:" + d.id, tone: "info", text: `${d.data.name} is waiting for approval.`, action: "Review direction", target: { tab: "Strategy", id: d.id } });
  if (input.projects) {
    const soon = new Date(Date.parse(today + "T00:00:00Z") + 30 * 864e5).toISOString().slice(0, 10);
    const linked = new Set(links.filter((l) => l.type === "project").map((l) => l.targetId));
    for (const p of input.projects) if (linked.has(p.id) && p.start >= today && p.start <= soon) {
      const owners = links.filter((l) => l.type === "project" && l.targetId === p.id).map((l) => l.recordId);
      const hasContent = links.some((l) => l.type === "content" && owners.includes(l.recordId));
      if (!hasContent) out.push({ key: "nocontent:" + p.id, tone: "warn", text: `${p.title} starts ${p.start} with no content linked to its direction.`, action: "Open Studio", target: { tab: "Roadmap", filter: p.id } });
      if (p.owner === "") out.push({ key: "projowner:" + p.id, tone: "warn", text: `${p.title} has no responsible person.`, action: "Assign owner", target: { tab: "Roadmap", filter: p.id } });
    }
  }
  if (input.dist) for (const r of input.dist.rows) if (r.gap !== null && r.gap < -settings.pillarTolerance) out.push({ key: "pillar:" + r.pillarId, tone: "warn", text: `${r.name} is ${Math.abs(r.gap)} points below its planned share.`, action: "Explore content", target: { tab: "Content Pillars", id: r.pillarId } });
  if (input.dist?.targetWarning) out.push({ key: "targets", tone: "info", text: input.dist.targetWarning, action: "Adjust targets", target: { tab: "Content Pillars" } });
  if (input.cover) for (const row of input.cover.rows) { const gaps = row.cells.filter((c) => c.state === "gap").length; if (gaps) out.push({ key: "audience:" + row.id, tone: "warn", text: `${row.name} has no content for ${gaps} planned pillar${gaps > 1 ? "s" : ""}.`, action: "Review audience plan", target: { tab: "Audience", id: row.id } }); }
  return out;
}

export function withinPlan(d: Pick<Direction,'start'|'end'>,from:string,to:string) {
  return (!d.start || d.start<=to) && (!d.end || d.end>=from);
}
