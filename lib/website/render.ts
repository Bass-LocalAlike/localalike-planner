import {journalPhoto} from "./journal-photos";
import { isPlan, plans, planKind, type Plan } from "./plans";
import { runsOn, earliestDay } from "./group-price";
import { RTL_CODES } from "./language-names";
import { accountMenu, megaMenu } from "./mega-menu";
import { brandPage, shopPage, type ShopData } from "../commerce/storefront";
import photoSizes from "./image-sizes.json";
import { keepThaiWords, localize, localizeTrip, resolveLanguage } from "./language";
import { tripLanguages } from "./trip-languages";
import { attractionCard, attractionDetail, attractionRow, attractionsIndex, placeCount, provincePicker, tripRow } from "./attraction-pages";
import { provinceById } from "./attractions";
import { ACTIVITIES, activitiesOf, searchAttractions, searchTrips } from "./search";
import { pageUrl, schemaHtml } from "./seo";
import { activityChips, activityWords, articleTrips, storyAffinity, journalAction, extrasField, partnerProjects, topicOf, topicTabs, tripProgram, type Topic } from "./sections";
import { developersPage, DEVELOPERS_LANGUAGES } from "./developers-page";
import { getPolicyDoc, POLICY_ALIASES, type PolicySlug } from "./policies";
import { pageWindow } from "../list-pager";
import { communityPhoto } from "./photo";
import { PROVINCES, placesByProvince, provinceOf, type Place } from "./map";
import { homeBody } from "./home-page";
import { reviewCards } from "../surveys/reviews-html";
import type { PublicReview } from "../surveys/model";
import { CAMPAIGN_PAGES, campaignHtml } from "./campaign";
// HTML for the public website. Pure string rendering: no React, no dashboard CSS, no auth.
// Every value that comes from content is escaped here; links and images are re-checked.
import {
  LANGUAGES,
  MAILING_ADDRESS,
  MAX_GUESTS,
  CHILD_UNDER,
  MIN_ADULTS,
  isChildRate,
  lastBookableDay,
  TOPICS, journalCategories, visibleCategories, type JournalCategory,
  bookableOptions,
  enabledLanguages,
  optionDate,
  type Block,
  type LanguageCode,
  type Page,
  type Post,
  type Site,
  type Trip,
} from "./model";

export const LOGO =
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/9676d771-dfbb-4102-a767-a9bc1be1d22e/logo-LA-01_4fcc56dc-7d87-4098-9229-1f168519c2cf.png?format=300w";
const OLD_ORIGIN = /^https?:\/\/(?:www\.)?localalike\.com(?=\/|$)/i;
export const ASSET_VERSION = "80";

export type RenderContext = {
  /** Join tour departures with seats left, when the trip shows live seats (Stage 5). Absent: options as always. */
  departures?: Array<{ date: string; left: number | null; open: boolean; draft?: boolean }> | null;
  /** Trips with live seats on and nothing open to book; null when unknown (then no trip is suggested as open). */
  closedTrips?: string[] | null;
  /** Customers sign in with Google before paying. */
  signIn?: boolean;
  /** This visitor is signed in, so the trip can be bought. */
  signedIn?: boolean;
  lang?: LanguageCode;
  thai?: boolean;
  switchQuery?: string;
  queryBase?: string;
  acceptLanguage?: string | null;
  cookieLang?: string | null;
  site: Site;
  base: string;
  today: string;
  indexable: boolean;
  origin: string;
  payments?: boolean;
  /** Trips whose online payment is switched off; they show their booking link or request form instead. */
  paymentOff?: string[];
  /** Owner-approved, published traveller reviews for this page (Surveys & Insights). */
  reviews?: PublicReview[];
  /** Public products for the shop and brand pages. */
  shop?: ShopData;
  /** Each product's brand and category, for the Local Products menu. */
  menuProducts?: import("./mega-menu").MenuProduct[];
};
export type Rendered = { status: number; html: string };

import {esc,formattedText} from "./program-html";
export {esc};
/** Squarespace images accept a width hint; other hosts are used as given. */
export const image = (src: string, width: number) =>
  communityPhoto(src) !== src
    ? communityPhoto(src)
    : /^https:\/\/images\.squarespace-cdn\.com\//.test(src)
      ? `${src.split("?")[0]}?format=${width}w`
      : src;
/**
 * One sentence in the visitor's language, for pages that join sentences with names, dates and amounts:
 * the whole-page pass in layout() only knows complete texts.
 */
export const words = (ctx: RenderContext) => (en: string, th: string) =>
  ctx.thai ? th : ctx.lang && ctx.lang !== "en" ? localize(en, ctx.lang, ctx.site.settings) : en;

/** The web fonts load beside the page instead of holding its first paint; the text shows in the system font until they arrive. */
/** How full a bar is, 0 to 1, as a class of site.css: a page carries no style="…". */
export const progressClass = (share: number) => "p-" + Math.round(Math.min(1, Math.max(0, share || 0)) * 100);
const fontSheet = (href: string) => `<link rel="preload" as="style" href="${href}"><link rel="stylesheet" href="${href}" media="print" data-late><noscript><link rel="stylesheet" href="${href}"></noscript>`;
const PHOTO_SIZES = photoSizes as Record<string, number[]>;
const SLOTS: Record<number, string> = { 300: "160px", 750: "(max-width: 760px) 92vw, 420px", 1000: "(max-width: 760px) 100vw, 900px", 1500: "max(100vw, 150vh)" };
/** A dimmed photograph behind text: a phone takes the middle copy, never the full original. */
export const BACKDROP = "(max-width: 760px) 60vw, 100vw";
/**
 * The src attribute of a picture and, for a photograph that has smaller copies (scripts/site-image-variants.cjs),
 * srcset and sizes, so that a phone downloads a phone-sized file. `sizes` is how wide the picture is shown.
 */
