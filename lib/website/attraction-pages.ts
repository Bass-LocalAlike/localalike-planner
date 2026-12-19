// Public pages for attractions, and the parts the map page and the home page share: the province menu and the list of one province.
import { CATEGORIES, attractionPath, categoriesOf, localizeAttraction, provinceById } from "./attractions";
import { localizeTrip } from "./language";
import { PROVINCES, placesByProvince, type Place, type Province } from "./map";
import { REGIONS, regionOf } from "./regions";
import type { Attraction, Trip } from "./model";
import { attractionSchema, crumbSchema } from "./seo";
import { brief, esc, firstImage, firstText, icon, image, layout, link, pageOf, pages, plain, postCard, price, safeImage, sectionsHtml, tripCard, tripPath, type RenderContext, type Rendered } from "./render";

const provinceName = (ctx: RenderContext, p: Province) => (ctx.thai ? p.th : p.en);
/** "3 trips · 1 attraction", leaving out whichever there is none of. */
export const placeCount = (ctx: RenderContext, { trips, attractions }: Place) =>
  [trips.length && (ctx.thai ? `${trips.length} ประสบการณ์` : `${trips.length} trip${trips.length === 1 ? "" : "s"}`), attractions.length && (ctx.thai ? `${attractions.length} สถานที่` : `${attractions.length} attraction${attractions.length === 1 ? "" : "s"}`)].filter(Boolean).join(" · ");

/** The province name as a button that opens a searchable list. The links work without scripts; site.js adds the search and the arrow keys. */
export function provincePicker(ctx: RenderContext, places: Map<string, Place>, chosen: Province | undefined, to: (id: string) => string, beside = "") {
  const open = PROVINCES.filter((p) => places.has(p.id)).sort((a, b) => provinceName(ctx, a).localeCompare(provinceName(ctx, b), ctx.thai ? "th" : "en"));
  return `<div class="prov-head"><details class="prov-pick"><summary><span class="prov-pick-name">${chosen ? esc(provinceName(ctx, chosen)) : "Choose a province"}</span>${icon("arrow")}</summary><div class="prov-menu"><input type="search" autocomplete="off" placeholder="Search provinces" aria-label="Search provinces"><ul>${open.map((p) => `<li><a href="${to(p.id)}" data-pick="${p.id}" data-keep data-words="${esc(`${p.en} ${p.th}`.toLowerCase())}"${p === chosen ? ' aria-current="true"' : ""}><span>${esc(provinceName(ctx, p))}</span><small>${placeCount(ctx, places.get(p.id)!)}</small></a></li>`).join("")}</ul><p hidden role="status">No province found</p></div></details>${beside}</div>`;
}

const thumb = (src: string) => (src ? `<img loading="lazy" src="${esc(image(src, 300))}" alt="">` : `<span class="map-blank">${icon("compass")}</span>`);
export function tripRow(ctx: RenderContext, raw: Trip) {
  const trip = localizeTrip(raw, ctx.lang || "en"), href = link(ctx, tripPath(trip));
  return `<li><a class="map-trip" href="${href}">${thumb(trip.images.map(safeImage).find(Boolean) || "")}<span><strong>${esc(trip.title)}</strong><small>${trip.priceFrom ? `${ctx.thai ? "เริ่มต้น" : "From"} ${price(trip.priceFrom)}` : ctx.thai ? "สอบถามราคา" : "Request a price"}</small></span></a><a class="btn btn-brand" href="${href}#reserve" aria-label="${ctx.thai ? "จอง" : "Book"} · ${esc(trip.title)}">${ctx.thai ? "จอง" : "Book"}</a></li>`;
}
export const attractionCover = (a: Attraction) => safeImage(a.image) || firstImage(a.sections);
export function attractionRow(ctx: RenderContext, raw: Attraction) {
  const a = localizeAttraction(raw, ctx.lang || "en"), href = link(ctx, attractionPath(a));
  return `<li><a class="map-trip" href="${href}">${thumb(attractionCover(a))}<span><strong>${esc(a.title)}</strong><small>Custom tour</small></span></a><a class="btn btn-brand" href="${href}#plan" aria-label="Plan a trip · ${esc(a.title)}">Plan</a></li>`;
}

export function attractionCard(ctx: RenderContext, raw: Attraction) {
  const a = localizeAttraction(raw, ctx.lang || "en"), cover = attractionCover(a), province = provinceById(a.province);
  return `<a class="panel trip-card place-card" href="${link(ctx, attractionPath(a))}"><span class="trip-photo">${cover ? `<img loading="lazy" src="${esc(image(cover, 750))}" alt="">` : ""}<span class="tag">${categoriesOf(a).slice(0, 2).map((c) => esc(c.names[ctx.lang || "en"])).join(" · ")}</span></span>
<span class="trip-body"><strong>${esc(a.title)}</strong>${province ? `<small>${icon("pin")}${esc(provinceName(ctx, province))}</small>` : ""}${a.excerpt ? `<span class="post-excerpt">${esc(plain(a.excerpt, 140))}</span>` : ""}</span></a>`;
}

