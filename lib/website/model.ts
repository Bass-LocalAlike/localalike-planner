import {runsOn,contractPrice,groupPrice,validatePolicy,type Policy} from "./group-price";
// Content model for the public Local Alike website. Pure functions only (no storage, no env)
// so the public renderer, the Planner editor and tests can all share it.
import { BASE_CODES, EXTRA_CODES } from "./language-names";
import { optionStartDay } from "./option-dates";
import seedJson from "./seed.json";
import { ATTRACTION_SEED } from "./attraction-seed";
import { CATEGORIES } from "./attractions";
import type { Impact, Service } from "./home-content";
import { PROVINCES } from "./map";

export type Block =
  | { type: "heading"; level: 2 | 3 | 4; text: string }
  | { type: "text"; text: string }
  | { type: "image"; src: string; alt: string }
  | { type: "button"; label: string; href: string };
/** `child`: a traveller type for children, set in the back office. Left out, it is told from the name (see isChildRate). */
export type TripOption = { label: string; price: number; child?: boolean };
/** online = pay on this site (Stripe); link = send to bookingUrl; enquiry = contact buttons only. */
export type BookingMode = "online" | "link" | "enquiry";
export const LANGUAGE_CODES = [...BASE_CODES, ...EXTRA_CODES] as const;
export type LanguageCode = (typeof LANGUAGE_CODES)[number];
export type LanguageMeta = { code: LanguageCode; short: string; nativeName: string; englishName: string; locale: string };
export const LANGUAGES: LanguageMeta[] = [
  { code: "th", short: "TH", nativeName: "ไทย", englishName: "Thai", locale: "th-TH" },
  { code: "en", short: "EN", nativeName: "English", englishName: "English", locale: "en-US" },
  { code: "ko", short: "KO", nativeName: "한국어", englishName: "Korean", locale: "ko-KR" },
  { code: "vi", short: "VI", nativeName: "Tiếng Việt", englishName: "Vietnamese", locale: "vi-VN" },
  { code: "ms", short: "MS", nativeName: "Bahasa Melayu", englishName: "Malay", locale: "ms-MY" },
  { code: "zh", short: "ZH", nativeName: "中文", englishName: "Chinese", locale: "zh-CN" },
  { code: "ja", short: "JA", nativeName: "日本語", englishName: "Japanese", locale: "ja-JP" },
  { code: "hi", short: "HI", nativeName: "हिन्दी", englishName: "Hindi", locale: "hi-IN" },
  { code: "ru", short: "RU", nativeName: "Русский", englishName: "Russian", locale: "ru-RU" },
  { code: "ar", short: "AR", nativeName: "العربية", englishName: "Arabic", locale: "ar" },
  { code: "bg", short: "BG", nativeName: "Български", englishName: "Bulgarian", locale: "bg-BG" },
  { code: "ca", short: "CA", nativeName: "Català", englishName: "Catalan", locale: "ca-ES" },
  { code: "cs", short: "CS", nativeName: "Čeština", englishName: "Czech", locale: "cs-CZ" },
  { code: "da", short: "DA", nativeName: "Dansk", englishName: "Danish", locale: "da-DK" },
  { code: "de", short: "DE", nativeName: "Deutsch", englishName: "German", locale: "de-DE" },
  { code: "el", short: "EL", nativeName: "Ελληνικά", englishName: "Greek", locale: "el-GR" },
  { code: "es", short: "ES", nativeName: "Español", englishName: "Spanish", locale: "es-ES" },
  { code: "et", short: "ET", nativeName: "Eesti", englishName: "Estonian", locale: "et-EE" },
  { code: "fi", short: "FI", nativeName: "Suomi", englishName: "Finnish", locale: "fi-FI" },
  { code: "fr", short: "FR", nativeName: "Français", englishName: "French", locale: "fr-FR" },
  { code: "he", short: "HE", nativeName: "עברית", englishName: "Hebrew", locale: "he-IL" },
  { code: "hr", short: "HR", nativeName: "Hrvatski", englishName: "Croatian", locale: "hr-HR" },
  { code: "hu", short: "HU", nativeName: "Magyar", englishName: "Hungarian", locale: "hu-HU" },
  { code: "id", short: "ID", nativeName: "Bahasa Indonesia", englishName: "Indonesian", locale: "id-ID" },
  { code: "it", short: "IT", nativeName: "Italiano", englishName: "Italian", locale: "it-IT" },
  { code: "lt", short: "LT", nativeName: "Lietuvių", englishName: "Lithuanian", locale: "lt-LT" },
  { code: "lv", short: "LV", nativeName: "Latviešu", englishName: "Latvian", locale: "lv-LV" },
  { code: "nl", short: "NL", nativeName: "Nederlands", englishName: "Dutch", locale: "nl-NL" },
  { code: "no", short: "NO", nativeName: "Norsk", englishName: "Norwegian", locale: "nb-NO" },
  { code: "pl", short: "PL", nativeName: "Polski", englishName: "Polish", locale: "pl-PL" },
  { code: "pt", short: "PT", nativeName: "Português", englishName: "Portuguese", locale: "pt-BR" },
  { code: "ro", short: "RO", nativeName: "Română", englishName: "Romanian", locale: "ro-RO" },
  { code: "sk", short: "SK", nativeName: "Slovenčina", englishName: "Slovak", locale: "sk-SK" },
  { code: "sl", short: "SL", nativeName: "Slovenščina", englishName: "Slovenian", locale: "sl-SI" },
  { code: "sr", short: "SR", nativeName: "Српски", englishName: "Serbian", locale: "sr-RS" },
  { code: "sv", short: "SV", nativeName: "Svenska", englishName: "Swedish", locale: "sv-SE" },
  { code: "tr", short: "TR", nativeName: "Türkçe", englishName: "Turkish", locale: "tr-TR" },
  { code: "uk", short: "UK", nativeName: "Українська", englishName: "Ukrainian", locale: "uk-UA" },
];
export type LanguageSetting = { code: LanguageCode; enabled: boolean; label?: string; overrides?: Record<string, string> };
export const DEFAULT_LANGUAGES: LanguageSetting[] = LANGUAGES.map((l) => ({ code: l.code, enabled: true }));
export type TripTranslation = { title?: string; description?: string; place?: string; kind?: string };
export const isLanguageCode = (value: unknown): value is LanguageCode => typeof value === "string" && (LANGUAGE_CODES as readonly string[]).includes(value);
export function enabledLanguages(settings?: Settings): LanguageSetting[] {
  const configured = settings?.languages?.length ? settings.languages : DEFAULT_LANGUAGES;
  const byCode = new Map(configured.map((l) => [l.code, l]));
  const merged = LANGUAGES.map((meta) => byCode.get(meta.code) || { code: meta.code, enabled: true });
  const active = merged.filter((l) => l.enabled);
  return active.length ? active : [{ code: "en", enabled: true }];
}

