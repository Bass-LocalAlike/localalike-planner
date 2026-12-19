// Parts of public pages: the trip timeline, extra services, story opener, articles and their trips.
import { localizeAttraction, provinceById } from "./attractions";
import { ACTIVITIES, offered } from "./search";
import { EXTRAS } from "./extras";
import { topicOf, type LanguageCode, type Page, type Post, type Topic, type Trip } from "./model";
export { topicOf, type Topic };
import { esc, icon, image, link, lite, safeImage, tripCard, type RenderContext } from "./render";
import { parseProgram, type Extra } from "./trip-program";

const inline = (ctx: RenderContext, text: string) => lite(ctx, text.replace(/^[-•]\s+/, "").replace(/([^.])\.\.$/, "$1.")).replace(/^<(?:p|ul><li|h3)>|<\/(?:p|li><\/ul|h3)>$/g, "");
const list = (ctx: RenderContext, lines: string[], cls = "") => `<ul${cls ? ` class="${cls}"` : ""}>${lines.map((line) => `<li>${inline(ctx, line)}</li>`).join("")}</ul>`;
const EXTRA_NAMES: Record<Extra["kind"], string> = { included: "What's included", excluded: "What's not included", advice: "Before you go", note: "Good to know", other: "" };

/** Overview and highlights, then a timeline, then the practical parts folded. Unstructured text is shown as written. */
export function tripProgram(ctx: RenderContext, description: string) {
  const program = parseProgram(description);
  if (!program) return `<div class="panel prose">${lite(ctx, description).replace(/<(\/?)h3>/g, "<$1h2>") || "<p>รายละเอียดทริปกำลังจะมาเร็ว ๆ นี้</p>"}</div>`;
  const { overview, highlights, facts, days, extras } = program;
  const stops = (day: (typeof days)[number]) => `${day.text.length ? list(ctx, day.text) : ""}<ol class="timeline">${day.stops.map((stop) =>
    `<li><span class="timeline-time">${esc(stop.time)}</span><div><h4>${inline(ctx, stop.title)}</h4>${stop.text.length > 2 ? list(ctx, stop.text) : stop.text.map((line) => `<p>${inline(ctx, line)}</p>`).join("")}</div></li>`).join("")}</ol>`;
  const order: Extra["kind"][] = ["included", "excluded", "advice", "other", "note"];
  return `<section class="panel prose program-intro">${highlights.length ? `<h2>What you will experience</h2>${list(ctx, highlights, "ticks")}` : ""}${overview.length ? `<h2>The story of this place</h2>${overview.map((line) => lite(ctx, line)).join("")}` : ""}${facts.length ? `<dl class="program-facts">${facts.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>` : ""}</section>
${days.some((d) => d.stops.length) ? `<section class="panel program"><h2>Itinerary</h2>${days.length > 1 ? days.map((day, i) => `<details class="fold"${i ? "" : " open"}><summary>${esc(day.title)}</summary>${stops(day)}</details>`).join("") : `${days[0].title ? `<h3>${esc(days[0].title)}</h3>` : ""}${stops(days[0])}`}</section>` : ""}
${extras.length ? `<section class="panel program">${[...extras].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).map((part) => `<details class="fold"><summary>${EXTRA_NAMES[part.kind] ? EXTRA_NAMES[part.kind].replace("'", "&#39;") : esc(part.title)}</summary>${part.text.length > 1 ? list(ctx, part.text, part.kind === "included" ? "ticks" : "") : part.text.map((line) => `<p>${inline(ctx, line)}</p>`).join("")}</details>`).join("")}</section>` : ""}`;
}

/** Food, transport, rooms, a guide in another language: asked for after paying, or with a request; priced by the team. */
export const extrasField = (picked: string[] = [], detail = "") => `<details class="extras"${picked.length || detail ? " open" : ""}><summary>Extra services (optional)</summary><div class="extras-list">${EXTRAS.map(([key, name]) => `<label><input type="checkbox" name="extra" value="${key}"${picked.includes(key) ? " checked" : ""}><span>${name}</span></label>`).join("")}</div><label class="field"><span>Tell us what you need</span><input name="extra_detail" maxlength="300" value="${esc(detail)}" placeholder="e.g. a Japanese-speaking guide, vegetarian meals"></label><p class="book-fine">Not in the price shown. Our team tells you the extra cost before adding anything.</p></details>`;