export function imageAttrs(src: string, width: number, sizes = SLOTS[width] || "100vw", prefix = "") {
  const given = image(src, width), found = /^(.*?)(\/site-assets\/(community|tours)\/)([^/?#]+\.webp)$/.exec(given);
  // A photograph stored on one of our own hosts is the same file here: ask this host for it, with no second connection.
  const own = !!found && /^https:\/\/(planner|www2?|office)\.localalike\.com$/.test(found[1]), ours = own || (!!found && !/^[a-z]+:|^\/\//i.test(found[1])), folder = found ? (own ? "" : found[1]) + found[2] : "";
  const url = found ? folder + found[4] : given, known = found && PHOTO_SIZES[found[3] === "community" ? found[4] : "tours/" + found[4]];
  if (!found || !ours || !known || known.length < 3) return `${prefix}src="${esc(url)}"`;
  const set = [...known.slice(2).map((w) => `${folder}w${w}/${found[4]} ${w}w`), `${url} ${known[0]}w`].join(", ");
  return `${prefix}src="${esc(url)}" ${prefix}srcset="${esc(set)}" sizes="${esc(sizes)}"`;
}
/** One address for a picture that a script loads by itself: the copy about `want` pixels wide when there is one. */
export function imageCopy(src: string, width: number, want = 960) {
  const set = / srcset="([^"]*)"/.exec(imageAttrs(src, width)), all = set ? set[1].split(", ").map((x) => x.split(" ")) : [];
  const fit = all.find(([, w]) => parseInt(w) >= want) || all.at(-1);
  return fit ? fit[0].replace(/&amp;/g, "&") : /src="([^"]*)"/.exec(imageAttrs(src, width))![1].replace(/&amp;/g, "&");
}
// Legacy imports returning HTTP 401 or Squarespace placeholder graphics.
const unavailable = new Set([
  "https://res.cloudinary.com/rfgiitnx/image/upload/v1787584755/LA_Suanpa_12_0-2.jpg",
  "https://res.cloudinary.com/rfgiitnx/image/upload/v1787584779/IMG_9822-2.jpg",
  "https://res.cloudinary.com/rfgiitnx/image/upload/v1787584845/LA-VDO-RY-116_0-2.jpg",
  "https://res.cloudinary.com/rfgiitnx/image/upload/v1787585150/1-87_1__0-2.jpg",
  "https://res.cloudinary.com/rfgiitnx/image/upload/v1787585241/1-182_0-2.jpg",
  "https://res.cloudinary.com/rfgiitnx/image/upload/v1787585278/Copy_of_LA_Hloyo_14_0-2.jpg",
  "https://res.cloudinary.com/rfgiitnx/image/upload/v1787585324/1-46_1__0-2.jpg",
  "https://res.cloudinary.com/rfgiitnx/image/upload/v1787585368/5C8A8972_0-2.jpg",
  "https://res.cloudinary.com/rfgiitnx/image/upload/v1787589513/1-119_0-2-2.jpg",
  "https://res.cloudinary.com/rfgiitnx/image/upload/v1787590591/IMG_593.jpg",
  "https://res.cloudinary.com/yauhpylw/image/upload/v1788283808/LA_Baan_Bat_1.jpg",
  "https://res.cloudinary.com/yauhpylw/image/upload/v1788284682/IMG_2711.jpg",
]);
export const safeImage = (src: string) =>
  !unavailable.has(src) &&
  !(
    src.startsWith("https://static1.squarespace.com/static/") &&
    src.split("?")[0].endsWith("/")
  ) &&
  /^https:\/\/[^\s"'<>]+$/.test(src)
    ? src
    : "";
/** Internal paths get the site base; links to the old site's own pages become internal. */
export function link(ctx: RenderContext, href: string) {
  let url =
    String(href || "")
      .trim()
      .replace(OLD_ORIGIN, "") || "/";
  if (url === "/bcaw/#freetour") url = "/bcaw#freetour";
  if (/^\/(?!\/)/.test(url))
    return esc(ctx.base + (url === "/" && ctx.base ? "" : url) || "/");
  return /^(https:\/\/|mailto:|tel:)[^\s"'<>]+$/i.test(url) ? esc(url) : "#";
}
const external = (href: string) =>
  /^https:\/\//i.test(href) && !OLD_ORIGIN.test(href)
    ? ' target="_blank" rel="noopener"'
    : "";
export const icon = (name: string, cls = "") =>
  `<svg class="ico${cls ? " " + cls : ""}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
export const price = (value: number) =>
  "฿" +
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);

/** "Lite" text: blank line = paragraph, "- " = list item, "## " = heading, **bold**, [label](url). */
export function lite(ctx:RenderContext,source:string){
  return formattedText(source,(raw,label)=>`<a href="${link(ctx, raw)}"${external(raw)}>${label}</a>`);
}
export const plain = (source: string, max: number) => {
  const text = source
    .replace(/\*\*|^##\s+|^[-•]\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? text.slice(0, max - 1).trimEnd() + "…" : text;
};

const SPRITE = `<svg width="0" height="0" class="sprite" aria-hidden="true"><defs>
<symbol id="i-home" viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></symbol>
<symbol id="i-compass" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/></symbol>
<symbol id="i-bowl" viewBox="0 0 24 24"><path d="M3 11h18a9 9 0 0 1-18 0Z"/><path d="M8 20h8M9 7c0-1.5 1.5-1.5 1.5-3M13.5 7c0-1.5 1.5-1.5 1.5-3"/></symbol>
<symbol id="i-bag" viewBox="0 0 24 24"><path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></symbol>
<symbol id="i-users" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.2c2.6.3 4.5 2.6 4.5 5.3"/></symbol>
<symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 5 5"/></symbol>
<symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7.5 8-7.5s8 3.1 8 7.5"/></symbol>
<symbol id="i-leaf" viewBox="0 0 24 24"><path d="M5 19c0-9 5-14 15-14 0 10-5 15-14 15"/><path d="M5 19c2-5 5-8 9-10"/></symbol>
<symbol id="i-book" viewBox="0 0 24 24"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21a2 2 0 0 1 2-2h13v2z"/></symbol>
<symbol id="i-news" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h6M7 13h10M7 17h10"/></symbol>
<symbol id="i-mail" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></symbol>
<symbol id="i-arrow" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>
<symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></symbol>
<symbol id="i-up" viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></symbol>
<symbol id="i-pin" viewBox="0 0 24 24"><path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/></symbol>
<symbol id="i-phone" viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></symbol>
<symbol id="i-chat" viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></symbol>
<symbol id="i-calendar" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 2v6m10-6v6M3 11h18"/></symbol>
<symbol id="i-coins" viewBox="0 0 24 24"><circle cx="9" cy="10" r="6"/><path d="M15 9.2a6 6 0 1 1-4.8 9.6"/><path d="M9 7v6M7.5 10h3"/></symbol>
<symbol id="i-note" viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.7"/><path d="M6 9.5v5M18 9.5v5"/></symbol>
<symbol id="i-wallet" viewBox="0 0 24 24"><path d="M18 7V5a1 1 0 0 0-1-1H5.5a2.5 2.5 0 0 0 0 5H19a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 20H5.5A2.5 2.5 0 0 1 3 17.5v-11"/><path d="M20.5 12.5H17a2 2 0 0 0 0 4h3.5"/></symbol>
<symbol id="i-cap" viewBox="0 0 24 24"><path d="M2 10 12 5l10 5-10 5Z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/></symbol>
<symbol id="i-spark" viewBox="0 0 24 24"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/></symbol>
<symbol id="i-award" viewBox="0 0 24 24"><circle cx="12" cy="9" r="5"/><path d="M8.5 13.5 7 21l5-2.5L17 21l-1.5-7.5"/></symbol>
<symbol id="i-globe" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/></symbol>
<symbol id="i-close" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></symbol>
<symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 5 3.4 8.7 8 10 4.6-1.3 8-5 8-10V6z"/><path d="m9 12 2 2 4-4"/></symbol></defs></svg>`;

const NAV: [
  key: string,
  path: string,
  label: string,
  icon: string,
  mobile: boolean,
][] = [
  ["home", "/", "หน้าแรก", "home", true],
  ["trips", "/trips", "Experiences", "compass", true],
  ["map", "/map", "แผนที่", "pin", true],
  ["attractions", "/attractions", "Attractions", "compass", true],
  ["food", "/food", "อาหาร", "bowl", false],
  ["goods", "/goods", "สินค้า", "bag", false],
  ["community-support", "/community-support", "Community support", "leaf", true],
  ["service", "/service", "พัฒนาชุมชน", "users", true],
  ["impacts", "/impacts", "ผลลัพธ์", "leaf", false],
  ["our-story", "/our-story", "เรื่องราว", "book", false],
  ["stories", "/stories", "เรื่องเล่าจากชุมชน", "news", true],
  ["news", "/news", "ข่าวและรางวัล", "award", true],
  ["contact", "/contact", "ติดต่อ", "mail", true],
];
export const phoneLabel = (phone: string) =>
  phone.replace(/^\+66/, "0").replace(/^(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");

const PARTNER_LOGOS: { match: RegExp; src: string; alt: string }[] = [
  { match: /airasia/i, src: "/site-assets/partners/airasia.webp", alt: "AirAsia" },
  { match: /pernod/i, src: "/site-assets/partners/pernod-ricard.webp", alt: "Pernod Ricard" },
  { match: /ตลาดหลักทรัพย์|stock exchange of thailand|\bset\b/i, src: "/site-assets/partners/set.webp", alt: "ตลาดหลักทรัพย์แห่งประเทศไทย" },
  { match: /\bundp\b/i, src: "/site-assets/partners/undp.webp", alt: "UNDP" },
  { match: /\bdasta\b|อพท/i, src: "/site-assets/partners/dasta.webp", alt: "OWN DASTA" },
];
export const partnerLogo = (name: string) => PARTNER_LOGOS.find((p) => p.match.test(name));
function partnerItem(name: string) {
  const logo = partnerLogo(name);
  if (!logo) return `<li class="partner-text">${esc(name)}</li>`;
  return `<li class="partner-item"><img class="partner-logo" src="${logo.src}" alt="${esc(logo.alt)}" height="36"></li>`;
}

const partnerList = (names: string[]) => `<ul>${names.map(partnerItem).join("")}</ul>`;

function actionButton(ctx: RenderContext, label: string, href: string) {
  if (/contact\s*hr/i.test(label) || /mailto:hr@localalike\.com/i.test(href)) {
    return `<a class="btn btn-soft" href="${link(ctx, href)}">${icon("mail")}Contact HR</a>`;
  }
  return `<a class="btn btn-soft" href="${link(ctx, href)}"${external(href)}>${esc(label)}</a>`;
}

// In the order they are shown. The figure comes from the imported picture; the caption is page text.
const IMPACT_STAT_MATCHERS: { match: RegExp; value: string; unit: string; icon: string }[] = [
  { match: /120\.png|120\s*million/i, value: "120", unit: "million THB", icon: "coins" },
  { match: /\b50\+\s*communities|70\+%281%29/i, value: "50+", unit: "communities", icon: "wallet" },
  { match: /300\s*communities|over 300|70\+%282%29/i, value: "300+", unit: "communities", icon: "cap" },
  { match: /\b20\s*million|70\+%284%29/i, value: "20", unit: "million THB", icon: "note" },
  { match: /250\+|70\+%286%29/i, value: "250+", unit: "communities", icon: "bag" },
  { match: /1,?500\s*people|70\+%285%29/i, value: "1,500", unit: "people", icon: "users" },
];
const statOrder = (photo: { src: string; alt: string }) => { const stat = matchImpactStat(photo.src, photo.alt); return stat ? IMPACT_STAT_MATCHERS.indexOf(stat) : IMPACT_STAT_MATCHERS.length; };
function matchImpactStat(src: string, alt: string) {
  const hay = `${src} ${alt}`;
  return IMPACT_STAT_MATCHERS.find((m) => m.match.test(hay)) || null;
}

function langHref(ctx: RenderContext, code: LanguageCode) {
  const q = new URLSearchParams(ctx.queryBase || ""), asked = (q.get("q") || "").trim().toLowerCase();
  // An activity picked in one language is searched by its name in the next, so its chip stays chosen.
  const activity = asked && ACTIVITIES.find((a) => Object.values(a.names).some((name) => name.toLowerCase() === asked));
  if (activity) q.set("q", activity.names[code]);
  q.set("lang", code);
  return "?" + esc(q.toString());
}

/** Searches and filters show the same trips in another order. Crawlers are asked not to follow them into every language. */
const quietFilters = (html: string) => html.replace(/href="(?:(?:\/site)?\/(?:trips|map))?\?(?:[^"]*&amp;)?(?:q|kind|region|province|date|budget|saved)=[^"]*"/g, '$& rel="nofollow"');

/** Asks each browser once. Hidden until site.js runs, because the answer is kept in the browser. */
const cookieBox = (ctx: RenderContext) => `<section id="cookie-note" class="cookie-note" aria-label="คุกกี้" hidden><div><strong>เว็บไซต์นี้ใช้คุกกี้</strong><p>เราใช้เฉพาะคุกกี้ที่จำเป็นต่อการจอง ทริปของฉัน และภาษาที่เลือก</p><a href="${link(ctx, "/cookie-policy")}">นโยบายคุกกี้</a></div><button type="button" class="btn btn-brand">ยืนยัน</button></section>`;

/** Live chat. Hidden until chat.js runs, so a page without scripts shows no dead button. */
const chatBox = ({ chatReply }: RenderContext["site"]["settings"]) => `<div id="chat" class="chat" hidden><button type="button" class="chat-open" aria-expanded="false" aria-controls="chat-panel" aria-label="แชทกับเรา">${icon("chat")}<span>แชทกับเรา</span></button>
<section id="chat-panel" class="chat-panel" role="dialog" aria-label="แชทกับเรา" hidden><div class="chat-head"><div><strong>แชทกับเรา</strong><p>ทีมงานจะตอบในแชทนี้</p>${chatReply ? `<p>จะตอบกลับภายใน ${chatReply.within} ${chatReply.unit === "hours" ? "ชั่วโมง" : "นาที"}</p>` : ""}</div><button type="button" class="chat-close" aria-label="ปิดแชท">${icon("close")}</button></div>
<ol class="chat-log" aria-live="polite" aria-label="ข้อความ"></ol>
<form class="chat-form"><div class="chat-intro"><label class="field"><span>ชื่อ-นามสกุล</span><input name="name" maxlength="120" autocomplete="name"></label><label class="field"><span>อีเมลหรือเบอร์โทร (ถ้ามี)</span><input name="contact" maxlength="160"></label></div>
<p class="chat-failed" role="alert" hidden>ส่งไม่สำเร็จ กรุณาลองใหม่</p><div class="chat-line"><textarea name="text" rows="1" maxlength="1000" required aria-label="พิมพ์ข้อความ" placeholder="พิมพ์ข้อความ"></textarea><button class="btn btn-brand" aria-label="ส่ง">${icon("up")}</button></div></form></section></div>`;

const heart = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 21 3.7 12.5C-2 6.4 6.1-1 12 5.4 17.9-1 26 6.4 20.3 12.5Z"/></svg>';
function phoneNav(ctx: RenderContext) {
  const tabs = [
    ["/", "home", "Home", "หน้าแรก"],
    ["/trips", "compass", "Explore", "สำรวจ"],
    ["/my-trips?view=upcoming", "bag", "My trips", "ทริปของฉัน"],
    ["/trips?saved=1", "heart", "Saved", "ที่บันทึก"],
    ["/my-trips?view=details", "user", "Profile", "โปรไฟล์"],
  ];
  return `<nav class="phone-tabs" aria-label="${ctx.thai ? "เมนูหลัก" : "Main navigation"}">${tabs.map(([url, glyph, en, th]) =>
    `<a href="${link(ctx, url)}" data-tab-icon="${glyph}">${glyph === "heart" ? heart : icon(glyph)}<span>${ctx.thai ? th : en}</span></a>`
  ).join("")}</nav><div class="save-message" role="status"></div>`;
}

function saveTrip(ctx: RenderContext, trip: Trip) {
  return `<button type="button" class="save-trip" data-save="${esc(trip.slug)}" aria-pressed="false" aria-label="${ctx.thai ? "บันทึก" : "Save"} · ${esc(trip.title)}">${heart}</button>`;
}

export function layout(
  ctx: RenderContext,
  page: {
    title: string;
    description: string;
    active: string;
    path: string;
    body: string;
    image?: string;
    editorial?: boolean;
    /** Reads as one article when shared. */
    article?: boolean;
    /** Structured data for search engines. */
    schema?: object[];
    /** The languages this page is really written in, when not all of them. */
    languages?: LanguageCode[];
  },
): string {
  const { settings, pages } = ctx.site,
    contact = settings.contact,
    home = link(ctx, "/"),
    extra = pages.filter((p) => !NAV.some(([key]) => key === p.slug)),
    pageLink = (p: (typeof pages)[number]) => `<a href="${link(ctx, "/" + p.slug)}">${esc(p.title)}</a>`,
    foot = (title: string, items: string[]) =>
      items.length ? `<nav class="foot-col" aria-label="${title}"><h2>${title}</h2><ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul></nav>` : "",
    go = (...keys: string[]) =>
      NAV.filter(([key]) => keys.includes(key)).map(([, path, label]) => `<a href="${link(ctx, path)}">${label}</a>`);
  const title = page.title
    ? `${page.title} | Local Alike`
    : "Local Alike | ท่องเที่ยวโดยชุมชน เที่ยวดี มีผลลัพธ์ที่ยั่งยืน";
  const activeLang: LanguageCode = ctx.lang || (ctx.thai ? "th" : "en");
  // Social sites fetch the preview picture from outside, so it needs a full address.
  const sharePicture = page.image ? image(page.image, 1500) : "";
  const shareImage = sharePicture && !/^https?:\/\//.test(sharePicture) ? (ctx.origin || "https://www.localalike.com") + (sharePicture.startsWith("/") ? "" : "/") + sharePicture : sharePicture;
  const enabled = enabledLanguages(settings);
  const listed = page.languages ? enabled.filter((l) => page.languages!.includes(l.code)) : enabled;
  const canonical = pageUrl(ctx, page.path, page.languages && !page.languages.includes(activeLang) ? "en" : activeLang);
  const currentMeta = LANGUAGES.find((l) => l.code === activeLang) || LANGUAGES[1];
  const currentLabel = enabled.find((l) => l.code === activeLang)?.label || currentMeta.short;
  const langLinks = enabled.map((item) => {
    const meta = LANGUAGES.find((l) => l.code === item.code)!;
    const textLabel = item.label || meta.nativeName;
    const isCurrent = item.code === activeLang;
    return `<a href="${langHref(ctx, item.code)}" hreflang="${item.code}" data-lang-choice="${item.code}"${isCurrent ? ' aria-current="true"' : ""}><span>${esc(textLabel)}</span><small>${meta.short}</small></a>`;
  }).join("");
  const menu = megaMenu(ctx, esc, link, icon, page.active || "", image);
  const bodyClass = page.active === "home" ? "landing" : page.editorial ? "inner page-editorial" : "inner";
  const legalLinks = [
    `<a href="${link(ctx, "/privacy-policy")}">นโยบายความเป็นส่วนตัว (PDPA)</a>`,
    `<a href="${link(ctx, "/cookie-policy")}">นโยบายคุกกี้</a>`,
    `<a href="${link(ctx, "/do-not-sell")}">ไม่ขายข้อมูล / สิทธิความเป็นส่วนตัว</a>`,
  ];
  const markup = `<!DOCTYPE html><html lang="${activeLang}"${RTL_CODES.includes(activeLang) ? ' dir="rtl"' : ""}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(page.description)}">
${ctx.indexable ? `<link rel="canonical" href="${esc(canonical)}">${listed.map((l) => `<link rel="alternate" hreflang="${l.code}" href="${esc(pageUrl(ctx, page.path, l.code))}">`).join("")}<link rel="alternate" hreflang="x-default" href="${esc(pageUrl(ctx, page.path))}">` : `<meta name="robots" content="noindex, nofollow">`}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(page.description)}"><meta property="og:type" content="${page.article ? "article" : "website"}"><meta property="og:site_name" content="Local Alike">${ctx.indexable ? `<meta property="og:url" content="${esc(canonical)}">` : ""}${shareImage ? `<meta property="og:image" content="${esc(shareImage)}">` : ""}
<meta name="twitter:card" content="${shareImage ? "summary_large_image" : "summary"}"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(page.description)}">${shareImage ? `<meta name="twitter:image" content="${esc(shareImage)}"><meta name="twitter:image:alt" content="${esc(title)}">` : ""}
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${page.article ? `<link rel="stylesheet" href="/site-assets/journal-fonts.css?v=1">` : fontSheet("/site-assets/fonts.css?v=1")}
<link rel="stylesheet" href="/site-assets/site.css?v=${ASSET_VERSION}-journal-end1"><link rel="icon" type="image/png" href="/site-assets/favicon.png">${page.schema && ctx.indexable ? schemaHtml(page.schema) : ""}</head><body class="${bodyClass}" data-enabled-langs="${enabled.map((l) => l.code).join(",")}">${SPRITE}
<a class="skip" href="#content">ข้ามไปยังเนื้อหา</a>
<header class="mast"><a class="brand" href="${home}" aria-label="Local Alike หน้าแรก"><img src="${communityPhoto(LOGO)}" alt="Local Alike" width="90" height="46"></a>
${menu.desktop}
<div class="mast-right"><details class="lang-picker"><summary class="language" aria-label="ภาษา">${icon("globe")}<span>${esc(currentLabel)}</span></summary><div class="lang-menu" role="menu">${langLinks}</div></details><a class="btn btn-brand mast-cta" href="${link(ctx, "/trips")}">Book an experience ${icon("arrow")}</a>${accountMenu(page.active === "my-trips", icon)}<button type="button" class="menu-toggle" aria-expanded="false" aria-controls="mobile-nav" aria-label="เมนู"><span class="hamburger" aria-hidden="true"><span></span><span></span><span></span></span></button></div>
<div id="mobile-nav" class="mobile-drawer" hidden><div class="mobile-drawer-head"><strong>Local Alike</strong><button type="button" class="mobile-close" aria-label="${ctx.thai?"ปิดเมนู":"Close menu"}">${icon("close")}</button></div>${menu.mobile}<div class="mobile-actions"><a class="btn btn-brand" href="${link(ctx, "/trips")}">Book an experience ${icon("arrow")}</a><a class="btn btn-soft" href="/my-trips">${icon("bag")} My trips</a></div><div class="mobile-langs"><span class="mobile-langs-label">${icon("globe")} ภาษา</span><div class="mobile-langs-grid">${langLinks}</div></div></div></header>
<main id="content">${page.body}
</main><footer class="foot"><div><b>Local Alike</b><p>${esc(settings.tagline)}</p>${contact.email ? `<a href="mailto:${esc(contact.email)}">${esc(contact.email)}</a>` : ""}${contact.phone ? `<a href="tel:${esc(contact.phone)}">${esc(phoneLabel(contact.phone))}</a>` : ""}</div>
${foot("ประสบการณ์และสินค้า", [...go("trips", "map", "attractions", "food", "goods"), '<a href="/my-trips">My trips</a>'])}${foot("เกี่ยวกับ Local Alike", [...go("our-story", "community-support", "impacts", "service", "stories", "news", "contact"), ...extra.filter((p) => p.slug === "work").map(pageLink), `<a href="${link(ctx, "/developers")}">For developers</a>`])}${foot("โครงการ", extra.filter((p) => p.slug !== "work").map(pageLink))}${foot("นโยบายและกฎหมาย", legalLinks)}<div class="foot-base"><span>LOCAL ALIKE © ${ctx.today.slice(0, 4)}</span><a class="foot-pay" href="https://stripe.com" target="_blank" rel="noopener noreferrer"><img src="/site-assets/powered-by-stripe-white.svg" alt="Powered by Stripe" width="119" height="27" loading="lazy"></a><a href="#content">กลับไปด้านบน ${icon("up")}</a></div></footer>
${phoneNav(ctx)}${chatBox(settings)}${cookieBox(ctx)}<script src="/site-assets/language.js?v=9" defer></script><script src="/site-assets/page.js?v=2" defer></script><script src="/site-assets/site.js?v=15" defer></script><script src="/site-assets/chat.js?v=3" defer></script></body></html>`;
  const localized = localize(quietFilters(markup), activeLang, settings);
  return activeLang === "th" ? keepThaiWords(localized) : localized;
}

const head = (title: string, more = "") =>
  `<div class="block-head"><h2 class="block-title">${esc(title)}</h2>${more}</div>`;
const more = (ctx: RenderContext, path: string, label: string) =>
  `<a class="link-more" href="${link(ctx, path)}">${esc(label)} ${icon("arrow")}</a>`;
const TH_MONTHS = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];
// Bookings need at least a day, so the earliest date offered is tomorrow.
const dayAfter = (day: string) => new Date(Date.parse(day) + 86400_000).toISOString().slice(0, 10);
export const tripPath = (trip: Trip) => `/trips/p/${trip.slug}`;
const tripWhere = (trip: Trip) =>
  [trip.place, trip.region].filter(Boolean).join(" · ");

/** What the visitor does there, in their language; what the title names comes first. */
const activityNames = (ctx: RenderContext, trip: Trip, limit: number) => { const ids = activitiesOf(trip), title = [trip.title, ...Object.values(trip.translations || {}).map((t) => t?.title)].join(" "), named = (a: (typeof ACTIVITIES)[number]) => Number(a.match.test(title)); return ACTIVITIES.filter((a) => ids.has(a.id)).sort((a, b) => named(b) - named(a)).slice(0, limit).map((a) => a.names[ctx.lang || "en"]); };
export function tripCard(ctx: RenderContext, rawTrip: Trip, journal = false) {
  const trip = localizeTrip(rawTrip, ctx.lang || "en");
  const cover = trip.images.map(safeImage).find(Boolean), does = activityNames(ctx, rawTrip, 2).join(" · ") || trip.kind;
  const date = rawTrip.options.map(o => optionDate(o.label)).filter(d => d && d >= ctx.today).sort()[0];
  return `<div class="trip-tile"><a class="panel trip-card" href="${link(ctx, tripPath(trip) + (journal ? "#book" : ""))}"><span class="trip-photo">${cover ? `<img loading="lazy" ${imageAttrs(cover, 750)} alt="">` : ""}${does ? `<span class="tag">${esc(does)}</span>` : ""}</span>
<span class="trip-body">${date ? `<span class="tile-date">${icon("calendar")}${esc(dayLabel(date, ctx.lang))}</span>` : ""}<strong>${esc(trip.title)}</strong>${tripWhere(trip) ? `<small>${icon("pin")}${esc(tripWhere(trip))}</small>` : ""}<span class="trip-price">${icon("arrow")}${trip.priceFrom ? `เริ่มต้น <b>${price(trip.priceFrom)}</b>` : "สอบถามราคา"}</span>${journal ? `<span class="jr-book">${ctx.thai ? "ดูตัวเลือกการจอง" : "View booking options"} ${icon("arrow")}</span>` : ""}</span></a>${saveTrip(ctx, trip)}</div>`;
}

export function finder(ctx: RenderContext, q = new URLSearchParams(), full = false) {
  const facets = (field: "region" | "kind", label: string) =>
    `<label>${icon("compass")}${label}<select name="${field}"><option value="">ทั้งหมด</option>${Array.from(
      new Set([...ctx.site.trips.map((t) => t[field]), ...(field === "region" ? ctx.site.attractions.map((a) => provinceById(a.province)!.en) : [])].filter(Boolean)),
    )
      .map(
        (v) =>
          `<option value="${esc(v)}"${q.get(field) === v ? " selected" : ""}>${esc(v)}</option>`,
      )
      .join("")}</select></label>`;
  return `<form class="finder"${full ? ' id="trip-finder"' : ""} action="${link(ctx, "/trips")}">${ctx.lang && ctx.lang !== "en" ? `<input type="hidden" name="lang" value="${ctx.lang}">` : ""}<label>${icon("pin")}What or where<input name="q" enterkeyhint="search" list="finder-words" autocomplete="off" placeholder="e.g. trekking, Chiang Mai" value="${esc(q.get("q"))}"></label>${activityWords(ctx)}${facets("region", "ภูมิภาค")}<label>${icon("calendar")}วันเดินทาง<input type="date" min="${ctx.today}" name="date" value="${esc(q.get("date"))}"></label>${full ? facets("kind", "ประเภท") + `<label>ราคาเริ่มต้นสูงสุด<input type="number" min="1" name="budget" placeholder="฿" value="${esc(q.get("budget"))}"></label>` : ""}<button class="btn btn-brand">${icon("compass")}${full ? icon("search", "phone-search-icon") : ""}Find experiences</button></form>`;
}

/** `about` opens the form with that place already written in it. */
// Load only on offers with a policy. Preview and payment share the server quote, including promotion limits.
function priceWidget(ctx:RenderContext,group:boolean){
  return `<p class="book-note" aria-live="polite" data-group-note data-price-widget data-group="${group ? 1 : ""}" data-th="${ctx.thai ? 1 : ""}"></p>`;
}

export function brief(ctx: RenderContext, kind: string, trip?: Trip, about = "", plan?: Plan) {
  const corporate = kind === "corporate";
  const heading = `<details class="panel brief"${about ? " open" : ""}><summary>${corporate ? "Corporate & CSR · ส่งบรีฟ" : trip?.group ? (ctx.thai?"สอบถามวันว่าง":"Check availability") : "Private trip · ขอใบเสนอราคา"}</summary>`;
  return `${plan ? "" : heading}
  <form class="book-form" method="post" action="/api/site/requests">
  ${plan ? `<input type="hidden" name="plan" value="${plan}">` : ""}
  <input type="hidden" name="kind" value="${kind}"><input type="hidden" name="trip" value="${esc(trip?.slug)}">
  <label class="field">ชื่อ / Name<input name="name" required maxlength="120"></label><label class="field">Email<input type="email" name="email" required></label><label class="field">Phone<input name="phone" type="tel" required></label>
  ${trip?.group?`<label class="field">${ctx.thai?"เลือกบริการ":"Service"}<select name="option" required>${trip.group.variants.map((v,i)=>`<option value="${i}">${i+1}. ${/transportation/i.test(v.label)?(ctx.thai?"รวมรถรับส่ง":"With transfer"):(ctx.thai?"พบที่จุดนัดหมาย":"Meet on site")}${/electric/i.test(v.label)?" · Electric":/classic/i.test(v.label)?" · Classic":""}</option>`).join("")}</select></label>`:""}
  <label class="field">Travel date<input type="date" name="date" min="${trip?.group && trip.group.start>ctx.today?trip.group.start:dayAfter(ctx.today)}" max="${trip?.group?.end||'2099-12-31'}" required></label>
  <label class="field">Travellers<input name="guests" type="number" min="1" max="${trip?.group?.variants[0].bands.at(-1)?.split("-").pop()||10000}" value="1" required></label>
  <label class="field">${corporate ? "Organization, goals and budget" : trip?.group?"Special requests or preferred meeting point":"Destination, budget and special requests"}<textarea name="note" maxlength="1000" ${trip?.group?"":"required"}>${about ? esc(about) + "\n" : ""}</textarea></label>${extrasField()}
  ${trip?.group?priceWidget(ctx,true):""}
  <button type="submit" class="btn btn-brand">Submit request</button></form>${plan ? "" : "</details>"}`;
}
export const MAP_CREDIT = `<p class="map-credit">Map by <a href="https://github.com/VictorCazanave/svg-maps" title="Simplified from svg-maps" target="_blank" rel="noopener">svg-maps</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></p>`;
export const briefs = (ctx: RenderContext) =>
  `<div id="plan" class="briefs">${brief(ctx, "private")}${brief(ctx, "corporate")}</div>`;

function home(ctx: RenderContext): Rendered {
  const { hero } = ctx.site.settings;
  return { status: 200, html: layout(ctx, { title: "", description: hero.subtitle, active: "home", path: "/", body: homeBody(ctx), image: hero.image }) };
}

function contactPanel(ctx: RenderContext) {
  const c = ctx.site.settings.contact, mailing = c.mailing ?? MAILING_ADDRESS;
  return `<section class="panel contact"><div><h2 class="block-title">อยากไปเที่ยว หรืออยากชวนเราไปทำงานด้วย</h2>${c.address ? `<p class="contact-addr"><a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(c.address)}" target="_blank" rel="noopener">${esc(c.address)}</a></p>` : ""}${mailing ? `<p class="contact-addr"><span>ที่อยู่ส่งเอกสาร</span> <span>${esc(mailing)}</span></p>` : ""}</div><div class="contact-actions">${c.email ? `<a class="btn btn-brand" href="mailto:${esc(c.email)}">${icon("mail")}${esc(c.email)}</a>` : ""}${c.line ? `<a class="btn btn-soft" href="${link(ctx, c.line)}" target="_blank" rel="noopener">${icon("chat")}LINE</a>` : ""}${c.phone ? `<a class="btn btn-soft" href="tel:${esc(c.phone)}">${icon("phone")}${esc(phoneLabel(c.phone))}</a>` : ""}</div></section>`;
}

/** Newer and older pages of a public list. Filters and language stay in the address. */
export function pages(
  ctx: RenderContext,
  path: string,
  query: URLSearchParams,
  view: ReturnType<typeof pageWindow>,
  total: number,
) {
  if (view.pages <= 1) return "";
  const to = (page: number) => {
    const next = new URLSearchParams(query);
    if (page) next.set("page", String(page + 1));
    else next.delete("page");
    return `${link(ctx, path + (next.size ? "?" + next : ""))}#list`;
  };
  const label = ctx.thai ? "หน้า" : "Page",
    near = Array.from({ length: view.pages }, (_, i) => i).filter(
      (i) => !i || i === view.pages - 1 || Math.abs(i - view.page) <= 1,
    );
  return `<nav class="pages" aria-label="${label}"><span>${view.from}–${view.to} / ${total}</span>${view.page ? `<a class="btn btn-soft" rel="prev" href="${to(view.page - 1)}">${ctx.thai ? "ก่อนหน้า" : "Previous"}</a>` : ""}${near.map((i, n) => `${n && i - near[n - 1] > 1 ? "<span>…</span>" : ""}${i === view.page ? `<b aria-current="page">${i + 1}</b>` : `<a href="${to(i)}" aria-label="${label} ${i + 1}">${i + 1}</a>`}`).join("")}${view.page < view.pages - 1 ? `<a class="btn btn-soft" rel="next" href="${to(view.page + 1)}">${ctx.thai ? "ถัดไป" : "Next"}</a>` : ""}</nav>`;
}
export const pageOf = (total: number, query: URLSearchParams) =>
  pageWindow(total, Number(query.get("page")) - 1);

function planningPage(ctx: RenderContext, key: Plan): Rendered {
  const kind = planKind(key);
  const title = plans[key][ctx.thai ? 1 : 0];
  const description = plans[key][ctx.thai ? 3 : 2];
  const path = `/trips/plan/${key}`;
  const choices = (Object.keys(plans) as Plan[]).filter(k => planKind(k) === kind);
  const label = kind === "private" ? (ctx.thai ? "ทริปส่วนตัว" : "Private trips") : (ctx.thai ? "สำหรับองค์กร" : "For Organizations");
  const body = `<div class="planning">
    <header><p class="camp-eyebrow">${label}</p><h1>${esc(title)}</h1><p>${esc(description)}</p>
    <nav aria-label="${label}">${choices.map(k => `<a href="${link(ctx, "/trips/plan/" + k)}"${k === key ? ' aria-current="page"' : ""}>${esc(plans[k][ctx.thai ? 1 : 0])}${icon("arrow")}</a>`).join("")}</nav></header>
    <section class="panel"><h2>${ctx.thai ? "รายละเอียดการเดินทาง" : "Trip details"}</h2>${brief(ctx, kind, undefined, "", key)}</section>
  </div>`;
  return { status: 200, html: layout(ctx, { title, description, path, active: kind === "private" ? "trips" : "service", body }) };
}

function tripsIndex(ctx: RenderContext, query: URLSearchParams): Rendered {
  if (query.get("saved") === "1") {
    const title = ctx.thai ? "ทริปที่บันทึก" : "Saved trips";
    const body = `<section class="saved-trips"><h1>${title}</h1><p>${ctx.thai ? "บันทึกไว้ในเบราว์เซอร์นี้" : "Saved in this browser on this device."}</p>
      <div class="saved-empty"><p>${ctx.thai ? "แตะรูปหัวใจเพื่อบันทึกทริป" : "Tap the heart on an experience to save it here."}</p><a class="btn btn-brand" href="${link(ctx, "/trips")}">${ctx.thai ? "สำรวจ" : "Explore"} ${icon("arrow")}</a></div>
      <div class="trip-grid">${ctx.site.trips.map(t => tripCard(ctx, t)).join("")}</div></section>`;
    return { status: 200, html: layout({ ...ctx, indexable: false }, { title, description: title, path: "/trips?saved=1", active: "trips", body }) };
  }
  const all = ctx.site.trips,
    region = query.get("region") || "",
    kind = query.get("kind") || "";

  const term = (query.get("q") || "").trim().toLowerCase(),
    date = query.get("date"),
    budget = Number(query.get("budget"));
  const found = searchTrips(all, term);
  const shown = found.trips.filter(
    (t) =>
      (!region || t.region === region) &&
      (!kind || (kind==="Group Tour"?!!t.group||!!t.pricing?.tiers?.length:t.kind===kind)) &&
      (!budget || t.priceFrom <= budget) &&
      (!date ||
        (t.group && date>=t.group.start && date<=t.group.end && date>ctx.today) ||
        bookableOptions(t, ctx.today).some((o) => !o.date || o.date === date)),
  );
  // Places without a set programme: the team plans a trip there, so dates do not rule them out but a price or a kind of trip does.
  const places = searchAttractions(ctx.site.attractions, term), spots = kind || budget ? [] : places.attractions.filter((a) => !region || provinceById(a.province)!.en === region);
  // A place that fits exactly beats trips that only share a word with it.
  if (term && found.near && spots.length && !places.near) shown.length = 0;
  const view = pageOf(shown.length, query),
    filtered = !!(region || kind || term || date || budget),
    spotList = spots.length && !view.page ? `<section class="spots"><div class="block-head"><h2 class="block-title">Attractions we can take you to</h2>${more(ctx, "/attractions", "View all")}</div><p>No set date or programme. Tell us when you want to go and we plan the trip.</p><div class="trip-grid">${spots.slice(0, 4).map((a) => attractionCard(ctx, a)).join("")}</div></section>` : "";
  const filters = [region, date, kind, budget].filter(Boolean).length;
  const body = `<div id="live" class="live trip-search">
<header class="trip-search-top"><h1>All experiences</h1><button type="button" class="phone-filter" aria-expanded="false" aria-controls="trip-finder"><svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7h5m4 0h9M3 17h9m4 0h5"/><circle cx="10" cy="7" r="2"/><circle cx="14" cy="17" r="2"/></svg>${ctx.thai ? "ตัวกรอง" : "Filters"}${filters ? ` (${filters})` : ""}</button><div class="list-tools"><a class="chip chip-line saved-link" href="${link(ctx,"/trips?saved=1")}">${ctx.thai?"ทริปที่บันทึก":"Saved trips"}</a>${all.some(t=>t.group)?`<a class="chip chip-line" href="${link(ctx,kind === "Group Tour" ? "/trips" : "/trips?kind=Group%20Tour")}"${kind === "Group Tour" ? ' aria-current="true"' : ""}>${ctx.thai?"ราคาตามจำนวนคน":"Group pricing"}</a>`:""}<a class="chip chip-line map-link" href="${link(ctx,"/map")}">${icon("pin")}${ctx.thai?"เลือกจากแผนที่":"Choose on the map"}</a></div></header>
${finder(ctx, query, true)}${activityChips(ctx, term)}<div id="list" aria-live="polite" class="block-head"><b>${shown.length || !spotList ? `${shown.length} ${shown.length === 1 ? "experience" : "experiences"}` : placeCount(ctx, { trips: [], attractions: spots })}</b>${filtered ? more(ctx, "/trips", "ล้างตัวกรอง") : ""}</div>
${shown.length && found.near ? `<p class="notice">No single trip has everything you typed. These come closest.</p>` : ""}${shown.length ? `<div class="trip-grid">${shown.slice(view.start, view.end).map((t) => tripCard(ctx, t)).join("")}</div>${pages(ctx, "/trips", query, view, shown.length)}` : spotList ? "" : `<div class="panel empty"><p>${filtered ? "ไม่พบประสบการณ์ที่ตรงกับการค้นหา ลองใช้คำอื่นหรือลดตัวกรอง" : "ยังไม่มีทริปในหมวดนี้"}</p><a class="btn btn-soft" href="${link(ctx, "/trips")}">ดูทริปทั้งหมด</a></div>`}${spotList}</div>
${briefs(ctx)}${contactPanel(ctx)}`;
  return {
    status: 200,
    html: layout(ctx, {
      title: "All experiences",
      description: "ทริปท่องเที่ยวโดยชุมชนของ Local Alike ทั่วประเทศไทย",
      active: "trips",
      path: view.page ? `/trips?page=${view.page + 1}` : "/trips",
      body,
    }),
  };
}

/** Sits next to every customer Google button. */
export const googlePolicy = (ctx: RenderContext) => `<a class="google-policy" href="${link(ctx, "/privacy-policy")}#google-sign-in">How we use your Google account</a>`;
export const GOOGLE_MARK = `<svg class="google-mark" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
// The second lines first saved with the home tiles only repeat the title in English. One that staff write themselves is shown.
/** These photos have a logo and words printed along the bottom, which would sit under the tile's own name. */
const BOOKING_NOTES: Record<string, string> = {
  ready: "Signed in. Check your choice, then pay.",
  cancelled: "ยังไม่ได้ชำระเงิน คุณสามารถจองใหม่ได้ทุกเมื่อ",
  details: "กรุณาตรวจสอบข้อมูลที่กรอก จำนวนคน และวันเดินทางอีกครั้ง",
  gone: "รอบหรือตัวเลือกนี้ปิดรับจองแล้ว กรุณาเลือกใหม่",
  busy: "ขณะนี้มีผู้จองจำนวนมาก กรุณาลองใหม่ในอีกสักครู่",
  unavailable: "ระบบชำระเงินยังไม่พร้อมใช้งาน กรุณาติดต่อเราทาง LINE หรืออีเมล",
  invalid: "ส่งข้อมูลการจองไม่สำเร็จ กรุณาลองใหม่",
  login: "Sign in with Google to book. Nothing has been charged.",
  coupon: "That coupon can't be used on this booking. Check the code or remove it. Nothing has been charged.",
  points: "Your points couldn't be used on this booking. Remove them or try again. Nothing has been charged.",
  error: "เกิดข้อผิดพลาด ยังไม่มีการตัดเงิน กรุณาลองใหม่หรือติดต่อเรา",
};
/**
 * A coupon and points on the payment form. The price shown is a preview from /api/site/checkout; paying works it out
 * again from stored content and the customer's own points. Points show only for a signed-in customer who has some.
 */
/** `quoted`: the live price widget already shows the discounts, so page.js does not work them out a second time. */
function promoFields(query: URLSearchParams, quoted = false) {
  const coupon = (query.get("coupon") || "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 24), points = query.get("points") === "max";
  return `<details class="book-promo"${quoted ? "" : " data-promo-quote"}${coupon || points ? " open" : ""}><summary>Coupon or points</summary>
<label class="field"><span>Coupon code</span><input name="coupon" maxlength="24" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(coupon)}"></label>
<label class="book-points" data-points hidden><input type="checkbox" name="points" value="max"${points ? " checked" : ""}><span data-points-text>Use my points</span></label>
<p class="book-promo-note" data-promo-note aria-live="polite"></p></details>`;
}
function groupBooking(ctx:RenderContext,trip:Trip,query:URLSearchParams,requestOnly=false):string{
  const {variants,start,end,method}=trip.group!;
  const th=ctx.thai, text=(en:string,thai:string)=>th?thai:en;
  // Keep service indices stable for saved links. A restricted service never enters the payment form.
  const mixed=method==="instant" && variants.some(v=>v.staffConfirmation) && variants.some(v=>!v.staffConfirmation);
  const visible=variants.map((v,i)=>({v,i})).filter(({v})=>!mixed || !!v.staffConfirmation===requestOnly);
  const instant=!requestOnly && visible.every(({v})=>!v.staffConfirmation) && method==="instant" && trip.booking==="online" && !!ctx.payments && !ctx.paymentOff?.includes(trip.slug);
  const enquiry=method==="enquiry" || trip.kind!=="Standard trip";
  const earliest=earliestDay(ctx.today,trip.group!.leadDays);
  const first=start>earliest?start:earliest;
  const days=trip.group!.travelDays;
  const limited=!!trip.group!.offDates?.length || !!days && days.length<7;
  const dates:string[]=[];
  if(limited)for(let d=first;d<=end;d=dayAfter(d)){
    if(runsOn(trip,d))dates.push(d);
  }
  const schedule=days && days.length<7?days.map(n=>(th?["อา.","จ.","อ.","พ.","พฤ.","ศ.","ส."]:["Sun","Mon","Tue","Wed","Thu","Fri","Sat"])[n]).join(" · "):"";
  const selection=Number(query.get("option")), selected=visible.some(({i})=>i===selection)?selection:visible[0].i;
  const limits=variants.map(v=>Math.max(...v.bands.map(b=>Number(b.split("-").pop()))));
  const note=BOOKING_NOTES[query.get("booking")||""];
  const title=enquiry?text("Send enquiry","ส่งคำถาม"):instant?text("Book and pay","จองและชำระเงิน"):text("Request booking","ส่งคำขอจอง");
  const help=instant?text("Pay securely at checkout.","ชำระเงินอย่างปลอดภัย"):enquiry?text("Indicative rates. Our team will send a quotation.","ราคาประมาณการ ทีมงานจะส่งใบเสนอราคา"):text("We’ll confirm your date before payment. No charge now.","ทีมงานจะยืนยันวันเดินทางก่อนชำระเงิน");
  const table=visible.map(({v})=>`<strong>${esc(v.label)}</strong><table class="options"><tbody>${v.bands.map((b,j)=>`<tr><td>${esc(b)} ${th?"คน":b==="1"?"guest":"guests"}</td><td>${price(v.prices[j])}</td></tr>`).join("")}</tbody></table>`).join("");
  const formId=mixed && !!variants[selection]?.staffConfirmation!==requestOnly?"book-alternative":"book";
  const intro=requestOnly?text("Staff confirmation required before payment","กรุณารอทีมงานยืนยันก่อนชำระเงิน"):esc(trip.kind);
  const panel=`<p class="book-fine">${intro} · ${text("Group rates per person","ราคาต่อคนตามขนาดกลุ่ม")}</p>
  ${note?`<p class="book-note" role="status">${esc(note)}</p>`:""}
  ${first>end||(limited&&!dates.length)?`<p>${text("No remaining dates at these rates. Contact us below.","กรุณาติดต่อทีมงานเพื่อตรวจสอบวันเดินทาง")}</p>`:`<form class="book-form" id="${formId}" method="post" action="/api/site/${instant?"checkout":"requests"}">
  <input type="hidden" name="trip" value="${esc(trip.slug)}"><input type="hidden" name="kind" value="individual"><input type="hidden" name="lang" value="${esc(ctx.lang||"en")}">
  <label class="field">${text("Travel date","วันเดินทาง")}${limited?`${schedule?" · "+esc(schedule):""}<select required name="date"><option value="">${text("Choose a date","เลือกวันเดินทาง")}</option>${dates.map(d=>`<option value="${d}" ${query.get("date")===d?"selected":""}>${esc(dayLabel(d,ctx.lang||"en"))}</option>`).join("")}</select>`:`<input type="date" required name="date" min="${esc(first)}" max="${esc(end)}" value="${esc(query.get("date")||"")}">`}</label>
  <label class="field">${text("Service","บริการ")}<select name="option" required class="fit">${visible.map(({v,i})=>`<option data-limit="${limits[i]}" value="${i}" ${selected===i?"selected":""}>${i+1}. ${esc(v.label)}</option>`).join("")}</select></label>
  <small data-service>${esc(variants[selected].label)}</small>
  <label class="field">${text("Travellers aged 2+","ผู้เดินทางอายุ 2 ปีขึ้นไป")}<input type="number" name="guests" min="1" max="${limits[selected]}" value="${esc(query.get("guests")||"1")}" required></label>
  <small>${text("Infants travel free. Tell us how many.","เด็กอายุต่ำกว่า 2 ปีเดินทางฟรี โปรดแจ้งจำนวน")}</small>
  ${instant?promoFields(query,true):""}
  <p class="book-total">${text("Total","ราคารวม")} <s data-subtotal hidden></s> <b data-total>—</b></p>
  ${priceWidget(ctx,true)}
  <p class="book-fine">${help}</p>
  ${instant?(ctx.signIn&&!ctx.signedIn?`<p class="book-fine">${googlePolicy(ctx)}</p>`:""):`
  <label class="field">${text("Full name","ชื่อ-นามสกุล")}<input name="name" autocomplete="name" required maxlength="120"></label>
  <label class="field">Email<input name="email" autocomplete="email" type="email" required maxlength="160"></label>
  <label class="field">${text("Phone","โทรศัพท์")}<input name="phone" type="tel" autocomplete="tel" required maxlength="30"></label>
  ${extrasField()}
  <label class="field">${text("Meeting point or special requests","จุดนัดพบหรือคำขอเพิ่มเติม")}<textarea name="note" maxlength="1000" rows="2"></textarea></label>`}
  <label class="field-trap" aria-hidden="true">Company<input name="company" tabindex="-1" autocomplete="off"></label>
  <button class="btn btn-brand" type="submit">${instant&&ctx.signIn&&!ctx.signedIn?text("Sign in to book","เข้าสู่ระบบเพื่อจอง"):title}</button></form>`}
  <details class="extras"><summary>${text("View all group rates","ดูราคาทุกขนาดกลุ่ม")}</summary><p>${dayLabel(start,ctx.lang)} – ${dayLabel(end,ctx.lang)}</p>${table}</details>`;
  if (!mixed || requestOnly) return panel;
  const request=groupBooking(ctx,trip,query,true);
  return variants[selection]?.staffConfirmation ? request+"<hr>"+panel : panel+"<hr>"+request;
}
/**
 * One date of birth and one age for each child on a booking priced by traveller type. The rows for the counts already
 * chosen are written here; page.js adds and removes rows as the counts change and fills the age in from the date.
 */
function childFields(ctx: RenderContext, trip: Trip, counts: number[]) {
  const say = words(ctx), rates = trip.rates || [], under = trip.childUnder ?? CHILD_UNDER, needed = trip.minAdults ?? MIN_ADULTS;
  const born = say("Date of birth", "วันเดือนปีเกิด"), age = say("Age on the travel date", "อายุในวันเดินทาง"), child = say("Child", "เด็กคนที่");
  // Day, month and year are chosen from lists: a birthday years back is slow to reach on a calendar. Years cover every age a child can have.
  const thisYear = Number(ctx.today.slice(0, 4)), two = (n: number) => String(n).padStart(2, "0");
  const days = Array.from({ length: 31 }, (_, i) => two(i + 1)), months = Array.from({ length: 12 }, (_, i) => two(i + 1)), years = Array.from({ length: under + 3 }, (_, i) => String(thisYear + 2 - i)).filter((y) => Number(y) <= thisYear);
  const pick = (name: string, hint: string, list: string[]) => `<select name="${name}" required aria-label="${hint}"><option value="">${hint}</option>${list.map((v) => `<option>${v}</option>`).join("")}</select>`;
  const row = (label: string, n: number) => `<fieldset class="book-child"><legend>${child} ${n} · ${esc(label)}</legend><div class="field book-born" role="group" aria-label="${born}"><span>${born}</span><div>${pick("child_day", "DD", days)}${pick("child_month", "MM", months)}${pick("child_year", "YYYY", years)}</div></div><label class="field"><span>${age}</span><input type="number" name="child_age" required min="0" max="${under - 1}" inputmode="numeric"></label></fieldset>`;
  const rows: string[] = [];
  if (counts.length === rates.length) rates.forEach((rate, i) => { if (isChildRate(rate) && Number.isInteger(counts[i])) for (let n = 0; n < Math.min(20, Math.max(0, counts[i])); n++) rows.push(row(rate.label, rows.length + 1)); });
  return `<div class="book-children" data-children data-child="${child}" data-born="${born}" data-age="${age}" data-today="${esc(ctx.today)}" data-under="${under}" data-adults="${needed}" data-need-adult="${esc(say(needed === 1 ? "At least one adult must travel." : `At least ${needed} adults must travel.`, `ต้องมีผู้ใหญ่อย่างน้อย ${needed} คน`))}" data-bad="${esc(say("Check the date of birth.", "กรุณาตรวจสอบวันเดือนปีเกิด"))}" data-mismatch="${esc(say("The age does not match the date of birth.", "อายุไม่ตรงกับวันเดือนปีเกิด"))}" data-too-old="${esc(say(`A child is under ${under} on the travel date. Book this traveller as an adult.`, `เด็กคือผู้ที่อายุต่ำกว่า ${under} ปีในวันเดินทาง กรุณาจองเป็นผู้ใหญ่`))}">${rows.join("")}</div><p class="book-fine">${say(`A child is under ${under} on the travel date.`, `เด็กคือผู้ที่อายุต่ำกว่า ${under} ปีในวันเดินทาง`)}</p>`;
}
/** Pay-on-site form when the trip allows it and payments are ready; otherwise the stored booking link. */
function bookingBox(ctx: RenderContext, trip: Trip, query: URLSearchParams) {
  if(trip.group)return groupBooking(ctx,trip,query);
  const code = query.get("booking") || "", say = words(ctx), needed = trip.minAdults ?? MIN_ADULTS, under = trip.childUnder ?? CHILD_UNDER;
  const interest = (trip.minimum ?? 1) > 1;
  const note = code === "ready" && interest ? "Signed in. Check your choice, then send it."
      : code === "adult" ? say(needed === 1 ? "At least one adult must travel on this booking." : `At least ${needed} adults must travel on this booking.`, `การจองนี้ต้องมีผู้ใหญ่เดินทางอย่างน้อย ${needed} คน`)
      : code === "children" ? say(`Enter each child's date of birth and age. A child is under ${under} on the travel date.`, `กรุณากรอกวันเดือนปีเกิดและอายุของเด็กทุกคน เด็กคือผู้ที่อายุต่ำกว่า ${under} ปีในวันเดินทาง`)
      : BOOKING_NOTES[code],
    message = note ? `<p class="book-note" role="status">${esc(note)}</p>` : "";
  const payments = !!ctx.payments && !ctx.paymentOff?.includes(trip.slug),
    request = interest || !payments;
  const native = !trip.bookingUrl || OLD_ORIGIN.test(trip.bookingUrl);
  const choices =
    trip.booking === "online" && (native || interest || payments)
      ? bookableOptions(trip, ctx.today)
      : [];
  if (!choices.length) {
    const href =
      trip.booking !== "enquiry" && !OLD_ORIGIN.test(trip.bookingUrl)
        ? trip.bookingUrl
        : "";
    return `${brief(ctx, "private", trip)}<div id="book">${message}${href ? `<a class="btn btn-brand" href="${link(ctx, href)}"${/^https:/i.test(href) ? ' target="_blank" rel="noopener"' : ""}>จองทริปนี้</a>` : ""}</div>`;
  }
  // Filter after assigning indices: checkout reads the original option index.
  const drafts = new Set(ctx.departures?.filter(d => d.draft).map(d => d.date));
  const visible = choices.filter(o => !o.date || !drafts.has(o.date));
  const needsDate = visible.some(o => !o.date);
  const scheduled = needsDate ? (ctx.departures || []).filter(d => d.date > ctx.today) : [];
  const runs = scheduled.filter(d => !d.draft).sort((a, b) => a.date.localeCompare(b.date));
  // A draft-only schedule must never fall back to a free date picker.
  const allClosed = visible.every(o => o.date ? seatNote(ctx, o.date).closed : scheduled.length > 0 && !runs.some(d => d.open));
  if (allClosed) {
    const contact = ctx.site.settings.contact;
    const title = ctx.thai ? "ยังไม่มีรอบที่เปิดรับจอง" : "No dates available to book";
    const ask = ctx.thai ? "สอบถามวันเดินทางรอบถัดไป" : "Ask about upcoming dates";
    const fallback = contact.line || contact.email ? "" : `<a class="btn btn-brand" href="${link(ctx, "/contact")}">${ask}</a>`;
    return `<div id="book" class="booking-unavailable" role="status">${message}<strong>${title}</strong>${fallback || `<p>${ask}</p>`}${openNow(ctx, trip).length ? `<a class="open-now-link" href="#open-now">${ctx.thai ? "ดูทริปที่เปิดรับจองตอนนี้" : "See trips open to book now"} ${icon("arrow")}</a>` : ""}</div>`;
  }
  // Nobody buys, or counts towards a join tour's minimum, without signing in: until then the form only leads to Google, and the choice comes back with the visitor.
  const locked = (interest || !request) && !!ctx.signIn && !ctx.signedIn;
  const chosen = { option: query.get("option"), guests: Number(query.get("guests")), date: query.get("date") || "", counts: query.getAll("count").map(Number) };
  const whole = (n: number, low: number, high: number) => Number.isInteger(n) && n >= low && n <= high;
  return `<form id="book" class="book-form" data-options="${MAX_GUESTS}" method="post" action="/api/site/${request ? "requests" : "checkout"}">${message}
<input type="hidden" name="kind" value="${interest ? "interest" : "individual"}">
<input type="hidden" name="trip" value="${esc(trip.slug)}"><input type="hidden" name="lang" value="${esc(ctx.lang || "en")}">
<label class="field"><span>${esc(optionText(trip.optionName, ctx.lang) || "ตัวเลือก")}</span><select name="option" required>${visible.map((o) => { const seat = seatNote(ctx, o.date); return `<option value="${o.index}" data-price="${o.price}" data-dated="${o.date ? 1 : 0}"${seat.closed ? " disabled" : String(o.index) === chosen.option ? " selected" : ""}>${esc(optionText(o.label, ctx.lang) || trip.title)}${trip.rates?.length ? "" : " · " + price(o.price)}${seat.text ? " · " + esc(seat.text) : ""}</option>`; }).join("")}</select></label>
${needsDate && runs.length ? `<label class="field" data-date-field><span>วันเดินทาง</span><select name="date"><option value="">${ctx.thai ? "เลือกวันเดินทาง" : "Choose a date"}</option>${runs.map((d) => { const seat = seatNote(ctx, d.date); return `<option value="${d.date}"${seat.closed ? " disabled" : d.date === chosen.date ? " selected" : ""}>${esc(dayLabel(d.date, ctx.lang || "en"))}${seat.text ? " · " + esc(seat.text) : ""}</option>`; }).join("")}</select></label>` : needsDate ? `<label class="field" data-date-field><span>วันเดินทาง</span><input type="date" name="date" min="${esc(dayAfter(ctx.today))}" max="${lastBookableDay(ctx.today)}"${/^\d{4}-\d\d-\d\d$/.test(chosen.date) ? ` value="${chosen.date}"` : ""}></label>` : ""}
${trip.rates?.length ? trip.rates.map((r, i) => `<label class="field">${esc(r.label)} · ${price(r.price)}<input type="number" name="count" data-rate="${r.price}"${isChildRate(r) ? ` data-child="${esc(r.label)}"` : " data-adult"} min="0" max="20" required value="${chosen.counts.length === trip.rates!.length && whole(chosen.counts[i], 0, 20) ? chosen.counts[i] : i ? 0 : 1}"></label>`).join("") + '<input type="hidden" name="guests" value="1">' + (request || locked || !trip.rates.some(isChildRate) ? "" : childFields(ctx, trip, chosen.counts)) : trip.perPerson ? `<label class="field"><span>จำนวนผู้เดินทาง</span><input type="number" name="guests" min="1" max="${MAX_GUESTS}" value="${whole(chosen.guests, 1, MAX_GUESTS) ? chosen.guests : 1}" required inputmode="numeric"></label>` : `<input type="hidden" name="guests" value="1">`}
${request && !locked ? `<label class="field"><span>ชื่อ-นามสกุล</span><input name="name" required maxlength="120" autocomplete="name"></label>
${interest && ctx.signedIn ? "" : `<label class="field"><span>อีเมล</span><input type="email" name="email" required maxlength="160" autocomplete="email"></label>`}
<label class="field"><span>เบอร์โทร</span><input type="tel" name="phone" required maxlength="30" autocomplete="tel"></label>
${extrasField()}
<label class="field"><span>หมายเหตุถึงทีมงาน (ถ้ามี)</span><textarea name="note" maxlength="1000" rows="1"></textarea></label>` : ""}
<label class="field-trap" aria-hidden="true">Company<input name="company" tabindex="-1" autocomplete="off"></label>
${request ? "" : promoFields(query, !!trip.pricing)}
<p class="book-total">ราคารวม <s data-subtotal hidden></s> <b data-total>${price(trip.rates?.[0]?.price ?? (visible.find(o => !seatNote(ctx, o.date).closed) ?? visible[0]).price)}</b></p>
${trip.pricing?priceWidget(ctx,false):""}
${request ? "" : `<ol class="book-steps">${[locked ? "Sign in with Google" : "", "Pay securely", "Tell us about the travellers"].filter(Boolean).map((step) => `<li>${step}</li>`).join("")}</ol>`}
${locked ? `<button class="btn google-button" type="submit">${GOOGLE_MARK}<span>Sign in with Google</span></button>
<p class="book-fine">${interest ? `Pay only when ${trip.minimum} travellers have joined.` : "Sign in first, then you can book and pay."}</p><p class="book-fine">${googlePolicy(ctx)}</p></form>` : `<button class="btn btn-brand" type="submit">${interest ? "Show your interest" : request ? "Request booking" : "จองและชำระเงิน"}</button>
<p class="book-fine">${interest ? `Pay only when ${trip.minimum} travellers have joined.` : request ? "No payment now" : "เลือกช่องทางชำระเงินได้ในหน้าถัดไป ชำระผ่าน Stripe อย่างปลอดภัย เราไม่เก็บข้อมูลบัตรของคุณ"}</p></form>`}
${trip.pricing?`<div id="group-enquiry" hidden>${brief(ctx,"private",trip)}</div>`:""}`;
}
/** Seats for one dated option, from its departure Project (Stage 5). No live seats, or no departure on that date: nothing changes. */
/**
 * Up to four other trips a visitor can book or request today, same region first. Only known when the server has
 * listed the trips whose live seats are all closed (ctx.closedTrips); without that list nothing is suggested.
 */
