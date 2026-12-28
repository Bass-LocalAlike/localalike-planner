// Operations and Finance read the same records Sales does: paid website bookings (website_orders), the requests
// they came from (website_requests) and the Project each trip is linked to (project_trip_links). Nothing here is
// stored twice and nothing here writes. Tasks, suppliers and costs live in the trip's Project.
import { FEEDBACK_DAYS, ownerName, type Flow } from "./journey-model";

export type DeliveryOrder = {
  id: string; payment: string; handling: string; trip_slug: string; trip_title: string; travel_date: string; quantity: number;
  amount: number; currency: string; customer_name: string; paid_at: string; created_at: string; stripe_payment_intent: string;
  owner: string; source_kind: string; request_id: string;
};
export type DeliveryLink = { project_id: string; type: string; trip_slug: string; travel_date: string; request_id: string };
export type DeliveryDeparture = { project_id: string; seats_max: number | null; go_status: string };
export type TripStage = "confirm" | "ready" | "today" | "feedback" | "done";
export type TripBooking = { id: string; customer: string; people: number; confirmed: boolean; check: boolean; owner: string; amount: number };
export type DeliveryTrip = {
  key: string; flow: Flow; slug: string; title: string; date: string; people: number; amount: number; currency: string;
  bookings: TripBooking[]; owners: string[]; projectId: string; seatsMax: number | null; stage: TripStage; next: string;
  /** No confirmed trip type: "standard" is only the fallback. */
  unconfirmed?: boolean;
};
export const STAGES: Record<TripStage, string> = { confirm: "To confirm", ready: "Ready", today: "Travelling today", feedback: "Feedback", done: "Finished" };

const addDays = (day: string, days: number) => new Date(Date.parse(day + "T00:00:00Z") + days * 86_400_000).toISOString().slice(0, 10);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** A booking's flow: from the request it came from, else the trip's saved type. */
export function flowOf(order: Pick<DeliveryOrder, "source_kind" | "trip_slug">, types: Record<string, string>): Flow {
  const kind = order.source_kind.replace("cancelled-", "");
  if (kind) return kind === "interest" ? "join" : kind==="individual"?"standard":"private";
  if (types[order.trip_slug] === "join") return "join";
  return ["private", "corporate"].includes(order.trip_slug) || types[order.trip_slug] === "private" ? "private" : "standard";
}
const live = (o: DeliveryOrder) => o.handling !== "cancelled" && ["paid", "review", "contract"].includes(o.payment);
/** Money received for a booking. A partner's contract booking travels like any other, but nothing has been paid yet. */
const received = (o: DeliveryOrder) => (o.payment === "contract" ? 0 : o.amount);

