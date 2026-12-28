"use client";
// Presentation mode. Slides are the same live components, regrouped to fit a screen; long ones continue on the next slide.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight } from "@/components/ui/chevron";
import { List, Maximize, NotebookText, Printer, X } from "lucide-react";
import type { Component, Content, Dataset, Row } from "@/lib/marketing-direction/workspace/model";
import { filled, get as definition } from "@/lib/marketing-direction/workspace/registry";
import { compute, totals, valueAt } from "@/lib/marketing-direction/workspace/sheet";
import type { Doc, Workspace } from "./state";
import { Block, type Env, EnvContext } from "./blocks";

type Piece = { id: string; c: Component; data?: Dataset; weight: number; kids?: Piece[] };
type Slide = { key: string; section: string; top: string; title: string; intro?: string; cover?: boolean; pieces: Piece[]; notes: string[]; part?: string };
/** Splits long content by whole items or rows. Nothing is dropped or cut. */
export function split(c: Component, data?: Dataset): { c: Component; data?: Dataset }[] {
  const items = c.content.items as Content[] | undefined, view = definition(c.type).view, max = { cards: 6, records: 6, steps: 6, gallery: 6, masonry: 6, logos: 12, refs: 3, verdict: 4, timeline: 6, tracker: 8, roadmap: 7, summary: 8, scorecard: 8, breakdown: 7, accordion: 4, palette: 8, type: 3, risk: 6, downloads: 7, links: 7, notes: 5, decision: 7, okr: 5, funnel: 5 }[view], by = <T,>(l: T[], n: number) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n)), titled = (n: number, i: number) => ({ ...c, title: n > 1 && c.title ? `${c.title} (${i + 1} of ${n})` : c.title, note: i === n - 1 ? c.note : "" });
  // Formulas and totals are worked out on the whole table first, so a part never recalculates from its own rows.
  if (view === "table" && data && data.rows.length > 11) {
    const calc = compute(data), sum = totals(data, calc), columns = data.columns.map((x) => ({ ...x, total: undefined })), rows: Row[] = data.rows.map((r) => ({ id: r.id, cells: Object.fromEntries(data.columns.map((x) => [x.id, calc.get(x.id + ":" + r.id)?.error || valueAt(r, x, calc)])) }));
    if (data.columns.some((x) => x.total)) rows.push({ id: "total", cells: Object.fromEntries(data.columns.map((x, i) => [x.id, x.total ? sum[x.id] ?? null : i ? null : "Total"])) });
    const parts = by(rows, 11); return parts.map((part, i) => ({ c: titled(parts.length, i), data: { ...data, columns, rows: part, groupBy: undefined } }));
  }
  if (view === "gallery" && items && items.length > 6 || (max && items && items.length > max)) { const parts = by(items!, max!); return parts.map((p, i) => ({ c: { ...titled(parts.length, i), content: { ...c.content, items: p } }, data })); }
  if (view === "carousel" && items) { const parts = by(items, 3); return parts.map((p, i) => ({ c: { ...titled(parts.length, i), type: "gallery", content: { items: p } } })); }
  if (view === "list") { const l = (c.content.lines as string[]) || []; if (l.length > 9) { const parts = by(l, 9); return parts.map((p, i) => ({ c: { ...titled(parts.length, i), content: { ...c.content, lines: p } } })); } }
  if (view === "rich" && String(c.content.text || "").length > 900) { const parts: string[] = [""]; for (const p of String(c.content.text).split(/\n{2,}/).flatMap((x) => x.length > 900 ? x.match(/[\s\S]{1,850}(?:\s|$)/g) || [x] : [x])) if ((parts.at(-1)! + p).length > 900 && parts.at(-1)) parts.push(p); else parts[parts.length - 1] += (parts.at(-1) ? "\n\n" : "") + p; return parts.map((t, i) => ({ c: { ...titled(parts.length, i), content: { text: t } } })); }
  return [{ c, data }];
}
const weigh = (c: Component, d?: Dataset) => { const v = definition(c.type).view, n = ((c.content.items as unknown[]) || []).length; return c.type === "commercial-chart" ? 0.62 : v === "divider" ? 0.05 : v === "heading" ? 0.14 : ["kpi", "change", "yoy", "versus", "progress", "ring", "forecast"].includes(v) ? 0.34 : v === "highlight" || v === "callout" || v === "quote" ? 0.32 : v === "scorecard" ? (n > 4 ? 0.6 : 0.36) : v === "steps" ? 0.45 : v === "chart" ? (c.type === "sparkline" ? 0.3 : 0.62) : v === "cards" ? (n > 3 ? 0.8 : 0.45) : v === "rich" ? Math.min(1, 0.15 + String(c.content.text || "").length / 1100) : v === "table" ? Math.min(1, 0.22 + (d?.rows.length || 0) * 0.075) : 1; };
export function slides(w: Workspace, summary: boolean): Slide[] {
  const out: Slide[] = [], plan = w.plan();
  out.push({ key: "cover", section: "", top: "", title: plan?.body.title || "Marketing direction " + w.year, intro: [plan?.body.subtitle, plan?.body.label].filter(Boolean).join("\n"), cover: true, pieces: [], notes: [] });
  const walk = (s: Doc<"section">, top: string) => {
    if (s.body.hidden) return;
    const list = w.components(s.id).filter((c) => !c.body.hidden), data = (c: Component) => w.get<"dataset">(c.dataset)?.body, real = list.filter((c) => c.body.type === "group" ? w.components(s.id, c.id).some((k) => !k.body.hidden) : c.body.type !== "notes" && (filled(c.body, data(c.body)) || c.body.type === "heading")), use = summary ? real.filter((c) => ["Metrics", "Charts"].includes(definition(c.body.type).group) || ["highlight", "callout", "infocards", "pillars", "steps", "swot", "okr"].includes(c.body.type)).slice(0, 4) : real;
    const notes = list.filter((c) => c.body.type === "notes").flatMap((c) => ((c.body.content.items as Content[]) || []).map((i) => String(i.text || "")).filter(Boolean)), at = out.length;
    let room = 0, row = 0, high = 0;
    for (const c of use) {
      const kids = c.body.type === "group" ? w.components(s.id, c.id).filter((k) => !k.body.hidden).map((k) => ({ id: k.id, c: k.body, data: data(k.body), weight: weigh(k.body, data(k.body)) })) : undefined;
      for (const p of kids ? [{ c: c.body, data: undefined }] : split(c.body, data(c.body))) {
        const weight = kids ? Math.min(1, Math.max(0.5, kids.reduce((n, k) => n + (k.weight * k.c.layout.span) / 12, 0))) : weigh(p.c, p.data), span = p.c.layout.span, wrap = row + span > 12, next = wrap ? room + high : room, height = wrap ? weight : Math.max(high, weight);
        if (out.length === at || next + height > 1.02) { out.push({ key: c.id + "-" + out.length, section: s.id, top, title: s.body.name, intro: out.length === at ? s.body.intro : undefined, pieces: [], notes }); room = out.length - 1 === at && s.body.intro ? 0.1 : 0; row = span; high = weight; } else if (wrap) { room += high; row = span; high = weight; } else { row += span; high = height; }
        out.at(-1)!.pieces.push({ id: c.id, c: p.c, data: p.data, weight, kids });
      }
    }
    if (out.length === at && s.body.intro && !s.body.parent) out.push({ key: s.id, section: s.id, top, title: s.body.name, intro: s.body.intro, pieces: [], notes });
    const n = out.length - at; if (n > 1) for (let i = 0; i < n; i++) out[at + i].part = `${i + 1} of ${n}`;
    for (const k of w.sections(s.id)) walk(k, top);
  };
  for (const s of w.sections("")) walk(s, s.id);
  return out;
}
/** Scales a slide down only when its content is taller than the screen, so nothing is ever clipped. */
function Page({ s, env, print }: { s: Slide; env: Env; print?: boolean }) {
  const box = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null), [k, setK] = useState(1);
  useLayoutEffect(() => { const fit = () => { const a = box.current, b = inner.current; if (!a || !b) return; let q = print ? 1 : Math.max(1, Math.min(1.6, a.clientWidth / 1080)); b.style.transform = "none"; b.style.width = 100 / q + "%"; for (let i = 0; i < 10; i++) { const h = b.scrollHeight * q; if (h <= a.clientHeight + 1 || q <= 0.3) break; q = Math.max(0.3, q * Math.min(0.96, Math.sqrt(a.clientHeight / h))); b.style.width = 100 / q + "%"; } b.style.transform = q !== 1 ? `scale(${q})` : "none"; setK(q); }; fit(); const o = new ResizeObserver(fit); if (box.current) o.observe(box.current); const t = [250, 900].map((ms) => setTimeout(fit, ms)); return () => { o.disconnect(); t.forEach(clearTimeout); }; }, [s, print]);
  if (s.cover) return <article className="mdx-slide is-cover"><h1>{s.title}</h1>{s.intro?.split("\n").map((t, i) => <p key={i}>{t}</p>)}<strong>{env.w.year}</strong></article>;
  return <article className="mdx-slide"><header><h2>{s.title}</h2>{s.part && <span>{s.part}</span>}{s.intro && <p>{s.intro}</p>}</header><div ref={box} className="mdx-slidebox" data-scale={k}><div ref={inner} className="mdx-canvas is-slide">{s.pieces.map((p, i) => <div key={p.id + i} className="mdx-cell" style={{ gridColumn: `span ${p.c.layout.span}` }}><Block c={p.c} data={p.data}>{p.kids && <div className="mdx-canvas is-group">{p.kids.map((q) => <div key={q.id} className="mdx-cell" style={{ gridColumn: `span ${q.c.layout.span}` }}><Block c={q.c} data={q.data} /></div>)}</div>}</Block></div>)}</div></div></article>;
}
export default function Present({ w, env, from, onClose }: { w: Workspace; env: Env; from: string; onClose: (section: string) => void }) {
  const [summary, setSummary] = useState(false), list = useMemo(() => slides(w, summary), [w, summary, w.stamp()]), [at, setAt] = useState(() => Math.max(0, list.findIndex((s) => s.top === from || s.section === from))), [outline, setOutline] = useState(false), [notes, setNotes] = useState(false), [print, setPrint] = useState(false), root = useRef<HTMLDivElement>(null), s = list[Math.min(at, list.length - 1)], go = (d: number) => setAt((n) => Math.max(0, Math.min(list.length - 1, n + d))), still = { ...env, still: true, pick: undefined };
  const exit = () => { if (document.fullscreenElement) void document.exitFullscreen(); onClose(s.top || from); };
  useEffect(() => { root.current?.focus(); document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest("input,select,textarea,[role=dialog]:not(.mdx-present)")) return; const f: Record<string, () => void> = { ArrowRight: () => go(1), PageDown: () => go(1), " ": () => go(1), ArrowLeft: () => go(-1), PageUp: () => go(-1), Home: () => setAt(0), End: () => setAt(list.length - 1), Escape: exit, o: () => setOutline((v) => !v), n: () => setNotes((v) => !v), f: () => void root.current?.requestFullscreen?.() }; if (f[e.key] && !((e.target as HTMLElement).closest("button,summary,[role=grid]") && e.key === " ")) { e.preventDefault(); f[e.key](); } }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); });
  useEffect(() => { if (!print) return; const done = () => setPrint(false); addEventListener("afterprint", done); const t = setTimeout(() => window.print(), 1600); return () => { clearTimeout(t); removeEventListener("afterprint", done); }; }, [print]);
  return createPortal(<EnvContext.Provider value={still}><div ref={root} tabIndex={-1} className="mdx-present mdx" role="dialog" aria-modal="true" aria-label={`Presentation of ${w.year}`}>
    <div className="mdx-stage" aria-live="polite">{outline && <nav className="mdx-outline" aria-label="Slides">{list.map((x, i) => (i === 0 || list[i - 1].section !== x.section) && <button key={x.key} type="button" aria-current={x.section === s.section} className={x.section !== x.top ? "is-sub" : ""} onClick={() => setAt(i)}><span>{x.cover ? "Cover" : x.title}</span><small>{i + 1}</small></button>)}</nav>}<div className="mdx-slidewrap" key={s.key}><Page s={s} env={still} /></div>{notes && <aside className="mdx-presnotes" aria-label="Presenter notes"><h3>Notes</h3>{s.notes.length ? s.notes.map((n, i) => <p key={i}>{n}</p>) : <p>Add a Notes component to this section. It shows here and never on the slide.</p>}</aside>}</div>
    <footer className="mdx-presbar"><button type="button" className="mdx-icon" aria-label="Slide list" title="Slide list (O)" aria-pressed={outline} onClick={() => setOutline(!outline)}><List size={17} /></button><button type="button" className="mdx-icon" aria-label="Presenter notes" title="Presenter notes (N)" aria-pressed={notes} onClick={() => setNotes(!notes)}><NotebookText size={17} /></button><label className="mdx-check"><input type="checkbox" checked={summary} onChange={(e) => { setSummary(e.target.checked); setAt(0); }} />Summary</label><i className="mdx-gap" /><button type="button" className="mdx-icon" aria-label="Previous slide" disabled={!at} onClick={() => go(-1)}><ChevronLeft size={19} /></button><span className="mdx-count">{Math.min(at, list.length - 1) + 1} / {list.length}</span><button type="button" className="mdx-icon" aria-label="Next slide" disabled={at >= list.length - 1} onClick={() => go(1)}><ChevronRight size={19} /></button><i className="mdx-gap" /><button type="button" className="mdx-icon" aria-label="Print or save as PDF" title="Print or save as PDF" onClick={() => setPrint(true)}><Printer size={17} /></button><button type="button" className="mdx-icon" aria-label="Full screen" title="Full screen (F)" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen?.())}><Maximize size={16} /></button><button type="button" className="mdx-btn" onClick={exit}><X size={15} />Close</button></footer>
    {print && createPortal(<div className="mdx-print mdx">{list.map((x) => <Page key={x.key} s={x} env={still} print />)}</div>, document.body)}
  </div></EnvContext.Provider>, document.body);
}
