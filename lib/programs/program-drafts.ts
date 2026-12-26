// A new library program drafted from a website trip's own content. Nothing is invented: title, place, itinerary,
// cover and the dates of the trip's dated options are copied; rates are left empty, held until confirmed, so the
// program cannot be published, quoted or listed on the website. One program per source trip.
import type { Trip } from "../website/model";
import type { Program } from "../website/programs";
import { tripOptionDays } from "../projects/trip-links-model";

export class DraftError extends Error {}

export function draftProgramFromTrip(trip: Trip, existing: ReadonlyArray<{ source?: string }>, slug: string): Program {
  if (!trip?.slug || !trip.title) throw new DraftError("Choose a website trip.");
  const source = "trip:" + trip.slug;
  if (existing.some((p) => p.source === source)) throw new DraftError("A program made from this trip already exists.");
  const days = tripOptionDays(trip.options);
  if (!days.length) throw new DraftError("This trip has no dated options to set the program's dates from.");
  return {
    slug, title: trip.title, place: trip.place || "", region: trip.region || "",
    description: trip.description || "", images: (trip.images || []).slice(0, 1), variants: [],
    start: days[0], end: days[days.length - 1], source,
  };
}
