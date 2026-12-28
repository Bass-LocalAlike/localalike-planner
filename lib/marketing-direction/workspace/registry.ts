// The component registry. One entry here gives a component its picker card, default content, editor form, validation and
// export; app/marketing-direction/studio/render.tsx draws it by `view`. To add a type see COMPONENT-REGISTRY.md.
import { type Component, type Content, type Dataset, type Plan, WorkspaceError, isId } from "./model";
import { fromRows } from "./sheet";

export type FieldKind = "text" | "long" | "number" | "bool" | "color" | "select" | "date" | "url" | "media" | "metric" | "record" | "items" | "lines";
export type Field = { key: string; label: string; kind: FieldKind; options?: string[]; fields?: Field[]; hint?: string; record?: "project" | "content" | "task" | "product" };
export type Def = { type: string; group: string; name: string; about: string; view: string; span: number; min: number; fields: Field[]; make: () => Content; data?: () => Dataset; needs?: "dataset" | "media" };
export const SCHEMA_VERSION = 1;
export const GROUPS = ["Text", "Metrics", "Charts", "Tables", "Media", "Strategy", "Planning", "Brand", "Commercial", "Layout"];

const f = (key: string, label: string, kind: FieldKind = "text", more: Partial<Field> = {}): Field => ({ key, label, kind, ...more });
const items = (label: string, ...fields: Field[]) => f("items", label, "items", { fields });
const T = f("title", "Title"), X = f("text", "Text", "long");
const list: Def[] = [];
const add = (group: string, type: string, name: string, about: string, view: string, span: number, fields: Field[], make: () => Content = () => ({}), more: Partial<Def> = {}) => list.push({ type, group, name, about, view, span, min: Math.min(span, 3), fields, make, ...more });
const blank = (n: number, make: (i: number) => Content = () => ({ title: "", text: "" })) => () => ({ items: Array.from({ length: n }, (_, i) => make(i)) });

// ---------- Text ----------
const body = [f("text", "Text", "long")];
add("Text", "heading", "Heading", "Section heading", "heading", 12, [f("text", "Heading")], () => ({ text: "New heading" }));
add("Text", "subheading", "Subheading", "Smaller heading", "heading", 12, [f("text", "Subheading")], () => ({ text: "New subheading" }));
add("Text", "richtext", "Rich text", "Paragraphs, bold, italics, links and lists", "rich", 12, [f("text", "Text", "long", { hint: "**bold**, *italic*, [link](https://…), lines starting with - or 1." })], () => ({ text: "Write here." }));
add("Text", "bullets", "Bullet list", "Unordered points", "list", 6, [f("lines", "Points", "lines")], () => ({ lines: ["First point"] }));
add("Text", "numbered", "Numbered list", "Ordered points", "list", 6, [f("lines", "Points", "lines")], () => ({ lines: ["First point"] }));
add("Text", "quote", "Quote", "Quotation with attribution", "quote", 6, [...body, f("by", "Said by")], () => ({ text: "Quote" }));
add("Text", "callout", "Callout", "A point that needs attention", "callout", 12, [...body, f("tone", "Tone", "select", { options: ["note", "important", "risk", "decision"] })], () => ({ text: "Point to remember", tone: "note" }));
add("Text", "highlight", "Highlight", "One large statement", "highlight", 12, body, () => ({ text: "Key message" }));
add("Text", "divider", "Divider", "Separates content", "divider", 12, [f("text", "Label")]);
add("Text", "accordion", "Accordion", "Several expandable answers", "accordion", 12, [items("Entries", T, X)], blank(2, (i) => ({ title: "Topic " + (i + 1), text: "" })));
add("Text", "expandable", "Expandable text", "Long text behind a summary", "accordion", 12, [items("Entry", T, X)], blank(1, () => ({ title: "Read more", text: "" })));
add("Text", "infocards", "Information cards", "Short titled points side by side", "cards", 12, [items("Cards", T, X)], blank(3, (i) => ({ title: "Card " + (i + 1), text: "" })));
add("Text", "steps", "Steps", "An ordered sequence", "steps", 12, [items("Steps", T, X)], blank(3, (i) => ({ title: "Step " + (i + 1), text: "" })));
add("Text", "notes", "Notes", "Working annotations", "notes", 6, [items("Notes", X, f("by", "Added by"), f("date", "Date", "date"))], blank(1, () => ({ text: "" })));

