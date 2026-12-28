// The new home page: one story told by scrolling. The page is complete without scripts;
// home.js adds the movement, and only for visitors who have not asked for less of it.
import { HERO_PHOTOS, IMPACTS, SERVICES, type Review } from "./home-content";
import { attractionCard, attractionCover, attractionRow, placeCount, provincePicker, tripRow } from "./attraction-pages";
import { PROVINCES, placesByProvince, provinceOf, type Place } from "./map";
import { optionDate, topicOf, type Post, type Trip } from "./model";
import { activitiesOf, offered } from "./search";
import { ASSET_VERSION, BACKDROP, MAP_CREDIT, briefs, dayLabel, esc, icon, image, imageAttrs, imageCopy, link, partnerLogo, phoneLabel, postDate, provinceArt, safeImage, tripCard, finder, type RenderContext } from "./render";

const cover = (trip: Trip) => trip.images.map(safeImage).find(Boolean) || "";
const RING = "(max-width: 760px) 150px, 250px";
/** A photograph below the fold. `sizes` is how wide it is shown, so a phone takes a phone-sized copy when there is one. */
const photo = (src: string, width = 750, cls = "", sizes?: string) => `<img loading="lazy" decoding="async"${cls ? ` class="${cls}"` : ""} ${imageAttrs(src, width, sizes)} alt="">`;
const viewAll = (ctx: RenderContext, path: string) => `<a class="hp-all" href="${link(ctx, path)}">View all ${icon("arrow")}</a>`;
const nextDate = (trip: Trip, today: string) => trip.options.map((o) => optionDate(o.label)).filter((d) => d && d >= today).sort()[0] || "";

/** The only script written into a page: proxy.ts allows it by its fingerprint, so a change here needs a new one there (tests/csp-reporting.mjs prints it).
 * Until home.js lays the hero photographs out as a ring, they wait unseen, so they do not jump from a row into the ring. If the script never comes, they show as a row after four seconds. */
export const RING_WAIT = `(function(){var d=document.documentElement;if(matchMedia("(prefers-reduced-motion: reduce)").matches||matchMedia("(max-height: 559px), (max-width: 760px), (pointer: coarse) and (max-width: 960px)").matches)return;d.classList.add("ring-wait");setTimeout(function(){d.classList.remove("ring-wait")},4000)})()`;
/** Arrows beside a sideways row, shown by home.js only while there is more to see that way. */
const railArrows = () => `<button type="button" class="hp-go is-back" aria-label="Previous" hidden>${icon("arrow")}</button><button type="button" class="hp-go" aria-label="Next" hidden>${icon("arrow")}</button>`;

function hero(ctx: RenderContext) {
  const s = ctx.site.settings, saved = (s.heroPhotos?.length ? s.heroPhotos : HERO_PHOTOS).filter(safeImage);
  // The circle needs about ten photos to look whole; a shorter list goes round again.
  const photos = saved.length ? Array.from({ length: Math.ceil(10 / saved.length) }, () => saved).flat() : [];
  return `<section class="hp-hero" data-stage="hero"><div class="hp-pin"><img class="hp-hero-bg" fetchpriority="high" ${imageAttrs(s.hero.image, 1500, "(max-width: 760px) 548px, 100vw")} alt=""><div class="hp-hero-out"></div>
<div class="hp-hero-text"><h1>Thailand&#39;s best community-based tourism</h1><p>Explore Thailand with local hosts. Share a meal, learn a craft and discover the stories behind each place.</p><div class="hp-cta"><a class="btn btn-brand" href="${link(ctx, "/trips")}">Book an experience</a><a class="hp-round" href="#experiences" aria-label="See the experiences">${icon("arrow")}</a></div></div>
<div class="hp-ring" aria-hidden="true">${photos.map((src, i) => `<img decoding="async" ${i < 3 ? `fetchpriority="low" ${imageAttrs(src, 750, RING)}` : imageAttrs(src, 750, RING, "data-")} alt="" draggable="false">`).join("")}</div></div></section>
<div class="hp-book">
<a class="hp-quick" href="${link(ctx, "/trips")}" role="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="hp-search">${icon("pin")}What or where<b>${icon("search")}</b></a>
<nav>
<a href="${link(ctx, "/trips")}">${icon("compass")}Experiences</a>
<a href="#places">${icon("pin")}Destinations</a>
<a href="${link(ctx, "/stories")}">${icon("news")}Community stories</a>
</nav></div>`;
}

