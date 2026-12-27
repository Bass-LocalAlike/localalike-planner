// Which languages a trip can really be read in. Its page opens in every language, but search engines are only told
// about these: a page with a translated menu around an English programme is a copy to them.
import type { LanguageCode, Trip } from "./model";
import { formattedText, programHTML } from "./program-html";
import { contentText } from "./translations-content";

/** The programme as the page shows it, one entry for each piece of text long enough to be a sentence. */
const sentences = (description: string) =>
  programHTML((text) => formattedText(text, (_url, label) => label), description).split(/<[^>]*>/).map((text) => text.trim()).filter((text) => text.length > 25);

export function tripLanguages(trip: Trip, codes: LanguageCode[]): LanguageCode[] {
  const said = sentences(trip.translations?.en?.description?.trim() || trip.description);
  return codes.filter((code) => {
    if (code === "en" || !said.length || trip.translations?.[code]?.description?.trim()) return true;
    const read = said.filter((text) => contentText(text, code) !== undefined || (code === "th" && /[\u0e00-\u0e7f]/.test(text)));
    return read.length * 2 >= said.length;
  });
}
