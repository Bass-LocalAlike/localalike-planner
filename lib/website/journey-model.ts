// The three ways to travel, as one list for Sales. Everything is read from the stores the website already uses
// (website_requests, website_orders, trip types); nothing here is stored twice.
//   Standard trip: Book > Pay > Travel > Feedback
//   Join tour:     Interest > Min. reached > Book > Pay > Travel > Feedback
//   Private tour:  Request > Itinerary + quote > Book > Pay > Travel > Feedback  (corporate, school, agency too)

export type Flow = "standard" | "join" | "private";
export const FLOWS: Record<Flow, { label: string; steps: string[] }> = {
  standard: { label: "Standard trips", steps: ["Book", "Pay", "Travel", "Feedback"] },
  join: { label: "Join tours", steps: ["Interest", "Min. reached", "Book", "Pay", "Travel", "Feedback"] },
  private: { label: "Private & groups", steps: ["Request", "Itinerary + quote", "Book", "Pay", "Travel", "Feedback"] },
};
/** After this many days past the trip, a booking leaves the to-do list. */
export const FEEDBACK_DAYS = 14;

export type JourneyRequest = { id: string; kind: string; slug: string; day: string; guests: number; minimum: number; name: string; title: string; amount: number; share: string; confirmed: number; booking: string; order_id: string; created: number };
export type JourneyOrder = { id: string; payment: string; handling: string; trip_slug: string; trip_title: string; travel_date: string; quantity: number; amount: number; currency: string; customer_name: string; customer_note: string; created_at: string; paid_at: string; owner: string };
export type Action = "take-request" | "take-order" | "publish-group";
export type JourneyRow = {
  key: string; flow: Flow; step: number; next: string; who: string; trip: string; date: string; people: number;
  amount: number; currency: string; owner: string; done: boolean; extras: boolean; action?: Action;
  open: { href: string; label: string }; requestId?: string; orderId?: string; slug?: string; minimum?: number; created: string;
  /** True when the trip has no confirmed type yet, so "standard" is only the fallback. */
  unconfirmed?: boolean;
};
export type Journey = { rows: JourneyRow[]; counts: Record<Flow, number>; insight: { paidThisMonth: number; travellersThisMonth: number; waiting: number; startingSoon: number } };

const isCancelled = (kind: string) => kind.startsWith("cancelled-");
export const addDays = (day: string, days: number) => new Date(Date.parse(day + "T00:00:00Z") + days * 86_400_000).toISOString().slice(0, 10);
/** A stored owner is an email; anything else is a booking ID from the retired Sales pipeline. */
export const ownerName = (booking: string) => (!booking ? "" : booking.includes("@") ? booking.split("@")[0] : "Taken");

function orderRow(o: JourneyOrder, flow: Flow, today: string): JourneyRow {
  const steps = FLOWS[flow].steps, at = (name: string) => steps.indexOf(name);
  const date = o.travel_date, owner = ownerName(o.owner);
  let step = at("Pay"), next = "Waiting for the customer to pay.", done = false, action: Action | undefined;
  if (o.handling === "cancelled") { next = "Cancelled after the customer paid. Refund the payment in Stripe, then tell the customer."; done = !!date && addDays(date, FEEDBACK_DAYS) < today; }
  else if (o.payment === "review") next = "Stripe reported a different amount. Check it in Stripe before confirming.";
  else if (o.payment === "failed" || o.payment === "expired") {
    done = !!date && date < today;
    next = done ? "The payment never went through and the date has passed." : "The payment did not go through. Remind the customer to pay again from My trips.";
  }
  else if (o.payment === "paid" || o.payment === "contract") {
    const settled = o.payment === "paid" ? "Paid." : "Partner contract, not paid yet.";
    if (date === today) { step = at("Travel"); next = "Travelling today. Keep your phone on for the guide and the customers."; }
    else if (!date || date > today) {
      step = at("Travel");
      next = !o.owner ? `${settled} Take it, then confirm the trip with the customer.`
        : o.handling !== "confirmed" ? `${settled} Confirm the details with the customer, then set the booking's Follow-up to Confirmed.`
        : date ? `Confirmed. Trip on ${date}: send the final details a few days before.` : "Confirmed. Agree the travel date with the customer.";
    }
    else { step = at("Feedback"); next = "Trip done. Ask for feedback: the survey link is in the customer's My trips."; done = addDays(date, FEEDBACK_DAYS) < today; }
    if (!o.owner) action = "take-order";
  }
  return {
    key: "order:" + o.id, flow, step, next, who: o.customer_name || "Name not given yet", trip: o.trip_title, date, people: o.quantity,
    amount: o.amount, currency: o.currency, owner, done, extras: o.customer_note.startsWith("Extra services:"), action,
    open: { href: "/bookings?order=" + encodeURIComponent(o.id), label: "Open booking" }, orderId: o.id, created: o.created_at,
  };
}