export function openNow(ctx: RenderContext, trip: Trip): Trip[] {
  const closed = ctx.closedTrips;
  if (!closed) return [];
  const open = ctx.site.trips.filter((t) => t.slug !== trip.slug && t.booking === "online" && !closed.includes(t.slug) &&
    (t.group ? t.group.end > ctx.today : bookableOptions(t, ctx.today).length > 0));
  return [...open.filter((t) => t.region && t.region === trip.region), ...open.filter((t) => !t.region || t.region !== trip.region)].slice(0, 4);
}
function seatNote(ctx: RenderContext, date: string | null | undefined): { text: string; closed: boolean } {
  const departure = date ? ctx.departures?.find((d) => d.date === date) : undefined;
  if (!departure) return { text: "", closed: false };
  if (!departure.open) return { text: departure.left === 0 ? (ctx.thai ? "เต็มแล้ว" : "Full") : (ctx.thai ? "ปิดรับจอง" : "Booking closed"), closed: true };
  if (departure.left === null) return { text: "", closed: false };
  return { text: ctx.thai ? `เหลือ ${departure.left} ที่นั่ง` : `${departure.left} ${departure.left === 1 ? "seat" : "seats"} left`, closed: false };
}
function bookingSuccess(ctx: RenderContext, query: URLSearchParams): Rendered {
  const order = query.get("order") || "",
    id = /^LA-\d{6}-[0-9A-F]{8}$/.test(order) ? order : "",
    c = ctx.site.settings.contact;
  const body = `<div class="panel empty"><h1>ขอบคุณสำหรับการจอง</h1>${id ? `<p>หมายเลขการจองของคุณคือ <b>${esc(id)}</b></p>` : ""}<p>เมื่อระบบยืนยันการชำระเงินแล้ว Stripe จะส่งใบเสร็จไปที่อีเมลของคุณ และทีมงานจะติดต่อกลับเพื่อยืนยันรายละเอียดการเดินทาง</p><div class="btn-row"><a class="btn btn-brand" href="/my-trips">${ctx.thai ? "ดูในทริปของฉัน" : "See it in My trips"}</a><a class="btn btn-soft" href="${link(ctx, "/trips")}">ดูทริปอื่น</a>${c.line ? `<a class="btn btn-soft" href="${link(ctx, c.line)}" target="_blank" rel="noopener">${icon("chat")}ติดต่อทาง LINE</a>` : ""}</div></div>`;
  return {
    status: 200,
    html: layout(
      { ...ctx, indexable: false },
      {
        title: "ขอบคุณสำหรับการจอง",
        description: "ขอบคุณสำหรับการจอง",
        active: "trips",
        path: "/booking/success",
        body,
      },
    ),
  };
}

