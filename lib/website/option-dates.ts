// One reading of a dated trip option's label, shared by checkout (lib/website/model.ts optionDate) and the
// migration review (lib/projects/trip-migration.ts optionDay), so a booking and its departure always use the same
// day. A range always means its START day: "9-11 January 2027" departs on 9 January. Labels that are not a real
// calendar date, or a range that ends before it starts, give null; nothing is guessed.
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

function monthOf(name: string): number {
  const n = name.toLowerCase();
  if (n.length < 3) return -1;
  return MONTHS.findIndex((m) => m === n || (m.startsWith(n) && n.length >= 3) || (n === "sept" && m === "september"));
}
function iso(year: number, month: number, day: number): string | null {
  const d = new Date(Date.UTC(year, month, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month || d.getUTCDate() !== day) return null;
  return d.toISOString().slice(0, 10);
}
const DASH = "\\s*[-–—]\\s*";

/** The start day of an option label as YYYY-MM-DD, or null. */
export function optionStartDay(label: string): string | null {
  const text = String(label || "");
  // 2027-01-09 (optionally a range "2027-01-09 - 2027-01-11": the first one).
  const isoMatch = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  if (isoMatch) return iso(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  // 28 December 2026 - 2 January 2027 (full start date): the start.
  // 30 January - 1 February 2027 (start month named, year once).
  const cross = new RegExp(`\\b(\\d{1,2})\\s+([A-Za-z]{3,})(?:\\s+(\\d{4}))?${DASH}(\\d{1,2})\\s+([A-Za-z]{3,})\\s+(\\d{4})\\b`).exec(text);
  if (cross) {
    const m1 = monthOf(cross[2]), m2 = monthOf(cross[5]), endYear = Number(cross[6]);
    if (m1 < 0 || m2 < 0) return null;
    const startYear = cross[3] ? Number(cross[3]) : m1 > m2 ? endYear - 1 : endYear;
    const start = iso(startYear, m1, Number(cross[1])), end = iso(endYear, m2, Number(cross[4]));
    return start && end && start < end ? start : null;
  }
  // 9-11 January 2027: the start.
  const range = new RegExp(`\\b(\\d{1,2})${DASH}(\\d{1,2})\\s+([A-Za-z]{3,})\\s+(\\d{4})\\b`).exec(text);
  if (range) {
    const month = monthOf(range[3]), year = Number(range[4]);
    if (month < 0) return null;
    const start = iso(year, month, Number(range[1])), end = iso(year, month, Number(range[2]));
    return start && end && start < end ? start : null;
  }
  // 25 December 2026.
  const single = /\b(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})\b/.exec(text);
  if (single) {
    const month = monthOf(single[2]);
    return month < 0 ? null : iso(Number(single[3]), month, Number(single[1]));
  }
  return null;
}