function experiences(ctx: RenderContext) {
  const trips = ctx.site.trips, soon = trips.map((trip) => ({ trip, date: nextDate(trip, ctx.today) })).filter((t) => t.date).sort((a, b) => a.date.localeCompare(b.date));
  const count = (id: string) => trips.filter((t) => activitiesOf(t).has(id)).length;
  const acts = offered(trips).map((a) => ({ a, n: count(a.id) })).sort((x, y) => y.n - x.n).slice(0, 8);
  const tab = (key: string, label: string, href: string, on = false) => `<a class="hp-tab" role="button" data-tab="${key}" href="${link(ctx, href)}" aria-pressed="${on}">${label}</a>`;
  const order = [...soon.map((s) => s.trip), ...trips.filter((t) => !soon.some((s) => s.trip === t))];
  return `<div class="hp-layer hp-exp"><span id="experiences" class="hp-mark"></span><div class="hp-wrap hp-head"><h2>What would you like to experience?</h2>${viewAll(ctx, "/trips")}</div>
<nav class="hp-row hp-tabs" aria-label="Suggested activities">${tab("", "All", "/trips", true)}${soon.length ? tab("soon", "Departing soon", "/trips") : ""}${acts.map(({ a }) => tab(a.id, esc(a.names[ctx.lang || "en"]), "/trips?q=" + encodeURIComponent(a.names[ctx.lang || "en"]))).join("")}</nav>
<div class="hp-rail"><ul class="hp-row hp-cards">${order.map((trip) => { const date = nextDate(trip, ctx.today); return `<li data-acts="${[...activitiesOf(trip)].join(" ")}${date ? " soon" : ""}" data-province="${provinceOf(trip)?.id || ""}">${tripCard(ctx, trip)}${date ? `<span class="hp-when">${icon("calendar")}${esc(dayLabel(date, ctx.lang))}</span>` : ""}</li>`; }).join("")}</ul>${railArrows()}</div></div>`;
}

const SHOWN = 4;
function destinations(ctx: RenderContext) {
  const groups = placesByProvince(ctx.site), open = PROVINCES.filter((p) => groups.has(p.id));
  if (!open.length) return "";
  const first = [...open].sort((a, b) => groups.get(b.id)!.trips.length - groups.get(a.id)!.trips.length)[0], fallback = HERO_PHOTOS;
  const name = (p: (typeof PROVINCES)[number]) => (ctx.thai ? p.th : p.en), to = (id: string) => link(ctx, "/map?province=" + id);
  const rows = ({ trips, attractions }: Place) => {
    const preview = [...trips.slice(0, SHOWN - Math.min(attractions.length, 1)).map(t => tripRow(ctx, t)),
      ...attractions.slice(0, SHOWN).map(a => attractionRow(ctx, a))].slice(0, SHOWN);
    const cards = [...trips.map(t => tripCard(ctx, t)), ...attractions.map(a => `<div class="trip-tile">${attractionCard(ctx, a)}</div>`)];
    return `<ul class="map-trips">${preview.join("")}</ul>
      <div class="hp-rail hp-destination-cards"><ul class="hp-row hp-cards">${cards.map(card => `<li>${card}</li>`).join("")}</ul>${railArrows()}</div>`;
  };
  const photoOf = ({ trips, attractions }: Place) => trips.map(cover).find(Boolean) || attractions.map(attractionCover).find(Boolean);
  // The province name is also a menu. Without scripts each choice opens that province on the map page.
  const picker = provincePicker(ctx, groups, first, to, open.map((p) => `<a class="hp-prov-all" data-all="${p.id}" href="${to(p.id)}"${p === first ? "" : " hidden"}>${placeCount(ctx, groups.get(p.id)!)} ${icon("arrow")}</a>`).join(""));
  return `<div class="hp-layer hp-map"><span id="places" class="hp-mark"></span><div class="hp-wrap hp-map-grid"><div class="map-art">${provinceArt(ctx, groups, first, to).main}</div>
<div class="hp-map-side"><h2>Explore by destination</h2>${picker}<div class="hp-provs">${open.map((p, i) => `<div class="hp-prov" role="group" aria-label="${esc(name(p))}" data-list="${p.id}" data-photo="${esc(imageCopy(photoOf(groups.get(p.id)!) || fallback[i % fallback.length], 750))}"${p === first ? "" : " hidden"}>${rows(groups.get(p.id)!)}</div>`).join("")}</div>${MAP_CREDIT}</div></div></div>`;
}

