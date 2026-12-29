import { env } from "cloudflare:workers";
import { pointsEarned, type Promotion } from "./model";
import { creditMission, creditPoints, earnFrom, livePromotions, ownOrders, reclaimRefunded, refundedOrders, rewardInviter } from "./store";

// Points the customer has earned, worked out from what has actually happened. Run when the customer opens their account,
// so nothing is credited ahead of time and nothing twice (every credit is unique per reason and reference).
//  - A paid trip whose date has passed earns 100 points per ฿10 paid, if it was on or after the day earning started.
//  - A trip from before that day earns the same once the customer has reviewed it.
//  - Missions award their points when their condition is met, up to the times Marketing allows.
//  - The person who invited this customer gets their points once this customer has travelled; and this customer's own
//    friends who have travelled reward them.
//  - A booking earns for one account only, however many accounts show it, and a booking refunded in full earns nothing.
//    Points given for a booking are taken back in proportion to what was refunded (refunded / paid, rounded down).
type Db = NonNullable<typeof env.DB>;
/** `claimed`: only added to this profile by booking number and email, not made from it. */
export type Trip = { id: string; amount: number; day: string; title: string; reviewed: boolean; claimed: boolean };

async function rows<T>(db: Db, sql: string, ...values: unknown[]): Promise<T[]> {
  try { return (await db.prepare(sql).bind(...values).all<T>()).results; } catch { return []; } // a table not made yet means nothing yet
}
/** The paid, travelled, not cancelled bookings of a device profile, with whether each was reviewed. */
export async function travelledTrips(profile: string, day: string): Promise<Trip[]> {
  const db = env.DB;
  if (!db || !profile) return [];
  const found = await rows<{ id: string; amount: number; day: string; title: string; claimed: number }>(db, `SELECT o.id,o.amount,o.travel_date AS day,o.trip_title AS title,
    (NOT EXISTS(SELECT 1 FROM website_order_profiles p WHERE p.order_id=o.id AND p.profile=?1 AND p.claimed=0) AND NOT EXISTS(SELECT 1 FROM website_requests q WHERE q.order_id=o.id AND q.profile=?1)) AS claimed FROM website_orders o
    WHERE o.payment='paid' AND o.handling<>'cancelled' AND o.travel_date<?2 AND o.id IN (SELECT order_id FROM website_order_profiles WHERE profile=?1 UNION SELECT order_id FROM website_requests WHERE profile=?1 AND order_id<>'')
    ORDER BY o.travel_date DESC`, profile, day);
  if (!found.length) return [];
  const reviewed = new Set((await rows<{ participant: string }>(db, `SELECT participant FROM survey_responses WHERE completed=1 AND participant IN (${found.map(() => "?").join(",")})`, ...found.map((t) => "order:" + t.id))).map((r) => r.participant.slice(6)));
  return found.map((t) => ({ ...t, amount: Number(t.amount), reviewed: reviewed.has(t.id), claimed: !!t.claimed }));
}
/** The travelled trips that earn for this account: the bookings that are its own (one account per booking) and were not refunded in full. */
async function earningTrips(sub: string, profile: string, day: string) {
  const trips = await travelledTrips(profile, day);
  if (!trips.length) return trips;
  const [own, refunded] = await Promise.all([ownOrders(sub, trips), refundedOrders(trips.map((t) => t.id))]);
  return trips.filter((t) => own.has(t.id) && !refunded.has(t.id));
}
/** The inviter of this account is rewarded for its first trip that counts, oldest first. */
async function payInviter(friend: string, trips: Trip[], day: string) {
  for (const trip of [...trips].reverse()) if (await rewardInviter(friend, trip.id, day)) return true;
  return false;
}
async function profileOf(sub: string) {
  const db = env.DB;
  if (!db) return "";
  return (await rows<{ profile: string }>(db, "SELECT profile FROM website_accounts WHERE sub=?", sub))[0]?.profile || "";
}
async function missionCount(sub: string, mission: string) {
  const db = env.DB!;
  return Number((await rows<{ n: number }>(db, "SELECT count(*) AS n FROM promo_ledger WHERE sub=? AND reason='mission' AND ref LIKE ?", sub, mission + ":%"))[0]?.n || 0);
}
/** One mission: the references it can still pay for, oldest first, limited to the times left. The credit checks the times again itself, so two runs at once cannot pay more. */
async function payMission(sub: string, m: Promotion, refs: string[]) {
  const spec = m.mission!, left = Math.max(0, spec.times - (await missionCount(sub, m.id)));
  let paid = 0;
  for (const ref of refs) {
    if (paid >= left) break;
    if (await creditMission(sub, m.id, ref, spec.points, spec.times, spec.description || m.name)) paid++;
  }
  return paid;
}

export async function earnFor(sub: string, day: string) {
  const db = env.DB;
  if (!db || !sub) return { credited: 0 };
  await reclaimRefunded(sub).catch(() => undefined); // a table not made yet means no booking to take back from
  const profile = await profileOf(sub), trips = await earningTrips(sub, profile, day), start = await earnFrom();
  let credited = 0;
  if (start) for (const trip of [...trips].reverse()) {
    if (trip.day < start && !trip.reviewed) continue;
    const points = pointsEarned(trip.amount);
    if (points && (await creditPoints(sub, points, "trip", trip.id, trip.title))) credited++;
  }
  // A booking that was partly refunded before it earned gives back its share at once, not on the customer's next visit.
  if (credited) await reclaimRefunded(sub).catch(() => undefined);
  // Missions running now.
  const missions = await livePromotions("mission", day), oldestFirst = [...trips].reverse();
  for (const m of missions) {
    const t = m.mission!.trigger;
    const refs = t === "signup" ? ["account"]
      : t === "profile" ? ((await rows(db, "SELECT 1 AS one FROM website_profiles WHERE profile=?", profile)).length ? ["profile"] : [])
      : t === "first-trip" ? (oldestFirst[0] ? ["first"] : [])
      : t === "trip" ? oldestFirst.map((x) => x.id)
      : t === "review" ? oldestFirst.filter((x) => x.reviewed).map((x) => x.id)
      : t === "invite" ? (await rows<{ friend: string }>(db, "SELECT friend FROM promo_referrals WHERE inviter=? AND rewarded<>'' ORDER BY created", sub)).map((r) => r.friend)
      : [];
    credited += await payMission(sub, m, refs);
  }
  // Referrals both ways.
  if (trips.length && (await rows(db, "SELECT 1 AS one FROM promo_referrals WHERE friend=? AND rewarded=''", sub)).length && (await payInviter(sub, trips, day))) credited++;
  for (const { friend } of await rows<{ friend: string }>(db, "SELECT friend FROM promo_referrals WHERE inviter=? AND rewarded=''", sub)) {
    if (await payInviter(friend, await earningTrips(friend, await profileOf(friend), day), day)) credited++;
  }
  return { credited };
}