function tripDetail(
  ctx: RenderContext,
  rawTrip: Trip,
  query: URLSearchParams,
): Rendered {
  const trip = localizeTrip(rawTrip, ctx.lang || (ctx.thai ? "th" : "en"));
  const c = ctx.site.settings.contact,
    photos = trip.images.map(safeImage).filter(Boolean),
    subject = encodeURIComponent(`สอบถามทริป: ${trip.title}`);
  const gallery = photos.length
    ? `<div class="gallery"><img class="gallery-main" id="gallery-main" src="${esc(image(photos[0], 1500))}" alt="${esc(trip.title)}">${photos.length > 1 ? `<div class="gallery-thumbs">${photos.map((src, i) => `<button type="button" class="thumb${i ? "" : " is-active"}" data-full="${esc(image(src, 1500))}" aria-label="ดูรูปที่ ${i + 1}"><img loading="lazy" ${imageAttrs(src, 300)} alt=""></button>`).join("")}</div>` : ""}</div>`
    : "";
  const rows = trip.rates?.length ? trip.rates : trip.options;
  const options = rows.length
    ? `<table class="options"><thead><tr><th>${esc(trip.rates?.length ? (ctx.thai ? "ผู้เดินทาง" : "Travellers") : optionText(trip.optionName, ctx.lang) || "ตัวเลือก")}</th><th>ราคา</th></tr></thead><tbody>${rows.map((o) => `<tr><td>${esc(optionText(o.label, ctx.lang) || "-")}</td><td>${o.price ? price(o.price) : "สอบถาม"}</td></tr>`).join("")}</tbody></table>`
    : "";
  // The booking form's own list already shows each option with its price.
  const box = bookingBox(ctx, trip, query),
    unavailable = box.includes('class="booking-unavailable"'),
    listed = unavailable || (!trip.group && !trip.rates?.length && box.includes('name="option"'));
  const basis = !trip.priceFrom || trip.group ? "" : trip.perPerson || trip.rates?.length ? "ต่อคน" : "ต่อการจอง";
  const body = `<nav class="crumbs" aria-label="เส้นทาง"><a href="${link(ctx, "/trips")}">Experiences</a><span>/</span><span>${esc(trip.title)}</span></nav>
<div class="trip-layout"><article class="trip-main">${gallery || `<div class="missing-cover">${icon("compass")} ${esc(tripWhere(trip) || "Local Alike")}</div>`}<header class="trip-head">${saveTrip(ctx, trip)}<p class="trip-tags">${activityNames(ctx, rawTrip, 4).map((name) => `<span class="tag tag-soft">${esc(name)}</span>`).join("")}</p><h1>${esc(trip.title)}</h1>${tripWhere(trip) ? `<p class="trip-where">${icon("pin")}${esc(tripWhere(trip))}${provinceOf(rawTrip) ? ` <a href="${link(ctx, "/map?province=" + provinceOf(rawTrip)!.id)}">${ctx.thai ? "ดูบนแผนที่" : "See on the map"}</a>` : ""}</p>` : ""}</header>
<a class="jump btn btn-brand" href="#reserve">${unavailable ? (ctx.thai ? "สอบถามวันเดินทาง" : "Enquire about dates") : "ดูราคาและวันเดินทาง"} ${icon("arrow")}</a>${tripProgram(ctx, trip.description)}</article>
<aside id="reserve" class="panel book"><p class="book-price">${trip.priceFrom ? `เริ่มต้น <b>${price(trip.priceFrom)}</b>${basis ? ` <span>${basis}</span>` : ""}` : "<b>สอบถามราคา</b>"}</p>${listed ? "" : options}
${box}
<div class="book-ask">${c.line ? `<a class="btn ${unavailable ? "btn-brand" : "btn-soft"}" href="${link(ctx, c.line)}" target="_blank" rel="noopener">${icon("chat")}สอบถามทาง LINE</a>` : ""}${c.email ? `<a class="btn btn-soft" href="mailto:${esc(c.email)}?subject=${subject}">${icon("mail")}สอบถามทางอีเมล</a>` : ""}</div></aside></div>
${reviewCards(ctx.reviews || [], { thai: !!ctx.thai })}${unavailable && openNow(ctx, rawTrip).length ? `<section class="block" id="open-now">${head(ctx.thai ? "เปิดรับจองตอนนี้" : "Open to book now")}<div class="trip-grid">${openNow(ctx, rawTrip).map((t) => tripCard(ctx, t)).join("")}</div></section>` : `<section class="block">${head("เที่ยวต่อในพื้นที่เดียวกัน")}<div class="trip-grid">${ctx.site.trips
    .filter((t) => t.slug !== trip.slug && t.region && t.region === trip.region)
    .slice(0, 4)
    .map((t) => tripCard(ctx, t))
    .join("")}</div></section>`}
<p class="program-opt">${ctx.thai?"เรานับยอดเข้าชมโดยไม่ระบุตัวผู้เข้าชม คำขอและการจองอาจระบุแหล่งที่มาและแคมเปญของหน้านี้":"We count views without identifying visitors. Requests and bookings can include the source and campaign from this page."}</p>
<label class="program-opt"><input type="checkbox" id="program-statistics" data-slug="${esc(trip.slug)}"> ${ctx.thai ? "อนุญาตให้เก็บระยะเวลาอ่านและการเลื่อนหน้าทริปครั้งนี้ ยกเลิกได้ทุกเมื่อ" : "Also share reading time and scroll depth for this visit. Uncheck anytime."}</label><script defer src="/site-assets/program-visit.js?v=3"></script>`;
  return {
    status: 200,
    html: layout(ctx, {
      title: trip.title,
      description: plain(trip.description, 160),
      active: "trips",
      path: tripPath(trip),
      languages: tripLanguages(rawTrip, enabledLanguages(ctx.site.settings).map((l) => l.code)),
      body,
      image: photos[0],
    }),
  };
}