// ---------- Metrics. A linked metric reads the annual figures; a manual one keeps its own numbers. ----------
const figure = [f("metric", "Annual metric", "metric", { hint: "Reads and edits the shared annual figure" }), f("label", "Label"), f("period", "Period", "select", { options: ["Y", "Q1", "Q2", "Q3", "Q4"] }), f("basis", "Show", "select", { options: ["target", "actual", "forecast"] }), f("value", "Manual value", "number"), f("target", "Manual target", "number"), f("previous", "Manual previous", "number"), f("unit", "Unit", "select", { options: ["", "THB", "%", "count"] }), f("display", "Printed value", "text", { hint: "For figures recorded as text, such as 300+" })];
const metric = (type: string, name: string, about: string, view: string, span: number, n = 1, basis = "actual") => add("Metrics", type, name, about, view, span, [items(n > 1 ? "Measures" : "Measure", ...figure)], blank(n, () => ({ label: n > 1 ? "Measure" : name, basis, period: "Y" })));
metric("kpi", "KPI card", "One headline figure", "kpi", 3);
metric("target-actual", "Target versus actual", "Progress against a target", "versus", 4);
metric("progress", "Progress bar", "Completion toward a target", "progress", 6);
metric("percent-change", "Percentage change", "Change from the previous figure", "change", 3);
metric("yoy", "Year-over-year growth", "This year against last year", "yoy", 4);
metric("achievement", "Achievement indicator", "Share of target reached", "ring", 3);
metric("budget-use", "Budget utilisation", "Spent against budget", "progress", 6);
metric("revenue-breakdown", "Revenue breakdown", "Parts of a total", "breakdown", 6, 3, "target");
metric("forecast", "Forecast card", "Forecast beside the target", "forecast", 4, 1, "forecast");
metric("scorecard", "Scorecard", "Several headline figures", "scorecard", 12, 4);
metric("performance-summary", "Performance summary", "Target, actual and gap by measure", "summary", 12, 3);
metric("variance", "Financial variance", "Difference between plan and result", "summary", 12, 3);

// ---------- Charts. Each one reads a dataset, so a table and any number of charts can share the same numbers. ----------
const sample = (rows: string[][]) => () => fromRows("Chart data", rows);
const S1 = sample([["Label", "Value"], ["", ""], ["", ""], ["", ""]]), S2 = sample([["Label", "Series 1", "Series 2"], ["", "", ""], ["", "", ""], ["", "", ""]]), S3 = sample([["Label", "X", "Y", "Size"], ["", "", "", ""], ["", "", "", ""]]);
export const CHART_FIELDS: Field[] = [f("type", "Chart type", "select"), f("unit", "Unit", "select", { options: ["", "THB", "%", "count"] }), f("decimals", "Decimals", "number"), f("legend", "Legend", "bool"), f("labels", "Data labels", "bool"), f("percent", "Show as share of total", "bool"), f("sort", "Order", "select", { options: ["as entered", "largest first", "smallest first"] }), f("filter", "Only labels containing"), f("target", "Target line", "number"), f("targetLabel", "Target label"), f("min", "Axis starts at", "number"), f("max", "Axis ends at", "number"), f("axis", "Axis title"), f("annotations", "Annotations", "items", { fields: [f("label", "At label"), X] })];
const chart = (type: string, name: string, about: string, span: number, data: () => Dataset) => add("Charts", type, name, about, "chart", span, CHART_FIELDS, () => ({ legend: true, labels: true, sort: "as entered" }), { data, needs: "dataset", min: 3 });
chart("bar", "Vertical bar", "Compare categories", 6, S1);
chart("hbar", "Horizontal bar", "Compare long labels", 6, S1);
chart("grouped", "Grouped bar", "Series side by side", 6, S2);
chart("stacked", "Stacked bar", "Parts of each total", 6, S2);
chart("stacked100", "100% stacked bar", "Share of each total", 6, S2);
chart("line", "Line", "Change over time", 6, S1);
chart("multiline", "Multi-series line", "Several trends", 8, S2);
chart("area", "Area", "Volume over time", 6, S1);
chart("stackedarea", "Stacked area", "Parts over time", 8, S2);
chart("pie", "Pie", "Share of a whole", 4, S1);
chart("donut", "Donut", "Share with a total", 4, S1);
chart("combo", "Bar and line", "Volume with a rate or target", 8, S2);
chart("waterfall", "Waterfall", "Steps from start to end", 8, S1);
chart("funnel", "Funnel", "Drop-off between stages", 6, S1);
chart("radar", "Radar", "Profile across measures", 6, S2);
chart("scatter", "Scatter", "Relationship of two measures", 6, S3);
chart("bubble", "Bubble", "Two measures and a size", 6, S3);
chart("heatmap", "Heatmap", "Intensity across two dimensions", 8, S2);
chart("treemap", "Treemap", "Share by area", 6, S1);
chart("histogram", "Distribution", "How values are spread", 6, S1);
chart("sparkline", "Sparkline", "Small trend", 3, S1);
/** Series a chart type can draw. Extra series stay in the dataset and come back when the type changes again. */
export const CHART_LIMIT: Record<string, number> = { bar: 1, hbar: 1, line: 1, area: 1, pie: 1, donut: 1, waterfall: 1, funnel: 1, treemap: 1, histogram: 1, sparkline: 1, scatter: 2, bubble: 3 };
/** What a change of chart type would leave undrawn, in words, or "" when nothing is lost. */
export function conversionNote(to: string, series: { name: string; negative?: boolean }[]) {
  const max = CHART_LIMIT[to] ?? 12, name = get(to).name;
  if (to === "scatter" && series.length < 2) return "Scatter needs two number columns. Add one to the table first.";
  if (to === "bubble" && series.length < 3) return "Bubble needs three number columns. Add them to the table first.";
  if (["pie", "donut", "treemap", "funnel", "stacked100"].includes(to) && series.slice(0, max).some((s) => s.negative)) return `${name} cannot show negative numbers. They stay in the table and are left out of the chart.`;
  return series.length > max ? `${name} draws ${max === 1 ? "one series" : max + " series"}: ${series.slice(0, max).map((s) => s.name).join(", ")}. ${series.slice(max).map((s) => s.name).join(", ")} stays in the table and is hidden from this chart.` : "";
}

