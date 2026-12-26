// Departure finance: each trip Project next to the paid website bookings that belong to it.
//
// This file computes no profit of its own. Cost and profit come from the Project's finance summary
// (lib/projects/finance-model.ts financeSummary), so the Project page and this view can never disagree.
// What it adds is the link to bookings: which paid bookings belong to the departure, how much of that money the team
// has allocated to the Project as revenue, and which bookings are not allocated anywhere yet (reconciliation).
// Money is in satang. null means "not available", never zero.
import { grossMargin, occupancy, type Measure } from "./metrics";

export type TripLink = { projectId: string; type: "standard" | "join" | "private"; tripSlug: string; date: string; requestId: string; seatsMax: number | null; seatsMin: number | null };
export type PaidOrder = { id: string; tripSlug: string; date: string; quantity: number; amount: number; currency: string; requestId: string };
export type RevenueLink = { projectId: string; source: string; amountSatang: number };
/** A paid shop add-on bought for a website booking (commerce channel tour-addon), in satang. */
export type AddOn = { id: string; websiteOrder: string; amountSatang: number };
/** The fields of financeSummary this view shows, as financeSummary returns them. */
export type ProjectFinance = { actualExpensesSatang: number; committedCostsSatang: number; estimatedProfitSatang: number | null; actualProfitSatang: number | null; recognisedRevenueSatang: number | null; costsComplete: boolean };

export type DepartureFinance = {
  projectId: string; type: TripLink["type"]; tripSlug: string; date: string;
  bookings: number; participants: number; occupancy: Measure; belowMinimum: boolean;
  bookedSatang: number; addOns: number; addOnsSatang: number; allocatedSatang: number; unallocated: string[]; allocatedElsewhere: string[];
  costSatang: number | null; committedSatang: number | null; estimatedProfitSatang: Measure; actualProfitSatang: Measure; marginPercent: Measure;
  breakEven: Measure; breakEvenReason: string;
};

const source = (orderId: string) => "ORDER:" + orderId;

/** Which paid bookings belong to a Project: a join departure by trip and date, a private or standard Project by its request. */
function ordersFor(link: TripLink, orders: PaidOrder[]) {
  if (link.type === "join") return orders.filter((o) => o.tripSlug === link.tripSlug && o.date === link.date);
  if (link.requestId) return orders.filter((o) => o.requestId === link.requestId || o.id === link.requestId);
  return orders.filter((o) => link.tripSlug && o.tripSlug === link.tripSlug && o.date === link.date);
}

export function departureFinance(links: TripLink[], paid: PaidOrder[], revenue: RevenueLink[], finance: Record<string, ProjectFinance | undefined>, addOns: AddOn[] = [], breakEvens: Record<string, { breakEven: number | null; missing: string[] } | undefined> = {}): DepartureFinance[] {
  const thb = paid.filter((o) => o.currency.toLowerCase() === "thb");
  return links.map((link) => {
    const mine = ordersFor(link, thb), f = finance[link.projectId];
    const participants = mine.reduce((n, o) => n + Math.max(0, o.quantity), 0);
    const ownSources = new Set(revenue.filter((r) => r.projectId === link.projectId).map((r) => r.source));
    const elsewhere = (o: PaidOrder) => revenue.some((r) => r.source === source(o.id) && r.projectId !== link.projectId);
    const profit = f ? f.actualProfitSatang : null;
    return {
      projectId: link.projectId, type: link.type, tripSlug: link.tripSlug, date: link.date,
      bookings: mine.length, participants,
      occupancy: link.type === "join" ? occupancy(participants, link.seatsMax) : null,
      belowMinimum: link.type === "join" && link.seatsMin !== null && participants < link.seatsMin,
      bookedSatang: mine.reduce((n, o) => n + o.amount, 0),
      // Add-ons are shown beside the departure, never inside its booking total.
      ...((ids) => { const list = addOns.filter((a) => ids.has(a.websiteOrder)); return { addOns: list.length, addOnsSatang: list.reduce((n, a) => n + a.amountSatang, 0) }; })(new Set(mine.map((o) => o.id))),
      allocatedSatang: revenue.filter((r) => r.projectId === link.projectId).reduce((n, r) => n + r.amountSatang, 0),
      unallocated: mine.filter((o) => !ownSources.has(source(o.id)) && !elsewhere(o)).map((o) => o.id),
      allocatedElsewhere: mine.filter(elsewhere).map((o) => o.id),
      costSatang: f ? f.actualExpensesSatang : null,
      committedSatang: f ? f.committedCostsSatang : null,
      estimatedProfitSatang: f ? f.estimatedProfitSatang : null,
      actualProfitSatang: profit,
      // Margin only where the Project's own profit is final, from the same revenue and cost it used.
      marginPercent: profit !== null && f ? grossMargin(f.recognisedRevenueSatang, f.actualExpensesSatang) : null,
      // Break-even only from Finance's confirmed marks and price (lib/performance/break-even.ts); otherwise the reasons.
      breakEven: breakEvens[link.projectId]?.breakEven ?? null,
      breakEvenReason: breakEvens[link.projectId] ? breakEvens[link.projectId]!.missing.join(" ") : "Finance has not marked this Project's costs as fixed or per-person.",
    };
  });
}

/** Paid bookings that belong to no linked Project and are allocated nowhere: money no departure accounts for. */
export function unlinkedPaid(links: TripLink[], paid: PaidOrder[], revenue: RevenueLink[]) {
  const thb = paid.filter((o) => o.currency.toLowerCase() === "thb");
  const covered = new Set(links.flatMap((link) => ordersFor(link, thb).map((o) => o.id)));
  const allocated = new Set(revenue.map((r) => r.source));
  return thb.filter((o) => !covered.has(o.id) && !allocated.has(source(o.id))).map((o) => o.id);
}
