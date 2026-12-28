// Turns one saved legacy dashboard (md_boards) into workspace records. Pure: nothing is read or written here, the legacy
// revision is never changed, and `coverage` proves that every word and figure has a place in the result.
import { type Board, indicators, items as legacyItems } from "../dashboard";
import { type Bodies, type Change, type Component, type Dataset, type Media, type Source, METRICS, SECTIONS, metricId, planId, sectionId, valueId } from "./model";
import { cleanComponent, wordsOf } from "./registry";
import { fromRows } from "./sheet";

/** Where each former topic now lives. The topic becomes a subsection and keeps its name, introduction and order. */
export const SECTION_MAP: Record<string, string> = { Growth: "budget", Accounts: "performance", Positioning: "business", Audiences: "audience", "Business model": "business", Marketing: "channels", "Brand system": "brand", Photography: "creative", Composition: "creative", Instagram: "channels", Facebook: "channels", Motion: "creative", Review: "content" };
const MONEY = new Set(["Growth", "Accounts"]);
const ECONOMICS = /economics|revenue|Little Villager/i;
const TYPES = { bars: "hbar", line: "line", donut: "donut", table: "table", grid: "infocards", path: "steps", palette: "palette", gallery: "gallery" } as const;
export type LegacyImage = { page: number; bytes: number; width: number; height: number };
export type Built = { year: number; changes: Change[]; coverage: Coverage; map: { from: string; block: string; to: string; as: string; id: string }[] };
export type Coverage = { texts: number; missing: string[]; sections: number; blocks: number; components: number; images: number; galleries: number; figures: number; emptyTopics: string[] };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "topic";
const short = (i: number) => String(i + 1).padStart(2, "0");