add("Tables", "table", "Table", "Spreadsheet with formulas, filters and totals", "table", 12, [f("search", "Show search", "bool"), f("rows", "Rows shown", "number")], () => ({ rows: 12 }), { data: sample([["Column 1", "Column 2", "Column 3"], ["", "", ""], ["", "", ""], ["", "", ""]]), needs: "dataset", min: 4 });

// ---------- Media ----------
const pic = [f("media", "Media", "media"), f("caption", "Caption"), f("ratio", "Shape", "select", { options: ["original", "1:1", "4:5", "16:9", "9:16", "3:2"] }), f("x", "Focal point across %", "number"), f("y", "Focal point down %", "number"), f("zoom", "Crop zoom %", "number")];
const media = (type: string, name: string, about: string, view: string, span: number, n = 0, extra: Field[] = [], more: Content = {}) => add("Media", type, name, about, view, span, [items("Media", ...pic, ...extra)], () => ({ items: Array.from({ length: n }, () => ({ media: "", caption: "" })), ...more }), { needs: "media" });
media("image", "Image", "One picture", "gallery", 6);
media("gallery", "Image gallery", "Even grid", "gallery", 12);
media("carousel", "Carousel", "Swipe through pictures", "carousel", 12);
media("masonry", "Masonry gallery", "Original proportions", "masonry", 12);
media("side-by-side", "Side by side", "Two or three pictures compared", "gallery", 12);
media("before-after", "Before and after", "Slide between two versions", "before", 8);
media("video", "Video", "Uploaded clip or linked reference", "video", 8);
media("logos", "Logo collection", "Marks on neutral ground", "logos", 12);
media("downloads", "Downloads", "Files people can save", "downloads", 6);
media("moodboard", "Moodboard", "Mixed visual direction", "masonry", 12);
media("references", "Creative references", "Examples with why they work", "refs", 12, 0, [f("text", "What to notice", "long"), f("url", "Original link", "url")]);
media("approved-rejected", "Approved and rejected", "Accepted work beside work to avoid", "verdict", 12, 0, [f("verdict", "Decision", "select", { options: ["approved", "rejected"] }), f("text", "Reason", "long")]);

