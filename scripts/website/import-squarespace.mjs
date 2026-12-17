// One-off importer: reads the public Squarespace site (www.localalike.com) and writes
// lib/website/seed.json, the starting content for the Planner-managed website.
// Run: node scripts/website/import-squarespace.mjs
// It only reads public pages. Re-running overwrites the seed file, not saved Planner content.
import { writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ORIGIN = "https://www.localalike.com";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "lib", "website", "seed.json");
const PAGES = [
  ["our-story", "Our Story", "about"],
  ["impacts", "Impacts", "about"],
  ["service", "Community Development", "community"],
  ["cherish-andaman", "Cherish Andaman", "community"],
  ["thaivibes", "Thai Vibes", "community"],
  ["bcaw", "Bangkok Climate Action Week: Banbat", "community"],
  ["food", "Food", "main"],
  ["goods", "Goods", "main"],
  ["work", "Work with Us", "about"],
  ["contact", "Contact Us", "about"],
];

// Logos, stickers and white-on-transparent artwork from the old layout: unreadable on the new white panels.
const DECORATIVE = /logo|sticker|white/i;
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", copy: "©" };
const decode = (text) => text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code) => {
  if (code[0] === "#") { const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : match; }
  return ENTITIES[code.toLowerCase()] ?? match;
});
const attr = (attrs, name) => { const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(attrs); return m ? decode(m[2] ?? m[3] ?? "") : ""; };
const absolute = (href) => { if (!href || href.startsWith("#") || /^javascript:/i.test(href)) return ""; if (/^(https?:|mailto:|tel:)/i.test(href)) return href; return href.startsWith("/") ? ORIGIN + href : ""; };
const tidy = (text) => text.replace(/[ \t\r\f\v]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
const strip = (html) => html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|noscript|svg|template|form|select|button)\b[\s\S]*?<\/\1>/gi, " ");

