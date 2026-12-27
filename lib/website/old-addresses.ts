// Addresses of the Squarespace website that www.localalike.com served until 27 December 2026 and that have no page
// here. Source: docs/migration/redirects-301.csv. A page or a renamed item at the same address always wins.
const PAGES: Record<string, string> = {
  "home": "/",
  "about-us": "/our-story",
  "tours": "/trips",
  "projects": "/",
  "new-dropdown": "/bcaw",
  "new-page-3": "/",
  "new-page-5": "/thaivibes",
  "heritage-vibes": "/thaivibes",
  "deal-vibes": "/thaivibes",
  "taste-of-the-town": "/thaivibes",
  "thailand-culture": "/thaivibes",
  "cherish-privileges-partners": "/cherish-andaman",
  "cherish-for-partners": "/cherish-andaman",
  "services-group-events-retreat-1": "/service",
  "new-page-4": "/",
  "update/-": "/update/post",
  // Trip categories of the old shop; Google still visits them.
  "trips/trekking": "/trips?q=Trekking",
  "trips/chiang-mai": "/trips?region=Chiang+Mai",
  "trips/private-tour": "/trips",
  "trips/walking-tour-city-tour": "/trips",
  "trips/p/bangkok-exploring-yaowarat-street-food-heaven": "/trips/p/bangkok-chinatown-and-yaowarat-street-food-tuk-tuk-tour",
  "trips/p/chiang-mai-authentic-hmong-cuisine-culture-a-hidden-culinary-journey-in-chiang-mai-1": "/trips/p/join-tour-mae-sa-noi-dong-seng-sacred-forest",
  "trips/p/chiang-mai-nature-trail-with-the-secret-coffee-recipe-of-karen-tribe-2": "/trips/p/group-16",
  "trips/p/chiang-mai-harvesting-happiness-in-chiang-mai-vibrant-agricultural-heartland-1": "/trips?region=Chiang+Mai",
  "trips/p/chiang-mai-unveiling-the-magic-discovering-a-symphony-of-nature-culture-and-tea-crafting-1": "/trips?region=Chiang+Mai",
};
/** The old news categories became Stories, News and the Impact page. */
const CATEGORIES: Record<string, string> = {
  "local wisdom": "/stories", "local story": "/stories", "local event": "/news", "local pr": "/news", "local impact": "/impacts", "local place": "/stories",
};
const plain = (value: string) => { try { value = decodeURIComponent(value); } catch { /* keep it as sent */ } return value.replace(/\+/g, " ").trim().toLowerCase(); };
const own = (map: Record<string, string>, key: string) => (Object.hasOwn(map, key) ? map[key] : "");

/** Where an old address lives now, or null. `always` means the old address chose a page by its query, not its path. */
export function oldAddress(path: string[], query: URLSearchParams): { to: string; always?: boolean } | null {
  const parts = path.map(plain).filter(Boolean);
  if (parts.length === 1 && parts[0] === "update") {
    const to = own(CATEGORIES, plain(query.get("category") || ""));
    return to ? { to, always: true } : null;
  }
  const to = parts.length === 3 && parts[0] === "update" && parts[1] === "category" ? own(CATEGORIES, parts[2]) : own(PAGES, parts.join("/"));
  return to ? { to } : null;
}