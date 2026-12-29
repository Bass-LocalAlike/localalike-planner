// Reads an .xlsx in the browser (or Node) without a library: values, formulas and errors, exactly as saved.
export type Cell = { v: string | number | boolean | null; f?: string; e?: boolean };
export type SheetData = { name: string; hidden: boolean; cells: Record<string, Cell>; merges: number; hiddenRows: number; hiddenColumns: number; notes: number };
export type Book = { sheets: SheetData[]; names: number };

const LIMIT = 60e6;
async function unzip(buffer: ArrayBuffer): Promise<Map<string, () => Promise<string>>> {
  const b = new Uint8Array(buffer), d = new DataView(buffer); let end = b.length - 22; while (end >= 0 && d.getUint32(end, true) !== 0x06054b50) end--; if (end < 0) throw new Error("This is not an Excel file.");
  const out = new Map<string, () => Promise<string>>(), count = d.getUint16(end + 10, true); let p = d.getUint32(end + 16, true);
  for (let i = 0; i < count; i++) {
    if (d.getUint32(p, true) !== 0x02014b50) throw new Error("This Excel file is damaged.");
    const method = d.getUint16(p + 10, true), packed = d.getUint32(p + 20, true), size = d.getUint32(p + 24, true), n = d.getUint16(p + 28, true), x = d.getUint16(p + 30, true), c = d.getUint16(p + 32, true), at = d.getUint32(p + 42, true), name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + n)); p += 46 + n + x + c;
    out.set(name, async () => { if (size > LIMIT) throw new Error("This file is too large."); const start = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true), raw = b.subarray(start, start + packed); if (!method) return new TextDecoder().decode(raw); return new Response(new Blob([raw as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text(); });
  }
  return out;
}
const plain = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&apos;", "'").replaceAll("&amp;", "&");
const attr = (s: string, k: string) => { const m = new RegExp(`(?:^|\\s)${k}="([^"]*)"`).exec(s); return m ? plain(m[1]) : undefined; };
const texts = (s: string) => [...s.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => plain(m[1])).join("");
export const colNumber = (c: string) => [...c].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0);
export const colLetter = (n: number) => { let s = ""; while (n > 0) { s = String.fromCharCode(65 + ((n - 1) % 26)) + s; n = Math.floor((n - 1) / 26); } return s; };
/** Moves the relative references of a shared formula, leaving quoted text and $ references alone. */
export const shift = (f: string, dc: number, dr: number) => f.split(/("[^"]*")/).map((part, i) => i % 2 ? part : part.replace(/(\$?)\b([A-Z]{1,3})(\$?)(\d+)\b(?!\()/g, (_, a, c, b, r) => a + (a ? c : colLetter(colNumber(c) + dc)) + b + (b ? r : String(+r + dr)))).join("");

export async function readBook(buffer: ArrayBuffer): Promise<Book> {
  const z = await unzip(buffer), get = async (n: string) => (await z.get(n)?.()) || "", wb = await get("xl/workbook.xml"); if (!wb) throw new Error("This is not an Excel file.");
  const rels = new Map([...(await get("xl/_rels/workbook.xml.rels")).matchAll(/<Relationship\s([^>]*)\/?>/g)].map((m) => [attr(m[1], "Id"), attr(m[1], "Target")] as const)), strings = [...(await get("xl/sharedStrings.xml")).matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((m) => texts(m[1] || "")), sheets: SheetData[] = [];
  for (const m of wb.matchAll(/<sheet\s([^>]*?)\/?>/g)) {
    const path = "xl/" + (rels.get(attr(m[1], "r:id")) || "").replace(/^\/?(xl\/)?/, ""), x = await get(path), cells: Record<string, Cell> = {}, shared = new Map<string, { at: string; f: string }>();
    for (const c of x.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(c[1], "r")!, t = attr(c[1], "t"), body = c[2] || "", fm = /<f([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/.exec(body), vm = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(body); let v: Cell["v"] = null, f = fm ? plain(fm[2] || "") : undefined;
      if (t === "inlineStr") v = texts(body); else if (vm) { const raw = plain(vm[1]); v = t === "s" ? strings[+raw] ?? "" : t === "b" ? raw === "1" : t === "str" || t === "e" ? raw : Number(raw); }
      if (fm && attr(fm[1], "t") === "shared") { const si = attr(fm[1], "si")!; if (f) shared.set(si, { at: ref, f }); else { const s = shared.get(si); if (s) { const a = /([A-Z]+)(\d+)/.exec(s.at)!, b = /([A-Z]+)(\d+)/.exec(ref)!; f = shift(s.f, colNumber(b[1]) - colNumber(a[1]), +b[2] - +a[2]); } } }
      if (v === null && f === undefined) continue;
      cells[ref] = { v, ...(f !== undefined ? { f } : {}), ...(typeof v === "string" && /^#(REF|DIV\/0|VALUE|N\/A|NAME|NUM|NULL)[!?]?$/.test(v) ? { e: true } : {}) };
    }
    sheets.push({ name: attr(m[1], "name")!, hidden: !!attr(m[1], "state") && attr(m[1], "state") !== "visible", cells, merges: [...x.matchAll(/<mergeCell\s/g)].length, hiddenRows: [...x.matchAll(/<row\s[^>]*hidden="(?:1|true)"/g)].length, hiddenColumns: [...x.matchAll(/<col\s[^>]*hidden="(?:1|true)"/g)].length, notes: [...(await get(path.replace("worksheets/", "worksheets/_rels/") + ".rels")).matchAll(/relationships\/comments"/g)].length });
  }
  return { sheets, names: [...wb.matchAll(/<definedName\s/g)].length };
}
