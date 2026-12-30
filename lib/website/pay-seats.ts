// Before a new payment page opens for an existing booking: is there still a seat, and is the departure still on sale?
// A failed or expired payment gave the seats back, so someone else may have them now.
import { seatCheck, seatLimit } from "../projects/trip-live-seats";
import { departureAt } from "../projects/trip-links-store";
import { fitsDay, seatsTaken, type Order } from "./orders";
import { today } from "./requests";
import { staffSale } from "./staff-sales";
import { publicSite } from "./store";

type Booking = Pick<Order, "tripSlug" | "travelDate" | "quantity" | "payment"> & { id?: string };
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
 * A booking Sales made is never refused for seats: Sales may sell more than there are, and was warned (seatWarning).
 * `onSale` also asks that the departure still takes bookings. The team's own payment links skip that: the team decided.
 */
export async function seatsToPay(order: Booking, onSale = false): Promise<"closed" | { limit: Limit | null }> {
  if (order.id && (await staffSale(order.id))) return { limit: null };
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
export type SeatWarning = { title: string; date: string; left: number; over: number };
/**
 * What Sales is told before selling: how many seats the day has left, and how many this sale goes over. Null when the
 * day has no limit or everyone fits. It never stops the sale.
 */
export async function seatWarning(slug: string, date: string, guests: number, title = ""): Promise<SeatWarning | null> {
  const departure = await departureAt(slug, date).catch(() => null), max = Math.min(await dailyCap(slug), departure?.seatsMax ?? Infinity);
  if (!Number.isFinite(max)) return null;
  const left = Math.max(0, max - (await seatsTaken(slug, date)));
  return guests > left ? { title, date, left, over: guests - left } : null;
}