/** HTML to block list: headings, text (with **bold**, [links](url), "- " list lines), images, buttons. */
export function toBlocks(html) {
  const sections = [[]];
  let blocks = sections[0], open = null, loose = "", bold = 0, link = null;
  const push = (block) => { const last = blocks[blocks.length - 1]; if (block.type === "image" && sections.flat().some((b) => b.type === "image" && b.src === block.src)) return; if (block.type === "text" && last?.type === "text" && block.list && last.list) { last.text += "\n" + block.text; return; } blocks.push(block); };
  const flushLoose = () => { const text = tidy(loose); loose = ""; if (text.length > 1) push({ type: "text", text }); };
  const close = () => { if (!open) return; const text = tidy(open.text); if (text) push(open.kind === "h" ? { type: "heading", level: open.level, text: text.replace(/\*\*/g, "") } : open.kind === "li" ? { type: "text", text: "- " + text.replace(/\n+/g, " "), list: true } : { type: "text", text }); open = null; };
  const write = (text) => { if (open) open.text += text; else if (link) link.text += text; else loose += text; };
  const tokens = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/g;
  let m;
  while ((m = tokens.exec(html))) {
    if (m[4] !== undefined) { write(decode(m[4])); continue; }
    const closing = m[1] === "/", tag = m[2].toLowerCase(), attrs = m[3] || "";
    if (tag === "section" && !closing) { close(); flushLoose(); if (blocks.length) { blocks = []; sections.push(blocks); } continue; }
    if (/^h[1-6]$/.test(tag)) { if (closing) close(); else { close(); flushLoose(); open = { kind: "h", level: Math.min(4, Math.max(2, Number(tag[1]))), text: "" }; } continue; }
    if (tag === "p" || tag === "li" || tag === "blockquote") { if (closing) close(); else { close(); flushLoose(); open = { kind: tag === "li" ? "li" : "p", text: "" }; } continue; }
    if (tag === "br") { write("\n"); continue; }
    if (tag === "strong" || tag === "b") { if (open?.kind === "p" || open?.kind === "li") { if (closing ? bold-- === 1 : bold++ === 0) open.text += "**"; } continue; }
    if (tag === "img") { const src = attr(attrs, "data-src") || attr(attrs, "data-image") || attr(attrs, "src"); if (/^https:\/\//.test(src) && !/\.(svg|gif)(\?|$)/i.test(src) && !DECORATIVE.test(decodeURIComponent(src.split("/").pop() || ""))) { close(); flushLoose(); push({ type: "image", src: src.split("?")[0], alt: attr(attrs, "alt").slice(0, 300) }); } continue; }
    if (tag === "a") {
      if (!closing) { const href = absolute(attr(attrs, "href")); if (open) { if (href) { open.linkAt = open.text.length; open.href = href; } } else { flushLoose(); link = { href, text: "" }; } }
      else if (open && open.href !== undefined) { const label = open.text.slice(open.linkAt).trim(); if (label) open.text = open.text.slice(0, open.linkAt) + `[${label.replace(/[\[\]]/g, "")}](${open.href})`; delete open.href; delete open.linkAt; }
      else if (link) { const label = tidy(link.text).replace(/\n+/g, " "); if (label && link.href && label.length <= 80) push({ type: "button", label, href: link.href }); else if (label) loose += label + "\n"; link = null; }
      continue;
    }
    if (["div", "ul", "ol", "tr", "table", "article", "header", "footer", "figure", "figcaption", "details", "summary", "td", "th"].includes(tag)) { if (open?.kind !== "h" && tag !== "td" && tag !== "th") close(); if (!open) loose += "\n\n"; }
  }
  close(); flushLoose();
  const clean = (text) => text.replace(/^!DOCTYPE html>\s*/i, "").replace(/\*\*\s*([^*\n]+?)\s*\*\*/g, "**$1** ").replace(/\*\*\s*\*\*/g, "").replace(/ +\n/g, "\n").replace(/ {2,}/g, " ").trim();
  return sections.map((list) => list.map((b) => { const { list: _list, ...rest } = b; if (rest.type === "text") rest.text = clean(rest.text); if (rest.type === "heading") rest.text = rest.text.replace(/\s+/g, " ").trim(); return rest; }).filter((b) => (b.type !== "text" && b.type !== "heading") || (b.text && b.text !== "-" && !/^©/.test(b.text)))).filter((list) => list.length);
}

/** Inline/paragraph HTML (trip descriptions) to the plain "lite" text the editor uses. */
export function toLite(html) {
  return toBlocks(strip(html)).flat().map((b) => b.type === "heading" ? `## ${b.text}` : b.type === "text" ? b.text : b.type === "button" ? `[${b.label}](${b.href})` : "").filter(Boolean).join("\n\n").replace(/\n\n(- )/g, (all, dash, offset, whole) => /(^|\n)- [^\n]*$/.test(whole.slice(0, offset)) ? "\n" + dash : all);
}

async function get(url) { const response = await fetch(url, { headers: { "User-Agent": "website-content-import" } }); if (!response.ok) throw new Error(`${url} returned ${response.status}`); return response; }
const mainOf = (html) => { const start = html.search(/<main\b/i), end = html.lastIndexOf("</main>"); return strip(start >= 0 && end > start ? html.slice(start, end) : html); };

function trip(item, order) {
  const full = item.title.trim(), join = /^join tour\s*\|\s*/i.test(full);
  let title = full.replace(/^join tour\s*\|\s*/i, "").trim();
  const place = (/\[([^\]]+)\]\s*$/.exec(title) || [])[1] || "";
  title = title.replace(/\s*\[[^\]]+\]\s*$/, "").replace(/\s*\|\s*\d{1,2} \w+ \d{4}$/, "").replace(/ &, /g, ", ").trim();
  const region = /chiang mai|doi inthanon|mae sa/i.test(full) ? "Chiang Mai" : /chiang rai|doi tung|lahu|akha/i.test(full) ? "Chiang Rai" : /bangkok|khlong toei|yaowarat/i.test(full) ? "Bangkok" : "";
  const optionName = item.variantOptionOrdering?.[0] || "";
  const options = (item.variants || []).map((variant) => { const label = variant.optionValues?.map((o) => o.value).join(" · ") || ""; const price = Number(variant.onSale && Number(variant.salePriceMoney?.value) > 0 ? variant.salePriceMoney.value : variant.priceMoney?.value) || 0; return { label, price }; }).filter((option) => option.label || option.price);
  const prices = options.map((o) => o.price).filter((p) => p > 0);
  return { slug: item.urlId, title, kind: join ? "Join Tour" : "Private Tour", region, place, optionName, options, priceFrom: prices.length ? Math.min(...prices) : 0, currency: "THB", description: toLite(item.body || item.excerpt || ""), images: [...new Set([item.assetUrl, ...(item.items || []).map((image) => image.assetUrl)].filter(Boolean))].slice(0, 24), bookingUrl: ORIGIN + item.fullUrl, published: true, order };
}

const seed = { importedAt: new Date().toISOString().slice(0, 10), source: ORIGIN, trips: [], posts: [], pages: [] };
const trips = await (await get(`${ORIGIN}/trips?format=json`)).json();
seed.trips = (trips.items || []).map(trip);
const updates = await (await get(`${ORIGIN}/update?format=json`)).json();
const slugify = (value, fallback) => /^[a-z0-9][a-z0-9-]{2,}$/.test(value) ? value : (fallback.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "post");
seed.posts = (updates.items || []).map((item, order) => ({ slug: slugify(item.urlId, item.title), title: item.title.trim(), date: new Date(item.publishOn || item.addedOn).toISOString().slice(0, 10), excerpt: toLite(item.excerpt || ""), image: item.assetUrl || "", sections: toBlocks(strip(item.body || "")), published: true, order }));
for (const [slug, title, group] of PAGES) {
  const html = await (await get(`${ORIGIN}/${slug}`)).text();
  seed.pages.push({ slug, title, group, sections: toBlocks(mainOf(html)), published: true, order: seed.pages.length });
}
await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(seed, null, 1) + "\n", "utf8");
const count = (sections, type) => sections.flat().filter((b) => b.type === type).length;
console.log(`trips ${seed.trips.length}, posts ${seed.posts.length}, pages ${seed.pages.length}`);
for (const t of seed.trips) console.log(`  trip ${t.slug.slice(0, 50)} | ${t.region} | ${t.options.length} options from ${t.priceFrom} | ${t.images.length} img | ${t.description.length} chars`);
for (const p of [...seed.posts, ...seed.pages]) console.log(`  ${p.slug.slice(0, 50)} | sections ${p.sections.length} | h ${count(p.sections, "heading")} text ${count(p.sections, "text")} img ${count(p.sections, "image")} btn ${count(p.sections, "button")}`);