function services(ctx: RenderContext) {
  const list = ctx.site.settings.services?.length ? ctx.site.settings.services : SERVICES;
  return `<div class="hp-layer hp-sv"><span id="services" class="hp-mark"></span><div class="hp-sv-bg" aria-hidden="true">${list.map((s, i) => `<img decoding="async" loading="lazy" data-bg="${i}"${i ? "" : ' class="is-on"'} ${imageAttrs(s.image, 1500, BACKDROP)} alt="">`).join("")}</div>
<div class="hp-wrap hp-sv-in"><h2>Services</h2><div class="hp-sv-tabs" role="tablist" aria-label="Services">${list.map((s, i) => `<button type="button" role="tab" id="sv-tab-${i}" aria-controls="sv-${i}" aria-selected="${!i}"${i ? ' tabindex="-1"' : ""}>${esc(s.name)}</button>`).join("")}</div>
<div class="hp-sv-panels">${list.map((s, i) => `<div role="tabpanel" id="sv-${i}" aria-labelledby="sv-tab-${i}"${i ? " hidden" : ""}>${s.options.map((o) => `<a href="${link(ctx, o.href)}"><h3>${esc(o.title)}</h3><p>${esc(o.text)}</p><span>View ${icon("arrow")}</span></a>`).join("")}</div>`).join("")}</div></div></div>`;
}

// Photos in each column of the arch, from left to right.
const ARCH = [2, 3, 1, 1, 1, 1, 3, 2], KEY = 3;
function feels(ctx: RenderContext) {
  const { posts, trips, settings } = ctx.site;
  const list: Review[] = posts.filter((p) => topicOf(p) === "review" && p.excerpt).slice(0, 12).map((p) => ({ name: p.title, role: p.role || "", text: p.excerpt, rating: p.rating || 0, image: safeImage(p.image), href: link(ctx, "/update/" + p.slug) }));
  const pool = [...new Set([...trips.map(cover), ...(settings.impacts?.length ? settings.impacts : IMPACTS).map((x) => x.image), ...HERO_PHOTOS])].filter(safeImage);
  let next = 0;
  const arch = ARCH.map((n, col) => `<div>${Array.from({ length: n }, () => `<img loading="lazy" decoding="async"${col === KEY ? ' class="is-key"' : ""} ${imageAttrs(pool[next++ % pool.length], 750, "(max-width: 760px) 160px, 330px")} alt="">`).join("")}</div>`).join("");
  const face = (r: Review) => (r.image ? `<img class="hp-face" loading="lazy" ${imageAttrs(r.image, 300)} alt="">` : `<span class="hp-face" aria-hidden="true">${esc(r.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2))}</span>`);
  const say = (r: Review, copy: boolean) => {
    const inner = `${r.rating ? `<span class="hp-stars" role="img" aria-label="${r.rating} / 5">${"★".repeat(r.rating)}<i>${"★".repeat(5 - r.rating)}</i></span>` : ""}<q>${esc(r.text)}</q><span class="hp-who">${face(r)}<span><b>${esc(r.name)}</b><small>${esc(r.role)}</small></span></span>`;
    return `<li${copy ? ' aria-hidden="true"' : ""}>${r.href ? `<a href="${r.href}"${copy ? ' tabindex="-1"' : ""}>${inner}</a>` : `<div>${inner}</div>`}</li>`;
  };
  const times = list.length ? Math.max(2, 2 * Math.ceil(6 / list.length)) : 0;
  return `<div class="hp-layer hp-feel"><div class="hp-arch" aria-hidden="true">${arch}</div><div class="hp-feel-head">${list.length ? '<span class="hp-pill">Traveller reviews</span>' : ""}<h2>“FEELS the LOCAL”${list.length ? "<span>in our travellers&#39; own words</span>" : ""}</h2></div>${list.length ? `<ul class="hp-says" data-way="1" data-speed="0.026" data-times="${times}" tabindex="0" aria-label="Traveller reviews">${Array.from({ length: times }, (_, n) => list.map((r) => say(r, n > 0)).join("")).join("")}</ul>` : ""}</div>`;
}

