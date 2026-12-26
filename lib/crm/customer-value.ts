// Repeat customers and lifetime value (approved rule, 26 Dec 2026).
//
// Counts every paid booking (payment verified as paid, booking not cancelled) once per customer, however many times it
// is linked. Value is net payments: the verified payment less refunds recorded from Stripe, per currency and never
// converted. Net payments are cash received; they are not accounting revenue (recognition is a separate Finance step).
// A repeat customer has two or more distinct paid bookings, the same rule as the CRM lifecycle.

export type CustomerBooking = { party: string; order: string; amount: number; currency: string; refunded: number };

export type CurrencyValue = { customers: number; bookings: number; paid: number; refunded: number; net: number; averageNetPerCustomer: number };
export type CustomerValue = {
  payingCustomers: number; repeatCustomers: number; repeatRate: number | null; bookings: number;
  byCurrency: Record<string, CurrencyValue>;
  basis: string;
};

export const VALUE_BASIS = "Net payments: verified payments less refunds recorded from Stripe, per currency. Cash received, not accounting revenue.";

export function customerValue(rows: CustomerBooking[]): CustomerValue {
  // One row per customer and booking: the same booking linked twice (for example as booker and traveller) counts once.
  const unique = new Map<string, CustomerBooking>();
  for (const r of rows) if (r.party && r.order) unique.set(r.party + "\u0000" + r.order, r);
  const perParty = new Map<string, Set<string>>();
  const byCurrency: Record<string, CurrencyValue & { parties: Set<string> }> = {};
  for (const r of unique.values()) {
    if (!perParty.has(r.party)) perParty.set(r.party, new Set());
    perParty.get(r.party)!.add(r.order);
    const code = (r.currency || "thb").toLowerCase();
    const refunded = Math.min(Math.max(0, r.refunded), r.amount);
    const c = (byCurrency[code] ||= { customers: 0, bookings: 0, paid: 0, refunded: 0, net: 0, averageNetPerCustomer: 0, parties: new Set() });
    c.parties.add(r.party); c.bookings += 1; c.paid += r.amount; c.refunded += refunded; c.net += r.amount - refunded;
  }
  const paying = perParty.size, repeat = [...perParty.values()].filter((s) => s.size >= 2).length;
  const out: Record<string, CurrencyValue> = {};
  for (const [code, c] of Object.entries(byCurrency)) {
    out[code] = { customers: c.parties.size, bookings: c.bookings, paid: c.paid, refunded: c.refunded, net: c.net, averageNetPerCustomer: Math.round(c.net / c.parties.size) };
  }
  return {
    payingCustomers: paying, repeatCustomers: repeat, repeatRate: paying ? Math.round((10000 * repeat) / paying) / 100 : null,
    bookings: new Set([...unique.values()].map((r) => r.order)).size, byCurrency: out, basis: VALUE_BASIS,
  };
}
