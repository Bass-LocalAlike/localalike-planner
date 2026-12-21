import type { LanguageCode } from "./model";
import english from "./content/en.json";
import fromThai from "./content/from-thai.json";
import th from "./content/th.json";
import ko from "./content/ko.json";
import vi from "./content/vi.json";
import ms from "./content/ms.json";
import zh from "./content/zh.json";
import ja from "./content/ja.json";
import hi from "./content/hi.json";
import ru from "./content/ru.json";
import { EXTRA_CONTENT } from "./translations-extra";

// Trip programmes, stories and page copy. Every list follows the order of en.json: line 12 of ja.json is line 12 of en.json.
// A text that staff rewrite in the Website workspace no longer matches its line, and shows as written until a new line is added.
export const CONTENT: Record<Exclude<LanguageCode, "en">, string[]> = { th, ko, vi, ms, zh, ja, hi, ru, ...EXTRA_CONTENT };
export const CONTENT_ENGLISH: string[] = english;
/** Copy that was written in Thai, with its English. */
export const CONTENT_FROM_THAI: Record<string, string> = fromThai;

const read = (html: string) =>
  html.replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const write = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const lines = new Map<string, number>();
/** The same text in another language, ready for HTML; undefined when the text is not in the list. */
export function contentText(html: string, lang: LanguageCode): string | undefined {
  const text = read(html);
  if (Object.hasOwn(CONTENT_FROM_THAI, text)) return lang === "th" ? undefined : lang === "en" ? write(CONTENT_FROM_THAI[text]) : contentText(write(CONTENT_FROM_THAI[text]), lang);
  if (lang === "en") return undefined;
  if (!lines.size) english.forEach((line, i) => lines.has(line) || lines.set(line, i));
  const at = lines.get(text);
  return at === undefined ? undefined : write(CONTENT[lang][at]);
}