// ---------- Strategy ----------
const slots = (type: string, name: string, about: string, span: number, keys: [string, string][], view = "slots") => add("Strategy", type, name, about, view, span, keys.map(([k, l]) => f(k, l, "lines")), () => Object.fromEntries(keys.map(([k]) => [k, []])));
slots("swot", "SWOT matrix", "Strengths, weaknesses, opportunities, threats", 12, [["strengths", "Strengths"], ["weaknesses", "Weaknesses"], ["opportunities", "Opportunities"], ["threats", "Threats"]]);
const xy = [f("x", "Across 0–100", "number"), f("y", "Up 0–100", "number")];
add("Strategy", "positioning", "Positioning matrix", "Place brands on two axes", "matrix", 6, [f("left", "Left"), f("right", "Right"), f("bottom", "Bottom"), f("top", "Top"), items("Positions", T, ...xy, X)], () => ({ left: "Low price", right: "High price", bottom: "Conventional", top: "Local", items: [] }));
slots("canvas", "Business model canvas", "Nine building blocks", 12, [["partners", "Key partners"], ["activities", "Key activities"], ["resources", "Key resources"], ["value", "Value propositions"], ["relationships", "Customer relationships"], ["channels", "Channels"], ["segments", "Customer segments"], ["costs", "Cost structure"], ["revenue", "Revenue streams"]], "canvas");
add("Strategy", "persona", "Customer persona", "One audience in detail", "persona", 6, [f("name", "Name"), f("role", "Description"), f("media", "Picture", "media"), f("evidence", "Based on", "select", { options: ["assumption", "research"] }), ...[["goals", "Goals"], ["needs", "Needs"], ["pains", "Pain points"], ["motivations", "Motivations"], ["channels", "Channels"], ["messages", "Messages"]].map(([k, l]) => f(k, l, "lines"))], () => ({ name: "Persona", evidence: "assumption" }));
add("Strategy", "journey", "Customer journey map", "What happens at each stage", "records", 12, [items("Stages", f("title", "Stage"), f("doing", "Doing", "long"), f("thinking", "Thinking", "long"), f("touchpoint", "Touchpoints", "long"), f("pain", "Friction", "long"), f("opportunity", "Opportunity", "long"))], blank(5, (i) => ({ title: ["Awareness", "Consideration", "Conversion", "Retention", "Advocacy"][i] })));
add("Strategy", "marketing-funnel", "Marketing funnel", "Goal, message and channel by stage", "funnel", 12, [items("Stages", T, f("goal", "Goal"), f("message", "Message", "long"), f("channel", "Channels"), f("measure", "Measure"))], blank(4, (i) => ({ title: ["Awareness", "Consideration", "Conversion", "Retention"][i] })));
add("Strategy", "segmentation", "Audience segmentation", "Segments and how to reach them", "records", 12, [items("Segments", f("title", "Segment"), f("who", "Who they are", "long"), f("need", "Need", "long"), f("offer", "Offer", "long"), f("channel", "Channels"), f("priority", "Priority", "select", { options: ["", "High", "Medium", "Low"] }))], blank(3));
slots("value-proposition", "Value proposition", "Customer needs beside our answer", 12, [["jobs", "What customers want to do"], ["pains", "What gets in the way"], ["gains", "What they hope for"], ["products", "What we offer"], ["relievers", "How we remove the obstacle"], ["creators", "How we create the gain"]], "slots3");
add("Strategy", "pillars", "Strategic pillars", "The few things that matter", "cards", 12, [items("Pillars", T, X, f("measure", "Measure"))], blank(3, (i) => ({ title: "Pillar " + (i + 1), text: "" })));
add("Strategy", "competitors", "Competitor comparison", "Named competitors on the same measures", "records", 12, [items("Competitors", f("title", "Competitor"), f("offer", "Offer", "long"), f("price", "Price"), f("strength", "Strength", "long"), f("gap", "Gap we can use", "long"), f("url", "Source", "url"))], blank(2));
add("Strategy", "okr", "Objectives and key results", "Objective with measurable results", "okr", 12, [f("objective", "Objective", "long"), items("Key results", T, f("start", "Start", "number"), f("now", "Now", "number"), f("target", "Target", "number"), f("unit", "Unit"), f("owner", "Owner"))], () => ({ objective: "Objective", items: [{ title: "Key result" }] }));
add("Strategy", "decision-matrix", "Decision matrix", "Options scored against criteria", "decision", 12, [f("criteria", "Criteria and weights", "items", { fields: [T, f("weight", "Weight", "number")] }), f("items", "Options", "items", { fields: [T, f("scores", "Scores in criteria order, comma separated")] })], () => ({ criteria: [{ title: "Impact", weight: 3 }, { title: "Effort", weight: 1 }], items: [{ title: "Option A", scores: "" }] }));
add("Strategy", "risk", "Risk matrix", "Likelihood against impact", "risk", 12, [items("Risks", T, f("likelihood", "Likelihood 1–5", "number"), f("impact", "Impact 1–5", "number"), f("response", "Response", "long"), f("owner", "Owner"))], blank(1, () => ({ title: "Risk", likelihood: 3, impact: 3 })));
add("Strategy", "brand-statement", "Brand positioning statement", "For whom, what and why", "statement", 12, [f("audience", "For"), f("need", "Who want"), f("brand", "Brand"), f("category", "Is the"), f("benefit", "That"), f("reason", "Because")], () => ({ brand: "Local Alike" }));