function impacts(ctx: RenderContext) {
  const list = ctx.site.settings.impacts?.length ? ctx.site.settings.impacts : IMPACTS, half = Math.ceil(list.length / 2);
  const row = (items: typeof list, on: number) => `<ul class="hp-imp-row">${items.map((x, i) => `<li${i === on ? ' class="is-on"' : ""} tabindex="0">${photo(x.image, 1000, "", "(max-width: 760px) 70vw, 560px")}<div><b>${esc(x.value)}</b><p>${esc(x.label)}</p></div></li>`).join("")}</ul>`;
  return `<section class="hp-wrap hp-sec" data-reveal><div class="hp-head"><h2>Impacts we&#39;ve made</h2>${viewAll(ctx, "/impacts")}</div><div class="hp-imp">${row(list.slice(0, half), 1)}${list.length > half ? row(list.slice(half), 2) : ""}</div></section>`;
}

function strips(ctx: RenderContext) {
  const { posts, settings } = ctx.site, of = (topic: string) => posts.filter((p) => topicOf(p) === topic);
  const written = (p: Post) => ({ href: link(ctx, "/update/" + p.slug), logo: safeImage(p.image) ? image(p.image, 500) : "", title: p.title });
  const own = of("partner").map(written), partners = [...own, ...settings.partners.filter((n) => !own.some((o) => o.title === n)).map((n) => ({ href: "", logo: partnerLogo(n)?.src || "", title: partnerLogo(n)?.alt || n }))];
  const story = posts.find((p) => p.slug === "blog-post-title-three-gjz6p"), to = story ? link(ctx, "/update/" + story.slug) : link(ctx, "/impacts");
  const awards = of("award").length ? of("award").map(written) : [{ href: to, logo: "", title: "SE Award 2025" }, { href: to, logo: "", title: "TAT STAR, 5 stars" }];
  const item = (x: (typeof partners)[number], copy: boolean) => { const inner = x.logo ? `<img loading="lazy" src="${esc(x.logo)}" alt="${copy ? "" : esc(x.title)}"><span aria-hidden="true">${esc(x.title)}</span>` : `${icon("award")}<b>${esc(x.title)}</b>`; return `<li${copy ? ' aria-hidden="true"' : ""} class="${x.logo ? "has-logo" : ""}">${x.href ? `<a href="${x.href}"${copy ? ' tabindex="-1"' : ""}>${inner}</a>` : `<div>${inner}</div>`}</li>`; };
  // Enough copies to pass the widest screen twice, so the row never shows its end.
  const strip = (title: string, list: typeof partners, way: number) => { const times = Math.max(2, 2 * Math.ceil(9 / list.length)); return list.length ? `<div class="hp-strip"><h2>${title}</h2><ul data-way="${way}" data-times="${times}" tabindex="0" aria-label="${title}">${Array.from({ length: times }, (_, n) => list.map((x) => item(x, n > 0)).join("")).join("")}</ul></div>` : ""; };
  return `<section class="hp-strips hp-sec" data-reveal>${strip("Our partners", partners, 1)}${strip("Our awards", awards, -1)}</section>`;
}

