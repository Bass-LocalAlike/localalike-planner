// Spreadsheet engine for Marketing Direction tables. Formulas are parsed, never evaluated as code.
// A stored formula names cells by column and row identifiers ({col:row}), so moving or sorting rows never changes what
// it reads. People see and type the usual A1 form.
import { type Cell, type Column, type Dataset, type Row, formatNumber } from "./model";

export const colName = (i: number): string => (i >= 26 ? colName(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
const colIndex = (s: string) => [...s.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export const isFormula = (v: Cell | undefined): v is string => typeof v === "string" && v.startsWith("=");
/** "=SUM(B1:B3)" as typed → "=SUM({c2:r1}:{c2:r3})" as stored. A reference outside the table becomes #REF!. */
export function toStored(input: string, d: Pick<Dataset, "columns" | "rows">) {
  return input.replace(/"[^"]*"|(?<![A-Za-z0-9_{:])\$?([A-Za-z]{1,2})\$?([0-9]{1,5})(?![A-Za-z0-9_(])|:\$?([A-Za-z]{1,2})\$?([0-9]{1,5})(?![A-Za-z0-9_(])/g, (m, c, r, c2, r2) => {
    if (m[0] === '"') return m;
    const col = d.columns[colIndex(c ?? c2)], row = d.rows[Number(r ?? r2) - 1];
    return (c2 ? ":" : "") + (col && row ? `{${col.id}:${row.id}}` : "#REF!");
  });
}
export function toShown(stored: string, d: Pick<Dataset, "columns" | "rows">) {
  const cols = new Map(d.columns.map((c, i) => [c.id, colName(i)])), rows = new Map(d.rows.map((r, i) => [r.id, i + 1]));
  return stored.replace(/\{([\w-]+):([\w-]+)\}/g, (_, c, r) => cols.has(c) && rows.has(r) ? cols.get(c)! + rows.get(r) : "#REF!");
}

type Num = number | null; // null = empty cell. An empty cell is skipped by functions and never counted as zero.
type Val = Num | string | boolean;
class SheetError extends Error {}
const FUNCTIONS = ["SUM", "AVERAGE", "MIN", "MAX", "COUNT", "ROUND", "ABS", "IF", "PCTCHANGE", "AND", "OR", "NOT"];
type Token = { t: "n" | "s" | "id" | "ref" | "op"; v: string };
function tokens(src: string): Token[] {
  if (src.includes("#REF!")) throw new SheetError("#REF!");
  const out: Token[] = [], re = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|"([^"]*)"|\{([\w-]+:[\w-]+)\}|([A-Za-z]+)|(<=|>=|<>|[-+*/^%(),:<>=&]))/y;
  let i = 0;
  while (i < src.length) {
    if (!src.slice(i).trim()) break;
    re.lastIndex = i; const m = re.exec(src);
    if (!m) throw new SheetError("#ERROR!");
    i = re.lastIndex;
    out.push(m[1] !== undefined ? { t: "n", v: m[1] } : m[2] !== undefined ? { t: "s", v: m[2] } : m[3] ? { t: "ref", v: m[3] } : m[4] ? { t: "id", v: m[4].toUpperCase() } : { t: "op", v: m[5] });
    if (out.length > 2000) throw new SheetError("#ERROR!");
  }
  return out;
}
export type Computed = { value: Cell; error?: string };
/** Values of every formula cell, keyed "col:row". Circular references, bad references and divisions by zero are named errors. */
export function compute(d: Pick<Dataset, "columns" | "rows">): Map<string, Computed> {
  const done = new Map<string, Computed>(), busy = new Set<string>(), rows = new Map(d.rows.map((r, i) => [r.id, { r, i }])), cols = new Map(d.columns.map((c, i) => [c.id, i]));
  const read = (key: string): Val => {
    const [c, r] = key.split(":"), row = rows.get(r);
    if (!row || !cols.has(c)) throw new SheetError("#REF!");
    const raw = row.r.cells[c];
    if (!isFormula(raw)) return raw ?? null;
    const v = cell(key, raw);
    if (v.error) throw new SheetError(v.error);
    return v.value;
  };
  const range = (a: string, b: string): Val[] => {
    const [c1, r1] = a.split(":"), [c2, r2] = b.split(":"), x1 = cols.get(c1), x2 = cols.get(c2), y1 = rows.get(r1)?.i, y2 = rows.get(r2)?.i;
    if (x1 === undefined || x2 === undefined || y1 === undefined || y2 === undefined) throw new SheetError("#REF!");
    const out: Val[] = [];
    for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) out.push(read(d.columns[x].id + ":" + d.rows[y].id));
    return out;
  };
  const num = (v: Val): number => { if (typeof v === "number") return v; if (typeof v === "boolean") return v ? 1 : 0; if (v === null) throw new SheetError("–"); const n = Number(v.replaceAll(",", "")); if (!v.trim() || !Number.isFinite(n)) throw new SheetError("#VALUE!"); return n; };
  const evaluate = (src: string): Val => {
    const ts = tokens(src); let i = 0, depth = 0;
    const is = (v: string) => ts[i]?.t === "op" && ts[i].v === v, eat = (v: string) => { if (!is(v)) throw new SheetError("#ERROR!"); i++; };
    const compare = (): Val => { let a = concat(); while (ts[i]?.t === "op" && ["=", "<>", "<", ">", "<=", ">="].includes(ts[i].v)) { const op = ts[i++].v, b = concat(); if (op === "=") a = a === b; else if (op === "<>") a = a !== b; else { const x = num(a), y = num(b); a = op === "<" ? x < y : op === ">" ? x > y : op === "<=" ? x <= y : x >= y; } } return a; };
    const concat = (): Val => { let a = sum(); while (is("&")) { i++; const b = sum(); a = String(a ?? "") + String(b ?? ""); } return a; };
    const sum = (): Val => { let a = product(); while (is("+") || is("-")) { const op = ts[i++].v, b = product(); a = op === "+" ? num(a) + num(b) : num(a) - num(b); } return a; };
    const product = (): Val => { let a = power(); while (is("*") || is("/")) { const op = ts[i++].v, b = num(power()); if (op === "/" && b === 0) throw new SheetError("#DIV/0!"); a = op === "*" ? num(a) * b : num(a) / b; } return a; };
    const power = (): Val => { const a = unary(); if (!is("^")) return a; i++; return num(a) ** num(power()); };
    const unary = (): Val => { if (is("-")) { i++; return -num(unary()); } if (is("+")) { i++; return num(unary()); } let a = atom(); while (is("%")) { i++; a = num(a) / 100; } return a; };
    const args = () => { const out: { list: Val[]; range: boolean }[] = []; eat("("); if (!is(")")) for (;;) { if (ts[i]?.t === "ref" && ts[i + 1]?.v === ":" && ts[i + 2]?.t === "ref") { out.push({ list: range(ts[i].v, ts[i + 2].v), range: true }); i += 3; } else out.push({ list: [compare()], range: false }); if (is(",")) i++; else break; } eat(")"); return out; };
    const atom = (): Val => {
      if (++depth > 400) throw new SheetError("#ERROR!");
      const t = ts[i++];
      if (!t) throw new SheetError("#ERROR!");
      if (t.t === "n") return Number(t.v);
      if (t.t === "s") return t.v;
      if (t.t === "ref") return read(t.v);
      if (t.t === "op" && t.v === "(") { const v = compare(); eat(")"); return v; }
      if (t.t === "id" && (t.v === "TRUE" || t.v === "FALSE")) return t.v === "TRUE";
      if (t.t !== "id" || !FUNCTIONS.includes(t.v)) throw new SheetError("#NAME?");
      if (t.v === "IF") { // Only the chosen branch may fail, so IF(B1=0,"–",A1/B1) works.
        eat("("); const test = compare(); eat(","); const yes = test !== null && test !== false && test !== 0 && test !== "";
        const skip = () => { let n = 0; while (i < ts.length && !(n === 0 && (is(",") || is(")")))) { if (is("(")) n++; if (is(")")) n--; i++; } };
        let v: Val = null;
        if (yes) { v = compare(); if (is(",")) { i++; skip(); } } else { skip(); if (is(",")) { i++; v = compare(); } }
        eat(")"); return v;
      }
      const a = args(), flat = a.flatMap((x) => x.list), numbers = flat.filter((v): v is number => typeof v === "number");
      switch (t.v) {
        case "SUM": return numbers.length ? numbers.reduce((x, y) => x + y, 0) : null;
        case "AVERAGE": return numbers.length ? numbers.reduce((x, y) => x + y, 0) / numbers.length : null;
        case "MIN": return numbers.length ? numbers.reduce((x, y) => Math.min(x, y)) : null;
        case "MAX": return numbers.length ? numbers.reduce((x, y) => Math.max(x, y)) : null;
        case "COUNT": return numbers.length;
        case "ABS": return Math.abs(num(flat[0]));
        case "ROUND": { const p = 10 ** Math.max(0, Math.min(8, flat[1] === undefined ? 0 : num(flat[1]))); return Math.round(num(flat[0]) * p) / p; }
        case "PCTCHANGE": { const from = num(flat[0]), to = num(flat[1]); if (from === 0) throw new SheetError("–"); return ((to - from) / Math.abs(from)) * 100; }
        case "AND": return flat.every(Boolean);
        case "OR": return flat.some(Boolean);
        default: return !flat[0];
      }
    };
    const v = compare();
    if (i !== ts.length) throw new SheetError("#ERROR!");
    return v;
  };
  const cell = (key: string, raw: string): Computed => {
    const had = done.get(key); if (had) return had;
    if (busy.has(key)) throw new SheetError("#CYCLE!");
    if (busy.size > 1500) throw new SheetError("#ERROR!");
    busy.add(key);
    let out: Computed;
    try { const v = evaluate(raw.slice(1)); out = typeof v === "number" && !Number.isFinite(v) ? { value: null, error: "#ERROR!" } : { value: typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : typeof v === "number" ? Math.round(v * 1e10) / 1e10 : v }; }
    catch (e) { out = { value: null, error: e instanceof SheetError ? e.message : "#ERROR!" }; }
    busy.delete(key); done.set(key, out);
    return out;
  };
  for (const r of d.rows) for (const c of d.columns) { const raw = r.cells[c.id]; if (isFormula(raw)) cell(c.id + ":" + r.id, raw); }
  return done;
}
export const valueAt = (r: Row, c: Column, calc: Map<string, Computed>): Cell => { const raw = r.cells[c.id]; return isFormula(raw) ? calc.get(c.id + ":" + r.id)?.value ?? null : raw ?? null; };
/** A number a chart can plot, or null when there is none. Text such as "Unlabelled" stays missing, never zero. */
export const numberOf = (v: Cell): number | null => typeof v === "number" ? v : null;

