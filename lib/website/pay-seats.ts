// Before a new payment page opens for an existing booking: is there still a seat, and is the departure still on sale?
// A failed or expired payment gave the seats back, so someone else may have them now.
import { seatCheck, seatLimit } from "../projects/trip-live-seats";
import { fitsDay, type Order } from "./orders";
import { today } from "./requests";
import { publicSite } from "./store";

type Booking = Pick<Order, "tripSlug" | "travelDate" | "quantity" | "payment">;
type Limit = { slug: string; date: string; max: number };

/** The most travellers a day of a group program takes, from its live program and not the cached page. */
async function dailyCap(slug: string) {
  if (!(await publicSite()).site.trips.find((trip) => trip.slug === slug)?.group) return Infinity;
  const { programs, retail } = await import("./programs");
  const program = (await programs()).find((item) => item.slug === slug);
  return (program && retail(program).group?.dailyCap) || Infinity;
}
/**
 * "closed" when the booking cannot be paid any more; otherwise the seat limit replaceSession must enforce, or null.
 * `onSale` also asks that the departure still takes bookings. The team's own payment links skip that: the team decided.
 */
export async function seatsToPay(order: Booking, onSale = false): Promise<"closed" | { limit: Limit | null }> {
  const { tripSlug: slug, travelDate: date } = order;
  if (onSale) {
    const state = await seatCheck(slug, date, order.quantity, today()).catch(() => "ok" as const);
    // A booking waiting for payment still holds its own seats, so a full departure does not refuse it.
    if (state === "closed" || (state === "full" && order.payment !== "pending")) return "closed";
  }
  const max = Math.min(await dailyCap(slug), (await seatLimit(slug, date).catch(() => null)) ?? Infinity);
  const limit = Number.isFinite(max) ? { slug, date, max } : null;
  return order.payment !== "pending" && (await seatsGone(order, limit)) ? "closed" : { limit };
}
export const seatsGone = async (order: Booking, limit: Limit | null) => !!limit && !(await fitsDay(limit.slug, limit.date, Math.max(0, order.quantity), limit.max));