export type Trip = { pricing?:Policy; group?: import("./group-price").Availability & { method?:"confirm"|"instant"|"enquiry"; variants: import("./programs").Variant[]; start:string; end:string }; minimum?: number; rates?: TripOption[]; childUnder?: number; minAdults?: number; translations?: Partial<Record<LanguageCode, TripTranslation>>; slug: string; title: string; kind: string; region: string; place: string; optionName: string; options: TripOption[]; priceFrom: number; currency: string; description: string; images: string[]; bookingUrl: string; booking: BookingMode; perPerson: boolean; published: boolean; order: number };
/** story = about a community; news = events, awards and projects. Articles saved before this field have none. */
/** review = what a traveller says; award and partner = one award or partner, read in full like an article. */
export const TOPICS = ["story", "news", "review", "award", "partner"] as const;
export type Topic = (typeof TOPICS)[number];
/** role and rating belong to a traveller review: who they are and one to five stars. */
export const JOURNAL_CATEGORIES = [
  ["guides", "Travel guides", "คู่มือท่องเที่ยว"],
  ["food", "Local food", "อาหารท้องถิ่น"],
  ["culture", "Culture & traditions", "วัฒนธรรมและประเพณี"],
  ["crafts", "Crafts & makers", "งานฝีมือและช่างชุมชน"],
  ["nature", "Nature & outdoors", "ธรรมชาติและกิจกรรมกลางแจ้ง"],
  ["festivals", "Festivals & events", "เทศกาลและกิจกรรม"],
  ["sustainability", "Sustainable travel", "การท่องเที่ยวยั่งยืน"],
  ["impact", "Community impact", "ผลลัพธ์ต่อชุมชน"],
  ["tips", "Travel tips", "เคล็ดลับการเดินทาง"],
  ["people", "Local voices", "เสียงจากชุมชน"],
] as const;
export type JournalCategory = typeof JOURNAL_CATEGORIES[number][0];
export type ArticleCopy = {title:string; excerpt:string; sections:Block[][]};
export type Post = { thaiCopy?: ArticleCopy; journalCategories?: JournalCategory[]; role?: string; rating?: number; topic?: Topic; slug: string; title: string; date: string; excerpt: string; image: string; sections: Block[][]; published: boolean; order: number };
// Imported articles that are news; they were written before the topic existed.
const NEWS = new Set(["post", "2ejn4epy3jb36t32tt6wf7lgt8d4te", "blog-post-title-three-gjz6p"]);
export const topicOf = (post: Pick<Post, "topic" | "slug">): Topic => post.topic || (NEWS.has(post.slug) ? "news" : "story");
// Existing stories retain their original sections. An explicit empty list clears these defaults.
const legacyCategories = new Map<string, JournalCategory[]>([
  ["4placetovisitnorththailand", ["guides", "nature", "sustainability"]],
  ["post", ["food", "culture", "festivals"]],
  ["2ejn4epy3jb36t32tt6wf7lgt8d4te", ["food", "culture", "festivals"]],
  ["blog-post-title-three-gjz6p", ["impact"]],
  ["blog-post-title-one-mw4l2", ["sustainability","impact"]],
  ["blog-post-title-two-hlcp2", ["sustainability","impact"]],
]);
export const journalCategories = (post: Post): JournalCategory[] =>
  post.journalCategories ?? legacyCategories.get(post.slug) ?? [];
export const visibleCategories = (posts: Post[]) => {
  const used = new Set(posts.filter(p => p.published && ["story", "news"].includes(topicOf(p))).flatMap(journalCategories));
  return JOURNAL_CATEGORIES.filter(([id]) => used.has(id));
};