/** Every published traveller review, newest and featured first. */
function travellerReviews(ctx: RenderContext): Rendered {
  const t = (en: string, th: string) => (ctx.thai ? th : en);
  const list = reviewCards(ctx.reviews || [], { thai: !!ctx.thai, heading: t("Stories from our travellers", "เรื่องเล่าจากนักเดินทาง"), showTrip: true, tripHref: (slug) => link(ctx, "/trips/p/" + slug) });
  return { status: 200, html: layout(ctx, { title: t("Traveller reviews", "รีวิวจากนักเดินทาง"), description: t("Stories shared by people who travelled with Local Alike.", "เรื่องราวจากผู้ที่ร่วมเดินทางกับ Local Alike"), active: "stories", path: "/traveller-reviews", body: list || `<section class="block"><p>${t("Traveller stories will appear here soon.", "เรื่องเล่าจากนักเดินทางจะแสดงที่นี่เร็ว ๆ นี้")}</p></section>` }) };
}

/** Renders imported/edited block sections. Repeating photo+heading groups become a card grid. */
export function sectionsHtml(ctx: RenderContext, sections: Block[][], anchors?:Map<Block,string>, photos?:Map<string,ReturnType<typeof journalPhoto>>) {
  const block = (b: Block) =>
    b.type === "heading"
      ? `<h${b.level}${anchors?.has(b) ? ` id="${anchors.get(b)}"` : b.text === "Free Photo Walk" ? ' id="freetour"' : ""}>${esc(b.text)}</h${b.level}>`
      : b.type === "text"
        ? lite(ctx, b.text)
        : b.type === "button"
          ? actionButton(ctx, b.label, b.href)
          : safeImage(b.src)
            ? `<img loading="lazy" ${imageAttrs(b.src, 1000)} alt="${esc(photos?.get(b.src)?.alt || b.alt)}"${photos ? ` data-photo-title="${esc(photos.get(b.src)?.title || "")}" data-description="${esc(photos.get(b.src)?.description || "")}"` : ""}>`
            : b.alt
              ? `<span class="caption">${esc(b.alt)}</span>`
              : "";
  return sections
    .map((section) => {
      const cards = section.filter(
        (b, i) => b.type === "image" && section[i + 1]?.type === "heading",
      ).length;
      const out: string[] = [];
      for (let i = 0; i < section.length; ) {
        const b = section[i];
        if (
          !anchors && // Journal photos and chapter headings must stay independent.
          cards >= 2 &&
          b.type === "image" &&
          section[i + 1]?.type === "heading"
        ) {
          const items: string[] = [];
          while (
            i < section.length &&
            section[i].type === "image" &&
            section[i + 1]?.type === "heading"
          ) {
            const photo = section[i] as Extract<Block, { type: "image" }>;
            let inner = `<h3>${esc((section[i + 1] as Extract<Block, { type: "heading" }>).text)}</h3>`;
            i += 2;
            while (
              i < section.length &&
              section[i].type !== "image" &&
              section[i].type !== "heading"
            )
              inner += block(section[i++]);
            items.push(
              `<div class="card">${safeImage(photo.src) ? `<img loading="lazy" ${imageAttrs(photo.src, 750)} alt="${esc(photo.alt)}">` : ""}<div class="card-body">${inner}</div></div>`,
            );
          }
          out.push(`<div class="card-grid">${items.join("")}</div>`);
        } else if (b.type === "image") {
          const group: string[] = [];
          while (i < section.length && section[i].type === "image")
            group.push(block(section[i++]));
          out.push(
            group.length > 1
              ? `<div class="photo-grid">${group.join("")}</div>`
              : `<figure class="photo">${group[0]}</figure>`,
          );
        } else if (b.type === "button") {
          const group: string[] = [];
          while (i < section.length && section[i].type === "button")
            group.push(block(section[i++]));
          out.push(`<div class="btn-row">${group.join("")}</div>`);
        } else {
          out.push(block(b));
          i++;
        }
      }
      return `<section class="panel prose page-sec">${out.join("")}</section>`;
    })
    .join("");
}
export const firstImage = (sections: Block[][]) =>
  (
    sections.flat().find((b) => b.type === "image" && !!safeImage(b.src)) as
      | Extract<Block, { type: "image" }>
      | undefined
  )?.src || "";