const nameIn = (lang: LanguageCode | undefined, names: Record<LanguageCode, string>) => names[lang || "en"];
export const activityWords = (ctx: RenderContext) => `<datalist id="finder-words">${[...new Set([...offered(ctx.site.trips).map((a) => nameIn(ctx.lang, a.names)), ...ctx.site.attractions.flatMap((a) => [localizeAttraction(a, ctx.lang || "en").title, provinceById(a.province)![ctx.thai ? "th" : "en"]])])].map((word) => `<option class="word" value="${esc(word)}"></option>`).join("")}</datalist>`;
const FIRST_ACTIVITIES = 6; // what a phone shows before "All activities"
export const activityChips = (ctx: RenderContext, term: string) => {
  const list = offered(ctx.site.trips).map((a) => a.names[ctx.lang || "en"]), picked = list.findIndex((name) => name.toLowerCase() === term);
  return `<nav class="activity-chips" aria-label="Suggested activities">${list.length > FIRST_ACTIVITIES ? `<input type="checkbox" id="all-activities"${picked >= FIRST_ACTIVITIES ? " checked" : ""}>` : ""}${list.map((name, i) => `<a class="chip chip-line${i < FIRST_ACTIVITIES ? "" : " is-more"}" href="${link(ctx, "/trips?q=" + encodeURIComponent(name))}"${i === picked ? ' aria-current="true"' : ""}>${esc(name)}</a>`).join("")}${list.length > FIRST_ACTIVITIES ? '<label class="chip-more" for="all-activities"><span>All activities</span><span>Fewer activities</span></label>' : ""}</nav>`;
};
/** Home tiles named after an activity open the trips that have it, not the whole list. */
export function tileHref(tile: { title: string; href: string }) {
  if (tile.href !== "/trips") return tile.href;
  const found = ACTIVITIES.find((a) => [a.names.th, a.names.en, ...a.also.split("|")].some((word) => word.length > 3 && tile.title.toLowerCase().includes(word.toLowerCase())));
  return found ? "/trips?q=" + encodeURIComponent(found.names.en) : tile.href;
}

/** What makes Local Alike itself: the question it began with, where the money goes, and what came of it. */
export function originHtml(ctx: RenderContext) {
  const { story, stats } = ctx.site.settings;
  if (!story.heading) return "";
  return `<section class="origin" aria-labelledby="origin-title">${safeImage(story.image) ? `<img loading="lazy" src="${esc(image(story.image, 1000))}" alt="${esc(story.imageAlt)}">` : ""}<div class="origin-text"><h2 id="origin-title" class="origin-eyebrow">${esc(story.heading)}</h2>${story.quote ? `<blockquote>${esc(story.quote)}</blockquote>` : ""}${lite(ctx, story.text)}<a class="btn btn-soft" href="${link(ctx, "/our-story")}">อ่านเรื่องราวของเรา ${icon("arrow")}</a></div>
<div class="origin-money"><h3>From a trip income of 100</h3><div class="money-bar"><p><b>70</b><span>goes back to the community</span></p><p><b>30</b><span>covers Local Alike&#39;s management costs</span></p></div></div>
${stats.length ? `<div class="origin-stats">${stats.map((st) => `<div class="stat"><b>${esc(st.value)}</b><p>${esc(st.label)}</p></div>`).join("")}</div>` : ""}<a class="link-more origin-more" href="${link(ctx, "/impacts")}">ดูผลลัพธ์ของเรา ${icon("arrow")}</a></section>`;
}

// ---------- articles ----------

