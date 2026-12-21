// The language codes and the names of categories, activities and regions in the newer languages.
// Kept apart from translations-extra.ts so that the office editor and shared models do not load the full language packs.
import NAMES from "./languages/names.json";

/** The newer languages, one variant each: one English, one Spanish, one Portuguese and so on. */
export const EXTRA_CODES = ["ar", "bg", "ca", "cs", "da", "de", "el", "es", "et", "fi", "fr", "he", "hr", "hu", "id", "it", "lt", "lv", "nl", "no", "pl", "pt", "ro", "sk", "sl", "sr", "sv", "tr", "uk"] as const;
export type ExtraCode = (typeof EXTRA_CODES)[number];
/** The nine languages the site had before, in the order of the positional tables and pipe-separated name lists. */
export const BASE_CODES = ["th", "en", "ko", "vi", "ms", "zh", "ja", "hi", "ru"] as const;
/** Written right to left. */
export const RTL_CODES: readonly string[] = ["ar", "he"];

const EXTRA_NAMES = NAMES as Record<ExtraCode, Record<string, string>>;
/**
 * A name in every language from a pipe-separated list in BASE_CODES order (th|en|ko|...|ru).
 * The new languages take the English name's translation, or the English name.
 */
export function namesFrom(list: string[]): Record<string, string> {
  const names: Record<string, string> = {};
  BASE_CODES.forEach((code, i) => { names[code] = list[i] ?? list[1]; });
  for (const code of EXTRA_CODES) names[code] = EXTRA_NAMES[code]?.[list[1]] ?? list[1];
  return names;
}
/** Adds the new languages to a name object that holds the nine base languages. */
export function withExtraNames<T extends Record<string, string>>(names: T & { en: string }): Record<string, string> {
  const out: Record<string, string> = { ...names };
  for (const code of EXTRA_CODES) out[code] ||= EXTRA_NAMES[code]?.[names.en] ?? names.en;
  return out;
}
