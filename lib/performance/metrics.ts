// Shared Performance calculations: pure functions, no database access.
// Money is in satang (integer), like quoteBooking. "null" means unavailable, never zero.
// Definitions: docs/integration/performance/metric-dictionary.md. Finance validates every money rule.

export type Measure = number | null;

export type BookingFact = {
  id: string;
  participants: number;          // paying + complimentary travellers on this booking
  complimentary?: number;
  status: "confirmed" | "cancelled" | "expired" | "pending";
};

/** One booking for ten people is one booking and ten participants. Only confirmed bookings count. */
export function bookingCounts(bookings: BookingFact[]) {
  const seen = new Set<string>();
  let count = 0, participants = 0, paying = 0;
  for (const b of bookings) {
    if (b.status !== "confirmed" || seen.has(b.id)) continue;
    seen.add(b.id);
    count += 1;
    participants += b.participants;
    paying += b.participants - (b.complimentary || 0);
  }
  return { bookings: count, participants, payingParticipants: paying };
}

/** Confirmed participants over sellable capacity. Interest never counts. */
export function occupancy(confirmedParticipants: number, capacity: Measure): Measure {
  if (!capacity || capacity <= 0) return null;
  return round2((confirmedParticipants / capacity) * 100);
}

export function remainingSeats(confirmedParticipants: number, capacity: Measure): Measure {
  if (capacity == null) return null;
  return Math.max(0, capacity - confirmedParticipants);
}

export function grossProfit(revenue: Measure, directCost: Measure): Measure {
  if (revenue == null || directCost == null) return null;
  return revenue - directCost;
}

/** Gross profit over net revenue, percent to two places. Unavailable when revenue is zero or unknown. */
export function grossMargin(revenue: Measure, directCost: Measure): Measure {
  const gp = grossProfit(revenue, directCost);
  if (gp == null || !revenue) return null;
  return round2((gp / revenue) * 100);
}

/** Participants needed to cover fixed cost. Separate from the commercial minimum set by Sales. */
export function breakEvenParticipants(fixedCost: Measure, pricePerParticipant: Measure, variableCostPerParticipant: Measure): Measure {
  if (fixedCost == null || pricePerParticipant == null || variableCostPerParticipant == null) return null;
  const unit = pricePerParticipant - variableCostPerParticipant;
  if (unit <= 0) return null; // cannot break even at this price
  return Math.ceil(fixedCost / unit);
}

export type DepartureFigures = { bookings: number; participants: number; revenue: Measure; directCost: Measure };

/** Program or company totals: sum the amounts, then compute the margin. Never average margins. */
export function aggregate(rows: DepartureFigures[]) {
  const sum = (pick: (r: DepartureFigures) => Measure): Measure =>
    rows.some((r) => pick(r) == null) ? null : rows.reduce((t, r) => t + (pick(r) as number), 0);
  const revenue = sum((r) => r.revenue);
  const directCost = sum((r) => r.directCost);
  return {
    bookings: rows.reduce((t, r) => t + r.bookings, 0),
    participants: rows.reduce((t, r) => t + r.participants, 0),
    revenue,
    directCost,
    grossProfit: grossProfit(revenue, directCost),
    grossMargin: grossMargin(revenue, directCost),
  };
}

/** Outstanding = booking value minus verified payments; never below zero. */
export function outstanding(bookingValue: Measure, verifiedPayments: Measure): Measure {
  if (bookingValue == null || verifiedPayments == null) return null;
  return Math.max(0, bookingValue - verifiedPayments);
}

function round2(n: number) { return Math.round(n * 100) / 100; }