const ABOUT = "Places across Thailand we can take you to, on a trip planned for you.";
/** One filter as a menu of links. With `search` it can be typed into, like the province menu on the map. */
function filterMenu(label: string, value: string, options: { id: string; name: string; words?: string; href: string; count: number; on: boolean }[], search = "") {
  return `<details class="prov-pick"><summary aria-label="${esc(label)} · ${esc(value)}"><span class="prov-pick-name">${esc(value)}</span>${icon("arrow")}</summary><div class="prov-menu">${search}<ul>${options.map((o) => `<li><a href="${o.href}" data-pick="${o.id}" data-words="${esc((o.words || "").toLowerCase())}"${o.on ? ' aria-current="true"' : ""}><span>${esc(o.name)}</span><small>${o.count}</small></a></li>`).join("")}</ul>${search ? '<p hidden role="status">No province found</p>' : ""}</div></details>`;
}

/** Every attraction, by place and category. Each choice has its own address, and only choices that lead somewhere are offered. */
export function attractionsIndex(ctx: RenderContext, query: URLSearchParams): Rendered {
  const all = ctx.site.attractions, lang = ctx.lang || "en", category = CATEGORIES.find((c) => c.id === query.get("category") && all.some((a) => a.categories.includes(c.id))),
    province = PROVINCES.find((p) => p.id === query.get("province") && all.some((a) => a.province === p.id)),
    region = province ? regionOf(province.id) : REGIONS.find((r) => r.id === query.get("region") && all.some((a) => r.provinces.includes(a.province)));
  const inCategory = (a: Attraction) => !category || a.categories.includes(category.id), inRegion = (a: Attraction) => !region || region.provinces.includes(a.province), inPlace = (a: Attraction) => (province ? a.province === province.id : inRegion(a));
  const shown = all.filter((a) => inCategory(a) && inPlace(a)), view = pageOf(shown.length, query);
  // A province already says its region, so an address never carries both.
  const to = (at: { region?: string; province?: string; category?: string }) => { const q = new URLSearchParams(Object.entries({ region: at.province ? "" : at.region || "", province: at.province || "", category: at.category || "" }).filter(([, v]) => v)).toString(); return "/attractions" + (q ? "?" + q : ""); };
  const now = { region: region?.id, province: province?.id, category: category?.id }, path = to(now), href = (at: typeof now) => esc(link(ctx, to(at)));
  const regions = REGIONS.map((r) => ({ r, count: all.filter((a) => inCategory(a) && r.provinces.includes(a.province)).length })).filter((x) => x.count || x.r === region),
    provinces = PROVINCES.map((p) => ({ p, name: provinceName(ctx, p), count: all.filter((a) => inCategory(a) && a.province === p.id).length })).filter((x) => (x.count && (!region || region.provinces.includes(x.p.id))) || x.p === province).sort((x, y) => x.name.localeCompare(y.name, ctx.thai ? "th" : "en")),
    used = CATEGORIES.filter((c) => c === category || all.some((a) => inPlace(a) && a.categories.includes(c.id)));
  const chip = (c: (typeof CATEGORIES)[number] | undefined) => `<a class="chip chip-line" href="${href({ ...now, category: c?.id })}"${c === category ? ' aria-current="true"' : ""}>${c ? esc(c.names[lang]) : "All categories"}</a>`;
  const bar = `<div class="prov-head spot-filters">${filterMenu("Region", region ? region.names[lang] : "All regions", [{ id: "all", name: "All regions", href: href({ ...now, region: undefined, province: undefined }), count: all.filter(inCategory).length, on: !region }, ...regions.map(({ r, count }) => ({ id: r.id, name: r.names[lang], href: href({ ...now, region: r.id, province: undefined }), count, on: r === region }))])}${filterMenu("Province", province ? provinceName(ctx, province) : "All provinces", [{ id: "all", name: "All provinces", href: href({ ...now, province: undefined }), count: all.filter((a) => inCategory(a) && inRegion(a)).length, on: !province }, ...provinces.map(({ p, name, count }) => ({ id: p.id, name, words: `${p.en} ${p.th}`, href: href({ ...now, province: p.id }), count, on: p === province }))], '<input type="search" autocomplete="off" placeholder="Search provinces" aria-label="Search provinces">')}<a class="spot-map" href="${link(ctx, province ? "/map?province=" + province.id : "/map")}">${icon("pin")}Choose on the map</a></div>`;
  const tally = `<p class="spot-count" aria-live="polite"><span>${placeCount(ctx, { trips: [], attractions: shown })}</span>${region || category ? `<a href="${link(ctx, "/attractions")}">${ctx.thai ? "ล้างตัวกรอง" : "Clear filters"}</a>` : ""}</p>`;
  const body = `<header class="page-head"><h1>Attractions</h1><p>${ABOUT}</p></header>
<div id="live" class="live">${all.length ? `${bar}<nav class="activity-chips" aria-label="Categories">${chip(undefined)}${used.map(chip).join("")}</nav>${tally}${shown.length ? `<div id="list" class="trip-grid">${shown.slice(view.start, view.end).map((a) => attractionCard(ctx, a)).join("")}</div>${pages(ctx, "/attractions", query, view, shown.length)}` : `<div id="list" class="panel empty"><p>No attractions match these filters</p></div>`}` : `<div class="panel empty"><p>No attractions yet</p><a class="btn btn-soft" href="${link(ctx, "/trips")}">ดูทริปทั้งหมด</a></div>`}</div>
<div id="plan" class="briefs is-one">${brief(ctx, "private")}</div>`;
  const named = [province ? provinceName(ctx, province) : region?.names[lang], category?.names[lang]].filter(Boolean).join(" · ");
  return { status: 200, html: layout(ctx, { title: named ? `Attractions · ${named}` : "Attractions", description: ABOUT, active: "attractions", path: view.page ? `${path}${path.includes("?") ? "&" : "?"}page=${view.page + 1}` : path, body }) };
}