// ---------- Planning ----------
const when = [f("start", "Start", "date"), f("end", "End", "date")], who = f("owner", "Owner"), state = f("status", "Status", "select", { options: ["", "Planned", "In progress", "Done", "Blocked"] });
add("Planning", "timeline", "Timeline", "Dated events in order", "timeline", 12, [items("Events", T, ...when, X)], blank(2));
add("Planning", "roadmap", "Roadmap", "Work across the year", "roadmap", 12, [items("Work", T, f("lane", "Lane"), ...when, state, who)], blank(2));
add("Planning", "milestones", "Milestones", "Dates that must be met", "tracker", 6, [items("Milestones", T, f("end", "Due", "date"), state, who)], blank(2));
add("Planning", "calendar", "Calendar", "The year month by month", "calendar", 12, [items("Entries", T, ...when, f("kind", "Kind"))], blank(1));
add("Planning", "quarterly", "Quarterly plan", "Focus for each quarter", "slots", 12, [["q1", "Q1"], ["q2", "Q2"], ["q3", "Q3"], ["q4", "Q4"]].map(([k, l]) => f(k, l, "lines")), () => ({ q1: [], q2: [], q3: [], q4: [] }));
add("Planning", "campaign", "Campaign overview", "One campaign on a page", "sheetcard", 6, [f("objective", "Objective", "long"), f("audience", "Audience"), f("message", "Key message", "long"), f("channels", "Channels"), ...when, who, f("budget", "Budget THB", "number"), f("measure", "Measure"), f("project", "Studio project", "record", { record: "project" })]);
add("Planning", "actions", "Action list", "Next actions with owners", "tracker", 6, [items("Actions", T, who, f("end", "Due", "date"), state)], blank(2));
add("Planning", "raci", "Responsibility matrix", "Who does, decides and is told", "records", 12, [items("Work", f("title", "Work"), f("responsible", "Responsible"), f("accountable", "Accountable"), f("consulted", "Consulted"), f("informed", "Informed"))], blank(2));
for (const [type, name, record] of [["linked-projects", "Linked projects", "project"], ["linked-content", "Linked content", "content"], ["linked-tasks", "Linked tasks", "task"]] as const) add("Planning", type, name, "Records that stay in Studio", "links", 6, [items("Links", f("record", "Record", "record", { record }), X)], () => ({ items: [] }));
add("Planning", "dependencies", "Dependencies", "What waits for what", "records", 12, [items("Dependencies", f("title", "Work"), f("needs", "Waits for"), who, f("end", "Needed by", "date"), state)], blank(1));