export const firstText = (sections: Block[][]) =>
  plain(
    (
      sections.flat().find((b) => b.type === "text" && b.text.length > 60) as
        | Extract<Block, { type: "text" }>
        | undefined
    )?.text || "",
    160,
  );

const brief1 = (b?: Block, max = 60) => b?.type === "text" && b.text.length <= max && !/[.!?]$/.test(b.text.trim());
/** Content pages read as one story: photo beside text, short facts in a row, people in a grid, long policies folded. */
function storyHtml(ctx: RenderContext, sections: Block[][]) {
  type Img = Extract<Block, { type: "image" }>;
  type Said = Extract<Block, { type: "text" | "heading" }>;
  const img = (b: Img, width = 1000) => (safeImage(b.src) ? `<img loading="lazy" src="${esc(image(b.src, width))}" alt="${esc(b.alt)}">` : ""),
    said = (list: Block[]) => {
      // Three or more one-line paragraphs in a row are a list in all but markup.
      const out: string[] = [];
      for (let i = 0; i < list.length; ) {
        // "300+" then what it counts, twice or more: figures side by side.
        const pairs: Said[][] = [];
        for (let at = i; list[at]?.type === "text" && (list[at] as Said).text.length <= 16 && list[at + 1]?.type === "text" && (list[at + 1] as Said).text.length > 20; at += 2) pairs.push([list[at] as Said, list[at + 1] as Said]);
        if (pairs.length >= 2 && /\d/.test(pairs[0][0].text)) { out.push(`<dl class="figures">${pairs.map(([n, what]) => `<div><dt>${esc(n.text)}</dt><dd>${esc(what.text)}</dd></div>`).join("")}</dl>`); i += pairs.length * 2; continue; }
        let end = i;
        while (end < list.length && list[end].type === "text" && (list[end] as Said).text.length < 170 && !(list[end] as Said).text.includes("\n")) end++;
        if (end - i >= 3) { out.push(`<ul>${list.slice(i, end).map((b) => `<li>${lite(ctx, (b as Said).text).replace(/^<p>|<\/p>$/g, "")}</li>`).join("")}</ul>`); i = end; continue; }
        const b = list[i++];
        out.push(b.type === "heading" ? `<h${b.level}${b.text === "Free Photo Walk" ? ' id="freetour"' : ""}>${esc(b.text)}</h${b.level}>` : b.type === "text" ? lite(ctx, b.text) : b.type === "button" ? actionButton(ctx, b.label, b.href) : img(b));
      }
      return out.join("");
    };
  /** Photos without words: a tidy grid. The number of photos picks the columns, so no row is left half empty. */
  const photos = (list: Img[]) => `<div class="photos photos-${list.length}">${list.map((b) => img(b)).join("")}</div>`;
  /** Photo + heading groups. A photo without a name fills its card; a heading without a photo takes a full row. */
  const cardsHtml = (section: Block[]) => {
    const first = section.findIndex((b) => b.type === "image"), cards: { photo?: Img; head?: Said; more: Block[] }[] = [];
    for (const b of section.slice(first)) {
      const last = cards.at(-1);
      if (b.type === "image") cards.push({ photo: b, more: [] });
      else if (b.type === "heading") { if (last && !last.head && !last.more.length) last.head = b; else cards.push({ head: b, more: [] }); }
      else last!.more.push(b);
    }
    const tiles = cards.filter((c) => c.photo).length, long = Math.max(...cards.map((c) => c.more.reduce((n, b) => n + (b.type === "text" ? b.text.length : 0), 0)));
    return `${said(section.slice(0, first))}<div class="tiles tiles-${tiles}${long <= 140 && !cards.some((c) => c.more.some((b) => b.type === "button")) ? " tiles-short" : long > 200 ? " tiles-long" : ""}">${cards.map((c) => `<div class="card${c.photo ? "" : " card-wide"}${c.head ? "" : " card-photo"}">${c.photo ? img(c.photo, 750) : ""}${c.head ? `<div class="card-body"><h3>${esc(c.head.text)}</h3>${said(c.more)}</div>` : ""}</div>`).join("")}</div>`;
  };
  let side = 0;
  return sections
    .map((all) => {
      // A short first line above a photo or heading is that section's title.
      const titled = all.length > 2 && brief1(all[0]) && (all[1].type === "image" || all[1].type === "heading"),
        title = titled ? `<h2>${esc((all[0] as Said).text)}</h2>` : "",
        section = titled ? all.slice(1) : all,
        images = section.filter((b): b is Img => b.type === "image"),
        rest = section.filter((b) => b.type !== "image"),
        heads = rest.filter((b) => b.type === "heading"),
        size = rest.reduce((n, b) => n + (b.type === "text" ? b.text.length : 0), 0);
      const groups: { photo: Img; head: Said; more: Block[] }[] = [];
      let even = images.length >= 3;
      for (let i = 0; even && i < section.length; ) {
        const photo = section[i], head = section[i + 1];
        if (photo.type !== "image" || head?.type !== "heading") { even = false; break; }
        i += 2;
        const more: Block[] = [];
        while (i < section.length && section[i].type !== "image" && section[i].type !== "heading") more.push(section[i++]);
        groups.push({ photo, head, more });
      }
      if (even && groups.every((g) => g.head.text.length <= 40 && g.more.length === 1 && brief1(g.more[0])))
        return `<section class="story-sec">${title}<ul class="people">${groups.map((g) => `<li>${img(g.photo, 500)}<h3>${esc(g.head.text)}</h3><p>${esc((g.more[0] as Said).text)}</p></li>`).join("")}</ul></section>`;
      if (even && groups.every((g) => !g.more.length)) {
        const hasImpactStats = groups.some((g) => matchImpactStat(g.photo.src, g.photo.alt));
        if (hasImpactStats) {
          return `<section class="story-sec">${title}<ul class="facts impact-stats">${[...groups].sort((a, b) => statOrder(a.photo) - statOrder(b.photo)).map((g) => {
            const stat = matchImpactStat(g.photo.src, g.photo.alt);
            if (!stat) return `<li>${img(g.photo, 500)}<p>${esc(g.head.text)}</p></li>`;
            return `<li class="impact-stat"><span class="impact-stat-ico">${icon(stat.icon)}</span><div class="impact-stat-num"><strong>${esc(stat.value)}</strong><span>${esc(stat.unit)}</span></div><p>${esc(g.head.text)}</p></li>`;
          }).join("")}</ul></section>`;
        }
        return `<section class="story-sec">${title}<ul class="facts">${groups.map((g) => `<li>${img(g.photo, 500)}<p>${esc(g.head.text)}</p></li>`).join("")}</ul></section>`;
      }
      const folds = rest.findIndex((b) => b.type === "heading" && b.level === 4);
      if (!images.length && size > 3000 && heads.length >= 4 && folds > 0) {
        const intro = rest.slice(0, folds), from = intro.findIndex((b) => b.type === "text"), parts: { name: string; body: Block[] }[] = [];
        for (const b of rest.slice(folds)) if (b.type === "heading" && b.level === 4) parts.push({ name: b.text.replace(/:$/, ""), body: [] }); else parts.at(-1)!.body.push(b);
        const fold = (name: string, body: Block[]) => `<details><summary>${esc(name)}</summary><div>${said(body)}</div></details>`;
        return `<section class="story-sec folds">${title}${said(intro.slice(0, from + 1))}${intro.length > from + 1 ? fold(ctx.thai ? "อ่านหลักการทั้งหมด" : "Read the full principles", intro.slice(from + 1)) : ""}${parts.map((part) => fold(part.name, part.body)).join("")}</section>`;
      }
      if (images.length && images.length <= 2 && heads.length === 1 && size && size < 2000)
        return `<section class="story-sec split${side++ % 2 ? " split-flip" : ""}"><div class="split-photo${images.length > 1 ? " split-two" : ""}">${images.map((b) => img(b)).join("")}</div><div class="split-text">${title}${said(rest)}</div></section>`;
      // The imported picture of old partner logos gives way to the list kept in Planner, as on the home page.
      if (images.length === 1 && rest.length === 1 && /^our partners$/i.test((rest[0] as Said).text?.trim() || "") && ctx.site.settings.partners.length)
        return `<section class="story-sec wide"><h2>พันธมิตรของเรา</h2><div class="partners">${partnerList(ctx.site.settings.partners)}</div></section>`;
      if (images.length === 1 && rest.length === 1 && heads.length === 1)
        return `<section class="story-sec wide">${title}<h2>${esc((rest[0] as Said).text)}</h2>${img(images[0], 1500)}</section>`;
      const plain = images.length ? "" : said(rest);
      if (plain.includes('class="figures"')) return `<section class="story-sec stack">${title}${plain}</section>`;
      if (!images.length) return sectionsHtml(ctx, [all]).replace('class="panel prose page-sec"', 'class="story-sec prose page-sec"');
      if (section.filter((b, i) => b.type === "image" && section[i + 1]?.type === "heading").length >= 2) return `<section class="story-sec">${title}${cardsHtml(section)}</section>`;
      if (!rest.length) return `<section class="story-sec">${title}${photos(images)}</section>`;
      // Text, then its photos, then more text: one row each, photo beside text.
      const rows: { text: Block[]; photos: Img[] }[] = [{ text: [], photos: [] }];
      for (const b of section) {
        if (b.type !== "image" && b.type !== "button" && rows.at(-1)!.photos.length) rows.push({ text: [], photos: [] });
        if (b.type === "image") rows.at(-1)!.photos.push(b); else rows.at(-1)!.text.push(b);
      }
      return `<section class="story-sec rows">${title}${rows.map((row) =>
        !row.photos.length ? `<div>${said(row.text)}</div>`
        : !row.text.length ? photos(row.photos)
        : row.photos.length > 2 ? `<div>${said(row.text)}${photos(row.photos)}</div>`
        : `<div class="split${side++ % 2 ? " split-flip" : ""}"><div class="split-photo${row.photos.length > 1 ? " split-two" : ""}">${row.photos.map((b) => img(b)).join("")}</div><div class="split-text">${said(row.text)}</div></div>`).join("")}</section>`;
    })
    .join("");
}

