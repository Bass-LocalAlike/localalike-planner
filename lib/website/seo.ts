// What search engines read: page addresses per language, structured data and the sitemap.
import { attractionPath, categoriesOf } from "./attractions";
import type { Province } from "./map";
import { DEVELOPERS_LANGUAGES } from "./developers-page";
import { tripLanguages } from "./trip-languages";
import { visibleCategories, enabledLanguages, topicOf, type Attraction, type LanguageCode, type Site } from "./model";

type Where = { origin: string; base: string; lang?: LanguageCode };
const xml = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** English is the plain address; every other language adds ?lang=, so each can be listed on its own. */
export const pageUrl = (at: Where, path: string, lang: LanguageCode = "en") => {
  const url = at.origin + at.base + (path === "/" ? (at.base ? "" : "/") : path);
  return lang === "en" ? url : `${url}${url.includes("?") ? "&" : "?"}lang=${lang}`;
};

export const attractionSchema = (at: Where, a: Attraction, province: Province, description: string, cover: string) => ({
  "@context": "https://schema.org", "@type": "TouristAttraction", name: a.title, description, url: pageUrl(at, attractionPath(a), at.lang), inLanguage: at.lang || "en",
  ...(cover ? { image: cover } : {}),
  keywords: categoriesOf(a).map((c) => c.names[at.lang || "en"]).join(", "),
  address: { "@type": "PostalAddress", addressRegion: province.en, addressCountry: "TH" },
});
export const crumbSchema = (at: Where, steps: [name: string, path: string][]) => ({
  "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: steps.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: pageUrl(at, path, at.lang) })),
});
/** `<` is escaped so text from the content can never close the script element. */
export const schemaHtml = (data: object[]) => data.map((d) => `<script type="application/ld+json">${JSON.stringify(d).replace(/</g, "\\u003c")}</script>`).join("");

/** Every public page in every language it can be read in. */
export function sitemap(site: Site, origin: string) {
  const at = { origin, base: "" }, langs = enabledLanguages(site.settings).map((l) => l.code), topics = new Set(site.posts.map(topicOf));
  const paths = ["/", "/community-support", "/developers", "/trips", "/map", ...(site.attractions.length ? ["/attractions", ...site.attractions.map(attractionPath)] : []), ...site.trips.map((t) => `/trips/p/${t.slug}`),
    "/update", "/stories", "/news", ...visibleCategories(site.posts).map(([id])=>"/journal/"+id), ...(topics.has("review") ? ["/reviews"] : []), ...(topics.has("award") ? ["/awards"] : []), ...(topics.has("partner") ? ["/partners"] : []), ...site.posts.map((p) => `/update/${p.slug}`), ...site.pages.map((p) => `/${p.slug}`)];
  const rows = [...new Set(paths)].flatMap((path) => {
    const bilingual = path.startsWith("/update/") && site.posts.some(p => p.thaiCopy && path === "/update/"+p.slug);
    const trip = path.startsWith("/trips/p/") ? site.trips.find((t) => path === `/trips/p/${t.slug}`) : undefined, codes = bilingual ? langs.filter(code => code === "en" || code === "th") : trip ? tripLanguages(trip, langs) : path === "/developers" ? langs.filter((code) => (DEVELOPERS_LANGUAGES as readonly string[]).includes(code)) : langs;
    const links = codes.map((code) => `<xhtml:link rel="alternate" hreflang="${code}" href="${xml(pageUrl(at, path, code))}"/>`).join("");
    return codes.map((code) => `<url><loc>${xml(pageUrl(at, path, code))}</loc>${links}</url>`);
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${rows.join("\n")}\n</urlset>\n`;
}
