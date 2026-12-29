// What search engines and AI assistants are told: robots.txt and llms.txt.
import { attractionPath } from "./attractions";
import { topicOf, type Site } from "./model";
import { pageUrl } from "./seo";

/** AI crawlers and assistants named one by one, so a tool that looks for its own name finds a clear yes. */
export const AI_AGENTS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Claude-SearchBot", "anthropic-ai", "PerplexityBot", "Perplexity-User", "Google-Extended", "GoogleOther", "Applebot-Extended", "Amazonbot", "Meta-ExternalAgent", "CCBot", "Bytespider", "DuckAssistBot", "MistralAI-User", "cohere-ai", "YouBot"];
// Private to one visitor, or not a page at all.
const CLOSED = ["/api/", "/booking/", "/my-trips"];

export function robots(origin: string) {
  const rules = `Content-Signal: search=yes, ai-input=yes, ai-train=yes\nAllow: /\n${CLOSED.map((path) => `Disallow: ${path}`).join("\n")}`;
  return `# Search engines and AI assistants are welcome to read this website.\nUser-agent: *\n${rules}\n\n${AI_AGENTS.map((name) => `User-agent: ${name}`).join("\n")}\n${rules}\n\nSitemap: ${origin}/sitemap.xml\n`;
}

const line = (value: string) => value.replace(/\s+/g, " ").replace(/[\[\]]/g, "").trim();
const brief = (value: string) => { const text = line(value); return text.length > 180 ? `${text.slice(0, 177).trimEnd()}...` : text; };

/** A short guide to the website in plain text, for AI assistants (llmstxt.org). */
export function llms(site: Site, origin: string) {
  const at = { origin, base: "" }, link = (title: string, path: string, note = "") => `- [${line(title)}](${pageUrl(at, path)})${note && brief(note) ? `: ${brief(note)}` : ""}`;
  const part = (title: string, rows: string[]) => (rows.length ? `## ${title}\n\n${rows.join("\n")}\n` : "");
  const { contact } = site.settings, reach = [contact.email && `Email: ${contact.email}`, contact.phone && `Phone: ${contact.phone}`, contact.address && `Office: ${line(contact.address)}`].filter(Boolean) as string[];
  return [
    `# Local Alike\n\n> ${line(site.settings.tagline)} Local Alike is a Thai social enterprise for community-based tourism: trips and experiences designed with local communities across Thailand, and tourism development work with those communities.\n\nPages are written in Thai and English and translated into 38 languages; add ?lang= and a language code (th, en, zh, ja, ko, de, fr, es, ar, ...) to any address to read it in that language. The full list of pages is at ${origin}/sitemap.xml\n`,
    part("Main pages", [link("Home", "/"), link("Community support", "/community-support"), link("Partner API for developers", "/developers"), link("Trips and experiences", "/trips"), link("Map of Thailand", "/map"), ...(site.attractions.length ? [link("Attractions", "/attractions")] : []), link("Stories", "/stories"), link("News", "/news"), ...site.pages.map((p) => link(p.title, `/${p.slug}`))]),
    part("Trips and experiences", site.trips.map((t) => link(t.translations?.en?.title || t.title, `/trips/p/${t.slug}`, [t.translations?.en?.place || t.place, t.translations?.en?.description || t.description].filter(Boolean).join(". ")))),
    part("Attractions", site.attractions.map((a) => link(a.translations?.en?.title || a.title, attractionPath(a), a.translations?.en?.excerpt || a.excerpt))),
    part("Stories and news", site.posts.filter((p) => ["story", "news"].includes(topicOf(p))).map((p) => link(p.title, `/update/${p.slug}`, p.excerpt))),
    part("Contact", reach.map((r) => `- ${r}`)),
  ].filter(Boolean).join("\n");
}