/** The provinces as links, without names on the land: site.js shows the name of the one under the pointer. */
export function provinceArt(ctx: RenderContext, groups: Map<string, Place>, chosen: (typeof PROVINCES)[number] | undefined, to: (id: string) => string) {
  const shape = (p: (typeof PROVINCES)[number]) => {
    const place = groups.get(p.id), path = `<path d="${p.d}"/>`;
    return place ? `<a class="prov${p === chosen ? " is-on" : ""}" href="${to(p.id)}" data-keep aria-label="${esc(ctx.thai ? p.th : p.en)} · ${placeCount(ctx, place)}"${p === chosen ? ' aria-current="true"' : ""}>${path}</a>` : path;
  };
  const ordered = [...PROVINCES.filter((p) => !groups.has(p.id)), ...PROVINCES.filter((p) => groups.has(p.id) && p !== chosen), ...(chosen ? [chosen] : [])];
  const main = `<svg class="map-main" viewBox="-6 -6 574 1064" role="group" aria-label="${ctx.thai ? "แผนที่ประเทศไทย" : "Map of Thailand"}">${ordered.map(shape).join("")}</svg>`;
  return { shape, ordered, main };
}

/** Thailand by province. Each province with trips or attractions is a link, so it works without scripts and by keyboard. */
function mapPage(ctx: RenderContext, query: URLSearchParams): Rendered {
  const groups = placesByProvince(ctx.site), lang = ctx.lang && ctx.lang !== "en" ? "&lang=" + ctx.lang : "",
    name = (p: (typeof PROVINCES)[number]) => (ctx.thai ? p.th : p.en),
    open = PROVINCES.filter((p) => groups.has(p.id)),
    chosen = open.find((p) => p.id === query.get("province")),
    to = (id: string) => `${link(ctx, "/map?province=" + id)}${lang.replace("&", "&amp;")}`;
  const { shape, ordered, main } = provinceArt(ctx, groups, chosen, (id) => to(id)),
    inset = ordered.filter((p) => p.x > 120 && p.x < 300 && p.y > 400 && p.y < 560);
  const list = chosen ? groups.get(chosen.id)!.trips : [], spots = chosen ? groups.get(chosen.id)!.attractions : [], view = pageOf(list.length, query);
  const body = `<header class="page-head my-head"><h1>${ctx.thai ? "เลือกประสบการณ์จากแผนที่" : "Choose a place on the map"}</h1><p>${ctx.thai ? "กดจังหวัดสีส้ม หรือเลือกจากรายชื่อ เพื่อดูประสบการณ์และสถานที่ที่พาไปได้" : "Press a coral province, or pick one from the list, to see its trips and attractions."}</p></header>
<div id="live" class="live map-layout"><div class="map-art">${main}
<figure class="map-inset"><svg viewBox="146 430 108 88" role="group" aria-label="${ctx.thai ? "กรุงเทพฯ และใกล้เคียง" : "Bangkok and nearby"}">${inset.map(shape).join("")}</svg><figcaption>${ctx.thai ? "กรุงเทพฯ และใกล้เคียง" : "Bangkok and nearby"}</figcaption></figure></div>
<div class="map-side">${provincePicker(ctx, groups, chosen, to, chosen ? `<b aria-live="polite">${placeCount(ctx, groups.get(chosen.id)!)}</b>` : "")}${chosen ? `<div id="list" class="map-chosen">${list.length ? `<ul class="map-trips">${list.slice(view.start, view.end).map((t) => tripRow(ctx, t)).join("")}</ul>${pages(ctx, "/map", query, view, list.length)}` : ""}${spots.length && !view.page ? `<h2 class="map-pick">Attractions we can take you to</h2><ul class="map-trips">${spots.map((x) => attractionRow(ctx, x)).join("")}</ul>` : ""}</div>` : ""}
<h2 class="map-pick">${chosen ? (ctx.thai ? "จังหวัดอื่น" : "Other provinces") : ctx.thai ? "จังหวัดที่เปิดให้จอง" : "Provinces we go to"}</h2><div class="map-chips">${open.filter((p) => p !== chosen).sort((a, b) => a.y - b.y).map((p) => `<a href="${to(p.id)}" data-keep>${esc(name(p))} <span>${groups.get(p.id)!.trips.length + groups.get(p.id)!.attractions.length}</span></a>`).join("")}</div></div></div>
${MAP_CREDIT}`;
  return { status: 200, html: layout(ctx, { title: ctx.thai ? "แผนที่" : "Map", description: ctx.thai ? "เลือกประสบการณ์และสถานที่ท่องเที่ยวทั่วประเทศไทยจากแผนที่" : "Choose community trips and attractions across Thailand on a map", active: "map", path: "/map", body }) };
}

function communitySupport(ctx: RenderContext): Rendered {
  const t = (en: string, th: string) => ctx.thai ? th : en;
  const title = t("Community support", "สนับสนุนชุมชน");
  const description = t("Visit local hosts, choose community-made goods or bring your team into a community project.",
    "เที่ยวกับเจ้าบ้าน เลือกซื้อสินค้าจากชุมชน หรือชวนทีมของคุณมาร่วมทำโครงการกับคนในพื้นที่");
  const options = [
    ["/trips", "30a5a9af-9490-476d-80c7-54fa684e7d44",
      t("Travel with local hosts", "เที่ยวกับเจ้าบ้าน"),
      t("Join a village walk or learn a recipe in a family kitchen. Choose an experience led by the people who live there.", "เดินชมหมู่บ้านหรือเรียนทำอาหารในครัวของครอบครัวเจ้าบ้าน เลือกกิจกรรมที่คนในพื้นที่เป็นผู้นำ"),
      t("Find an experience", "ค้นหากิจกรรม")],
    ["/shop", "ce2d9d1b-e11a-4ecb-ba85-977c6d9ab193",
      t("Choose community products", "เลือกซื้อสินค้าชุมชน"),
      t("Explore Local Aroi food gifts and Local Alot crafts. Ask about available designs, quantities and prices for your occasion.", "เลือกของฝากจาก Local Aroi และงานฝีมือจาก Local Alot สอบถามรูปแบบ จำนวน และราคาที่เหมาะกับโอกาสของคุณ"),
      t("Explore products", "ดูสินค้า")],
    ["/trips/plan/csr", "f6bcb6d9-9cb8-485d-b7f6-92533e1ebdf5",
      t("Partner with a community", "ร่วมโครงการกับชุมชน"),
      t("Tell us what your team can contribute and where you can travel. We’ll help you plan a project around local priorities.", "บอกเราว่าทีมของคุณมีความถนัดอะไรและเดินทางไปที่ไหนได้บ้าง เราจะช่วยวางแผนโครงการตามความต้องการของชุมชน"),
      t("Plan a project", "วางแผนโครงการ")],
  ];
  const body = `<div class="community-support">
    <header class="journal-heading"><p class="camp-eyebrow">${t("About us","เกี่ยวกับเรา")}</p><h1>${title}</h1><p>${description}</p></header>
    <div class="support-options">${options.map(([path,photo,heading,copy,action])=>`<a class="panel" href="${link(ctx,path)}">
      <img src="/site-assets/community/${photo}.webp" alt=""><h2>${heading}</h2><p>${copy}</p>
      <span>${action} ${icon("arrow")}</span></a>`).join("")}</div>
    <a class="link-more" href="${link(ctx,"/impacts")}">${t("See what has changed in communities","ดูผลลัพธ์ที่เกิดขึ้นในชุมชน")} ${icon("arrow")}</a>
  </div>`;
  return {status:200,html:layout(ctx,{title,description,active:"community-support",path:"/community-support",body})};
}

function contentPage(ctx: RenderContext, page: Page): Rendered {
  const body = `<header class="page-head"><h1>${esc(page.title)}</h1></header>${(CAMPAIGN_PAGES.has(page.slug) ? campaignHtml(ctx, page) : storyHtml(ctx, page.sections)) || `<div class="panel empty"><p>เนื้อหาหน้านี้กำลังจะมาเร็ว ๆ นี้</p></div>`}${briefs(ctx)}${page.slug === "contact" ? "" : contactPanel(ctx)}`;
  return {
    status: 200,
    html: layout(ctx, {
      title: page.title,
      description: firstText(page.sections) || page.title,
      active: page.slug,
      path: "/" + page.slug,
      body,
      image: firstImage(page.sections),
      editorial: true,
    }),
  };
}
type Tongue = LanguageCode | boolean;
/** "25 Dec 2026", "25 ธ.ค. 2569" in Thai, and each other language's own short form. */
export const dayLabel = (date: string, lang: Tongue = "en") => postDate(date, lang);
const localeOf = (lang: Tongue) => (lang === "en" || typeof lang === "boolean" ? "en-GB" : LANGUAGES.find((l) => l.code === lang)!.locale);
const monthLabel = (date: string, lang: Tongue = "en") =>
  lang === "th" ? TH_MONTHS[Number(date.slice(5, 7)) - 1] : new Intl.DateTimeFormat(localeOf(lang), { month: "short", timeZone: "UTC" }).format(new Date(date));
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const OPTION_NAMES: Record<string, string> = { Dates: "วันที่", Date: "วันที่", "Group Size": "ขนาดกลุ่ม", Options: "ตัวเลือก", Type: "ประเภท" };
/** Option names and the dates inside option labels, in the language being read. Stored values stay as they are. */
export const optionText = (text: string, lang: Tongue = "en") =>
  !lang || lang === "en" ? text : ((lang === "th" || lang === true) && OPTION_NAMES[text.trim()]) || text.replace(/\b(?:(\d{1,2})-)?(\d{1,2}) ([A-Z][a-z]+) (\d{4})\b/g, (found, from: string | undefined, day: string, month: string, year: string) => {
    const at = MONTHS.indexOf(month), on = (d: string) => new Date(Date.UTC(Number(year), at, Number(d)));
    if (at < 0) return found;
    if (from && lang !== "th" && lang !== true) return new Intl.DateTimeFormat(localeOf(lang), { dateStyle: "medium", timeZone: "UTC" }).formatRange(on(from), on(day));
    return (from ? from + "-" : "") + dayLabel(`${year}-${String(at + 1).padStart(2, "0")}-${day.padStart(2, "0")}`, lang);
  });
