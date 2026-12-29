// Trip types on the shared Project model. A website trip (content, keyed by slug), a Project (operations,
// keyed by Project ID) and bookings (website_orders) are linked, never copied. This file holds the rules
// only: no storage, no network.
import { optionStartDay } from "../website/option-dates";

export const TRIP_TYPES = ["standard", "join", "private"] as const;
export type TripType = (typeof TRIP_TYPES)[number];
export const TRIP_TYPE_LABEL: Record<TripType, string> = { standard: "Standard trip", join: "Join tour", private: "Private tour" };

/** A join-tour departure moves through these. "go" and "no_go" are staff decisions; nothing sets them automatically. */
export const GO_STATUSES = ["open", "go", "no_go", "moved"] as const;
export type GoStatus = (typeof GO_STATUSES)[number];

/**
 * Where a departure stands. A new departure is a draft (future date) or history (date today or earlier); it never starts
 * active. Only an active departure can be sold against when live seats are on, or be marked as going ahead. History is
 * a record of a past date: it is never on sale and never suggests that the trip ran.
 */
export const DEPARTURE_STAGES = ["draft", "active", "historical"] as const;
export type DepartureStage = (typeof DEPARTURE_STAGES)[number];
export const DEPARTURE_STAGE_LABEL: Record<DepartureStage, string> = { draft: "Draft · not active", active: "Active", historical: "History · past date" };

export type DepartureInput = { projectId: string; tripSlug: string; date: string; seatsMax: number | null; seatsMin: number | null; deadline: string };
export type Departure = DepartureInput & { goStatus: GoStatus; stage: DepartureStage; revision: number; updatedBy: string; updatedAt: string };
export type OrderSeat = { payment: string; handling: string; quantity: number };

export class TripLinkError extends Error {}

const PROJECT_ID = /^(?:PRJ[\w-]+|DEP[0-9a-f]{32})$/, SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const validProjectId = (value: unknown): value is string => typeof value === "string" && PROJECT_ID.test(value);
export const validTripSlug = (value: unknown): value is string => typeof value === "string" && value.length <= 200 && SLUG.test(value);
export function validDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(value + "T00:00:00Z");
  return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === value;
}
export const isTripType = (value: unknown): value is TripType => TRIP_TYPES.includes(value as TripType);

function seats(value: unknown, name: string) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 999) throw new TripLinkError(`${name} must be a whole number from 1 to 999.`);
  return n;
}

/** Checks a new or changed departure. The booking deadline defaults to the travel date. */
export function cleanDeparture(input: Partial<Record<keyof DepartureInput, unknown>>): DepartureInput {
  if (!validProjectId(input.projectId)) throw new TripLinkError("Invalid departure or legacy Project ID.");
  if (!validTripSlug(input.tripSlug)) throw new TripLinkError("A departure needs a website trip.");
  if (!validDay(input.date)) throw new TripLinkError("A departure needs a travel date (YYYY-MM-DD).");
  const seatsMax = seats(input.seatsMax, "Maximum seats"), seatsMin = seats(input.seatsMin, "Minimum seats");
  if (seatsMax !== null && seatsMin !== null && seatsMin > seatsMax) throw new TripLinkError("Minimum seats cannot be more than maximum seats.");
  const deadline = input.deadline === undefined || input.deadline === "" ? input.date : input.deadline;
  if (!validDay(deadline)) throw new TripLinkError("The booking deadline must be a date (YYYY-MM-DD).");
  if (deadline > input.date) throw new TripLinkError("The booking deadline cannot be after the travel date.");
  return { projectId: input.projectId, tripSlug: input.tripSlug, date: input.date, seatsMax, seatsMin, deadline };
}

/**
 * Seats counted from bookings, never typed in. Paid: paid, or paid and waiting for review. Contract: booked by a partner
 * who pays later. Held: checkout still open. A cancelled booking never counts, whatever its payment state.
 */
export function seatsFor(orders: OrderSeat[]) {
  let paid = 0, held = 0, contract = 0;
  for (const order of orders) {
    if (order.handling === "cancelled") continue;
    const quantity = Math.max(0, Math.trunc(Number(order.quantity) || 0));
    if (order.payment === "paid" || order.payment === "review") paid += quantity;
    else if (order.payment === "contract") contract += quantity;
    else if (order.payment === "pending") held += quantity;
  }
  return { paid, held, contract };
}