export function formatCell(v: Cell | undefined, c: Column): string {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v !== "number") return v;
  if (c.kind === "currency") return formatNumber(v, c.currency || "THB", c.decimals ?? 0);
  if (c.kind === "percent") return v.toLocaleString("en-US", { minimumFractionDigits: c.decimals ?? 0, maximumFractionDigits: c.decimals ?? 2 }) + "%";
  return v.toLocaleString("en-US", c.decimals === undefined ? { maximumFractionDigits: 6 } : { minimumFractionDigits: c.decimals, maximumFractionDigits: c.decimals });
}
/** What someone typed → what is stored. Numbers are only recognised in number columns, so codes and phone numbers stay text. */
export function parseCell(input: string, c: Column, d: Pick<Dataset, "columns" | "rows">): Cell {
  const s = input.trim();
  if (!s) return null;
  if (s.startsWith("=")) return toStored(s, d);
  if (c.kind === "number" || c.kind === "currency" || c.kind === "percent") {
    const n = s.replace(/^(-?)\s*(?:฿|\$|€|£|THB|USD|EUR|GBP)\s*/i, "$1").replace(/\s*%$/, "").replace(/^\((.+)\)$/, "-$1");
    if (/^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(n)) return Number(n.replaceAll(",", ""));
  }
  if (c.kind === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(s)) { const m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(s); if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
  return s;
}
export function totals(d: Dataset, calc = compute(d), rows: Row[] = d.rows): Record<string, Cell> {
  const out: Record<string, Cell> = {};
  for (const c of d.columns) if (c.total) {
    const ns = rows.map((r) => numberOf(valueAt(r, c, calc))).filter((n): n is number => n !== null);
    out[c.id] = c.total === "count" ? ns.length : !ns.length ? null : c.total === "sum" ? Math.round(ns.reduce((a, b) => a + b, 0) * 1e8) / 1e8 : c.total === "average" ? ns.reduce((a, b) => a + b, 0) / ns.length : ns.reduce((a, b) => c.total === "min" ? Math.min(a, b) : Math.max(a, b));
  }
  return out;
}
export const ruleColor = (v: Cell, c: Column) => c.rules?.find((r) => { const n = Number(r.value), empty = v === null || v === ""; return r.op === "empty" ? empty : empty ? false : r.op === "contains" ? String(v).toLowerCase().includes(r.value.toLowerCase()) : r.op === "=" ? (typeof v === "number" ? v === n : v === r.value) : typeof v === "number" && (r.op === ">" ? v > n : v < n); })?.color;

// ---------- CSV and clipboard ----------
export function parseDelimited(src: string, sep?: string): string[][] {
  const s = src.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"), first = s.split("\n", 1)[0], d = sep || (first.includes("\t") ? "\t" : first.split(";").length > first.split(",").length ? ";" : ",");
  const rows: string[][] = [[]]; let cell = "", quoted = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += ch; }
    else if (ch === '"' && !cell) quoted = true;
    else if (ch === d) { rows.at(-1)!.push(cell); cell = ""; }
    else if (ch === "\n") { rows.at(-1)!.push(cell); cell = ""; rows.push([]); }
    else cell += ch;
  }
  rows.at(-1)!.push(cell);
  if (rows.at(-1)!.length === 1 && !rows.at(-1)![0]) rows.pop();
  return rows;
}
/** Text that a spreadsheet program would run as a formula is written with a leading apostrophe. Plain numbers are not touched. */
const safe = (s: string) => /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? "'" + s : s;
export function toCsv(d: Dataset): string {
  const calc = compute(d), q = (s: string) => /[",\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  return [d.columns.map((c) => q(safe(c.name))), ...d.rows.map((r) => d.columns.map((c) => { const v = valueAt(r, c, calc); return v === null ? "" : typeof v === "number" ? String(v) : q(safe(v)); }))].map((r) => r.join(",")).join("\r\n");
}
const id = (p: string, n: number) => p + n.toString(36) + Math.random().toString(36).slice(2, 7);
/** Rows of text → a dataset. A column becomes numeric only when every filled cell reads back exactly the same after formatting. */
export function fromRows(name: string, rows: string[][], header = true): Dataset {
  const width = Math.max(1, ...rows.map((r) => r.length)), head = header ? rows[0] || [] : [], body = header ? rows.slice(1) : rows;
  const columns: Column[] = Array.from({ length: width }, (_, i) => {
    const base: Column = { id: id("c", i), name: head[i] ?? (header ? "" : colName(i)), kind: "text" }, cells = body.map((r) => (r[i] ?? "").trim()).filter(Boolean);
    if (cells.length) for (const kind of ["number", "currency", "percent"] as const) {
      const places = Math.max(...cells.map((c) => (c.split(".")[1] || "").replace(/\D/g, "").length)), c: Column = { ...base, kind, ...(places ? { decimals: places } : {}), ...(kind === "currency" ? { currency: "THB" } : {}) };
      if (cells.every((x) => { const v = parseCell(x, c, { columns: [], rows: [] }); return typeof v === "number" && (formatCell(v, c) === x || String(v) === x); })) return c;
    }
    return base;
  });
  const d = { columns, rows: body.map((r, i): Row => ({ id: id("r", i), cells: {} })) };
  d.rows.forEach((row, i) => columns.forEach((c, j) => { const raw = body[i][j] ?? "", v = c.kind === "text" ? (raw.replace(/^'(?=[=+\-@])/, "") || null) : parseCell(raw, c, d); if (v !== null) row.cells[c.id] = v; }));
  return { name, ...d, source: { type: "manual", verification: "unverified" }, sensitive: false };
}
/** Pastes a block at a cell, adding rows and columns when the block is larger than the table. */
export function pasteBlock(d: Dataset, col: number, row: number, block: string[][]): Dataset {
  const width = Math.max(...block.map((r) => r.length)), columns = [...d.columns], rows = d.rows.map((r) => ({ ...r, cells: { ...r.cells } }));
  while (columns.length < Math.min(60, col + width)) columns.push({ id: id("c", columns.length), name: colName(columns.length), kind: "text" });
  while (rows.length < Math.min(5000, row + block.length)) rows.push({ id: id("r", rows.length), cells: {} });
  const next = { ...d, columns, rows };
  block.forEach((line, y) => line.forEach((v, x) => { const c = columns[col + x], r = rows[row + y]; if (!c || !r) return; const parsed = parseCell(v, c, next); if (parsed === null) delete r.cells[c.id]; else r.cells[c.id] = parsed; }));
  return next;
}
export const blankRow = (): Row => ({ id: id("r", 0), cells: {} });
export const blankColumn = (name: string): Column => ({ id: id("c", 0), name, kind: "text" });
export const move = <T,>(list: T[], from: number, to: number) => { const out = [...list]; out.splice(to, 0, ...out.splice(from, 1)); return out; };
