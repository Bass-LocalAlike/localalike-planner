// Year and period comparison. A figure is compared only with the same metric, unit and kind of period.
import { type Basis, type Metric, type Value, PERIODS } from "./model";

export type Point = { value: number | null; state: "recorded" | "missing" | "na" | "pending"; partial: boolean; from?: Value; why?: string };
export type Book = Map<string, Value>; // key: year|metric|period|basis
export const bookKey = (year: number, metric: string, period: string, basis: Basis) => [year, metric, period, basis].join("|");
/** T03 is January to March, added from the months only when every month has a figure. Nothing is estimated. */
export function point(book: Book, year: number, metric: string, period: string, basis: Basis): Point {
  if (period[0] === "T") {
    const months = PERIODS.filter((p) => p[0] === "M").slice(0, Number(period.slice(1))), all = months.map((m) => book.get(bookKey(year, metric, m, basis)));
    const gaps = all.filter((v) => !v || v.value === null).length;
    if (gaps) return { value: null, state: "missing", partial: false, why: gaps === months.length ? "No monthly figures" : `${gaps} of ${months.length} months missing` };
    return { value: all.reduce((n, v) => n + v!.value!, 0), state: "recorded", partial: all.some((v) => v!.partial) };
  }
  const v = book.get(bookKey(year, metric, period, basis));
  if (!v || (v.value === null && v.state === "recorded")) return { value: null, state: "missing", partial: false, from: v };
  return { value: v.value, state: v.state, partial: v.partial, from: v };
}
export type Delta = { diff: number | null; percent: number | null; why: string };
export function delta(a: Point, b: Point): Delta {
  if (a.state === "na" || b.state === "na") return { diff: null, percent: null, why: "Not applicable" };
  if (a.value === null || b.value === null) return { diff: null, percent: null, why: a.why || b.why || "A figure is missing" };
  const diff = Math.round((b.value - a.value) * 1e6) / 1e6;
  if (a.partial !== b.partial) return { diff, percent: null, why: "One period is incomplete" };
  return a.value === 0 ? { diff, percent: null, why: "The baseline is zero" } : { diff, percent: (diff / Math.abs(a.value)) * 100, why: "" };
}
/** Running totals make sense for amounts and counts. A rate cannot be added up. */
export const canSum = (m: Metric) => m.unit !== "%" && m.key !== "cac";
export const comparable = (a: Metric, b: Metric) => a.unit === b.unit;