/** One place, read like an article, ending at a request for a trip there. */
export function attractionDetail(ctx: RenderContext, raw: Attraction): Rendered {
  const a = localizeAttraction(raw, ctx.lang || "en"), province = provinceById(a.province)!, cover = attractionCover(a), here = placesByProvince(ctx.site).get(a.province)!,
    others = ctx.site.attractions.filter((x) => x.slug !== a.slug), like = (x: Attraction) => (x.province === a.province ? 10 : 0) + x.categories.filter((c) => a.categories.includes(c)).length,
    more = others.filter(like).sort((x, y) => like(y) - like(x)).slice(0, 4), where = provinceName(ctx, province),
    stories = (a.posts || []).flatMap((slug) => ctx.site.posts.find((p) => p.slug === slug) || []);
  // The cover is already at the top, so the text does not start with the same photo again.
  const sections = a.sections.map((s) => s.filter((b) => b.type !== "image" || b.src !== cover)).filter((s) => s.length);
  const description = plain(a.excerpt, 160) || firstText(a.sections) || a.title, path = attractionPath(a);
  const body = `<nav class="crumbs" aria-label="เส้นทาง"><a href="${link(ctx, "/attractions")}">Attractions</a><span>/</span><span>${esc(a.title)}</span></nav>
<article class="place"><header class="place-head"><h1>${esc(a.title)}</h1>${a.excerpt ? `<p class="place-lead">${esc(a.excerpt)}</p>` : ""}<nav class="place-tags" aria-label="Categories">${categoriesOf(a).map((c) => `<a href="${link(ctx, "/attractions?category=" + c.id)}">${esc(c.names[ctx.lang || "en"])}</a>`).join("")}</nav></header>
${cover ? `<img class="place-cover" fetchpriority="high" src="${esc(image(cover, 1500))}" alt="${esc(a.title)}">${a.imageCredit ? `<p class="photo-credit">${a.imageLink ? `<a href="${link(ctx, a.imageLink)}" target="_blank" rel="noopener">${esc(a.imageCredit)}</a>` : esc(a.imageCredit)}</p>` : ""}` : ""}
<dl class="place-facts"><div><dt>Province</dt><dd>${esc(where)} <a href="${link(ctx, "/map?province=" + province.id)}">${ctx.thai ? "ดูบนแผนที่" : "See on the map"}</a></dd></div>${a.bestTime ? `<div><dt>Best time to visit</dt><dd>${esc(a.bestTime)}</dd></div>` : ""}<div><dt>How to visit</dt><dd>Custom tour</dd></div></dl>
<div class="place-read"><div class="article">${sectionsHtml(ctx, sections)}</div><aside class="place-ask"><h2>We can take you there</h2><p>Tell us your dates and group size. We plan the trip and send you a price.</p><a class="btn" href="#plan">Plan a trip ${icon("arrow")}</a></aside></div></article>
<section class="place-plan" id="plan">${brief(ctx, "private", undefined, `${raw.title}${a.title === raw.title ? "" : ` / ${a.title}`}, ${province.en}`)}</section>
${stories.length ? `<section class="block"><div class="block-head"><h2 class="block-title">Featured stories</h2></div><div class="trip-grid">${stories.map((p) => postCard(ctx, p)).join("")}</div></section>` : ""}
${here.trips.length ? `<section class="block"><div class="block-head"><h2 class="block-title">Trips in this province</h2></div><div class="trip-grid">${here.trips.slice(0, 4).map((t) => tripCard(ctx, t)).join("")}</div></section>` : ""}
${more.length ? `<section class="block"><div class="block-head"><h2 class="block-title">More attractions</h2></div><div class="trip-grid">${more.map((x) => attractionCard(ctx, x)).join("")}</div></section>` : ""}`;
  return {
    status: 200,
    html: layout(ctx, {
      title: `${a.title} · ${where}`, description, active: "attractions", path, body, image: cover, article: true,
      schema: [attractionSchema(ctx, a, province, description, cover), crumbSchema(ctx, [["Attractions", "/attractions"], [a.title, path]])],
    }),
  };
}
