// Explicit link from a program in the library (tour_programs.slug) to the website trips (website_content 'trip:<slug>')
// whose bookings, departures and visits belong to it. Nothing is inferred from names, URLs or dates: a program
// shows "Not linked" until someone with access links a trip. A website trip belongs to at most one program, so no
// booking is counted under two programs, and a program's own published page is never linked (it is already its key).
// Slugs are the shared keys every report, order and departure uses; renames follow through moveStatements.
export const SLUG = /^[a-z0-9][a-z0-9-]{0,139}$/;
export type ProgramTripLink = { program: string; trip: string; by: string; at: string };

export class LinkError extends Error { constructor(message: string, readonly status = 400) { super(message); } }

/** Checks one new link against what exists. Throws LinkError with the reason. */
export function checkLink(program: string, trip: string, known: { programs: Set<string>; trips: Set<string> }, links: ProgramTripLink[]) {
  if (!SLUG.test(program) || !known.programs.has(program)) throw new LinkError("Choose a program from the library.");
  if (!SLUG.test(trip) || !known.trips.has(trip)) throw new LinkError("Choose a website trip.");
  if (known.programs.has(trip)) throw new LinkError("That address is a program's own page; it already counts under that program.");
  const owner = links.find((l) => l.trip === trip);
  if (owner && owner.program !== program) throw new LinkError(`That website trip is already linked to ${owner.program}. Unlink it there first.`, 409);
}

/** The keys a program's report covers: its own key plus its linked website trips. */
export function programKeys(program: string, links: ProgramTripLink[]) {
  return [program, ...links.filter((l) => l.program === program).map((l) => l.trip).sort()];
}

/** Whether a report key belongs to the chosen program. On a program's own page (`program === scope`) its linked
 *  website trips count too; any other choice matches its key alone. No choice matches everything. */
export function inProgramScope(slug: string, program: string, scope: string, trips: string[]) {
  return !program || slug === program || (program === scope && trips.includes(slug));
}
