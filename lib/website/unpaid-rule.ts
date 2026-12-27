// A booking made on the website is cancelled when it is not paid within this time. No imports: the scheduler Worker
// (cloudflare/unpaid-orders-scheduler.ts) reads this file too.
export const UNPAID_MINUTES = 10;
/** Who the team sees as having cancelled it. */
export const UNPAID_BY = "Automatic: not paid in time";
/** The signed message the scheduler sends every minute there is something to cancel. */
export const UNPAID_SWEEP = "sweep:unpaid-website-orders";
/**
 * Only bookings nobody on the team has touched. One the team recorded, or made a payment link for, has `handled_by`
 * set and stays open until the team cancels it. Takes one value: the time from `unpaidSince`.
 */
export const UNPAID_WHERE = "payment IN ('pending','failed','expired') AND handling<>'cancelled' AND handled_by='' AND created_at<=?";
export const unpaidSince = (now = Date.now()) => new Date(now - UNPAID_MINUTES * 60_000).toISOString();
/** When the customer must have paid by, in milliseconds. */
export const payBy = (createdAt: string) => Date.parse(createdAt) + UNPAID_MINUTES * 60_000;
export const overdue = (order: { payment: string; handling: string; handledBy: string; createdAt: string }, now = Date.now()) =>
  ["pending", "failed", "expired"].includes(order.payment) && order.handling !== "cancelled" && !order.handledBy && payBy(order.createdAt) <= now;