export type Suggestion = "minimum_reached" | "below_minimum_after_deadline" | "waiting" | "decided" | "minimum_missing" | "draft" | "historical";
/**
 * What the departure page suggests to staff. It never decides: go and no-go stay staff decisions. A draft or past
 * departure gets no go suggestion, and a missing minimum is shown as missing, never as reached.
 */
export function goSuggestion(departure: Pick<Departure, "seatsMin" | "deadline" | "goStatus"> & { stage?: DepartureStage }, paid: number, today: string): Suggestion {
  if (departure.stage === "historical") return "historical";
  if (departure.stage === "draft") return "draft";
  if (departure.goStatus !== "open") return "decided";
  if (departure.seatsMin === null) return "minimum_missing";
  if (paid >= departure.seatsMin) return "minimum_reached";
  return today > departure.deadline ? "below_minimum_after_deadline" : "waiting";
}

/** A new departure's stage: history for a date today or earlier, otherwise a draft. Never active. */
export const initialStage = (date: string, today: string): DepartureStage => (date <= today ? "historical" : "draft");

/** The departure days a trip offers: the start day of each dated option, the same reading as checkout. */
export function tripOptionDays(options: ReadonlyArray<{ label: string }> | undefined): string[] {
  return [...new Set((options || []).map((option) => optionStartDay(option.label)).filter((d): d is string => !!d))].sort();
}

/** Refuses a departure for a trip that is not a confirmed join tour, or on a day that is not one of its dated options. */
export function checkDepartureTarget(target: { type: TripType | null | undefined; optionDays: readonly string[]; date: string }) {
  if (target.type !== "join") throw new TripLinkError("Only a trip confirmed as Join tour can have departures. Confirm the trip's type first.");
  if (!validDay(target.date)) throw new TripLinkError("A departure needs a travel date (YYYY-MM-DD).");
  if (!target.optionDays.includes(target.date)) {
    throw new TripLinkError(target.optionDays.length
      ? `That date is not one of the trip's dated options (${target.optionDays.join(", ")}). Add it to the trip first.`
      : "This trip has no dated options. Add the date to the trip first.");
  }
}

/** Why a departure cannot be made active yet. Empty when it can. */
export function activationProblems(departure: Pick<Departure, "date" | "deadline" | "seatsMax" | "seatsMin" | "stage">, today: string): string[] {
  if (departure.stage === "historical") return ["A past departure is kept as history and cannot be activated."];
  const problems: string[] = [];
  if (departure.date <= today) problems.push("The travel date has passed.");
  else if (departure.deadline < today) problems.push("The booking deadline has passed.");
  if (departure.seatsMax === null) problems.push("Set the maximum seats.");
  if (departure.seatsMin === null) problems.push("Set the minimum to go ahead.");
  return problems;
}

/** Settings staff should notice on a departure that is not history. */
export function departureWarnings(departure: Pick<Departure, "date" | "deadline" | "seatsMax" | "seatsMin" | "stage">): string[] {
  if (departure.stage === "historical") return [];
  const warnings: string[] = [];
  if (departure.seatsMax === null) warnings.push("No maximum seats set.");
  if (departure.seatsMin === null) warnings.push("No minimum to go ahead set.");
  if (departure.deadline === departure.date) warnings.push("The booking deadline is the travel date.");
  return warnings;
}

/** Seats left to sell, or null when the departure has no maximum. Held checkouts and contract bookings count as taken. */
export function seatsLeft(seatsMax: number | null, counted: { paid: number; held: number; contract?: number }) {
  return seatsMax === null ? null : Math.max(0, seatsMax - counted.paid - counted.held - (counted.contract || 0));
}

/**
 * A first guess for the review list, from the trip's own settings. The website's "kind" text is not used: the
 * inventory of 24 December 2026 found it unreliable. Staff-confirmed types are stored and always win.
 */
export function suggestTripType(trip: { booking?: string; minimum?: number; group?: unknown; perPerson?: boolean }): TripType {
  if (trip.booking === "enquiry") return "private";
  if ((trip.minimum ?? 0) > 0 || trip.group || trip.perPerson) return "join";
  return "standard";
}
