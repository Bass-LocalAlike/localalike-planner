"use client";
// Blocks that read Products & Pricing. The plan stores only which figure or product to show. The numbers come from the
// pricing service each time, with the viewer's own access, so nothing is copied here and nothing can go out of date.
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Lock } from "lucide-react";
import type { Component, Content } from "@/lib/marketing-direction/workspace/model";
import { COMMERCIAL } from "@/lib/marketing-direction/workspace/registry";
import { fromRows } from "@/lib/marketing-direction/workspace/sheet";
import { currentPrice, type Caps, type Price, type Product, type ProjectCost, type Quote, type Rec, type Variant } from "@/lib/pricing/model";
import { change, metrics, months, rangeOf, type Metrics } from "@/lib/pricing/reports";
import Chart from "./chart";

type Data = { can: Caps; today: string; records: Rec[] };
type State = { data?: Data; error?: string; locked?: boolean };
let kept: { at: number; job: Promise<State> } | null = null;
const load = () => { if (!kept || Date.now() - kept.at > 60_000) kept = { at: Date.now(), job: fetch("/api/pricing").then(async (r): Promise<State> => r.ok ? { data: await r.json() as Data } : r.status === 403 || r.status === 401 ? { locked: true } : { error: "Products & Pricing could not be read." }).catch((): State => ({ error: "Products & Pricing could not be read." })).then((s) => { if (s.error) kept = null; return s; }) }; return kept.job; };
export function useCommercial() { const [state, setState] = useState<State | null>(null); useEffect(() => { let on = true; void load().then((s) => { if (on) setState(s); }); return () => { on = false; }; }, []); return state; }
const pick = <T,>(d: Data, kind: Rec["kind"]) => d.records.filter((r) => r.kind === kind && r.status !== "archived") as Rec<T>[];
const num = (n: number | null, u: string) => n === null ? "–" : u === "%" ? `${n.toFixed(1)}%` : `${u === "THB" ? "THB " : ""}${n.toLocaleString("en-US", { maximumFractionDigits: u === "THB" ? 0 : 1 })}`;
/** A year without a costed trip has no figure. It is never shown as zero. */
const read = (m: Metrics, key: keyof Metrics) => !m.trips && !["quoted", "conversion"].includes(key) ? null : m[key] as number | null;
const Restricted = () => <span className="mdx-locked"><Lock size={15} />Restricted</span>;