// ---------- Brand ----------
add("Brand", "palette", "Colour palette", "Swatches with values to copy", "palette", 12, [items("Colours", f("title", "Name"), f("hex", "Colour", "color"), X)], blank(3, (i) => ({ title: ["Salmon", "Jade", "Charcoal"][i], hex: ["#F9644E", "#087C64", "#1A1A1A"][i], text: "" })));
add("Brand", "type-specimen", "Typography specimen", "Typeface, weight and size in use", "type", 12, [items("Styles", f("title", "Use"), f("family", "Typeface"), f("weight", "Weight", "number"), f("size", "Size px", "number"), f("sample", "Sample text"), X)], blank(1, () => ({ title: "Headline", family: "Manrope", weight: 700, size: 32, sample: "Travel that uplifts communities · การเดินทางที่มีความหมาย" })));
const rules = (type: string, name: string, about: string, view = "cards") => add("Brand", type, name, about, view, 12, [items("Rules", T, X, f("media", "Example", "media"))], blank(2));
rules("logo-usage", "Logo guidelines", "Clear space, placement and versions");
add("Brand", "spacing", "Spacing and sizing", "Measurements drawn to scale", "spacing", 6, [items("Sizes", f("title", "Name"), f("size", "Pixels", "number"), X)], blank(3, (i) => ({ title: ["Small", "Medium", "Large"][i], size: [8, 16, 32][i] })));
add("Brand", "tokens", "Design tokens", "Named values for designers and developers", "records", 12, [items("Tokens", f("title", "Token"), f("value", "Value"), f("text", "Use", "long"))], blank(2));
add("Brand", "platform-specs", "Platform specifications", "Sizes and safe areas by format", "records", 12, [items("Formats", f("title", "Format"), f("canvas", "Canvas"), f("safe", "Safe area"), f("file", "File"), f("text", "Notes", "long"))], blank(2));
rules("creative-templates", "Creative templates", "Reusable layouts with links and examples");
add("Brand", "dos-donts", "Do and don’t", "Correct use beside mistakes", "dos", 12, [f("do", "Do", "lines"), f("dont", "Don’t", "lines")], () => ({ do: [], dont: [] }));
media("brand-assets", "Brand assets", "Approved files to download", "downloads", 6);
list.at(-1)!.group = "Brand";
// ---------- Commercial. Only the choice is saved; the numbers stay in Products & Pricing and follow the viewer's access there. ----------
export const COMMERCIAL: { label: string; key: "trips" | "travellers" | "sales" | "net" | "cost" | "profit" | "margin" | "average" | "quoted" | "conversion"; unit: "" | "THB" | "%"; monthly?: boolean; profit?: boolean }[] = [
  { label: "Net sales", key: "net", unit: "THB", monthly: true, profit: true }, { label: "Sales, VAT included", key: "sales", unit: "THB" }, { label: "Gross profit", key: "profit", unit: "THB", monthly: true, profit: true }, { label: "Gross margin", key: "margin", unit: "%", profit: true }, { label: "Cost", key: "cost", unit: "THB", profit: true },
  { label: "Trips", key: "trips", unit: "", monthly: true }, { label: "Travellers", key: "travellers", unit: "", monthly: true }, { label: "Average project value", key: "average", unit: "THB" }, { label: "Value quoted", key: "quoted", unit: "THB" }, { label: "Quotations accepted", key: "conversion", unit: "%" },
];
add("Commercial", "commercial-metric", "Commercial figure", "Live from Products & Pricing", "commercial", 3, [f("measure", "Figure", "select", { options: COMMERCIAL.map((m) => m.label) })], () => ({ measure: "Net sales" }));
add("Commercial", "commercial-chart", "Commercial chart", "This year and last year, month by month", "commercial", 6, [f("measure", "Figure", "select", { options: COMMERCIAL.filter((m) => m.monthly).map((m) => m.label) })], () => ({ measure: "Net sales" }));
add("Commercial", "commercial-product", "Product", "A product with its current price", "commercial", 4, [f("product", "Product", "record", { record: "product" })]);

add("Layout", "group", "Group", "Holds other components in its own grid", "group", 12, []);

const byType = new Map(list.map((d) => [d.type, d]));
export const COMPONENTS: readonly Def[] = list;
export const has = (type: string) => byType.has(type);
export function get(type: string): Def { const d = byType.get(type); if (!d) throw new WorkspaceError("This component type is not available."); return d; }

