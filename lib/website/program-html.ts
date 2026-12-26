type Format=(value:string)=>string;
export const esc = (value: unknown) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function formattedText(source:string, anchor:(url:string,label:string)=>string) {
  const inline = (text: string) =>
    esc(text)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(
        /\[([^\]]+)\]\(([^)\s]+)\)/g,
        (_all, label: string, url: string) => {
          const raw = url.replace(/&amp;/g, "&");
          return anchor(raw,label);
        },
      );
  return source
    .split(/\n{2,}/)
    .map((chunk) => {
      const lines = chunk
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      if (!lines.length) return "";
      if (lines.every((line) => /^[-•]\s+/.test(line)))
        return `<ul>${lines.map((line) => `<li>${inline(line.replace(/^[-•]\s+/, ""))}</li>`).join("")}</ul>`;
      if (lines.length === 1 && /^##\s+/.test(lines[0]))
        return `<h3>${inline(lines[0].replace(/^##\s+/, ""))}</h3>`;
      return `<p>${lines.map(inline).join("<br>")}</p>`;
    })
    .join("");
}
import { parseProgram, type Extra, type Stop } from "./trip-program";

const inline = (ctx: Format, text: string) => ctx(text.replace(/^[-•]\s+/, "").replace(/([^.])\.\.$/, "$1.")).replace(/^<(?:p|ul><li|h3)>|<\/(?:p|li><\/ul|h3)>$/g, "");
const list = (ctx: Format, lines: string[], cls = "") => `<ul${cls ? ` class="${cls}"` : ""}>${lines.map((line) => `<li>${inline(ctx, line)}</li>`).join("")}</ul>`;
const EXTRA_NAMES: Record<Extra["kind"], string> = { included: "What's included", excluded: "What's not included", advice: "Before you go", note: "Good to know", other: "" };

export function stopHTML(ctx: Format, stop: Stop) {
  return `<span class="timeline-time">${esc(stop.time)}</span><div><h4>${inline(ctx, stop.title)}</h4>${stop.text.length > 2 ? list(ctx, stop.text) : stop.text.map((line) => `<p>${inline(ctx, line)}</p>`).join("")}</div>`;
}

/** Overview and highlights, then a timeline, then the practical parts folded. Unstructured text is shown as written. */
export function programHTML(ctx: Format, description: string) {
  const program = parseProgram(description);
  if (!program) return `<div class="panel prose">${ctx(description).replace(/<(\/?)h3>/g, "<$1h2>") || "<p>รายละเอียดทริปกำลังจะมาเร็ว ๆ นี้</p>"}</div>`;
  const { overview, highlights, facts, days, extras } = program;
  const stops = (day: (typeof days)[number]) => `${day.text.length ? list(ctx, day.text) : ""}<ol class="timeline">${day.stops.map((stop) =>
    `<li>${stopHTML(ctx, stop)}</li>`).join("")}</ol>`;
  const order: Extra["kind"][] = ["included", "excluded", "advice", "other", "note"];
  return `${overview.length||highlights.length||facts.length?`<section class="panel prose program-intro">${highlights.length ? `<h2>What you will experience</h2>${list(ctx, highlights, "ticks")}` : ""}${overview.length ? `<h2>The story of this place</h2>${overview.map((line) => ctx(line)).join("")}` : ""}${facts.length ? `<dl class="program-facts">${facts.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>` : ""}</section>`:""}
${days.some((d) => d.stops.length) ? `<section class="panel program"><h2>Itinerary</h2>${days.length > 1 ? days.map((day, i) => `<details class="fold"${i ? "" : " open"}><summary>${esc(day.title)}</summary>${stops(day)}</details>`).join("") : `${days[0].title ? `<h3>${esc(days[0].title)}</h3>` : ""}${stops(days[0])}`}</section>` : ""}
${extras.length ? `<section class="panel program">${[...extras].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).map((part) => `<details class="fold"><summary>${EXTRA_NAMES[part.kind] ? EXTRA_NAMES[part.kind].replace("'", "&#39;") : esc(part.title)}</summary>${part.text.length > 1 ? list(ctx, part.text, part.kind === "included" ? "ticks" : "") : part.text.map((line) => `<p>${inline(ctx, line)}</p>`).join("")}</details>`).join("")}</section>` : ""}`;
}