/** Every paid or partner-contract trip, one row per departure: a join tour's or standard trip's date, or one private tour. */
export function buildTrips(input: { orders: DeliveryOrder[]; links: DeliveryLink[]; departures: DeliveryDeparture[]; types: Record<string, string>; today: string }): DeliveryTrip[] {
  const { links, departures, types, today } = input, groups = new Map<string, { flow: Flow; orders: DeliveryOrder[] }>();
  for (const o of input.orders.filter(live)) {
    const flow = flowOf(o, types), key = flow === "private" ? "private:" + o.id : `${flow}:${o.trip_slug}|${o.travel_date}`;
    const group = groups.get(key) || { flow, orders: [] };
    group.orders.push(o);
    groups.set(key, group);
  }
  const trips: DeliveryTrip[] = [];
  for (const [key, { flow, orders }] of groups) {
    const first = orders[0], date = first.travel_date, sources = new Set(orders.flatMap((o) => [o.id, o.request_id].filter(Boolean)));
    const link = flow === "join" ? links.find((l) => l.type === "join" && l.trip_slug === first.trip_slug && l.travel_date === date) : links.find((l) => l.request_id && sources.has(l.request_id));
    const departure = link ? departures.find((d) => d.project_id === link.project_id) : undefined;
    const bookings = orders.map((o) => ({ id: o.id, customer: o.customer_name || "Name not given yet", people: o.quantity, confirmed: o.handling === "confirmed", check: o.payment === "review", owner: ownerName(o.owner), amount: received(o) }));
    const toConfirm = bookings.filter((b) => !b.confirmed).length, toCheck = bookings.filter((b) => b.check).length, untaken = orders.filter((o) => !o.owner).length;
    let stage: TripStage, next: string;
    if (departure?.go_status === "no_go") [stage, next] = ["confirm", "This date was called off. Move or refund every traveller, then tell them."];
    else if (date && date < today) [stage, next] = addDays(date, FEEDBACK_DAYS) < today ? ["done", "Finished."] : ["feedback", "Trip done. Customers can leave feedback from My trips. Record supplier costs in the Project."];
    else if (date === today) [stage, next] = ["today", "Travelling today. Keep your phone on for the guide and the customers."];
    else if (toCheck) [stage, next] = ["confirm", `Stripe reported a different amount for ${plural(toCheck, "booking")}. Check it in Bank Transfers before going ahead.`];
    else if (untaken) [stage, next] = ["confirm", `${plural(untaken, "booking")} not taken by Sales yet. Ask Sales to take it in Trips & requests.`];
    else if (!date) [stage, next] = ["confirm", "Agree the travel date with the customer, then set it on the booking."];
    else if (toConfirm) [stage, next] = ["confirm", `Confirm ${plural(toConfirm, "booking")} with the customer, then set the booking's Follow-up to Confirmed.`];
    else if (!link) [stage, next] = ["ready", flow === "join"
      ? "Confirmed. Add this date as a departure in Website › Trips so it gets a Project for the guide, transport and suppliers."
      : "Confirmed. No Project yet: Projects for this trip type are switched off in Website › Trips. Arrange the guide and transport from the booking."];
    else [stage, next] = ["ready", "Confirmed. Book the guide, transport and suppliers in the Project's tasks."];
    trips.push({
      key, flow, ...(flow === "standard" && !first.source_kind && !types[first.trip_slug] ? { unconfirmed: true } : {}), slug: first.trip_slug, title: first.trip_title, date, people: orders.reduce((n, o) => n + o.quantity, 0),
      amount: orders.reduce((n, o) => n + received(o), 0), currency: first.currency, bookings,
      owners: [...new Set(bookings.map((b) => b.owner).filter(Boolean))], projectId: link?.project_id || "", seatsMax: departure?.seats_max ?? null, stage, next,
    });
  }
  // Soonest first; trips without a date (still being agreed) lead, because they need work.
  return trips.sort((a, b) => (a.date || "0000").localeCompare(b.date || "0000") || a.title.localeCompare(b.title));
}

/** Per person who sold it, and per month travelled: for Project reports. */
export function tripReport(trips: DeliveryTrip[]) {
  // Per owner the count is bookings (one trip date can hold several people's bookings); per month it is trips.
  type Sum = { count: number; travellers: number; amount: number };
  const owners = new Map<string, Sum>(), months = new Map<string, Sum>();
  const add = (map: Map<string, Sum>, key: string, people: number, amount: number) => {
    const row = map.get(key) || { count: 0, travellers: 0, amount: 0 };
    row.count += 1; row.travellers += people; row.amount += amount;
    map.set(key, row);
  };
  for (const t of trips) {
    for (const b of t.bookings) add(owners, b.owner || "Not taken", b.people, b.amount);
    add(months, t.date ? t.date.slice(0, 7) : "Date to agree", t.people, t.amount);
  }
  const list = (map: Map<string, Sum>) => [...map].map(([name, v]) => ({ name, ...v }));
  return { owners: list(owners).sort((a, b) => b.amount - a.amount), months: list(months).sort((a, b) => b.name.localeCompare(a.name)) };
}

