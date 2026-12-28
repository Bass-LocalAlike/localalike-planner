"use client";
// A chart opened large: the same chart, its numbers as a table, and both as files.
import { useRef, useState } from "react";
import { Download, ImageDown } from "lucide-react";
import type { Component, Dataset } from "@/lib/marketing-direction/workspace/model";
import { toCsv } from "@/lib/marketing-direction/workspace/sheet";
import Chart from "./chart";
import { Modal } from "./dialogs";
import Sheet, { download } from "./sheet-view";

const LOOK = ["fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "opacity", "fill-opacity", "stroke-opacity", "font-size", "font-family", "font-weight", "text-anchor", "dominant-baseline"];
/** Draws the chart on a canvas with its title and legend. Colours are read from the screen, so the picture matches the theme. */
async function picture(root: HTMLElement, title: string): Promise<Blob | null> {
  const svg = root.querySelector<SVGSVGElement>(".mdx-plot svg"); if (!svg) return null;
  const box = svg.getBoundingClientRect(), copy = svg.cloneNode(true) as SVGSVGElement, from = [svg, ...svg.querySelectorAll("*")], to = [copy, ...copy.querySelectorAll("*")], paper = getComputedStyle(root), ink = paper.color, back = getComputedStyle(root.closest("[role=dialog]") || root).backgroundColor;
  from.forEach((e, i) => { const s = getComputedStyle(e); (to[i] as SVGElement).setAttribute("style", LOOK.map((k) => `${k}:${s.getPropertyValue(k)}`).join(";")); });
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg"); copy.setAttribute("width", String(box.width)); copy.setAttribute("height", String(box.height));
  const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy)); await img.decode();
  const keys = [...root.querySelectorAll<HTMLElement>(".mdx-legend li")].map((l) => ({ color: getComputedStyle(l.querySelector("i")!).backgroundColor, text: [...l.childNodes].map((n) => (n as HTMLElement).innerText || n.textContent || "").map((x) => x.trim()).filter(Boolean).join("  ") }));
  const pad = 28, w = Math.max(480, box.width + pad * 2), canvas = document.createElement("canvas"), g = canvas.getContext("2d")!, font = `${paper.fontFamily}`, lines: { x: number; y: number; k: (typeof keys)[number] }[] = []; let x = pad, y = 0; g.font = `14px ${font}`;
  for (const k of keys) { const n = g.measureText(k.text).width + 40; if (x + n > w - pad && x > pad) { x = pad; y += 24; } lines.push({ x, y, k }); x += n; }
  const top = 66, end = top + box.height + 24, h = end + (keys.length ? y + 34 : 0); canvas.width = w * 2; canvas.height = h * 2; g.scale(2, 2); g.fillStyle = back === "rgba(0, 0, 0, 0)" ? "#fff" : back; g.fillRect(0, 0, w, h); g.fillStyle = ink; g.font = `700 20px Manrope,Prompt,${font}`; g.fillText(title, pad, 42, w - pad * 2); g.drawImage(img, (w - box.width) / 2, top, box.width, box.height); g.font = `14px ${font}`;
  for (const l of lines) { g.fillStyle = l.k.color; g.fillRect(l.x, end + l.y, 11, 11); g.fillStyle = ink; g.fillText(l.k.text, l.x + 18, end + l.y + 11); }
  return new Promise((r) => canvas.toBlob(r, "image/png"));
}
export default function ChartView({ c, data, title, onClose }: { c: Component; data: Dataset; title: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null), [note, setNote] = useState(""), file = title.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "Chart";
  const save = async () => { setNote(""); try { const b = box.current && await picture(box.current, title); if (!b) { setNote("This chart is a table, so it downloads as CSV."); return; } const a = document.createElement("a"), u = URL.createObjectURL(b); a.href = u; a.download = file + ".png"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); } catch { setNote("The picture was not made. Try again."); } };
  return <Modal title={title} wide onClose={onClose}><div ref={box}><Chart type={c.type} content={c.content} data={data} title={title} height={Math.min(480, Math.round(innerHeight * 0.48))} /></div>
    <div className="mdx-row">{c.type !== "heatmap" && <button type="button" className="mdx-btn" onClick={() => void save()}><ImageDown size={15} />Download image</button>}<button type="button" className="mdx-btn" onClick={() => download(file + ".csv", "\uFEFF" + toCsv(data), "text/csv;charset=utf-8")}><Download size={15} />Download numbers</button>{note && <span role="status" className="mdx-muted">{note}</span>}</div>
    <Sheet data={data} name={data.name} rows={8} still />{c.note && <p className="mdx-muted">{c.note}</p>}</Modal>;
}