export function buildLegacy(year: number, rev: number, board: Board, images: LegacyImage[], updated: string): Built {
  const source: Source = { type: "manual", owner: year === 2026 ? "2026 business direction" : year === 2027 ? "2027 working brand and marketing direction" : undefined, updated, period: String(year), verification: "unverified", note: `Moved from dashboard revision ${rev}` };
  const changes: Change[] = [], map: Built["map"] = [], base = { hidden: false, sensitive: false };
  const put = <K extends keyof Bodies>(kind: K, id: string, body: Bodies[K]) => { changes.push({ kind, id, year, base: 0, body }); return id; };
  put("plan", planId(year), { year, title: board.title, subtitle: board.subtitle, label: board.status, locked: false });
  SECTIONS.forEach((s, i) => put("section", sectionId(year, s.key), { key: s.key, parent: "", name: s.name, intro: "", ord: (i + 1) * 10, ...base }));
  board.pages.forEach((p, i) => {
    const img = images.find((x) => x.page === i + 1);
    put("media", `MED-${year}-R${rev}-P${i + 1}`, { name: p.title, mime: "image/webp", bytes: img?.bytes || 0, width: img?.width || 0, height: img?.height || 0, sha256: "", store: { kind: "legacy", year, rev, page: i + 1 }, alt: p.title, description: p.text, attribution: "", rights: "unknown", approval: "unreviewed" } satisfies Media);
  });
  const component = (section: string, n: number, id: string, type: string, title: string, note: string, content: Component["content"], more: Partial<Component> = {}) => {
    const raw = { section, parent: "", type, title, note, content, dataset: "", layout: { span: 12 }, appearance: {}, source, ord: (n + 1) * 10, hidden: false, sensitive: false, ...more };
    return put("component", id, { ...raw, ...cleanComponent(raw) } as Component);
  };
  // Annual figures become shared metric values, so cards and comparisons read the same record.
  let figures = 0;
  for (const [name, v] of Object.entries(board.figures || {})) {
    const at = indicators.indexOf(name), key = METRICS[at]?.key;
    if (!key) continue;
    for (const basis of ["actual", "target"] as const) if (v?.[basis] !== undefined) {
      figures++;
      const note = board.sections.flatMap((s) => s.blocks).map((b) => b.note || "").find((n) => name.startsWith("Tours") ? /tour target|for tours/i.test(n) : name.startsWith("Revenue") && /annual comparison uses/i.test(n)) || "";
      put("value", valueId(year, key, "Y", basis), { metric: key, period: "Y", basis, value: v[basis]!, state: "recorded", partial: false, source, note });
    }
  }
  const executive = sectionId(year, "executive");
  let n = 0;
  for (const name of Object.keys(board.figures || {})) { const m = METRICS[indicators.indexOf(name)]; if (m) component(executive, n++, `CMP-${year}-fig-${m.key}`, "kpi", "", "", { items: [{ metric: metricId(m.key), label: name.replace(" (THB)", ""), basis: "target", period: "Y" }] }, { layout: { span: 3 }, sensitive: m.sensitive }); }
  if (board.metrics.length) { const id = `CMP-${year}-key-figures`; component(executive, n++, id, "scorecard", "Key figures", "", { items: board.metrics.map(([display, label]) => ({ display, label, basis: "actual", period: "Y" })) }); map.push({ from: "Key figures", block: "", to: "Executive Overview", as: "scorecard", id }); }
  const emptyTopics: string[] = [];
  let blocks = 0, components = 0, galleries = 0;
  board.sections.forEach((s, i) => {
    const list = legacyItems(s);
    if (!list.length && !s.intro.trim() && SECTION_MAP[s.name]) { emptyTopics.push(s.name); return; } // a standard heading with nothing in it
    const key = SECTION_MAP[s.name] || "", parent = key ? sectionId(year, key) : "", id = `SEC-${year}-${key || "own"}-${slug(s.name)}-${short(i)}`;
    put("section", id, { key: "custom", parent, name: s.name, intro: s.intro, ord: 100 + i * 10, hidden: false, sensitive: MONEY.has(s.name) });
    list.forEach((b, j) => {
      blocks++;
      const cid = `CMP-${year}-${short(i)}-${short(j)}`, type = TYPES[b.mode], money = MONEY.has(s.name) || (s.name === "Business model" && ECONOMICS.test(b.title)), note = b.note || "";
      const data = (d: Dataset) => put("dataset", `DAT-${year}-${short(i)}-${short(j)}`, { ...d, name: b.title, source, sensitive: money });
      if (b.mode === "table") component(id, j, cid, type, b.title, note, { rows: 30 }, { dataset: data(fromRows(b.title, b.rows)), sensitive: money });
      else if (b.mode === "bars" || b.mode === "line" || b.mode === "donut") {
        const printed = b.rows.some((r) => r.length > 2 && r[2]), d = fromRows(b.title, [["Label", "Value", ...(printed ? ["Printed detail"] : [])], ...b.rows.map((r) => [r[0], String(Number(r[1])), ...(printed ? [r.slice(2).join(" · ")] : [])])]);
        d.columns[0].kind = "text"; d.columns[1].kind = "number";
        d.rows.forEach((row, k) => { row.cells[d.columns[0].id] = b.rows[k][0]; row.cells[d.columns[1].id] = Number(b.rows[k][1]); });
        component(id, j, cid, type, b.title, note, { legend: b.mode === "donut", labels: true, sort: "as entered", category: d.columns[0].id, series: [d.columns[1].id], ...(printed ? { detail: d.columns[2].id } : {}) }, { dataset: data(d), sensitive: money, layout: { span: 6 } });
      } else if (b.mode === "palette") component(id, j, cid, type, b.title, note, { items: b.rows.map(([title, hex, ...rest]) => ({ title, hex, text: rest.join("\n") })) });
      else if (b.mode === "gallery") { galleries++; component(id, j, cid, b.rows.length === 1 ? "image" : type, b.title, note, { items: b.rows.map(([p]) => ({ media: `MED-${year}-R${rev}-P${p}`, caption: board.pages[Number(p) - 1].title })) }); }
      else component(id, j, cid, type, b.title, note, { items: b.rows.map(([title, ...rest]) => ({ title, text: rest.join("\n") })) }, { sensitive: money });
      components++;
      map.push({ from: s.name, block: b.title, to: SECTIONS.find((x) => x.key === key)?.name || s.name, as: type, id: cid });
    });
  });
  return { year, changes, map, coverage: { ...cover(board, changes), sections: board.sections.length, blocks, components, images: board.pages.length, galleries, figures, emptyTopics } };
}
/** Every text and figure of the original, looked up in the new records. `missing` must be empty before anything is saved. */
export function cover(board: Board, changes: Change[]): Pick<Coverage, "texts" | "missing"> {
  const norm = (s: string) => s.replace(/[\s,]+/g, " ").trim(), data = new Map(changes.filter((c) => c.kind === "dataset").map((c) => [c.id, c.body as Dataset])), have = new Set<string>();
  const addAll = (words: string[]) => { for (const w of words) { have.add(norm(w)); for (const line of w.split("\n")) have.add(norm(line)); for (const part of w.split(" · ")) have.add(norm(part)); } };
  for (const c of changes) {
    if (c.kind === "component") { const b = c.body as Component; addAll(wordsOf(b, data.get(b.dataset))); if (b.dataset) { const d = data.get(b.dataset)!; for (const r of d.rows) for (const col of d.columns) { const v = r.cells[col.id]; if (typeof v === "number") addAll([v.toLocaleString("en-US", { maximumFractionDigits: 6 }), "฿" + v.toLocaleString("en-US"), v + "%"]); } } }
    if (c.kind === "section") { const b = c.body as Bodies["section"]; addAll([b.name, b.intro]); }
    if (c.kind === "plan") { const b = c.body as Bodies["plan"]; addAll([b.title, b.subtitle, b.label]); }
    if (c.kind === "media") { const b = c.body as Media; addAll([b.name, b.description]); }
    if (c.kind === "value") { const b = c.body as Bodies["value"]; have.add(`${b.metric}|${b.basis}|${b.value}`); }
  }
  const wanted = [board.title, board.subtitle, board.status, ...board.metrics.flat(), ...board.pages.flatMap((p) => [p.title, p.text]), ...board.sections.flatMap((s) => [...(s.intro.trim() || legacyItems(s).length ? [s.name] : []), s.intro, ...s.blocks.flatMap((b) => [b.title, b.note || "", ...(b.mode === "gallery" ? [] : b.rows.flat())])])].filter((w) => w.trim());
  const missing = wanted.filter((w) => !have.has(norm(w)) && !have.has(norm(w.replaceAll(",", ""))));
  for (const [name, v] of Object.entries(board.figures || {})) for (const basis of ["actual", "target"] as const) if (v?.[basis] !== undefined && !have.has(`${METRICS[indicators.indexOf(name)]?.key}|${basis}|${v[basis]}`)) missing.push(`${name} ${basis}`);
  return { texts: wanted.length, missing: [...new Set(missing)] };
}
/** Width and height from the first 30 bytes of a WebP file. */
export function webpSize(hex: string): { width: number; height: number } {
  const b = (hex.match(/../g) || []).map((x) => parseInt(x, 16)), kind = String.fromCharCode(...b.slice(12, 16));
  if (kind === "VP8X") return { width: 1 + b[24] + (b[25] << 8) + (b[26] << 16), height: 1 + b[27] + (b[28] << 8) + (b[29] << 16) };
  if (kind === "VP8 ") return { width: (b[26] | (b[27] << 8)) & 0x3fff, height: (b[28] | (b[29] << 8)) & 0x3fff };
  if (kind === "VP8L") { const n = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24); return { width: (n & 0x3fff) + 1, height: ((n >>> 14) & 0x3fff) + 1 }; }
  return { width: 0, height: 0 };
}
