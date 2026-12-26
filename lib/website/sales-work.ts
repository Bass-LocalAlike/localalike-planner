import type { WorkItem } from "@/lib/work/model";
import { salesWorkItems, SOURCE_KINDS, type SalesArea } from "./sales-work-model";

// Server reads are loaded lazily so modules that only pass through here (and their tests) don't pull in D1.
async function journeyData() {
  const [{ readJourney }, { today }] = await Promise.all([import("./journey"), import("./requests")]);
  const { journey, asked, orders } = await readJourney();
  const emails: Record<string, string> = {};
  for (const r of asked) if (r.booking.includes("@")) emails[r.id] = r.booking;
  for (const o of orders) if (o.owner.includes("@")) emails[o.id] = o.owner;
  return { journey, orders, emails, today: today() };
}

/** Sales, itinerary or tour work from D1. Callers check page access first, as they did for the old store. */
export async function salesWork(area: SalesArea | "itineraries"): Promise<WorkItem[]> {
  if (area === "itineraries") {
    const [{ itineraryBoard }, { masterWork }] = await Promise.all([import("./itineraries"), import("@/lib/work/model")]);
    return masterWork((await itineraryBoard()).tables, "itineraries");
  }
  const d = await journeyData();
  return salesWorkItems(area, d.journey, d.orders, d.emails, d.today);
}

/** Whether the signed-in person may name this Sales & Operations record as a request's source. */
export async function salesSourceExists(kind: string, id: string) {
  const permission = kind === "Tour program" ? "sales.pipeline" : SOURCE_KINDS[kind as keyof typeof SOURCE_KINDS];
  if (!permission || !id) return false;
  const [{ getChatGPTUser }, { pageAccess }] = await Promise.all([import("@/app/chatgpt-auth"), import("@/lib/access")]);
  const user = await getChatGPTUser();
  if (!user || !(await pageAccess(user.email, permission)).view) return false;
  if (kind === "Tour program") return (await (await import("./programs")).programs(true)).some(p=>p.slug===id) || (await (await import("./store")).readDocs("trip")).some(d=>d.kind==="trip"&&"slug" in d.data&&d.data.slug===id);
  if (kind === "ITINERARY BOARD") return (await import("./itineraries")).itineraryExists(id);
  return (await salesWork(kind === "SALES PIPELINE" ? "sales" : "operations")).some((item) => item.source.id === id);
}

/** Website customers, for linking a project to a client. */
export async function salesCustomers() {
  const { requests } = await import("./requests");
  const db = await requests();
  const rows = await db.prepare("SELECT profile,name,email FROM website_profiles WHERE name<>'' ORDER BY updated DESC LIMIT 500").all<{ profile: string; name: string; email: string }>();
  return rows.results || [];
}