function worth(ctx: RenderContext) {
  const list = ctx.site.posts.filter((p) => ["story", "news"].includes(topicOf(p)) && safeImage(p.image)).slice(0, 8);
  return list.length ? `<section class="hp-sec" data-reveal><div class="hp-wrap hp-head"><h2>Worth to know</h2>${viewAll(ctx, "/update")}</div><div class="hp-rail"><ul class="hp-row hp-reads">${list.map((p) => `<li><a href="${link(ctx, "/update/" + p.slug)}">${photo(p.image, 750, "", "(max-width: 760px) 80vw, 320px")}<span><small>${esc(postDate(p.date, ctx.lang))}</small><strong>${esc(p.title)}</strong><em>Read more ${icon("arrow")}</em></span></a></li>`).join("")}</ul>${railArrows()}</div></section>` : "";
}

function contact(ctx: RenderContext) {
  const c = ctx.site.settings.contact, out = (href: string, name: string) => (href ? `<a href="${link(ctx, href)}" target="_blank" rel="noopener">${name}</a>` : "");
  const forms = briefs(ctx).replaceAll('<details class="panel brief">', '<details class="brief" name="hp-brief">');
  return `<section id="contact" class="hp-wrap hp-sec hp-contact" data-reveal><h2>Contact us</h2><div class="hp-contact-side"><p class="hp-contact-lead">Tell us where you want to go or what your group needs. We will help you plan it.</p>${forms}<div class="hp-ways"><div><h3>General enquiries</h3>${c.phone ? `<a href="tel:${esc(c.phone)}">${esc(phoneLabel(c.phone))}</a>` : ""}${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ""}</div><div><h3>Social media</h3>${out(c.line, "LINE")}${out(c.facebook, "Facebook")}${out(c.instagram, "Instagram")}</div></div></div></section>`;
}

/** Always at the bottom of the screen; opens into a full-screen search. */
const dock = (ctx: RenderContext) => `<div class="hp-dock"><a class="hp-dock-bar" href="${link(ctx, "/trips")}" role="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="hp-search"><span class="hp-dock-part">${icon("pin")}What or where</span><span class="hp-dock-part is-wide">${icon("compass")}Region</span><span class="hp-dock-part is-wide">${icon("calendar")}Travel date</span><span class="hp-dock-go">${icon("search")}<span>Find experiences</span></span></a></div>
<div id="hp-search" class="hp-search" role="dialog" aria-modal="true" aria-label="Find experiences" hidden><button type="button" class="hp-search-close" aria-label="Close">${icon("close")}</button><div class="hp-search-in"><h2>Where do you want to go?</h2>${finder(ctx)}<p>Suggested activities</p><div class="hp-search-acts">${offered(ctx.site.trips).slice(0, 10).map((a) => `<a href="${link(ctx, "/trips?q=" + encodeURIComponent(a.names[ctx.lang || "en"]))}">${esc(a.names[ctx.lang || "en"])}</a>`).join("")}</div></div></div>`;

export const homeBody = (ctx: RenderContext) => `<link rel="stylesheet" href="/site-assets/home.css?v=${ASSET_VERSION}-devices1"><script>${RING_WAIT}</script><div class="hp">${hero(ctx)}
<section class="hp-ab" data-stage="ab"><div class="hp-pin">${experiences(ctx)}${destinations(ctx)}<canvas class="hp-morph" aria-hidden="true"></canvas></div></section>
<section class="hp-cd" data-stage="cd"><div class="hp-pin">${services(ctx)}${feels(ctx)}</div></section>
${impacts(ctx)}${strips(ctx)}${worth(ctx)}${contact(ctx)}</div>${dock(ctx)}<script src="/site-assets/home.js?v=${ASSET_VERSION}-devices2" defer></script>`;
