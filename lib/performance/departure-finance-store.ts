import "server-only";
import { ensureTripLinks } from "@/lib/projects/trip-links-store";
import { financeClaims, financeState } from "@/lib/company/project-finance-store";
import { companyDb } from "@/lib/company/store";
import { financeSummary } from "@/lib/projects/finance-model";
import { departureFinance, unlinkedPaid, type PaidOrder, type TripLink } from "./departure-finance";
import { breakEvenFor } from "./break-even-store";

type Db = Awaited<ReturnType<typeof companyDb>>;

/** Read-only: every trip Project with its paid bookings, allocated revenue and the Project's own cost and profit. */
export async function departureFinanceReport(db: Db) {
  await Promise.all([ensureTripLinks(db), companyDb()]); // companyDb makes sure the finance records table exists
  const [linkRows, orderRows, state, claims] = await Promise.all([
    db.prepare("SELECT l.project_id, l.type, l.trip_slug, l.travel_date, l.request_id, d.seats_max, d.seats_min FROM project_trip_links l LEFT JOIN project_departures d ON d.project_id=l.project_id ORDER BY l.travel_date DESC LIMIT 500")
      .all<{ project_id: string; type: TripLink["type"]; trip_slug: string; travel_date: string; request_id: string; seats_max: number | null; seats_min: number | null }>(),
    // Paid means paid and not cancelled; a payment in review is not counted until Finance resolves it.
    db.prepare("SELECT o.id, o.trip_slug, o.travel_date, o.quantity, o.amount, o.currency, coalesce(r.id,'') AS request_id FROM website_orders o LEFT JOIN website_requests r ON r.order_id=o.id WHERE o.payment='paid' AND o.handling<>'cancelled'")
      .all<{ id: string; trip_slug: string; travel_date: string; quantity: number; amount: number; currency: string; request_id: string }>(),
    financeState(db),
    financeClaims(db),
  ]);
  const links: TripLink[] = (linkRows.results || []).map((r) => ({ projectId: r.project_id, type: r.type, tripSlug: r.trip_slug || "", date: r.travel_date || "", requestId: r.request_id || "", seatsMax: r.seats_max ?? null, seatsMin: r.seats_min ?? null }));
  const paid: PaidOrder[] = (orderRows.results || []).map((o) => ({ id: o.id, tripSlug: o.trip_slug, date: o.travel_date, quantity: o.quantity, amount: o.amount, currency: o.currency, requestId: o.request_id }));
  // Paid shop add-ons for these bookings (commerce totals are baht with two decimals). No commerce table: none.
  const addOnRows = await db.prepare("SELECT id, website_order, total FROM commerce_orders WHERE channel='tour-addon' AND payment='paid' AND coalesce(website_order,'')<>''").all<{ id: string; website_order: string; total: number }>().then((r) => r.results || [], () => []);
  const addOns = addOnRows.map((a) => ({ id: a.id, websiteOrder: a.website_order, amountSatang: Math.round(Number(a.total) * 100) }));
  const expenses = claims.filter((c) => c.module === "expenses");
  const finance = Object.fromEntries(links.map((l) => [l.projectId, financeSummary(state, expenses, [], l.projectId, null)]));
  const evens = Object.fromEntries(await Promise.all(links.map(async (l) => [l.projectId, await breakEvenFor(db, state, expenses, l.projectId)] as const)));
  return { departures: departureFinance(links, paid, state.revenueLinks || [], finance, addOns, evens), unlinked: unlinkedPaid(links, paid, state.revenueLinks || []), costs: evens };
}