const clean = (v: unknown, max = 6000) => typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, max) : "";
function field(def: Field, v: unknown, where: string): unknown {
  if (v === undefined || v === null || v === "") return undefined;
  switch (def.kind) {
    case "number": { const n = Number(v); if (typeof v === "boolean" || !Number.isFinite(n)) throw new WorkspaceError(`${where}: ${def.label} must be a number.`); return n; }
    case "bool": return v === true;
    case "color": if (!/^#[0-9a-f]{6}$/i.test(String(v))) throw new WorkspaceError(`${where}: ${def.label} must look like #F9644E.`); return String(v).toUpperCase();
    case "date": if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v)) || Number.isNaN(Date.parse(String(v)))) throw new WorkspaceError(`${where}: ${def.label} must be a date.`); return String(v);
    case "url": if (!/^https:\/\/[^\s"'<>]{4,1500}$/.test(String(v))) throw new WorkspaceError(`${where}: ${def.label} must start with https://`); return String(v);
    case "media": return isId(v) ? v : undefined;
    case "select": return !def.options || def.options.includes(String(v)) ? String(v) : undefined;
    case "lines": return (Array.isArray(v) ? v : []).slice(0, 200).map((x) => clean(x, 2000));
    case "record": { const r = v as { id?: unknown; title?: unknown }; return r && typeof r.id === "string" && /^[\w:.-]{1,120}$/.test(r.id) ? { id: r.id, title: clean(r.title, 200) } : undefined; }
    case "items": return (Array.isArray(v) ? v : []).slice(0, 300).map((x) => content(def.fields || [], x as Content, where));
    default: return clean(v, def.kind === "long" ? 12000 : 4000);
  }
}
function content(fields: Field[], raw: Content, where: string) {
  const out: Content = {};
  for (const d of fields) { const v = field(d, raw?.[d.key], where); if (v !== undefined) out[d.key] = v; }
  return out;
}
/** Validation used by the server for every component save, whatever the browser sent. */
export function cleanComponent(raw: Record<string, unknown>) {
  const def = get(String(raw.type)), src = (raw.content && typeof raw.content === "object" ? raw.content : {}) as Content, out = content(def.fields.filter((x) => x.key !== "type"), src, clean(raw.title, 80) || def.name);
  if (def.needs === "dataset") {
    if (typeof src.category === "string") out.category = clean(src.category, 80);
    if (Array.isArray(src.series)) out.series = src.series.map((s) => clean(s, 80)).filter(Boolean).slice(0, 12);
    if (typeof src.detail === "string") out.detail = clean(src.detail, 80);
    if (src.colors && typeof src.colors === "object") out.colors = Object.fromEntries(Object.entries(src.colors).filter(([k, v]) => /^[\w-]{1,80}$/.test(k) && /^#[0-9a-f]{6}$/i.test(String(v))).slice(0, 60));
  }
  if (JSON.stringify(out).length > 400_000) throw new WorkspaceError("This component holds too much text. Split it into several.");
  return { content: out, version: SCHEMA_VERSION };
}
export const mediaIn = (c: Pick<Component, "content">): string[] => [...new Set([c.content.media, ...(Array.isArray(c.content.items) ? c.content.items.map((x) => (x as Content).media) : [])].filter(isId))];
/** All readable words of a component, for search, completion and the migration coverage report. */
export function wordsOf(c: Pick<Component, "title" | "note" | "content">, d?: Dataset): string[] {
  const out: string[] = [c.title, c.note], walk = (v: unknown): void => { if (typeof v === "string") out.push(v); else if (typeof v === "number") out.push(String(v)); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") Object.values(v).forEach(walk); };
  walk(Object.fromEntries(Object.entries(c.content).filter(([k]) => !["series", "category", "detail", "colors", "sort", "tone"].includes(k))));
  if (d) { out.push(d.name, ...d.columns.map((x) => x.name)); for (const r of d.rows) for (const v of Object.values(r.cells)) if (v !== null) out.push(String(v)); }
  return out.filter(Boolean);
}
/** Whether a component holds real content. Section completion counts these, so an empty card never looks finished. */
export function filled(c: Pick<Component, "type" | "content">, d?: Dataset): boolean {
  const def = byType.get(c.type);
  if (!def || def.view === "divider" || def.view === "group") return false;
  if (def.needs === "dataset") return !!d && d.rows.some((r) => Object.values(r.cells).some((v) => v !== null && v !== ""));
  const some = (v: unknown): boolean => typeof v === "number" || (typeof v === "string" && !!v.trim()) || (Array.isArray(v) && v.some(some)) || (!!v && typeof v === "object" && Object.entries(v).some(([k, x]) => !["basis", "period", "unit", "tone", "evidence", "ratio"].includes(k) && some(x)));
  return some(c.content);
}
export const describePlan = (p: Plan) => [p.title, p.subtitle, p.label].filter(Boolean);