export const postDate = (date: string, lang: Tongue = "en") =>
  lang !== "th" && lang !== true && /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date))
    ? new Intl.DateTimeFormat(localeOf(lang), {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(new Date(date))
    : /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? `${Number(date.slice(8))} ${TH_MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(0, 4)) + 543}`
      : "";
/** Where each kind of article is listed. Awards, partners and reviews read like any other article. */
export const TOPIC_PAGES: Record<Topic, { path: string; title: string; about: string }> = {
  story: { path: "/stories", title: "เรื่องเล่าจากชุมชน", about: "Get to know the people and places, then go and meet them." },
  news: { path: "/news", title: "ข่าวและรางวัล", about: "Events, awards and the projects we are building with partners." },
  review: { path: "/reviews", title: "Traveller reviews", about: "What people say after travelling with us." },
  award: { path: "/awards", title: "Our awards", about: "Recognition for the work we do with communities." },
  partner: { path: "/partners", title: "Our partners", about: "The organizations that work with us and the communities." },
};
export const postCard = (ctx: RenderContext, p: Post) => `<a class="panel trip-card" href="${link(ctx, "/update/" + p.slug)}"><span class="trip-photo">${safeImage(p.image) ? `<img loading="lazy" ${imageAttrs(p.image, 750)} alt="">` : ""}</span><span class="trip-body"><strong>${esc(p.title)}</strong><small>${esc(postDate(p.date, ctx.lang))}</small>${p.excerpt ? `<span class="post-excerpt">${esc(plain(p.excerpt, 140))}</span>` : ""}</span></a>`;
function postsIndex(ctx: RenderContext, query: URLSearchParams, topic: Topic | "" = "", category?: JournalCategory): Rendered {
  const selected = category && visibleCategories(ctx.site.posts).find(([id])=>id===category);
  if (category && !selected) return notFound(ctx);
  const { path, title, about } = selected ? {path:"/journal/"+category,title:selected[ctx.thai?2:1],about:""} : topic ? TOPIC_PAGES[topic] : { path: "/update", title: "อัปเดตและเรื่องเล่า", about: "ข่าว กิจกรรม และเรื่องราวจากชุมชนที่เราทำงานด้วย" },
    logos = topic === "award" || topic === "partner",
    posts = ctx.site.posts.filter((p) => p.published && (topic ? topicOf(p) === topic : ["story", "news"].includes(topicOf(p))) && (!category || journalCategories(p).includes(category))),
    view = pageOf(posts.length, query);
  const body = `<header class="journal-heading"><h1>${title}</h1>${about ? `<p>${about}</p>` : ""}</header>${topicTabs(ctx, topic, category)}
${posts.length ? `<div id="list" class="trip-grid${logos ? " logo-grid" : ""}">${posts.slice(view.start, view.end).map((p) => postCard(ctx, p)).join("")}</div>${pages(ctx, path, query, view, posts.length)}` : `<div class="panel empty"><p>ยังไม่มีบทความ</p></div>`}${topic === "news" ? partnerProjects(ctx) : ""}${topic === "story" ? `<section class="article-trips"><div class="article-cta"><div><h2>Go and meet them</h2><p>Trips led by people in the communities we work with.</p></div><a class="btn btn-brand" href="${link(ctx, "/trips")}">Book a trip to a community ${icon("arrow")}</a></div></section>` : ""}`;
  return {
    status: 200,
    html: layout(ctx, {
      title: topic || category ? title : "อัปเดต",
      description: topic ? about : "ข่าวและเรื่องราวจาก Local Alike",
      active: topic === "news" ? "news" : "stories",
      path: view.page ? `${path}?page=${view.page + 1}` : path,
      body,
    }),
  };
}
// Imported stories predate paired article fields. Their display translations
// are applied to text nodes after layout, too late for JSON-LD and meta tags.
const journalSummaries: Record<string,[string,string]> = {
  "4placetovisitnorththailand":["Explore Khun Nan, Ban Mae Mae, Khun Chang Kian and Mae Klang Luang through four community visits in northern Thailand.","ชวนเที่ยวขุนน่าน บ้านแม่แมะ ขุนช่างเคี่ยน และแม่กลางหลวง เลือกมุมพักใจสำหรับวันหยุดยาวในภาคเหนือ"],
  "post":["Look back at paddleboarding on the Mekong, fig workshops and the community craft market at Hod Ban Duea in Nong Khai.","ย้อนดูบรรยากาศพายบอร์ดริมโขง เวิร์กช็อปมะเดื่อ และตลาดงานคราฟต์ในงานฮอดบ้านเดื่อ จังหวัดหนองคาย"],
  "2ejn4epy3jb36t32tt6wf7lgt8d4te":["Meet the communities behind Hod Isan and discover how local food, traditions and festivals bring travellers to northeastern Thailand.","รู้จักชุมชนที่ร่วมสร้างงานฮอดอีสาน ผ่านอาหารพื้นถิ่น ประเพณี และเทศกาลที่ชวนให้เดินทางไปเยือนภาคอีสาน"],
  "blog-post-title-one-mw4l2":["Explore how regenerative tourism builds on ecotourism and how travellers can contribute to the places they visit.","รู้จักแนวคิดการท่องเที่ยวเชิงฟื้นฟูที่ต่อยอดจากการท่องเที่ยวเชิงนิเวศ และบทบาทของคนเดินทางในการดูแลพื้นที่ที่ไปเยือน"],
  "blog-post-title-two-hlcp2":["Read Local Alike’s sustainability policy and its commitments to communities, the environment and responsible travel.","อ่านนโยบายความยั่งยืนของ Local Alike และแนวทางดูแลชุมชน สิ่งแวดล้อม และการเดินทางอย่างรับผิดชอบ"],
  "blog-post-title-three-gjz6p":["Local Alike reflects on a community award, the partnerships behind it and what comes next for community-based tourism.","เบื้องหลังรางวัลเพื่อชุมชนของ Local Alike ความร่วมมือจากหลายภาคส่วน และก้าวต่อไปของการท่องเที่ยวโดยชุมชน"]
};
function postDetail(ctx: RenderContext, post: Post): Rendered {
  const summary = !post.thaiCopy && (ctx.lang==="en" || ctx.lang==="th") && journalSummaries[post.slug];
  if (summary) {
    let last = 1;
    post = {...post, excerpt:summary[ctx.thai?1:0], sections:post.sections.map(group=>group.map(block=>{
      if(block.type!=="heading") return block;
      last=Math.min(last+1,block.level);
      return {...block,level:last as 2|3|4};
    }))};
  }
  const headline = summary ? localize(esc(post.title),ctx.lang || "en",ctx.site.settings)
    .replace(/&amp;/g,"&").replace(/&#39;/g,"'").replace(/&quot;/g,'"') : post.title;
  // The link works both ways: an attraction that features this article is shown under it.
  const placesIn = ctx.site.attractions.filter((a) => a.posts?.includes(post.slug)).slice(0, 4);
  const topic = topicOf(post);
  const date = postDate(post.date, ctx.lang);
  const blocks = post.sections.flat();
  const cover = safeImage(post.image) || firstImage(post.sections);
  const headings = blocks.filter((b): b is Extract<Block,{type:"heading"}> =>
    b.type === "heading" && b.level < 4 && !b.text.includes("[") && b.text !== "Free Photo Walk");
  const chapters = headings.filter(h=>h.text.includes(" — "));
  const links = chapters.length >= 2 ? chapters : headings;
  const anchors = new Map<Block,string>();
  const label = ctx.thai ? "ในบทความนี้" : "In this story";
  const contents = links.length >= 2 ? `<nav class="jr-index" aria-label="${label}"><details open><summary>${label}</summary><div>${links.map((h,i)=>{
    const id = "chapter-"+(i+1);
    anchors.set(h,id);
    return `<a href="#${id}">${esc(h.text)}</a>`;
  }).join("")}</div></details></nav>` : "";
  const feature = topic==="story" || topic==="news";
  // Suppress the empty imported Squarespace widget without changing stored copy.
  const sections = post.sections.map(section => section.filter((b,i) => {
    const next = section[i+1];
    const placeholder = (v?:Block) => v?.type === "text" && /^Summary Block\s+This block has no content yet\./.test(v.text);
    return !placeholder(b) && !(placeholder(next) && b.type==="text" && /^(หรือดูทริปเพิ่มเติมได้ที่|Or see more trips at)$/i.test(b.text.trim()));
  }));
  const readerSections = sections.map(section=>section.map(b=>journalAction(ctx,b)));
  const photos = new Map<string,ReturnType<typeof journalPhoto>>();
  let heading = post.title;
  const intro = plain(post.excerpt,160) || firstText(post.sections);
  if (cover) photos.set(cover,journalPhoto(cover,!!ctx.thai,"",heading,intro));
  for (const b of blocks) {
    if (b.type === "heading") heading = b.text;
    if (b.type === "image" && safeImage(b.src))
      photos.set(b.src,journalPhoto(b.src,!!ctx.thai,b.alt,heading,intro));
  }
  const imageObjects = Array.from(photos,([src,meta])=>({
    "@type":"ImageObject", contentUrl:new URL(image(src,1000).replace(/^https:\/\/(planner|office|www2?)\.localalike\.com\/site-assets\//,"/site-assets/"),ctx.origin || "https://www.localalike.com").href,
    name:meta.title, caption:meta.description
  }));
  const opening = feature ? `<article class="jr-story">
    <header class="jr-lead${cover?" with-photo":""}">
      <div><a class="jr-category" href="${link(ctx,TOPIC_PAGES[topic].path)}">${esc(TOPIC_PAGES[topic].title)}</a>
      <h1>${esc(post.title)}</h1>
      ${date?`<time datetime="${esc(post.date)}">${esc(date)}</time>`:""}</div>
      ${cover?`<img ${imageAttrs(cover,1920,"100vw")} fetchpriority="high" alt="${esc(photos.get(cover)?.alt || post.title)}" data-photo-title="${esc(photos.get(cover)?.title || post.title)}" data-description="${esc(photos.get(cover)?.description || intro)}">`:""}
    </header>
    ${contents}
    <div class="article">${sectionsHtml(ctx,readerSections,anchors,photos) || `<section class="prose page-sec">${lite(ctx,post.excerpt)}</section>`}</div>
  </article>` : `<nav class="crumbs" aria-label="เส้นทาง"><a href="${link(ctx, TOPIC_PAGES[topicOf(post)].path)}">${TOPIC_PAGES[topicOf(post)].title}</a><span>/</span><span>${esc(post.title)}</span></nav>
<header class="page-head"><h1>${esc(post.title)}</h1>${postDate(post.date, ctx.lang) ? `<p>${esc(postDate(post.date, ctx.lang))}</p>` : ""}</header><div class="article">${sectionsHtml(ctx, post.sections) || (post.excerpt ? `<section class="panel prose page-sec">${lite(ctx, post.excerpt)}</section>` : "")}</div>`;
  const related = feature ? ctx.site.posts.filter(p=>p.published && p.slug!==post.slug &&
    ["story","news"].includes(topicOf(p))).map(p=>({p,score:storyAffinity(post,p)}))
    .filter(item=>item.score>0).sort((a,b)=>b.score-a.score || b.p.date.localeCompare(a.p.date))
    .slice(0,3).map(item=>item.p) : [];
  const reading = related.length ? `<section class="jr-more">
    <div class="jr-row"><h2>${ctx.thai?"เรื่องราวที่เกี่ยวข้อง":"Related stories"}</h2>
    <a href="${link(ctx,"/update")}">${ctx.thai?"อ่านทั้งหมด":"All stories"} ${icon("arrow")}</a></div>
    <div class="jr-reading">${related.map(p=>{
      const photo = safeImage(p.image) || firstImage(p.sections);
      const stamp = postDate(p.date,ctx.lang);
      return `<a class="jr-next" href="${link(ctx,"/update/"+p.slug)}">
        ${photo ? `<span><img loading="lazy" ${imageAttrs(photo,1000,"(max-width: 720px) 92vw, 560px")} alt=""></span>` : ""}
        ${stamp ? `<time datetime="${esc(p.date)}">${esc(stamp)}</time>` : ""}
        <h3>${esc(p.title)}</h3></a>`;
    }).join("")}</div></section>` : "";
  const body = `${opening}${placesIn.length ? `<section class="block">${head("Places in this story")}<div class="trip-grid">${placesIn.map((a) => attractionCard(ctx, a)).join("")}</div></section>` : ""}${articleTrips(ctx, post)}${reading}`;
  return {
    status: 200,
    html: layout(ctx, {
      title: post.title,
      ...(post.thaiCopy ? {languages: ["en", "th"] as LanguageCode[]} : {}),
      ...(feature || post.thaiCopy ? {article:true,
        schema:[{"@context":"https://schema.org","@type":"BlogPosting",headline,
          description:intro,inLanguage:ctx.lang || "en",
          mainEntityOfPage:pageUrl(ctx,"/update/"+post.slug,ctx.lang),
          author:{"@type":"Organization",name:"Local Alike"},
          ...(post.date ? {datePublished:post.date}:{}),...(imageObjects.length ? {image:imageObjects}:{}),
          publisher:{"@type":"Organization",name:"Local Alike"}}]} : {}),
      description:
        plain(post.excerpt, 160) || firstText(post.sections) || post.title,
      active: topicOf(post) === "news" ? "news" : "stories",
      path: "/update/" + post.slug,
      body,
      image: post.image || firstImage(post.sections),
    }),
  };
}
function notFound(ctx: RenderContext): Rendered {
  const body = `<div class="panel empty"><h1>ไม่พบหน้านี้</h1><p>หน้าที่คุณเปิดอาจถูกย้ายหรือยังไม่เผยแพร่</p><div class="btn-row"><a class="btn btn-brand" href="${link(ctx, "/")}">กลับหน้าแรก</a><a class="btn btn-soft" href="${link(ctx, "/trips")}">ดูทริปทั้งหมด</a></div></div>`;
  return {
    status: 404,
    html: layout(
      { ...ctx, indexable: false },
      {
        title: "ไม่พบหน้านี้",
        description: "ไม่พบหน้านี้",
        active: "",
        path: "/",
        body,
      },
    ),
  };
}

/** `segments` is the path after the site base, e.g. [] for home or ["trips","p","slug"]. */
function policyPage(ctx: RenderContext, slug: PolicySlug): Rendered {
  const lang: LanguageCode = ctx.lang || (ctx.thai ? "th" : "en");
  const doc = getPolicyDoc(slug, lang, ctx.site.settings.contact);
  const policyNav = `<nav class="policy-nav" aria-label="นโยบายและกฎหมาย"><a href="${link(ctx, "/privacy-policy")}"${slug === "privacy-policy" ? ' aria-current="page"' : ""}>นโยบายความเป็นส่วนตัว (PDPA)</a><a href="${link(ctx, "/cookie-policy")}"${slug === "cookie-policy" ? ' aria-current="page"' : ""}>นโยบายคุกกี้</a><a href="${link(ctx, "/do-not-sell")}"${slug === "do-not-sell" ? ' aria-current="page"' : ""}>ไม่ขายข้อมูล / สิทธิความเป็นส่วนตัว</a></nav>`;
  const sections = doc.sections.map((s) =>
    `<section class="story-sec policy-sec"${s.id ? ` id="${s.id}"` : ""}><h2>${esc(s.heading)}</h2>${s.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}${s.bullets?.length ? `<ul>${s.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : ""}</section>`
  ).join("");
  const body = `<header class="page-head policy-head"><span class="eyebrow">${icon("shield")} ${esc(doc.eyebrow)}</span><h1>${esc(doc.title)}</h1><p class="policy-meta">${esc(doc.updated)}</p><p class="policy-lead">${esc(doc.summary)}</p>${policyNav}</header>${sections}${contactPanel(ctx)}`;
  return {
    status: 200,
    html: layout(ctx, {
      title: doc.title,
      description: doc.summary,
      active: slug,
      path: "/" + slug,
      body,
      editorial: true,
    }),
  };
}

export function renderSite(
  ctx: RenderContext,
  segments: string[],
  query: URLSearchParams,
): Rendered {
  const lang = resolveLanguage(query.get("lang"), ctx.cookieLang, ctx.acceptLanguage, ctx.site.settings);
  const thai = lang === "th";
  const baseQuery = new URLSearchParams(query);
  baseQuery.delete("lang");
  const toggle = new URLSearchParams(baseQuery);
  toggle.set("lang", thai ? "en" : "th");
  ctx = { ...ctx, lang, thai, switchQuery: toggle.toString(), queryBase: baseQuery.toString() };
  if (thai && ctx.site.posts.some(post => post.thaiCopy)) {
    const posts = ctx.site.posts.map(post => post.thaiCopy ? {...post, ...post.thaiCopy} : post);
    ctx = {...ctx, site: {...ctx.site, posts}};
  }
  const [first, second, third] = segments;
  if (segments.length === 1 && Object.hasOwn(POLICY_ALIASES, first)) {
    return policyPage(ctx, POLICY_ALIASES[first]);
  }
  if (!first) return home(ctx);
  if (ctx.shop) {
    const slug = segments.length === 1 ? first : first === "shop" && segments.length === 2
      ? ({ "local-aroi": "food", "local-alot": "goods" } as Record<string,string>)[second] : "";
    if (slug === "food" || slug === "goods") {
      const story = ctx.site.pages.find(p => p.slug === slug && p.published);
      return brandPage(ctx, slug, query, ctx.shop, story ? storyHtml(ctx, story.sections) : "");
    }
  }
  if (first === "shop" && ctx.shop) return shopPage(ctx, segments, query, ctx.shop, notFound);
  // The address the new home page had while it was a preview; links to it were shared.
  if (first === "home-preview" && !second) return home({ ...ctx, indexable: false });
  if (first === "trips" && second === "plan" && segments.length === 3 && isPlan(third)) return planningPage(ctx, third);
  if (first === "trips" && !second) return tripsIndex(ctx, query);
  if (first === "community-support" && !second) return communitySupport(ctx);
  if (first === "developers" && !second) {
    const page = developersPage(ctx, icon);
    return { status: 200, html: layout(ctx, { ...page, active: "developers", path: "/developers", languages: [...DEVELOPERS_LANGUAGES] }) };
  }
  if (first === "map" && !second) return mapPage(ctx, query);
  if (first === "attractions" && !second) return attractionsIndex(ctx, query);
  if (first === "attractions" && second && segments.length === 2) {
    const found = ctx.site.attractions.find((a) => a.slug === second);
    return found ? attractionDetail(ctx, found) : notFound(ctx);
  }
  if (first === "trips" && second === "p" && third && segments.length === 3) {
    const trip = ctx.site.trips.find((t) => t.slug === third);
    return trip ? tripDetail(ctx, trip, query) : notFound(ctx);
  }
  if (first === "booking" && second === "success" && segments.length === 2)
    return bookingSuccess(ctx, query);
  if (first === "traveller-reviews" && !second) return travellerReviews(ctx);
  if (first === "journal" && segments.length === 2) {
    const match = visibleCategories(ctx.site.posts).find(([id]) => id === second);
    return match ? postsIndex(ctx, query, "", match[0]) : notFound(ctx);
  }
  if (first === "update" && !second) return postsIndex(ctx, query);
  const topic = TOPICS.find((t) => TOPIC_PAGES[t].path === "/" + first);
  if (topic && !second) return postsIndex(ctx, query, topic);
  if (first === "update" && second && segments.length === 2) {
    const post = ctx.site.posts.find((p) => p.slug === second);
    return post ? postDetail(ctx, post) : notFound(ctx);
  }
  if (segments.length === 1) {
    const page = ctx.site.pages.find((p) => p.slug === first);
    if (page) return contentPage(ctx, page);
  }
  return notFound(ctx);
}
