// Promotions, points and referrals: the rules, with no storage. Amounts are in satang (1 baht = 100), like orders.
// Agreed rules: docs/MEMBER-PROMOTIONS.md. Every discount comes out of Local Alike's margin, never the community's share,
// so an order keeps its discount as a separate figure for finance.

export class PromotionError extends Error { constructor(message: string, public status = 400) { super(message); } }
/** The offer reached one of its limits after the booking was priced. `points`: it was the points program, not a coupon. */
export class OfferUsedUp extends PromotionError { constructor(public points: boolean) { super("This offer has been fully used.", 409); } }

/** Spending ฿10 earns 100 points. Only whole baht count. */
export const POINTS_PER_BAHT_SPENT = 10;
export const pointsEarned = (satang: number) => Math.max(0, Math.floor(satang / 100)) * POINTS_PER_BAHT_SPENT;
/** Card payments below this are refused by the payment provider, so a discount never takes a booking under it. */
export const MIN_PAYABLE = 2000;

export const KINDS = ["coupon", "points", "referral", "mission", "bundle"] as const;
export type PromotionKind = (typeof KINDS)[number];
export const STATUSES = ["draft", "active", "paused", "ended"] as const;
export type PromotionStatus = (typeof STATUSES)[number];
export const TRAVEL_TYPES = ["standard", "join", "private"] as const;
export type TravelType = (typeof TRAVEL_TYPES)[number];
export const MISSION_TRIGGERS = ["signup", "profile", "first-trip", "trip", "review", "invite", "product-order"] as const;
export type MissionTrigger = (typeof MISSION_TRIGGERS)[number];

/** What a promotion covers. Empty lists mean "any". */
export type Scope = { on: "all" | "trips" | "products"; travelTypes: TravelType[]; trips: string[]; brands: string[]; categories: string[]; products: string[] };
/** Zero means no limit. Money in satang, share in percent of the covered amount. */
export type Limits = { minSpend: number; maxShare: number; maxDiscount: number; perCustomer: number; totalUses: number; budget: number };
/**
 * `afterDecline`: sent for approval again after an Admin declined it; only an Admin can withdraw such a request.
 * `required`: a coupon that customers cannot use until it is approved. The server sets it on every coupon someone who
 * is not an Admin creates or materially changes. A coupon saved before approval became required has no mark and keeps
 * working as it did (see `approvalAfterSave`).
 */
export type Approval = { state: "none" | "requested" | "approved" | "declined"; by?: string; at?: string; note?: string; afterDecline?: boolean; required?: boolean };

export type Promotion = {
  id: string;
  name: string;
  kind: PromotionKind;
  status: PromotionStatus;
  /** Bangkok dates, inclusive; empty = open-ended. */
  starts: string;
  ends: string;
  scope: Scope;
  limits: Limits;
  /** coupon */
  code?: string;
  discount?: { type: "percent" | "amount"; value: number };
  /** coupon: listed in signed-in customers' My rewards. Otherwise only people given the code can use it. */
  showInRewards?: boolean;
  /** points: how many points take ฿1 off in this program. */
  pointsPerBaht?: number;
  /** referral: points for the invited friend (usable on the booking they are making) and for the inviter (after the friend's trip). */
  friendPoints?: number;
  inviterPoints?: number;
  /** mission */
  mission?: { trigger: MissionTrigger; points: number; times: number; description: string };
  /** bundle (Sales' Promotions & Bundles) */
  bundle?: { items: string[]; price: number };
  note: string;
  approval: Approval;
  updated: string;
  updatedBy: string;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const list = (v: unknown, max = 200) => (Array.isArray(v) ? [...new Set(v.map((x) => text(x, 140)).filter(Boolean))].slice(0, max) : []);
const whole = (v: unknown, label: string, max = 1e12) => {
  const n = v === "" || v == null ? 0 : Number(v);
  if (!Number.isFinite(n) || n < 0 || n > max || Math.floor(n) !== n) throw new PromotionError(`${label} must be a whole number from 0 to ${max}.`);
  return n;
};
const oneOf = <T extends string>(v: unknown, options: readonly T[], label: string, fallback?: T): T => {
  const s = String(v ?? fallback ?? "");
  if (!(options as readonly string[]).includes(s)) throw new PromotionError(`Choose a valid ${label}.`);
  return s as T;
};
export const couponCode = (v: unknown) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 24);

