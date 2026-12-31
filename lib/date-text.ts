/** Dates as staff read and type them: DD/MM/YYYY, with HH:MM after it where a time is needed. */
export function showDate(value: string, time = false): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(value);
  return m ? `${m[3]}/${m[2]}/${m[1]}${time ? " " + (m[4] || "00:00") : ""}` : "";
}

/** A cell that may hold a date: a stored yyyy-mm-dd reads as DD/MM/YYYY, anything else stays as it is. */
export const showCell = (value: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? showDate(value) : value);

/** Puts the slashes in while someone types. A pasted yyyy-mm-dd is accepted too. */
export function maskDate(raw: string, time = false, deleting = false): string {
  if (/^\s*\d{4}-\d{2}-\d{2}/.test(raw)) return showDate(raw.trim(), time);
  // 1/2/2027 typed with its own slashes: each short part is filled to two digits.
  const parts = raw.replace(/[.\-]/g, "/").split("/");
  const filled = parts.map((p, i) => (i < 2 && i < parts.length - 1 && /^\d$/.test(p.trim()) ? "0" + p.trim() : p)).join("/");
  const digits = filled.replace(/\D/g, "").slice(0, time ? 12 : 8);
  let out = "";
  for (let i = 0; i < digits.length; i++) out += (i === 2 || i === 4 ? "/" : i === 8 ? " " : i === 10 ? ":" : "") + digits[i];
  if (!deleting && (digits.length === 2 || digits.length === 4)) out += "/";
  return out;
}

/** The stored value (yyyy-mm-dd), or null while the date is unfinished or not a real day. Buddhist years are understood. */
export function parseShown(shown: string, time = false): string | null {
  const m = (time ? /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/ : /^(\d{2})\/(\d{2})\/(\d{4})$/).exec(shown.trim());
  if (!m) return null;
  const year = Number(m[3]) >= 2400 ? Number(m[3]) - 543 : Number(m[3]), month = Number(m[2]), day = Number(m[1]);
  const at = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || at.getUTCFullYear() !== year || at.getUTCMonth() !== month - 1 || at.getUTCDate() !== day) return null;
  if (time && (Number(m[4]) > 23 || Number(m[5]) > 59)) return null;
  return `${year}-${m[2]}-${m[1]}${time ? `T${m[4]}:${m[5]}` : ""}`;
}
