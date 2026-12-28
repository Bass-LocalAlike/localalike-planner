import type { WorkItem } from "@/lib/work/model";
import type { Journey, JourneyOrder } from "./journey-model";

/**
 * Sales and tour work from the website's own records, in the work-item shape the old Sales store produced.
 * Keys keep the `sales-master:<TABLE>:<id>` form so saved follow-ups, notices and request sources keep resolving;
 * the ids are now website request, order and itinerary ids.
 */
export type SalesArea = "sales" | "operations" | "projects";
const SYSTEM = "Sales & Operations";
const day = (s: string) => (/^\d{4}-\d\d-\d\d/.test(s || "") ? s.slice(0, 10) : "");

export function salesWorkItems(area: SalesArea, journey: Journey, orders: JourneyOrder[], emails: Record<string, string>, today: string): WorkItem[] {
  if (area === "sales")
    return journey.rows.map((r) => {
      const id = r.requestId || r.orderId || r.key, date = day(r.date);
      return {
        key: `sales-master:SALES PIPELINE:${id}`, kind: "sales-master.booking", label: "Sales booking", department: "sales",
        title: r.trip || r.who || id, status: r.done ? "Completed" : r.next || "Open", owner: r.owner, ownerEmail: emails[id] || undefined,
        start: date, end: date, source: { system: SYSTEM, table: "SALES PIPELINE", id, href: r.open.href },
      } satisfies WorkItem;
    });
  return orders
    .filter((o) => ["paid", "review", "contract"].includes(o.payment))
    .map((o) => {
      const date = day(o.travel_date), email = o.owner.includes("@") ? o.owner : "";
      return {
        key: `sales-master:TOUR OPERATIONS:${o.id}`, kind: "sales-master.tour", label: "Tour operation", department: area === "projects" ? "projects" : "operations",
        title: o.trip_title || o.id, status: o.handling === "cancelled" ? "Cancelled" : date && date < today ? "Completed" : o.payment === "contract" ? "Partner contract · not paid yet" : o.payment === "review" ? "Paid · in review" : "Paid",
        owner: email ? email.split("@")[0] : "", ownerEmail: email || undefined, start: date, end: date,
        source: { system: SYSTEM, table: "TOUR OPERATIONS", id: o.id, href: "/bookings?order=" + encodeURIComponent(o.id) },
      } satisfies WorkItem;
    });
}

/** Which permanent ids a request may name as its Sales & Operations source. */
export const SOURCE_KINDS = { "SALES PIPELINE": "sales.pipeline", "ITINERARY BOARD": "project.operation", "TOUR OPERATIONS": "project.operation" } as const;