export function ProductPick({ v, set, label }: { v: unknown; set: (v: unknown) => void; label: string }) {
  const s = useCommercial(), cur = v as { id: string; title: string } | undefined, all = s?.data ? pick<Product>(s.data, "product").sort((a, b) => a.name.localeCompare(b.name)) : [];
  return <select aria-label={label} value={cur?.id || ""} onChange={(e) => { const p = all.find((x) => x.id === e.target.value); set(p ? { id: p.id, title: p.name } : undefined); }}><option value="">{!s ? "Loading products" : s.locked ? "You cannot open products" : s.error || (all.length ? "Choose a product" : "No products yet")}</option>{cur && !all.some((p) => p.id === cur.id) && <option value={cur.id}>{cur.title}</option>}{all.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>;
}

export default function Commercial({ c, year, set, still }: { c: Component; year: number; set?: (p: Content) => void; still?: boolean }) {
  const s = useCommercial(), x = c.content;
  const chooser = set && c.type !== "commercial-product" && <select aria-label="Figure" value={String(x.measure || "")} onChange={(e) => set({ measure: e.target.value })}>{COMMERCIAL.filter((m) => c.type === "commercial-metric" || m.monthly).map((m) => <option key={m.label}>{m.label}</option>)}</select>;
  const product = set && c.type === "commercial-product" && <ProductPick v={x.product} set={(v) => set({ product: v })} label="Product" />;
  if (!s) return <span className="mdx-skel" style={{ height: c.type === "commercial-chart" ? 240 : 70 }} />;
  if (s.locked) return <Restricted />;
  if (!s.data) return <p className="mdx-none">{s.error}</p>;
  const d = s.data, open = (href: string) => still ? null : <a className="mdx-link" href={href} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>Open in Products &amp; Pricing<ExternalLink size={13} /></a>;
  if (c.type === "commercial-product") {
    const ref = x.product as { id: string; title: string } | undefined, p = pick<Product>(d, "product").find((r) => r.id === ref?.id);
    if (!p) return <div className="mdx-kpi">{product}<p className="mdx-none">{ref ? `${ref.title} is not available. It may be archived.` : "Choose a product to show its current price."}</p></div>;
    const vs = pick<Variant>(d, "variant").filter((v) => v.parent === p.id), prices = pick<Price>(d, "price"), from = vs.flatMap((v) => { const q = currentPrice(prices, v.id, "fit", d.today) || currentPrice(prices, v.id, "dmc", d.today); return q ? Object.values(q.data.prices) : []; });
    return <div className="mdx-kpi">{product}{!set && <strong className="mdx-pname">{p.name}</strong>}<dl className="mdx-facts">{([["Price from", from.length ? num(Math.min(...from), "THB") : "–"], ["Length", p.data.days ? `${p.data.days} ${p.data.days === 1 ? "day" : "days"}` : "–"], ["Region", p.data.region || "–"], ["Options", String(vs.length)]]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>{open(`/products-pricing?view=products&product=${encodeURIComponent(p.id)}`)}</div>;
  }
  const m = COMMERCIAL.find((q) => q.label === x.measure) || COMMERCIAL[0], projects = pick<ProjectCost>(d, "project"), quotes = pick<Quote>(d, "quote"), area = ["quoted", "conversion"].includes(m.key) ? "quotes" : "projects";
  if (d.can[area] === "none" || (m.profit && d.can.profit === "none")) return <div className="mdx-kpi">{chooser}<Restricted /></div>;
  if (c.type === "commercial-chart") {
    const rows = months(projects, quotes, [year - 1, year], m.key as "net"), used = [year - 1, year].filter((y) => rows.some((r) => r[String(y)] !== null));
    return <div className="mdx-kpi">{chooser}{used.length ? <Chart type={used.length > 1 ? "grouped" : "bar"} content={{ legend: true, labels: false, sort: "as entered", ...(m.unit === "THB" && { unit: "THB" }) }} data={fromRows(m.label, [["Month", ...used.map(String)], ...rows.map((r) => [["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][r.month - 1], ...used.map((y) => String(r[String(y)] ?? ""))])])} title={c.title || m.label} height={c.layout.height || 260} still={still} /> : <p className="mdx-none">No costed trip starts in {year - 1} or {year} yet.</p>}{open("/products-pricing?view=reports")}</div>;
  }
  // The same days of both years while the plan's year is still running, so a part year is never set against a whole one.
  const part = d.today.startsWith(String(year)), span = { kind: part ? "ytd" as const : "year" as const, n: 1, from: "", to: "" }, now = read(metrics(projects, quotes, ...rangeOf(span, year, d.today)), m.key), was = read(metrics(projects, quotes, ...rangeOf(span, year - 1, d.today)), m.key), g = change(was, now), up = (g.diff ?? 0) > 0, good = up !== (m.key === "cost");
  return <div className="mdx-kpi">{chooser || <span className="mdx-klabel">{m.label}</span>}<strong>{num(now, m.unit)}</strong>{g.diff !== null && g.diff !== 0 && <span className={"mdx-delta " + (good ? "is-good" : "is-bad")}>{up ? <ArrowUp size={13} /> : <ArrowDown size={13} />}{m.unit === "%" ? `${Math.abs(g.diff).toFixed(1)} points` : `${Math.abs(g.pct ?? 0).toFixed(1)}%`} on {year - 1}</span>}<small>{year}{part ? " to date" : ""}, by trip start date</small>{open("/products-pricing?view=reports")}</div>;
}