export type Page = { slug: string; title: string; group: string; sections: Block[][]; published: boolean; order: number };
export type AttractionTranslation = { title?: string; excerpt?: string; bestTime?: string; body?: string };
/** A place the team can take people to. `province` is an id from thailand.json; `categories` are ids from attractions.ts. */
export type Attraction = { slug: string; title: string; province: string; categories: string[]; bestTime: string; excerpt: string; image: string; imageCredit?: string; imageLink?: string; sections: Block[][]; /** Addresses of articles shown on its page. */ posts?: string[]; translations?: Partial<Record<LanguageCode, AttractionTranslation>>; published: boolean; order: number };
/** Used until staff save their own; settings stored before this field existed do not have it. */
/** Empty: post goes to the office. Staff can set a separate mailing address in Planner. */
export const MAILING_ADDRESS = "";
export type Settings = {
  tagline: string;
  hero: { title: string; accent: string; subtitle: string; image: string; imageAlt: string };
  chips: string[];
  banner: { title: string; text: string; cta: string };
  tiles: { title: string; sub: string; image: string; href: string }[];
  stats: { value: string; label: string }[];
  beyond: { name: string; tag: string; text: string; href: string }[];
  story: { heading: string; quote: string; text: string; image: string; imageAlt: string };
  partners: string[];
  /** Not saved yet means the starting content in home-content.ts. */
  services?: Service[];
  impacts?: Impact[];
  heroPhotos?: string[];
  contact: { email: string; phone: string; line: string; facebook: string; instagram: string; address: string; mailing?: string };
  languages?: LanguageSetting[];
  /** How soon the team answers a chat. Nothing is promised on the website until staff set it. */
  chatReply?: ChatReply;
};
export type ChatReply = { within: number; unit: "minutes" | "hours" };
export type DocKind = "settings" | "trip" | "attraction" | "post" | "page";
export type DocData = Settings | Trip | Attraction | Post | Page;
export type SiteDoc = { id: string; kind: DocKind; revision: number; data: DocData; updatedBy: string; updatedAt: string };
export type Site = { settings: Settings; trips: Trip[]; attractions: Attraction[]; posts: Post[]; pages: Page[] };

export class ContentError extends Error { constructor(message: string, public status = 400) { super(message); } }
export const DOC_KINDS: DocKind[] = ["settings", "trip", "attraction", "post", "page"];
export const docId = (kind: DocKind, slug: string) => (kind === "settings" ? "settings:main" : `${kind}:${slug}`);

const CDN = "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/";
export const DEFAULT_SETTINGS: Settings = {
  tagline: "Good Traveling, Lasting Impact.",
  hero: { title: "เที่ยวดี", accent: "ชุมชนยั่งยืน", subtitle: "ประสบการณ์ที่ออกแบบร่วมกับคนในชุมชน ทุกการเดินทางสร้างงาน รักษาวัฒนธรรม และพาคุณไปเจอเรื่องจริงของท้องถิ่น", image: CDN + "dbad4405-ba76-4bb8-b6d3-79acc8b0cfef/Local+Alike", imageAlt: "นักเดินทางนั่งหัวเราะกับคนในชุมชนท่ามกลางแมกไม้" },
  chips: ["Chiang Mai", "Chiang Rai", "Bangkok"],
  banner: { title: "ออกแบบทริปองค์กรและงานพัฒนาชุมชนกับเรา", text: "ทริป CSR ทีมบิลดิ้ง เวิร์กช็อป และโครงการพัฒนาการท่องเที่ยวโดยชุมชน จากประสบการณ์กว่า 15 ปี", cta: "ปรึกษาทีมงาน" },
  tiles: [
    { title: "เดินป่า", sub: "Trekking", image: CDN + "d598a2f6-a3a1-4e2d-b3f9-0caf4e120cc0/BBAS7635.jpg", href: "/trips" },
    { title: "งานคราฟต์และเวิร์กช็อป", sub: "Craft & Workshop", image: CDN + "e30bb067-fb22-45e3-9d92-b61ce888238d/Connecting+Local+Craftsmanship.png", href: "/trips" },
    { title: "อาหารท้องถิ่น", sub: "Food & Culinary", image: CDN + "1235bad3-0613-4946-98d4-4fd36959d56d/Connecting+Local+Craftsmanship+%281%29.png", href: "/food" },
    { title: "ธรรมชาติและนิเวศ", sub: "Eco & Nature", image: CDN + "30a5a9af-9490-476d-80c7-54fa684e7d44/Connecting+Local+Craftsmanship+%283%29.png", href: "/trips" },
    { title: "ผจญภัย", sub: "Adventure", image: CDN + "0a8b293f-50d5-4925-ad02-1d9780e00596/PR_Local+Alike_15.jpg", href: "/trips" },
    { title: "เที่ยวร่วมกลุ่ม", sub: "Join Tour", image: CDN + "4524efe9-eec9-4e56-9f58-b4e47434fcc5/9.43.jpg", href: "/trips?kind=Join+Tour" },
  ],
  stats: [
    { value: "300+", label: "ชุมชนที่ได้รับการพัฒนาและปรับปรุงภูมิทัศน์" },
    { value: "50+", label: "ชุมชนที่มีระบบจัดการขยะที่ดีขึ้น" },
    { value: "15 ปี", label: "ของการทำงานเคียงข้างชุมชนทั่วประเทศ" },
  ],
  beyond: [
    { name: "Local Alot", tag: "งานคราฟต์จากชุมชน", text: "แบรนด์ไลฟ์สไตล์ที่พางานฝีมือชุมชน ตั้งแต่ผ้าทอมือถึงของขวัญที่มีเรื่องเล่า มาอยู่ในชีวิตประจำวัน", href: "/goods" },
    { name: "Local Aroi", tag: "รสมือท้องถิ่น", text: "รสชาติท้องถิ่นแท้ ๆ ถึงโต๊ะคุณ เปลี่ยนภูมิปัญญาอาหารของชุมชนให้เป็นประสบการณ์บนโต๊ะอาหาร", href: "/food" },
    { name: "Local Academy", tag: "เรียนรู้และเติบโตไปด้วยกัน", text: "เวิร์กช็อป เครื่องมือ และหลักสูตรเสริมศักยภาพ สำหรับนักพัฒนาและชุมชนที่อยากเติบโตอย่างยั่งยืน", href: "/service" },
  ],
  story: { heading: "เริ่มจากคำถามเดียว", quote: "ทำไมคนต้องทิ้งบ้านเกิด เพื่อมาทำงานในกรุงเทพฯ?", text: "คำถามนั้นคือจุดเริ่มต้นของ Local Alike กิจการเพื่อสังคมที่ช่วยให้ชุมชนเติบโตจากภายในผ่านการท่องเที่ยวโดยชุมชน เราทำงานเคียงข้างคนในพื้นที่ เปลี่ยนวัฒนธรรม ภูมิปัญญา และวิถีชีวิต ให้เป็นประสบการณ์เดินทางที่มีความหมาย\n\nเมื่อชุมชนอยู่ดีได้ที่บ้าน การเดินทางก็เป็นมากกว่าทริป", image: CDN + "48c780f4-0852-4cd6-aaab-d40ac4eeddd1/PR_Local+Alike_13+%282%29.jpg", imageAlt: "ชายสูงวัยและหญิงสาวนั่งทำร่มกระดาษด้วยกันในเพิงไม้" },
  partners: ["AirAsia", "Pernod Ricard", "ตลาดหลักทรัพย์แห่งประเทศไทย", "UNDP", "DASTA"],
  contact: { email: "booking@localalike.com", phone: "+66645598636", line: "https://lin.ee/zF0VAOe", facebook: "https://www.facebook.com/LocalAlike/", instagram: "https://www.instagram.com/localalike/", address: "22/204 ถนนมอเตอร์เวย์ แขวงประเวศ เขตประเวศ กรุงเทพมหานคร 10250", mailing: MAILING_ADDRESS },
  languages: DEFAULT_LANGUAGES,
};