// One community, as articles and trips spell it.
const COMMUNITIES: RegExp[] = [/แม่แมะ|mae mae/i, /ขุนช่างเคี่ยน|khun chang kian/i, /แม่กลางหลวง|mae klang luang/i, /แม่สาน้อย|mae? sa noi/i, /ป่งห้วยลาน|huay lan/i, /จะบูสี|จ่าบูสี|ja bu si/i, /หล่อโย|hloyo/i, /กุฎีจีน|กุดีจีน|kudee?jeen/i, /เยาวราช|yaowarat/i, /คลองเตย|khlong toei|klong toey/i, /ดอยตุง|doi tung/i, /จุฬาภรณ์พัฒนา|chulabhorn phatthana/i];
const said = (post: Post) => [post.title, post.excerpt, ...post.sections.flat().map((b) => (b.type === "text" || b.type === "heading" ? b.text : ""))].join(" ");
/** Every article ends at a booking: trips to the communities it names, otherwise the first trips on the site. */
export function articleTrips(ctx: RenderContext, post: Post) {
  const text = said(post), named = COMMUNITIES.filter((c) => c.test(text));
  const about = ctx.site.trips.filter((t: Trip) => named.some((c) => c.test(`${t.title} ${t.place} ${t.description}`))), shown = (about.length ? about : ctx.site.trips).slice(0, 4);
  if (!shown.length) return "";
  return `<section class="article-trips"><div class="article-cta"><div><h2>Go and meet them</h2><p>${about.length ? "Trips to the communities in this story, led by local people." : "Trips led by people in the communities we work with."}</p></div><a class="btn btn-brand" href="${link(ctx, "/trips")}">Book an experience ${icon("arrow")}</a></div><div class="trip-grid">${shown.map((t) => tripCard(ctx, t)).join("")}</div></section>`;
}
export const topicTabs = (ctx: RenderContext, topic: Topic | "") => `<nav class="tabs topic-tabs" aria-label="เรื่องเล่า">${([["", "/update", "All articles"], ["story", "/stories", "Community stories"], ["news", "/news", "News and awards"], ["review", "/reviews", "Traveller reviews"], ["award", "/awards", "Our awards"], ["partner", "/partners", "Our partners"]] as const).filter(([key]) => !["review", "award", "partner"].includes(key) || ctx.site.posts.some((p) => topicOf(p) === key)).map(([key, path, label]) => `<a href="${link(ctx, path)}"${key === topic ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>`;

const PROJECTS = ["cherish-andaman", "thaivibes", "bcaw"];
const firstPhoto = (page: Page) => (page.sections.flat().find((b) => b.type === "image" && !!safeImage(b.src)) as { src: string } | undefined)?.src || "";
/** Work under way with partners, on the news page. */
export function partnerProjects(ctx: RenderContext) {
  const found = PROJECTS.flatMap((slug) => ctx.site.pages.find((p) => p.slug === slug) || []);
  return found.length ? `<section class="block"><div class="block-head"><h2 class="block-title">Projects with partners</h2><a class="link-more" href="${link(ctx, "/service")}">See all our projects ${icon("arrow")}</a></div><div class="places projects">${found.map((p) => `<a class="destination" href="${link(ctx, "/" + p.slug)}">${firstPhoto(p) ? `<img loading="lazy" src="${esc(image(firstPhoto(p), 750))}" alt="">` : ""}<span>${esc(p.title)} ${icon("arrow")}</span></a>`).join("")}</div></section>` : "";
}

// ---------- impact ----------
const CDN = "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/";
const AWARD = "blog-post-title-three-gjz6p";
/** What a trip gives a community, how communities have changed, and awards. Every figure is one Local Alike already states. */
export function impactHtml(ctx: RenderContext) {
  const gains: [icon: string, title: string, text: string][] = [
    ["coins", "Income that stays", "70% of income goes back to the community. So far, 120 million baht has reached communities from products and services."],
    ["cap", "New skills", "1,500 people have improved their service skills, and over 300 communities have learned to manage tourism themselves."],
    ["bag", "Products with a story", "250+ communities have introduced products from their own culture."],
    ["wallet", "Funds of their own", "50+ communities can draw on a community tourism fund."],
  ];
  const changes: [photo: string, title: string, text: string][] = [
    ["ba9e6562-ee38-4c17-900a-71d951789e10/1200x520px_M3.jpg", "Ban Phon Thai", "Became a “Vintage Isan Village” with a better water supply, a cared-for landscape and its own company. The community now earns from and runs its own tourism."],
    ["5b332560-c318-4252-9fc4-ecc392a2e642/500765701_1152811806885756_3941757368143033221_n+%281%29.jpg", "Kad Lai Ta, Phayao", "Local recipes became three new street food products. Money circulates in the community, and its food stories are passed on."],
    ["cb4563a7-ae1f-49fe-89f8-8a1df62e0eae/IMG_0051.JPG", "Model communities across Thailand", "With DASTA, young people and model communities trained to become tourism entrepreneurs. Three winning teams received prizes and seed funding."],
  ];
  const award = ctx.site.posts.find((p) => p.slug === AWARD);
  return `<section class="story-sec camp"><p class="camp-eyebrow">Travel with us</p><h2>What the community gets</h2><ul class="gains">${gains.map(([name, title, text]) => `<li><span class="gain-ico">${icon(name)}</span><div><h3>${title}</h3><p>${text}</p></div></li>`).join("")}</ul><div class="btn-row"><a class="btn btn-brand" href="${link(ctx, "/trips")}">Book an experience ${icon("arrow")}</a></div></section>
<section class="story-sec camp"><h2>How communities change</h2><ul class="camp-cards camp-cards-3 changes">${changes.map(([photo, title, text]) => `<li><div class="camp-card"><img loading="lazy" src="${esc(image(CDN + photo, 750))}" alt=""><h3>${title}</h3><p>${text}</p></div></li>`).join("")}</ul><div class="btn-row"><a class="btn btn-soft" href="${link(ctx, "/service")}">See all our projects ${icon("arrow")}</a></div></section>
<section class="story-sec camp"><h2>Awards</h2><ul class="gains gains-2"><li><span class="gain-ico">${icon("award")}</span><div><h3>SE Award 2025</h3><p>For community-based and regenerative tourism that shows real results.</p></div></li><li><span class="gain-ico">${icon("award")}</span><div><h3>TAT STAR, 5 stars</h3><p>A five-star rating for our tourism standards.</p></div></li></ul>${award ? `<div class="btn-row"><a class="btn btn-soft" href="${link(ctx, "/update/" + award.slug)}">Read the award story ${icon("arrow")}</a></div>` : ""}</section>`;
}