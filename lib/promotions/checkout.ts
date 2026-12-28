import { quote, type Line, type Quote, type TravelType } from "./model";
import { findCoupon, livePromotions, pointsBalance, reclaimRefunded, releaseStale, usageOf } from "./store";

// Prices a booking with the customer's coupon and points. The amounts always come from stored content and the
// customer's own ledger; the form only says which coupon and how many points they want to use.
export type Wanted = { coupon: string; points: string };
export type Priced = Quote & {
  balance: number;
  /** The points program running now, if any: how many points take ฿1 off. */
  rate: number;
  couponId: string;
  pointsId: string;
  /** Set when the coupon the customer typed can't be used, with the reason. */
  couponProblem: string;
  pointsProblem: string;
};

export const travelTypeOf = (trip: { group?: unknown; kind?: string; minimum?: number }): TravelType => (trip.group || trip.kind==="Standard trip"?"standard":trip.kind==="Private Tour"?"private":trip.kind==="Join Tour" || (trip.minimum ?? 1)>1?"join":"standard");

/** `points` is a number or "max" (as many as the booking allows). Without a signed-in account, points are left out. */
export async function priceBooking(sub: string, lines: Line[], wanted: Wanted, day: string): Promise<Priced> {
  if (sub) await releaseStale(sub, day).catch(() => undefined);
  // Points given for a booking that was refunded afterwards, in full or in part, come off before the balance is used.
  if (sub) await reclaimRefunded(sub).catch(() => undefined);
  const [coupon, program, balance] = await Promise.all([
    wanted.coupon ? findCoupon(wanted.coupon, day) : Promise.resolve(null),
    livePromotions("points", day).then((list) => list[0] || null),
    sub ? pointsBalance(sub) : Promise.resolve(0),
  ]);
  const couponUsage = coupon ? await usageOf(coupon.id, sub) : undefined, pointsUsage = program && sub ? await usageOf(program.id, sub) : undefined;
  const use = !sub || !program ? 0 : wanted.points === "max" ? balance : Math.max(0, Math.floor(Number(wanted.points) || 0));
  const result = quote(lines, day, coupon ? { promotion: coupon, usage: couponUsage } : undefined, program && use ? { promotion: program, usage: pointsUsage, balance, use } : undefined);
  const couponProblem = wanted.coupon ? (!coupon ? "That coupon code isn't valid now." : result.couponDiscount ? "" : result.notes[0] || "That coupon can't be used on this booking.") : "";
  const pointsProblem = wanted.points && wanted.points !== "0" ? (!sub ? "Sign in to use your points." : !program ? "Points can't be used right now." : result.pointsUsed ? "" : result.notes.at(-1) || "Your points can't be used on this booking.") : "";
  return { ...result, balance, rate: program?.pointsPerBaht || 0, couponId: result.couponDiscount ? coupon!.id : "", pointsId: result.pointsUsed ? program!.id : "", couponProblem, pointsProblem };
}
/** What a booking holds until it is paid: one row per promotion used. */
export const usesOf = (priced: Priced) => [
  ...(priced.couponId ? [{ promotion: priced.couponId, discount: priced.couponDiscount, points: 0 }] : []),
  ...(priced.pointsId ? [{ promotion: priced.pointsId, discount: priced.pointsDiscount, points: priced.pointsUsed }] : []),
];