/** Checks and tidies a promotion from the back office. Throws PromotionError with a message for the person editing. */
export function cleanPromotion(input: Record<string, unknown>, actor: string, now = new Date()): Promotion {
  const kind = oneOf(input.kind, KINDS, "promotion type");
  const name = text(input.name, 120);
  if (!name) throw new PromotionError("Give the promotion a name.");
  const id = text(input.id, 64) || `promo-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  if (!/^[a-z0-9-]{3,64}$/.test(id)) throw new PromotionError("Invalid promotion id.");
  const starts = text(input.starts, 10), ends = text(input.ends, 10);
  if ((starts && !DAY.test(starts)) || (ends && !DAY.test(ends))) throw new PromotionError("Dates must be YYYY-MM-DD.");
  if (starts && ends && ends < starts) throw new PromotionError("The end date is before the start date.");
  const s = (input.scope || {}) as Record<string, unknown>, l = (input.limits || {}) as Record<string, unknown>;
  const scope: Scope = {
    on: oneOf(s.on, ["all", "trips", "products"] as const, "coverage", "all"),
    travelTypes: list(s.travelTypes).filter((t): t is TravelType => (TRAVEL_TYPES as readonly string[]).includes(t)),
    trips: list(s.trips), brands: list(s.brands), categories: list(s.categories), products: list(s.products),
  };
  const limits: Limits = {
    minSpend: whole(l.minSpend, "Minimum spend"), maxShare: whole(l.maxShare, "Largest share of a booking", 100),
    maxDiscount: whole(l.maxDiscount, "Largest discount"), perCustomer: whole(l.perCustomer, "Uses per customer", 1e6),
    totalUses: whole(l.totalUses, "Total uses", 1e9), budget: whole(l.budget, "Budget"),
  };
  const a = (input.approval || {}) as Record<string, unknown>;
  const promotion: Promotion = {
    id, name, kind, status: oneOf(input.status, STATUSES, "status", "draft"), starts, ends, scope, limits,
    note: text(input.note, 1000),
    approval: { state: oneOf(a.state, ["none", "requested", "approved", "declined"] as const, "approval state", "none"), ...(a.by ? { by: text(a.by, 160) } : {}), ...(a.at ? { at: text(a.at, 40) } : {}), ...(a.note ? { note: text(a.note, 500) } : {}), ...(a.state === "requested" && a.afterDecline === true ? { afterDecline: true } : {}), ...(a.required === true ? { required: true } : {}) },
    updated: now.toISOString(), updatedBy: text(actor, 160),
  };
  if (kind === "coupon") {
    const code = couponCode(input.code);
    if (code.length < 4) throw new PromotionError("A coupon code needs at least 4 letters or numbers.");
    const d = (input.discount || {}) as Record<string, unknown>, type = oneOf(d.type, ["percent", "amount"] as const, "discount type");
    const value = whole(d.value, type === "percent" ? "Discount percent" : "Discount amount", type === "percent" ? 100 : 1e12);
    if (!value) throw new PromotionError("Set how much the coupon takes off.");
    promotion.code = code; promotion.discount = { type, value }; promotion.showInRewards = input.showInRewards === true;
  }
  if (kind === "points") {
    promotion.pointsPerBaht = whole(input.pointsPerBaht, "Points for ฿1", 1e6);
    if (!promotion.pointsPerBaht) throw new PromotionError("Set how many points take ฿1 off.");
  }
  if (kind === "referral") {
    promotion.friendPoints = whole(input.friendPoints, "Friend's points", 1e9);
    promotion.inviterPoints = whole(input.inviterPoints, "Inviter's points", 1e9);
    if (!promotion.friendPoints && !promotion.inviterPoints) throw new PromotionError("Set the points for the friend, the inviter or both.");
  }
  if (kind === "mission") {
    const m = (input.mission || {}) as Record<string, unknown>;
    promotion.mission = { trigger: oneOf(m.trigger, MISSION_TRIGGERS, "mission trigger"), points: whole(m.points, "Mission points", 1e9), times: Math.max(1, whole(m.times, "Times a customer can complete it", 1000)), description: text(m.description, 300) };
    if (!promotion.mission.points) throw new PromotionError("Set the points the mission gives.");
  }
  if (kind === "bundle") {
    const b = (input.bundle || {}) as Record<string, unknown>;
    promotion.bundle = { items: list(b.items, 50), price: whole(b.price, "Bundle price") };
    if (!promotion.bundle.items.length) throw new PromotionError("List what the bundle includes.");
  }
  return promotion;
}

/** One thing being paid for. A trip line names its slug and travel type; a product line its brand, category and product. */
export type Line = { kind: "trip" | "product"; amount: number; travelType?: TravelType; trip?: string; brand?: string; category?: string; product?: string };
/** A coupon that must be approved before customers can use it, and has not been. */
export const needsApproval = (p: Pick<Promotion, "kind" | "approval">) => p.kind === "coupon" && p.approval.required === true && p.approval.state !== "approved";
export const isLive = (p: Promotion, day: string) => p.status === "active" && (!p.starts || p.starts <= day) && (!p.ends || day <= p.ends) && p.approval.state !== "requested" && p.approval.state !== "declined" && !needsApproval(p);

/** What a coupon gives and to whom: its code, discount, limits, cover, dates and whether it is listed. A change to any of these needs a new approval; the name, the note and the status do not. */
export const couponTerms = (p: Promotion) => JSON.stringify([p.code, p.discount, p.limits, p.scope, p.starts, p.ends, p.showInRewards === true]);
/**
 * The approval a promotion carries after a save. `next` is the cleaned promotion being saved, `before` what is stored.
 * Coupons: one created or materially changed by someone who is not an Admin cannot be used until an Admin approves it,
 * and is sent for approval straight away unless it is a draft. An Admin's own save is approved at once, except that a
 * request waiting for an answer or a decline stays for an explicit decision. A stored coupon with no `required` mark was
 * saved before approval became required: it stays usable until its terms change, unless it is still a draft (it was
 * never live). Other kinds keep the earlier rule: approval is optional and editing an approved one clears it.
 */
export function approvalAfterSave(before: Promotion | null, next: Promotion, admin: boolean, actor: string, at: string): Approval {
  const prev: Approval = before?.approval || { state: "none" };
  if (next.kind !== "coupon") return before && prev.state === "approved" && !admin ? { state: "none" } : prev;
  const was = before?.kind === "coupon" ? before : null, waiting = prev.state === "requested" || prev.state === "declined";
  if (admin) return waiting ? prev : { state: "approved", by: actor, at, required: true };
  const changed = !was || couponTerms(was) !== couponTerms(next);
  const neverLive = !!was && !prev.required && was.status === "draft", open = prev.required === true && prev.state === "none";
  if (!changed && !neverLive && !open) return prev;
  if (waiting) return { ...prev, required: true };
  return next.status === "draft" ? { state: "none", required: true } : { state: "requested", by: actor, at, required: true };
}
export function covers(scope: Scope, line: Line) {
  if (scope.on === "trips" && line.kind !== "trip") return false;
  if (scope.on === "products" && line.kind !== "product") return false;
  const has = (values: string[], value?: string) => !values.length || (!!value && values.includes(value));
  // A promotion for "all" that names only products doesn't cover trips, and the other way round.
  const tripFilters = scope.travelTypes.length + scope.trips.length, productFilters = scope.brands.length + scope.categories.length + scope.products.length;
  if (line.kind === "trip") return has(scope.travelTypes, line.travelType) && has(scope.trips, line.trip) && (scope.on === "trips" || !productFilters || !!tripFilters);
  return has(scope.brands, line.brand) && has(scope.categories, line.category) && has(scope.products, line.product) && (scope.on === "products" || !tripFilters || !!productFilters);
}
/** How often a promotion has been used: by this customer, by everyone, and the discount given so far (satang). */
export type Usage = { mine: number; total: number; spent: number };
const NO_USAGE: Usage = { mine: 0, total: 0, spent: 0 };

/** Why a promotion can't be used on this basket, or "" when it can. Customer-facing words. */
export function blocked(p: Promotion, lines: Line[], day: string, usage: Usage = NO_USAGE) {
  if (!isLive(p, day)) return "This offer isn't available now.";
  const covered = lines.filter((l) => covers(p.scope, l)).reduce((sum, l) => sum + l.amount, 0);
  if (!covered) return "This offer doesn't cover what you're booking.";
  if (p.limits.minSpend && covered < p.limits.minSpend) return `Spend at least ฿${(p.limits.minSpend / 100).toLocaleString("en-US")} to use this offer.`;
  if (p.limits.perCustomer && usage.mine >= p.limits.perCustomer) return "You've already used this offer.";
  if (p.limits.totalUses && usage.total >= p.limits.totalUses) return "This offer has been fully used.";
  if (p.limits.budget && usage.spent >= p.limits.budget) return "This offer has been fully used.";
  return "";
}

export type Quote = {
  subtotal: number;
  couponDiscount: number;
  pointsDiscount: number;
  pointsUsed: number;
  total: number;
  /** What stopped the coupon or points, for the customer. */
  notes: string[];
};
type CouponIn = { promotion: Promotion; usage?: Usage };
type PointsIn = { promotion: Promotion; usage?: Usage; balance: number; use: number };

/**
 * The price after one coupon and points, in that order (both together are allowed). Each promotion is held to its own
 * cover, share, cap and budget, and the total never drops below MIN_PAYABLE.
 */
export function quote(lines: Line[], day: string, coupon?: CouponIn, points?: PointsIn): Quote {
  const subtotal = lines.reduce((sum, l) => sum + Math.max(0, Math.round(l.amount)), 0), notes: string[] = [];
  let room = Math.max(0, subtotal - MIN_PAYABLE), couponDiscount = 0, pointsDiscount = 0, pointsUsed = 0;
  const capped = (p: Promotion, usage: Usage, wanted: number, alreadyOff: number) => {
    const covered = lines.filter((l) => covers(p.scope, l)).reduce((sum, l) => sum + l.amount, 0);
    let most = Math.max(0, covered - alreadyOff);
    if (p.limits.maxShare) most = Math.min(most, Math.floor((covered * p.limits.maxShare) / 100));
    if (p.limits.maxDiscount) most = Math.min(most, p.limits.maxDiscount);
    if (p.limits.budget) most = Math.min(most, Math.max(0, p.limits.budget - usage.spent));
    return Math.max(0, Math.min(wanted, most, room));
  };
  if (coupon) {
    const usage = coupon.usage || NO_USAGE, why = coupon.promotion.kind === "coupon" ? blocked(coupon.promotion, lines, day, usage) : "This isn't a coupon.";
    if (why) notes.push(why);
    else {
      const p = coupon.promotion, covered = lines.filter((l) => covers(p.scope, l)).reduce((sum, l) => sum + l.amount, 0);
      const wanted = p.discount!.type === "percent" ? Math.floor((covered * p.discount!.value) / 100) : p.discount!.value;
      couponDiscount = capped(p, usage, wanted, 0);
      room -= couponDiscount;
    }
  }
  if (points && points.use > 0) {
    const p = points.promotion, usage = points.usage || NO_USAGE, why = p.kind === "points" ? blocked(p, lines, day, usage) : "Points can't be used here.";
    const use = Math.min(Math.floor(points.use), Math.max(0, Math.floor(points.balance)));
    if (why) notes.push(why);
    else if (use < p.pointsPerBaht!) notes.push(`You need at least ${p.pointsPerBaht} points to take ฿1 off.`);
    else {
      const baht = Math.floor(capped(p, usage, Math.floor(use / p.pointsPerBaht!) * 100, couponDiscount) / 100);
      pointsDiscount = baht * 100;
      pointsUsed = baht * p.pointsPerBaht!;
    }
  }
  return { subtotal, couponDiscount, pointsDiscount, pointsUsed, total: subtotal - couponDiscount - pointsDiscount, notes };
}