export function buildJourney(input: { requests: JourneyRequest[]; orders: JourneyOrder[]; types: Record<string, string>; today: string }): Journey {
  const { requests, orders, types, today } = input, rows: JourneyRow[] = [];
  const fromRequest = new Map(requests.filter((r) => r.order_id).map((r) => [r.order_id, r]));
  const iso = (ms: number) => new Date(ms).toISOString();

  // Availability is a standard booking step even when Sales must confirm the date.
  for(const r of requests){
    if(r.kind!=="individual"||r.order_id)continue;
    rows.push({key:"request:"+r.id,flow:"standard",step:0,who:r.name,trip:r.title,date:r.day,people:r.guests,
      next:!r.booking?"Take request and check availability.":!r.share?"Confirm the date and send the price.":r.confirmed?"Waiting for payment.":"Waiting for confirmation.",
      amount:r.amount,currency:"thb",owner:ownerName(r.booking),done:false,extras:false,action:r.booking?undefined:"take-request",
      open:{href:"/quotations",label:"Review availability"},requestId:r.id,created:iso(r.created)});
  }

  // Private tours and business requests, until they become a booking.
  for (const r of requests) {
    if (isCancelled(r.kind) || r.order_id || !["private", "corporate"].includes(r.kind)) continue;
    const steps = FLOWS.private.steps;
    const [step, next, action]: [number, string, Action | undefined] = !r.booking ? [0, "New request. Take it, then contact the customer.", "take-request"]
      : !r.share ? [1, "Write the itinerary and the price, then publish it to the customer.", undefined]
      : [steps.indexOf("Book"), r.confirmed ? "The customer confirmed. Waiting for their payment." : "Quote shared. Waiting for the customer to confirm and pay.", undefined];
    rows.push({
      key: "request:" + r.id, flow: "private", step, next, who: r.name, trip: r.title + (r.kind === "corporate" ? " · business" : ""), date: r.day, people: r.guests,
      amount: r.amount, currency: "thb", owner: ownerName(r.booking), done: false, extras: false, action,
      open: { href: "/quotations", label: r.share ? "Open quote" : "Write quote" }, requestId: r.id, created: iso(r.created),
    });
  }

  // Join tours: one row per trip and date, counting everyone interested who has not booked yet.
  const groups = new Map<string, JourneyRequest[]>();
  for (const r of requests) if (r.kind === "interest" && !r.order_id) groups.set(r.slug + "|" + r.day, [...(groups.get(r.slug + "|" + r.day) || []), r]);
  for (const [, list] of groups) {
    const all = requests.filter((r) => r.kind === "interest" && r.slug === list[0].slug && r.day === list[0].day);
    const people = all.reduce((sum, r) => sum + r.guests, 0), minimum = Math.max(1, ...all.map((r) => r.minimum)), first = list[0];
    const unshared = list.filter((r) => !r.share).length;
    const [step, next, action]: [number, string, Action | undefined] = people < minimum ? [0, `${minimum - people} more traveller${minimum - people === 1 ? "" : "s"} needed to run this date.`, undefined]
      : unshared ? [1, `Minimum reached. Publish the price to the ${unshared} customer${unshared === 1 ? "" : "s"} waiting.`, "publish-group"]
      : [2, "Price shared. Waiting for them to confirm and pay.", undefined];
    rows.push({
      key: "join:" + first.slug + "|" + first.day, flow: "join", step, next, who: `${list.length} customer${list.length === 1 ? "" : "s"} interested`, trip: first.title, date: first.day,
      people, amount: 0, currency: "thb", owner: "", done: !!first.day && first.day < today, extras: false, action,
      open: { href: "/quotations", label: "Open requests" }, slug: first.slug, minimum, created: iso(Math.min(...list.map((r) => r.created))),
    });
  }

  // Bookings, in whichever flow they came from.
  for (const o of orders) {
    const source = fromRequest.get(o.id);
    // A cancelled booking stays only while money may be owed back; a failed payment stays when it came from a
    // request the customer confirmed, because that booking is still wanted. Abandoned checkouts do not.
    const keep = o.handling === "cancelled" ? ["paid", "review"].includes(o.payment)
      : ["pending", "paid", "review", "contract"].includes(o.payment) || (!!source && ["failed", "expired"].includes(o.payment));
    if (!keep) continue;
    const flow: Flow = source ? (source.kind.replace("cancelled-", "") === "interest" ? "join" : source.kind.replace("cancelled-", "")==="individual"?"standard":"private")
      : types[o.trip_slug] === "join" ? "join" : ["private", "corporate"].includes(o.trip_slug) || types[o.trip_slug] === "private" ? "private" : "standard";
    rows.push({ ...orderRow(o, flow, today), ...(!source && !types[o.trip_slug] && !["private", "corporate"].includes(o.trip_slug) ? { unconfirmed: true } : {}) });
  }

  rows.sort((a, b) => Number(!!b.action) - Number(!!a.action) || (a.date || "9999").localeCompare(b.date || "9999") || b.created.localeCompare(a.created));
  const active = rows.filter((r) => !r.done), month = today.slice(0, 7), soon = addDays(today, 7);
  const paid = orders.filter((o) => o.payment === "paid" && o.handling !== "cancelled" && o.paid_at.slice(0, 7) === month);
  return {
    rows,
    counts: { standard: active.filter((r) => r.flow === "standard").length, join: active.filter((r) => r.flow === "join").length, private: active.filter((r) => r.flow === "private").length },
    insight: {
      paidThisMonth: paid.reduce((sum, o) => sum + o.amount, 0), travellersThisMonth: paid.reduce((sum, o) => sum + o.quantity, 0),
      waiting: active.filter((r) => r.action === "take-request" || r.action === "take-order").length,
      startingSoon: active.filter((r) => r.orderId && FLOWS[r.flow].steps[r.step] === "Travel" && r.date >= today && r.date <= soon).length,
    },
  };
}

export type SourceRow = { id: string; title: string; status: string; owner?: string; date?: string; href: string; source: string };
/**
 * Company pages' "sales" and "bookings" sources, from the website's own records (they read the retired Sales store
 * before): sales is every open trip in Sales' list; bookings is every paid or partner-contract booking that is not cancelled.
 */
export function journeySources(kind: "sales" | "bookings", journey: Journey, orders: JourneyOrder[]): SourceRow[] {
  if (kind === "sales") return journey.rows.filter((r) => !r.done).map((r) => ({ id: r.key, title: r.trip || r.who || r.key, status: r.next, owner: r.owner, date: r.date, href: r.open.href, source: "Sales" }));
  return orders.filter((o) => ["paid", "review", "contract"].includes(o.payment) && o.handling !== "cancelled").map((o) => ({
    id: o.id, title: o.trip_title || o.id, status: o.payment === "contract" ? "Partner contract · not paid yet" : o.payment === "review" ? "Paid · in review" : "Paid", owner: o.owner, date: o.travel_date, href: "/bookings?order=" + encodeURIComponent(o.id), source: "Website booking",
  }));
}
