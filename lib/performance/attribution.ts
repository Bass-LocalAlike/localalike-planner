// Booking attribution: the campaign on the page a booking or request was made from.
//
// Short links and QR codes add utm_* labels to the address they open (lib/tracked-links.ts). When a customer books or
// sends a request from that page, its address reaches us as the form's Referer, so the labels can be kept with the booking
// without any new cookie or browser storage. This is the "booking-page touch" of docs/integration/performance/metric-dictionary.md:
// it is neither first touch nor last non-direct touch across visits, which need storage the Cookie Policy does not list yet.
// Only campaign labels are kept: never an address, a device, a click id or anything about the person.

export type Attribution = { source: string; medium?: string; campaign?: string; content?: string; term?: string };
export const ATTRIBUTION_FIELDS = ["source", "medium", "campaign", "content", "term"] as const;

/** A campaign label as reports group it: lower case, spaces as "_", only letters, digits and _ . - +; at most 80 characters. */
export function cleanLabel(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_.+-]/g, "").replace(/^[_.+-]+/, "").slice(0, 80);
  return text || undefined;
}

/** Labels from a set of utm_* parameters, or null when there is no source (a label without a source cannot be grouped). */
export function attributionFromParams(params: { get(name: string): string | null }): Attribution | null {
  const source = cleanLabel(params.get("utm_source"));
  if (!source) return null;
  const found: Attribution = { source };
  for (const field of ATTRIBUTION_FIELDS.slice(1)) {
    const value = cleanLabel(params.get("utm_" + field));
    if (value) found[field] = value;
  }
  return found;
}

/** Labels from the page a form was sent from. Only a page on the same site counts; anything else is ignored. */
export function attributionFromReferer(referer: string | null | undefined, origin: string): Attribution | null {
  if (!referer) return null;
  try {
    const page = new URL(referer), site = new URL(origin);
    return page.host === site.host ? attributionFromParams(page.searchParams) : null;
  } catch {
    return null;
  }
}

/** Stored form: compact JSON, or "" when nothing was measured. "" is "Not measured", never "direct". */
export const storeAttribution = (value: Attribution | null | undefined) => (value?.source ? JSON.stringify(value) : "");
export function readAttribution(text: unknown): Attribution | null {
  if (typeof text !== "string" || !text) return null;
  try {
    const raw = JSON.parse(text) as Record<string, unknown>, params = new Map(ATTRIBUTION_FIELDS.map((field) => [`utm_${field}`, typeof raw?.[field] === "string" ? (raw[field] as string) : null]));
    return attributionFromParams({ get: (name) => params.get(name) ?? null });
  } catch {
    return null;
  }
}

/** The labels as utm_* pairs, to carry them through a redirect (such as signing in with Google) unchanged. */
export const attributionParams = (value: Attribution | null | undefined): [string, string][] => (value?.source ? ATTRIBUTION_FIELDS.filter((field) => value[field]).map((field) => [`utm_${field}`, value[field] as string]) : []);

/** Adds the column to an existing table once. Safe when two workers try at the same moment. */
export async function ensureAttributionColumn(db: { prepare(sql: string): { all<T>(): Promise<{ results: T[] }>; run(): Promise<unknown> } }, table: "website_orders" | "website_requests") {
  const columns = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
  if (columns.results.some((column) => column.name === "attribution")) return;
  try {
    await db.prepare(`ALTER TABLE ${table} ADD COLUMN attribution TEXT NOT NULL DEFAULT ''`).run();
  } catch (error) {
    if (!/duplicate column/i.test(error instanceof Error ? error.message : String(error))) throw error;
  }
}

// Only the same coarse buckets as the public page counter. No raw referrers.
const channelNames=new Map([
 ["facebook","Facebook"],["fb","Facebook"],["ig","Instagram"],["instagram","Instagram"],
 ["google","Google"],["line","LINE"],["tiktok","TikTok"],["bing","Other search"],
 ["other_search","Other search"],["other_referral","Other referral"],["internal","Internal"],
 ["direct_unknown","Direct / unknown"],["other_campaign","Other campaign"]
]);
export const channelName=(source?:string)=>source?(channelNames.get(source)||source):"Unattributed";
export function formSource(value:unknown):Attribution|null{
 return typeof value==="string"&&channelNames.has(value)?{source:value}:null;
}