export type PaymentRequest = { id: string; kind: string; title: string; name: string; day: string; guests: number; amount: number; share: string; confirmed: number; order_id: string; created: number };
export type PaymentRow = { id: string; date: string; customer: string; trip: string; travel: string; amount: number; currency: string; state: "paid" | "check" | "cancelled"; projectId: string };
export type AwaitingRow = { key: string; customer: string; trip: string; travel: string; amount: number; state: string; href: string };

/** Money received through the website, what still has to be paid, and what Finance must check. */
export function buildPayments(input: { orders: DeliveryOrder[]; requests: PaymentRequest[]; links: DeliveryLink[]; types: Record<string, string>; today: string; now: number }) {
  const { orders, requests, links, types, today, now } = input;
  const projectFor = (o: DeliveryOrder) => (flowOf(o, types) === "join" ? links.find((l) => l.type === "join" && l.trip_slug === o.trip_slug && l.travel_date === o.travel_date) : links.find((l) => l.request_id && (l.request_id === o.id || l.request_id === o.request_id)))?.project_id || "";
  const received: PaymentRow[] = orders.filter((o) => o.payment === "paid" || o.payment === "review").map((o): PaymentRow => ({
    id: o.id, date: o.paid_at, customer: o.customer_name || "Name not given", trip: o.trip_title, travel: o.travel_date, amount: o.amount, currency: o.currency,
    state: o.handling === "cancelled" ? "cancelled" : o.payment === "review" ? "check" : "paid", projectId: projectFor(o),
  })).sort((a, b) => b.date.localeCompare(a.date));
  const awaiting: AwaitingRow[] = [
    ...requests.filter((r) => !r.kind.startsWith("cancelled-") && !r.order_id && r.share && r.amount > 0).map((r) => ({
      key: "request:" + r.id, customer: r.name, trip: r.title, travel: r.day, amount: r.amount,
      state: r.confirmed ? "Confirmed by the customer. Waiting for payment." : "Quote sent. Waiting for the customer.", href: "/quotations",
    })),
    // A checkout started in the last day may still be paid; older ones were abandoned.
    ...orders.filter((o) => o.payment === "pending" && o.handling !== "cancelled" && Date.parse(o.created_at) > now - 86_400_000).map((o) => ({
      key: "order:" + o.id, customer: o.customer_name || "Name not given yet", trip: o.trip_title, travel: o.travel_date, amount: o.amount,
      state: "Paying now on the website.", href: "/bookings?order=" + encodeURIComponent(o.id),
    })),
    // A confirmed join or private booking whose payment did not go through is still wanted until its date.
    ...orders.filter((o) => ["failed", "expired"].includes(o.payment) && o.request_id && o.handling !== "cancelled" && (!o.travel_date || o.travel_date >= today)).map((o) => ({
      key: "order:" + o.id, customer: o.customer_name || "Name not given yet", trip: o.trip_title, travel: o.travel_date, amount: o.amount,
      state: "The payment did not go through. The customer can pay again from My trips.", href: "/bookings?order=" + encodeURIComponent(o.id),
    })),
  ];
  const month = today.slice(0, 7), paid = received.filter((r) => r.state === "paid");
  return {
    received, awaiting,
    totals: {
      thisMonth: paid.filter((r) => r.date.slice(0, 7) === month).reduce((n, r) => n + r.amount, 0),
      awaiting: awaiting.reduce((n, r) => n + r.amount, 0),
      toCheck: received.filter((r) => r.state !== "paid").length,
      noProject: paid.filter((r) => !r.projectId && r.travel >= today).length,
    },
  };
}

/** Paid bookings a Project can count as revenue. Project finance links them by this source ID. */
export function receiptSources(orders: DeliveryOrder[]) {
  return orders.filter((o) => o.payment === "paid" && o.handling !== "cancelled" && o.currency.toLowerCase() === "thb")
    .map((o) => ({ source: "ORDER:" + o.id, title: `${o.id} · ${o.customer_name || "Name not given"} · ${o.trip_title}`, amountSatang: o.amount, date: o.paid_at.slice(0, 10) }));
}