// ---------- validation ----------
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
function text(value: unknown, label: string, max: number, required = false) {
  if (value === undefined || value === null) value = "";
  if (typeof value !== "string") throw new ContentError(`${label} must be text.`);
  const clean = value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim();
  if (required && !clean) throw new ContentError(`${label} is required.`);
  if (clean.length > max) throw new ContentError(`${label} is too long (${max} characters at most).`);
  return clean;
}
/** Image addresses must be https. Links may also be mailto:, tel: or a path on this site. */
export function safeUrl(value: unknown, label: string, kind: "image" | "link", required = false) {
  const url = text(value, label, 600, required);
  if (!url) return "";
  if (/[\s"'<>`\\]/.test(url)) throw new ContentError(`${label} contains characters that are not allowed in a link.`);
  if (/^https:\/\/[^/]+\.[^/]+/i.test(url)) return url;
  if (kind === "link" && (/^mailto:[^@\s]+@[^@\s]+$/i.test(url) || /^tel:\+?[0-9-]{6,20}$/i.test(url) || /^\/(?!\/)[^\s]*$/.test(url))) return url;
  throw new ContentError(`${label} must start with https://${kind === "link" ? ", mailto:, tel: or /" : ""}.`);
}
function list<T>(value: unknown, label: string, max: number, each: (item: unknown, index: number) => T) {
  if (value === undefined || value === null) return [] as T[];
  if (!Array.isArray(value)) throw new ContentError(`${label} must be a list.`);
  if (value.length > max) throw new ContentError(`${label} can have ${max} entries at most.`);
  return value.map(each);
}
const record = (value: unknown, label: string) => { if (!isRecord(value)) throw new ContentError(`${label} is missing.`); return value; };
const order = (value: unknown) => (Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) < 100000 ? Number(value) : 0);
export function validSlug(value: unknown) {
  if (typeof value !== "string" || !/^[a-z0-9][a-z0-9-]{0,139}$/.test(value)) throw new ContentError("The web address can use lowercase letters, numbers and hyphens only.");
  return value;
}
function sections(value: unknown) {
  let blocks = 0;
  return list(value, "Sections", 40, (section, s) => list(section, `Section ${s + 1}`, 120, (raw, b) => {
    const block = record(raw, "Block"), label = `Section ${s + 1}, block ${b + 1}`;
    if (++blocks > 600) throw new ContentError("This page has too many blocks.");
    if (block.type === "heading") return { type: "heading", level: block.level === 3 ? 3 : block.level === 4 ? 4 : 2, text: text(block.text, label, 300, true) } as Block;
    if (block.type === "text") return { type: "text", text: text(block.text, label, 12000, true) } as Block;
    if (block.type === "image") return { type: "image", src: safeUrl(block.src, `${label} image`, "image", true), alt: text(block.alt, `${label} description`, 300) } as Block;
    if (block.type === "button") return { type: "button", label: text(block.label, `${label} label`, 80, true), href: safeUrl(block.href, `${label} link`, "link", true) } as Block;
    throw new ContentError(`${label} has an unknown type.`);
  }).filter(Boolean)).filter((section) => section.length);
}
export function validateTrip(value: unknown): Trip {
  const v = record(value, "Trip");
  const minimum = Number(v.minimum ?? 1);
  // For prices by traveller type: the age at which a traveller stops being a child, and the adults every booking needs.
  const childUnder = Number(v.childUnder ?? CHILD_UNDER), minAdults = Number(v.minAdults ?? MIN_ADULTS);
  if (!Number.isInteger(childUnder) || childUnder < 1 || childUnder > 25) throw new ContentError("Child age limit must be a whole number from 1 to 25.");
  if (!Number.isInteger(minAdults) || minAdults < 0 || minAdults > MAX_GUESTS) throw new ContentError("Adults needed per booking must be a whole number from 0 to " + MAX_GUESTS + ".");
  if (!Number.isInteger(minimum) || minimum < 1 || minimum > 500) throw new ContentError("Choose a minimum between 1 and 500.");
  const rates = list(v.rates ?? [], "Traveller rates", 8, raw => {
    const r = record(raw, "Rate"), price = Number(r.price);
    if (!Number.isFinite(price) || price < 1 || price > 1000000) throw new ContentError("Enter a positive traveller rate.");
    return {label:text(r.label,"Traveller type",40,true),price:Math.round(price*100)/100,...(typeof r.child==="boolean"?{child:r.child}:{})};
  });
  const options = list(v.options, "Dates and prices", 40, (raw, i) => { const o = record(raw, "Option"); const price = Number(o.price); if (!Number.isFinite(price) || price < 0 || price > 10000000) throw new ContentError(`Price ${i + 1} must be a number.`); return { label: text(o.label, `Option ${i + 1}`, 120), price: Math.round(price * 100) / 100 }; }).filter((o) => o.label || o.price);
  const prices = (rates.length?rates:options).map((o) => o.price).filter((p) => p > 0);
  let translations: Partial<Record<LanguageCode, TripTranslation>> | undefined;
  if (isRecord(v.translations)) {
    const clean: Partial<Record<LanguageCode, TripTranslation>> = {};
    for (const code of LANGUAGE_CODES) {
      const raw = v.translations[code];
      if (!isRecord(raw)) continue;
      const entry: TripTranslation = {};
      const tTitle = text(raw.title, `${code} title`, 200);
      const tDesc = text(raw.description, `${code} description`, 20000);
      const tPlace = text(raw.place, `${code} community`, 80);
      const tKind = text(raw.kind, `${code} type`, 40);
      if (tTitle) entry.title = tTitle;
      if (tDesc) entry.description = tDesc;
      if (tPlace) entry.place = tPlace;
      if (tKind) entry.kind = tKind;
      if (Object.keys(entry).length) clean[code] = entry;
    }
    if (Object.keys(clean).length) translations = clean;
  }
  let pricing:Policy|undefined;
  if(v.pricing!=null) {
    if(v.booking==="link"||v.booking==="enquiry"||(!v.perPerson&&!rates.length)) throw new ContentError("Group pricing needs online per-person or traveller-type rates.");
    try {pricing=validatePolicy(v.pricing,MAX_GUESTS,!!rates.length)} catch(e){throw new ContentError((e as Error).message)}
  }
  return { ...(pricing?{pricing}:{}), ...(translations ? { translations } : {}), minimum, rates, ...(childUnder !== CHILD_UNDER ? { childUnder } : {}), ...(minAdults !== MIN_ADULTS ? { minAdults } : {}), slug: validSlug(v.slug), title: text(v.title, "Title", 200, true), kind: text(v.kind, "Type", 40), region: text(v.region, "Region", 60), place: text(v.place, "Community", 80), optionName: text(v.optionName, "Option name", 40), options, priceFrom: prices.length ? Math.min(...prices) : 0, currency: "THB", description: text(v.description, "Description", 20000), images: list(v.images, "Photos", 30, (src, i) => safeUrl(src, `Photo ${i + 1}`, "image", true)), bookingUrl: safeUrl(v.bookingUrl, "Booking link", "link"), booking: v.booking === "link" || v.booking === "enquiry" ? v.booking : "online", perPerson: typeof v.perPerson === "boolean" ? v.perPerson : /date/i.test(String(v.optionName || "")), published: v.published !== false, order: order(v.order) };
}
export function validatePost(value: unknown): Post {
  const v = record(value, "Article"), date = text(v.date, "Date", 10);
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ContentError("Date must look like 2026-12-31.");
  const selected = v.journalCategories;
  const th = v.thaiCopy == null ? null : record(v.thaiCopy, "Thai article");
  const thaiCopy = th && {
    title: text(th.title, "Thai title", 200, true),
    excerpt: text(th.excerpt, "Thai summary", 1200),
    sections: sections(th.sections),
  };
  if (thaiCopy && v.published !== false && (!thaiCopy.sections.length || !sections(v.sections).length))
    throw new ContentError("Add content in both languages before publishing.");
  return { ...(thaiCopy ? {thaiCopy} : {}), ...(Array.isArray(selected) ? {journalCategories: JOURNAL_CATEGORIES.map(([id])=>id).filter(id=>selected.includes(id))} : {}), ...(TOPICS.includes(v.topic as Topic) ? { topic: v.topic as Topic } : {}), ...(v.role ? { role: text(v.role, "About the traveller", 60) } : {}), ...(Number.isInteger(v.rating) && Number(v.rating) >= 1 && Number(v.rating) <= 5 ? { rating: Number(v.rating) } : {}), slug: validSlug(v.slug), title: text(v.title, "Title", 200, true), date, excerpt: text(v.excerpt, "Summary", 1200), image: safeUrl(v.image, "Cover photo", "image"), sections: sections(v.sections), published: v.published !== false, order: order(v.order) };
}
export function validateAttraction(value: unknown): Attraction {
  const v = record(value, "Attraction"), province = text(v.province, "Province", 10);
  if (!PROVINCES.some((p) => p.id === province)) throw new ContentError("Choose the province.");
  const chosen = list(v.categories, "Categories", 30, (id) => text(id, "Category", 30)), categories = CATEGORIES.map((c) => c.id).filter((id) => chosen.includes(id));
  if (!categories.length) throw new ContentError("Choose at least one category.");
  const translations: Partial<Record<LanguageCode, AttractionTranslation>> = {};
  if (isRecord(v.translations)) for (const code of LANGUAGE_CODES) {
    const raw = v.translations[code];
    if (!isRecord(raw)) continue;
    const entry = Object.fromEntries(Object.entries({ title: text(raw.title, `${code} title`, 200), excerpt: text(raw.excerpt, `${code} summary`, 1200), bestTime: text(raw.bestTime, `${code} best time`, 120), body: text(raw.body, `${code} text`, 20000) }).filter(([, said]) => said));
    if (Object.keys(entry).length) translations[code] = entry;
  }
  return { ...(Object.keys(translations).length ? { translations } : {}), slug: validSlug(v.slug), title: text(v.title, "Title", 200, true), province, categories, bestTime: text(v.bestTime, "Best time to visit", 120), excerpt: text(v.excerpt, "Summary", 1200), image: safeUrl(v.image, "Cover photo", "image"), ...(text(v.imageCredit, "Photo credit", 160) ? { imageCredit: text(v.imageCredit, "Photo credit", 160) } : {}), ...(v.imageLink ? { imageLink: safeUrl(v.imageLink, "Photo source", "link") } : {}), posts: [...new Set(list(v.posts, "Featured articles", 8, validSlug))], sections: sections(v.sections), published: v.published !== false, order: order(v.order) };
}
export function validatePage(value: unknown): Page {
  const v = record(value, "Page");
  return { slug: validSlug(v.slug), title: text(v.title, "Title", 200, true), group: text(v.group, "Group", 30) || "main", sections: sections(v.sections), published: v.published !== false, order: order(v.order) };
}
function validateLanguages(value: unknown): LanguageSetting[] {
  if (value === undefined || value === null) return DEFAULT_LANGUAGES;
  if (!Array.isArray(value)) throw new ContentError("Languages must be a list.");
  const byCode = new Map<LanguageCode, LanguageSetting>();
  for (const raw of value) {
    if (!isRecord(raw) || !isLanguageCode(raw.code)) continue;
    const label = text(raw.label, `${raw.code} label`, 40);
    let overrides: Record<string, string> | undefined;
    if (isRecord(raw.overrides)) {
      const clean: Record<string, string> = {};
      for (const [k, val] of Object.entries(raw.overrides)) {
        const key = text(k, "Override key", 200);
        const mapped = text(val, "Override value", 600);
        if (/[<>]/.test(k) || /[<>]/.test(mapped)) throw new ContentError("Wording cannot contain < or >.");
        if (key && mapped) clean[key] = mapped;
      }
      if (Object.keys(clean).length) overrides = clean;
    }
    byCode.set(raw.code, { code: raw.code, enabled: raw.enabled !== false, ...(label ? { label } : {}), ...(overrides ? { overrides } : {}) });
  }
  const merged = LANGUAGES.map((m) => byCode.get(m.code) || { code: m.code, enabled: true });
  if (!merged.some((l) => l.enabled)) merged.find((l) => l.code === "en")!.enabled = true;
  return merged;
}
function validateChatReply(value: unknown): ChatReply | undefined {
  if (value === undefined || value === null) return undefined;
  const v = record(value, "Chat reply time"), within = Number(v.within || 0);
  if (!within) return undefined;
  if (!Number.isInteger(within) || within < 1 || within > 999) throw new ContentError("Chat reply time must be a whole number from 1 to 999.");
  if (v.unit !== "minutes" && v.unit !== "hours") throw new ContentError("Chat reply time must be in minutes or hours.");
  return { within, unit: v.unit };
}
export function validateSettings(value: unknown): Settings {
  const v = record(value, "Settings"), hero = record(v.hero, "Hero"), banner = record(v.banner, "Banner"), story = record(v.story, "Story"), contact = record(v.contact, "Contact");
  return {
    tagline: text(v.tagline, "Tagline", 120),
    hero: { title: text(hero.title, "Hero title", 80, true), accent: text(hero.accent, "Hero highlight", 80), subtitle: text(hero.subtitle, "Hero text", 400), image: safeUrl(hero.image, "Hero photo", "image", true), imageAlt: text(hero.imageAlt, "Hero photo description", 300) },
    chips: list(v.chips, "Destinations", 16, (chip, i) => text(chip, `Destination ${i + 1}`, 40, true)),
    banner: { title: text(banner.title, "Banner title", 160), text: text(banner.text, "Banner text", 400), cta: text(banner.cta, "Banner button", 40) },
    tiles: list(v.tiles, "Experience tiles", 12, (raw, i) => { const t = record(raw, "Tile"); return { title: text(t.title, `Tile ${i + 1} title`, 60, true), sub: text(t.sub, `Tile ${i + 1} subtitle`, 60), image: safeUrl(t.image, `Tile ${i + 1} photo`, "image", true), href: safeUrl(t.href, `Tile ${i + 1} link`, "link", true) }; }),
    stats: list(v.stats, "Impact figures", 6, (raw, i) => { const s = record(raw, "Figure"); return { value: text(s.value, `Figure ${i + 1}`, 20, true), label: text(s.label, `Figure ${i + 1} label`, 160, true) }; }),
    beyond: list(v.beyond, "Other businesses", 8, (raw, i) => { const b = record(raw, "Business"); return { name: text(b.name, `Business ${i + 1} name`, 60, true), tag: text(b.tag, `Business ${i + 1} tagline`, 80), text: text(b.text, `Business ${i + 1} text`, 400), href: safeUrl(b.href, `Business ${i + 1} link`, "link", true) }; }),
    story: { heading: text(story.heading, "Story heading", 120), quote: text(story.quote, "Story quote", 240), text: text(story.text, "Story text", 3000), image: safeUrl(story.image, "Story photo", "image"), imageAlt: text(story.imageAlt, "Story photo description", 300) },
    partners: list(v.partners, "Partners", 40, (p, i) => text(p, `Partner ${i + 1}`, 80, true)),
    contact: { email: text(contact.email, "Email", 120), phone: text(contact.phone, "Phone", 30), line: safeUrl(contact.line, "LINE link", "link"), facebook: safeUrl(contact.facebook, "Facebook link", "link"), instagram: safeUrl(contact.instagram, "Instagram link", "link"), address: text(contact.address, "Address", 400), mailing: text(contact.mailing ?? MAILING_ADDRESS, "Mailing address", 400) },
    ...(v.services === undefined ? {} : { services: list(v.services, "Services", 8, (raw, i) => { const s = record(raw, "Service"), name = `Service ${i + 1}`; return { name: text(s.name, `${name} name`, 40, true), image: safeUrl(s.image, `${name} photo`, "image", true), options: list(s.options, `${name} options`, 3, (item, n) => { const o = record(item, "Option"); return { title: text(o.title, `${name} option ${n + 1}`, 40, true), text: text(o.text, `${name} option ${n + 1} text`, 120), href: safeUrl(o.href, `${name} option ${n + 1} link`, "link", true) }; }) }; }) }),
    ...(v.impacts === undefined ? {} : { impacts: list(v.impacts, "Impact cards", 6, (raw, i) => { const s = record(raw, "Impact card"); return { value: text(s.value, `Impact card ${i + 1}`, 12, true), label: text(s.label, `Impact card ${i + 1} text`, 100, true), image: safeUrl(s.image, `Impact card ${i + 1} photo`, "image", true) }; }) }),
    ...(v.heroPhotos === undefined ? {} : { heroPhotos: list(v.heroPhotos, "Moving photos", 16, (src, i) => safeUrl(src, `Moving photo ${i + 1}`, "image", true)) }),
    languages: validateLanguages(v.languages),
    chatReply: validateChatReply(v.chatReply),
  };
}
export function validateDoc(kind: DocKind, value: unknown): DocData {
  return kind === "settings" ? validateSettings(value) : kind === "trip" ? validateTrip(value) : kind === "attraction" ? validateAttraction(value) : kind === "post" ? validatePost(value) : validatePage(value);
}

// ---------- seed + assembly ----------
type Seed = { trips: unknown[]; posts: unknown[]; pages: unknown[] };
/** Starting documents: imported from the previous website, plus the home page defaults. */
export function seedDocs(): { id: string; kind: DocKind; data: DocData }[] {
  const seed = seedJson as unknown as Seed, docs: { id: string; kind: DocKind; data: DocData }[] = [{ id: docId("settings", "main"), kind: "settings", data: validateSettings(DEFAULT_SETTINGS) }];
  const add = (kind: DocKind, items: unknown[]) => { for (const item of items) { const data = validateDoc(kind, item) as Trip | Attraction | Post | Page; if (!docs.some((doc) => doc.id === docId(kind, data.slug))) docs.push({ id: docId(kind, data.slug), kind, data }); } };
  add("trip", seed.trips); add("attraction", ATTRACTION_SEED); add("post", seed.posts); add("page", seed.pages);
  return docs;
}
const sorted = <T extends { order: number; title: string }>(items: T[]) => [...items].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
export function assembleSite(docs: { kind: DocKind; data: DocData }[], includeDrafts = false): Site {
  const pick = <T extends { published: boolean; order: number; title: string }>(kind: DocKind) => sorted(docs.filter((doc) => doc.kind === kind).map((doc) => doc.data as unknown as T).filter((item) => includeDrafts || item.published));
  return { settings: (docs.find((doc) => doc.kind === "settings")?.data as Settings) || DEFAULT_SETTINGS, trips: pick<Trip>("trip"), attractions: pick<Attraction>("attraction"), posts: [...pick<Post>("post")].sort((a, b) => b.date.localeCompare(a.date)), pages: pick<Page>("page") };
}
export const seedSite = () => assembleSite(seedDocs());

// ---------- departures ----------
/** The start day of labels such as "25 December 2026" or "5-7 January 2027" ("" when it is not a real date). */
export function optionDate(label: string) {
  return optionStartDay(label) || "";
}
/** The next departure of each trip, with how many later dates it has, so one trip never fills the list. */
export function upcomingDepartures(trips: Trip[], today: string, limit = 4) {
  return trips.flatMap((trip) => {
    const dates = trip.options.map((option) => ({ trip, label: option.label, date: optionDate(option.label) })).filter((entry) => entry.date && entry.date >= today).sort((a, b) => a.date.localeCompare(b.date));
    return dates.length ? [{ ...dates[0], more: new Set(dates.map((entry) => entry.date)).size - 1 }] : [];
  }).sort((a, b) => a.date.localeCompare(b.date) || a.trip.order - b.trip.order).slice(0, limit);
}

// ---------- booking ----------
export const MAX_GUESTS = 20;
/** Unless a trip says otherwise: a traveller is a child until the 18th birthday, and a booking needs one adult. */
export const CHILD_UNDER = 18, MIN_ADULTS = 1;
/** An option without a fixed date is sold up to about 18 months ahead, never for a day years away. */
export const MAX_FUTURE_DAYS = 550;
export const lastBookableDay = (today: string) => new Date(Date.parse(today) + MAX_FUTURE_DAYS * 86_400_000).toISOString().slice(0, 10);
/** On the website, a day the visitor typed for an option without a fixed date may not lie further ahead than that. Partners and staff book through their own rules. */
export const tooFarAhead = (trip: Trip, optionIndex: number, travelDate: string, today: string) => !trip.group && !bookableOptions(trip, today).find((item) => item.index === optionIndex)?.date && travelDate > lastBookableDay(today);
/** A traveller type for children: as marked in the back office or, when nobody has said, told from its name. */
export const isChildRate = (rate: TripOption) => rate.child ?? /child|kid|infant|baby|toddler|teen|junior|youth|เด็ก|ทารก|เยาวชน/i.test(rate.label);
export class NeedsAdult extends ContentError {}
export class NeedsChildDetails extends ContentError {}
export type ChildDetail = { type: string; born: string; age: number };
/**
 * The children on a booking priced by traveller type: one date of birth and one age for each child, in the order of
 * the traveller types. The age is the one the child has on the travel day and must agree with the date of birth.
 */
export function childDetails(trip: Pick<Trip, "rates" | "childUnder">, counts: number[], born: string[], ages: string[], travelDate: string): ChildDetail[] {
  const found: ChildDetail[] = [];
  (trip.rates || []).forEach((rate, index) => {
    if (!isChildRate(rate)) return;
    for (let n = 0; n < (counts[index] || 0); n++) {
      const day = born[found.length] || "", typed = (ages[found.length] || "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day || day > travelDate || day < "1900-01-01") throw new NeedsChildDetails("Enter each child's date of birth.");
      const age = Number(travelDate.slice(0, 4)) - Number(day.slice(0, 4)) - (travelDate.slice(5) < day.slice(5) ? 1 : 0);
      if (age >= (trip.childUnder ?? CHILD_UNDER)) throw new NeedsChildDetails("A child traveller must be under " + (trip.childUnder ?? CHILD_UNDER) + " on the travel date.");
      if (!/^\d{1,2}$/.test(typed) || Number(typed) !== age) throw new NeedsChildDetails("Each child's age must match the date of birth.");
      found.push({ type: rate.label, born: day, age });
    }
  });
  return found;
}
/** Options a visitor can still pay for: priced, and not already departed. */
export function bookableOptions(trip: Trip, today: string) {
  return trip.options.map((option, index) => ({ ...option, index, date: optionDate(option.label) })).filter((option) => option.price > 0 && (!option.date || option.date >= today));
}
export type Quote = { deal?:ReturnType<typeof groupPrice>; optionLabel: string; quantity: number; unitAmount: number; amount: number; currency: string; travelDate: string };
/**
 * The price of a booking, worked out from stored trip content only. Nothing the visitor sends
 * is trusted except which option, how many guests and (for undated options) the wanted date.
 */
export function quoteBooking(trip: Trip, optionIndex: number, quantity: number, wantedDate: string, today: string, counts: number[] = []): Quote {
  if (trip.booking !== "online" || !trip.published) throw new ContentError("This trip cannot be booked online.", 409);
  if(trip.group){
    const {method,start,end,variants}=trip.group;
    if(method!=="instant" || trip.kind!=="Standard trip" || !Number.isSafeInteger(optionIndex) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(wantedDate) || !Number.isFinite(Date.parse(wantedDate)) ||
      new Date(wantedDate).toISOString().slice(0,10)!==wantedDate ||
      wantedDate<=today || wantedDate<start || wantedDate>end || !runsOn(trip,wantedDate,today) || counts.length)
      throw new ContentError("Check availability before booking.",409);
    const variant=variants[optionIndex];
    if (variant?.staffConfirmation) throw new ContentError("Staff confirmation is required before payment.",409);
    const rate=variant && contractPrice(variant,quantity,wantedDate,trip.pricing);
    if(!rate || rate.amount<1000) throw new ContentError("Choose a valid service and group size.",409);
    return {optionLabel:variant.label+(rate.deal?.label||""),quantity,amount:rate.amount,
      unitAmount:rate.amount/quantity,travelDate:wantedDate,currency:"thb",deal:rate.deal};
  }
  const option = bookableOptions(trip, today).find((item) => item.index === optionIndex);
  if (!option) throw new ContentError("That date or option is no longer available.", 409);
  const guests = trip.perPerson ? quantity : 1;
  if (!Number.isSafeInteger(guests) || guests < 1 || guests > MAX_GUESTS) throw new ContentError(`Choose between 1 and ${MAX_GUESTS} guests.`);
  let travelDate = option.date;
  if (!travelDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(wantedDate) || (Number.isNaN(Date.parse(wantedDate)) || new Date(wantedDate).toISOString().slice(0,10)!==wantedDate) || wantedDate <= today) throw new ContentError("Choose a travel date after today.");
    travelDate = wantedDate;
  }
  if (trip.rates?.length) {
    if (counts.length !== trip.rates.length || counts.some(n => !Number.isSafeInteger(n) || n < 0) || counts.reduce((a,b)=>a+b,0)!==quantity || quantity<1 || quantity>MAX_GUESTS) throw new ContentError("Check traveller counts.");
    // Children never travel alone: where the trip has a type for adults, a booking needs as many adults as the trip asks for (one unless set).
    const adults = trip.rates.reduce((sum,r,i) => sum + (isChildRate(r) ? 0 : counts[i]), 0), needed = trip.minAdults ?? MIN_ADULTS;
    if (trip.rates.some(r => !isChildRate(r)) && adults < needed) throw new NeedsAdult("At least " + needed + (needed === 1 ? " adult" : " adults") + " must travel.");
    const amount = trip.rates.reduce((sum,r,i)=>sum+Math.round(r.price*100)*counts[i],0);
    const deal=groupPrice(trip.pricing,travelDate,quantity,amount,true);
    return {...(deal?{deal}:{}),optionLabel:[option.label,...trip.rates.map((r,i)=>r.label+" × "+counts[i])].join(" · ")+(deal?.label||""),quantity,unitAmount:deal?.amount??amount,amount:deal?.amount??amount,currency:"thb",travelDate};
  }
  const unitAmount = Math.round(option.price * 100), amount = unitAmount * guests; // smallest currency unit (satang)
  if (!Number.isSafeInteger(amount) || amount < 1000) throw new ContentError("This option cannot be paid for online.", 409);
  const deal=groupPrice(trip.pricing,travelDate,guests,amount);
  if(deal) return {deal,optionLabel:option.label+deal.label,quantity:guests,unitAmount:deal.amount/guests,amount:deal.amount,currency:"thb",travelDate};
  return { optionLabel: option.label, quantity: guests, unitAmount, amount, currency: "thb", travelDate };
}