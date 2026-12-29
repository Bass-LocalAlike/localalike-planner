// Parts of public pages: the trip timeline, extra services, story opener, articles and their trips.
import { localizeAttraction, provinceById } from "./attractions";
import { offered } from "./search";
import { EXTRAS } from "./extras";
import { bookableOptions, journalCategories, visibleCategories, topicOf, type LanguageCode, type Page, type Post, type Topic, type Block } from "./model";
export { topicOf, type Topic };
import { esc, icon, image, link, lite, safeImage, tripCard, type RenderContext } from "./render";
import {programHTML} from "./program-html";
export function tripProgram(ctx: RenderContext,description:string){
 return programHTML(value=>lite(ctx,value),description);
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
// ---------- articles ----------

// One community, as articles and trips spell it.
const COMMUNITIES: RegExp[] = [/บ้านเดื่อ|ban duea|banduea/i, /คลองบางหลวง|khlong bang luang/i, /อัมพวา|amphawa/i, /ขุนน่าน|khun nan/i, /แม่แมะ|mae mae/i, /ขุนช่างเคี่ยน|khun chang kian/i, /แม่กลางหลวง|mae klang luang/i, /แม่สาน้อย|mae? sa noi/i, /ป่งห้วยลาน|huay lan/i, /จะบูสี|จ่าบูสี|ja bu si/i, /หล่อโย|hloyo/i, /กุฎีจีน|กุดีจีน|kudee?jeen/i, /เยาวราช|yaowarat/i, /คลองเตย|khlong toei|klong toey/i, /ดอยตุง|doi tung/i, /จุฬาภรณ์พัฒนา\s*12|chulabhorn phatthana\s*12/i, /จุฬาภรณ์พัฒนา\s*9|chulabhorn phatthana\s*9/i];
const said = (post: Post) => [post.title, post.excerpt, ...post.sections.flat().map((b) => (b.type === "text" || b.type === "heading" ? b.text : ""))].join(" ");
const names = (text:string) => COMMUNITIES.filter(c=>c.test(text));
// Keep the two languages in the same editorial sequence. These links require
// both stories to be public. New stories use destination and theme matches.
const readingPairs = [
  ["4placetovisitnorththailand","hloyo-community-story","ban-pha-mi-community-story"],
  ["post","2ejn4epy3jb36t32tt6wf7lgt8d4te","tha-li-community-story","ban-duea-community-story"],
  ["koh-klang-krabi-community-story","ban-laem-community-story","laem-sak-krabi-kayaking-batik"],
  ["blog-post-title-one-mw4l2","ban-tham-suea-community-story","blog-post-title-two-hlcp2"],
  ["blog-post-title-three-gjz6p","blog-post-title-two-hlcp2","blog-post-title-one-mw4l2"],
  ["khlong-toei-bangkok-community-walk","koh-klang-krabi-community-story","hloyo-community-story"],
];
export function storyAffinity(post:Post, other:Post) {
  if (readingPairs.some(group => group.includes(post.slug) && group.includes(other.slug))) return 20;
  if (readingPairs.some(g => g.includes(post.slug)) && readingPairs.some(g => g.includes(other.slug))) return 0;
  const shared = journalCategories(post).filter(c=>journalCategories(other).includes(c));
  const places = names(said(post)).filter(c=>c.test(said(other)));
  // Rank shared places and specific travel interests above broad editorial labels.
  const themes = [/อาข่า|\bakha\b/i, /ป่าชายเลน|mangrove/i, /เชียงราย|chiang rai/i,
    /เชียงใหม่|chiang mai/i, /งานฝีมือ|craft workshop|งานปัก|embroidery|batik|บาติก/i,
    /ท่องเที่ยวเพื่อฟื้นฟู|regenerative tourism/i, /เกาะกลาง|koh klang/i, /หล่อโย|hloyo/i,
    /ผาหมี|pha m(?:i|hee)\b/i, /ทำอาหาร|cooking/i, /ประมง|fishing village/i];
  const a = said(post), b = said(other);
  const matches = themes.filter(re => re.test(a) && re.test(b)).length;
  const value = shared.reduce((score,key)=>score + (["guides","people","tips","sustainability"].includes(key) ? 1 : 3), 0);
  // A single generic tag should never populate the related stories rail.
  return 10 * places.length + 5 * matches + ((shared.length >= 2 || shared.includes("culture")) && value >= 3 ? value : 0);
}
export function matchingTrips(ctx:RenderContext, text:string) {
  const places = names(text);
  return ctx.site.trips.filter(t => t.published && t.booking==="online" &&
    !ctx.closedTrips?.includes(t.slug) &&
    (t.group ? t.group.end > ctx.today : bookableOptions(t,ctx.today).length > 0) &&
    places.some(c=>c.test([t.title,t.place,t.description].join(" "))));
}
// Only change imported LINE booking prompts. Keep editorial contact links intact.
export function journalAction(ctx:RenderContext, b:Block) {
  if (b.type==="button" && b.label==="จองทริป" && b.href==="https://lin.ee/eFIpu9J")
    return {...b,href:"/trips",label:ctx.thai?"ดูทริปทั้งหมด":"Browse all trips"};
  if (b.type!=="text" && b.type!=="heading") return b;
  if (b.text.trim()==="[สนใจทริปท่องเที่ยวชุมชน](https://lin.ee/eFIpu9J)")
    return {type:"button" as const,label:ctx.thai?"วางแผนทริปกับเรา":"Plan a custom trip",href:"/trips/plan/personalized"};
  const match = /^\[\*\*จองทริป(.+?)\*\*\s*\]\(https:\/\/lin\.ee\/eFIpu9J\)$/.exec(b.text.trim());
  if (!match) return b;
  const trip=matchingTrips(ctx,match[1])[0];
  const name = ctx.thai ? match[1] : ({"ขุนน่าน":"Khun Nan","บ้านแม่แมะ":"Ban Mae Mae","ขุนช่างเคี่ยน":"Khun Chang Kian","แม่กลางหลวง":"Mae Klang Luang"} as Record<string,string>)[match[1]];
  if (!name) return b;
  return {type:"button" as const,label:ctx.thai ? (trip?"ดูทริป":"สอบถามทริป")+name : (trip?"Explore ":"Plan a trip to ")+name,
    href:trip?"/trips/p/"+trip.slug+"#book":"/trips/plan/personalized"};
}
export function articleTrips(ctx: RenderContext, post: Post) {
  const shown = matchingTrips(ctx,said(post)).slice(0,4);
  const tags = journalCategories(post);
  const th = ctx.thai;
  const isan = tags.includes("festivals") && /อีสาน|\bisan\b|hodisan/i.test(said(post));
  const backdrop = isan ? "/site-assets/community/1766399702522-418AH81AB5J592KBBD4X.webp" : tags.includes("impact") ?
    "/site-assets/community/a2e9b5f0-686d-4fb7-990a-577d195d0be6.webp" : "/site-assets/community/1766483030920-35L1698BPV8ZKKMUN3HL.webp";
  const invitation = isan ?
    [th?"อยากไปเที่ยวอีสานกับคนในพื้นที่ไหม?":"Curious about travelling in Isan?", "/trips/plan/personalized", th?"วางแผนทริปกับเรา":"Plan a custom trip"] :
    tags.includes("impact") ? [th?"ชวนทีมไปเรียนรู้กับชุมชน":"Plan a community visit for your team","/trips/plan/csr",th?"ดูทริปเพื่อสังคม":"Explore CSR trips"] :
    [th?"อยากให้เราช่วยวางแผนทริปไหม?":"Have a community in mind?", "/trips/plan/personalized", th?"วางแผนทริปกับเรา":"Plan a custom trip"];
  const browse = link(ctx,"/trips");
  const label = ctx.thai ? "ดูทริปทั้งหมด" : "Browse all trips";
  if (!shown.length) return `<section class="jr-escape">
    <img loading="lazy" src="${backdrop}" alt="">
    <h2>${invitation[0]}</h2>
    <a class="btn" href="${link(ctx,invitation[1])}">${invitation[2]} ${icon("arrow")}</a></section>`;
  return `<section class="jr-trips"><div class="jr-row">
    <h2>${ctx.thai?"ไปเยือนชุมชนในเรื่องนี้":"Visit these communities"}</h2>
    <a href="${browse}">${label} ${icon("arrow")}</a></div>
    <div class="trip-grid">${shown.map(t=>tripCard(ctx,t,true)).join("")}</div></section>`;

}
export const topicTabs = (ctx: RenderContext, topic: Topic | "", category = "") => `<nav class="tabs topic-tabs" aria-label="เรื่องเล่า">${([["", "/update", "All articles"], ["story", "/stories", "Community stories"], ["news", "/news", "News and awards"], ["review", "/reviews", "Traveller reviews"], ["award", "/awards", "Our awards"], ["partner", "/partners", "Our partners"]] as const).filter(([key]) => !["review", "award", "partner"].includes(key) || ctx.site.posts.some((p) => topicOf(p) === key)).map(([key, path, label]) => `<a href="${link(ctx, path)}"${!category && key === topic ? ' aria-current="page"' : ""}>${label}</a>`).join("")}${visibleCategories(ctx.site.posts).map(([id,en,th])=>`<a href="${link(ctx,"/journal/"+id)}"${category===id?' aria-current="page"':""}>${ctx.thai?th:en}</a>`).join("")}</nav>`;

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