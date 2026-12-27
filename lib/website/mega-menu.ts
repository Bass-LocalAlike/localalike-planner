import { topicOf } from "./sections";
// The website's main menu: five full-width dropdowns, built from live content so they never list an empty place.
// Wording is English; language.ts and the translation tables turn it into the visitor's language.
import type { RenderContext } from "./render";
import { BRANDS } from "../commerce/model";

type Esc = (value: unknown) => string;
type Link = (ctx: RenderContext, path: string) => string;
type Icon = (name: string) => string;
export type MenuProduct = { brand: string; category: string };

const TOP = 7;
const count = <T,>(items: T[], key: (item: T) => string) => {
  const seen = new Map<string, number>();
  for (const item of items) { const k = key(item).trim(); if (k) seen.set(k, (seen.get(k) || 0) + 1); }
  return [...seen.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

export function megaMenu(ctx: RenderContext, esc: Esc, link: Link, icon: Icon, active: string, sized: (src: string, width: number) => string = (s) => s) {
  // Every box is a photo from the site itself: trips, the home page's photos and community pictures, never repeated in one menu.
  const s = ctx.site.settings, used = new Set<string>();
  const pool = [...(s.heroPhotos || []), ...s.tiles.map((t) => t.image), ...(s.impacts || []).map((i) => i.image), s.story.image, s.hero.image, ...ctx.site.trips.flatMap((t) => t.images.slice(0, 1))].filter(Boolean);
  // Only photos the site serves itself; pictures still on the old image host are skipped.
  const own = (src?: string) => !!src && !/^https?:\/\//.test(sized(src, 600));
  const photo = (...prefer: Array<string | undefined>) => {
    const pick = [...prefer, ...pool].find((src) => own(src) && !used.has(src!)) || [...prefer, ...pool].find(own) || "";
    if (pick) used.add(pick);
    return pick;
  };
  const home = link(ctx, "/"), trips = ctx.site.trips.filter((t) => t.published);
  const regions = count(trips, (t) => t.region).slice(0, TOP);
  const kinds = count(trips.filter((t) => t.kind !== "Group Tour"), (t) => t.kind).slice(0, TOP);
  const posts = ctx.site.posts.filter((p) => p.published && ["story", "news"].includes(topicOf(p))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const pages = new Set(ctx.site.pages.map((p) => p.slug));
  const shopOpen = !!ctx.menuProducts;

  const col = (title: string, rows: string[], all?: [string, string]) =>
    `<div class="mega-col"><p class="mega-col-title">${title}</p><ul>${rows.map((r) => `<li>${r}</li>`).join("")}${all ? `<li class="mega-all"><a href="${all[1]}">${all[0]} ${icon("arrow")}</a></li>` : ""}</ul></div>`;
  const a = (href: string, label: string) => `<a href="${href}">${esc(label)}</a>`;
  const card = (href: string, glyph: string, title: string, text: string, src = "", tone = "", tag = "") =>
    `<a class="mega-card${src ? " has-photo" : ""}${tone ? " " + tone : ""}" href="${href}">${src ? `<img class="mega-card-photo" src="${esc(sized(src, 600))}" alt="" loading="lazy" decoding="async">` : ""}<span class="mega-card-ico">${icon(glyph)}</span>${tag ? `<span class="mega-card-tag">${tag}</span>` : ""}<strong>${title}</strong><span>${text}</span></a>`;

  const panels: Array<{ id: string; label: string; href: string; on: boolean; body: string; mobile: string[] }> = [];

  const organizationLinks = [a(link(ctx, "/trips/plan/corporate"), "Corporate & team building"), a(link(ctx, "/trips/plan/csr"), "CSR & community programs"), a(link(ctx, "/trips/plan/education"), "Education & study trips"), a(link(ctx, "/trips/plan/government"), "Government & funded projects")];
  // 1. Travel: places and kinds of trip, then the three ways to travel.
  // Four ways to travel, each a photo box: a ready program, one made for you, joining others, or travelling as your own team.
  const groupTrip = trips.find((t) => t.kind === "Join Tour");
  const travelCards = [
    card(link(ctx, "/trips"), "compass", "Pick from programs", "Ready-made trips with prices by group size.", photo(trips.find((t) => t !== groupTrip)?.images[0]), "", "Popular"),
    card(link(ctx, "/trips/plan/personalized"), "spark", "Personalized for you", "Tell us your plan. We send a custom itinerary and quotation.", photo(), "", "Best"),
    card(link(ctx, groupTrip ? "/trips?kind=Join%20Tour" : "/trips"), "users", "Travel with others", "Join a tour. It goes ahead once enough people sign up.", photo(groupTrip?.images[0]), "", "Join tour"),
    card(link(ctx, "/trips/plan/team"), "users", "Travel as a team", "Friends, family or colleagues on your own private trip.", photo(), "", "Team"),
  ];
  panels.push({
    id: "travel", label: "Travel", href: link(ctx, "/trips"), on: ["trips", "map", "attractions"].includes(active),
    body: `<div class="mega-cols">${col("Destinations", regions.map(([r]) => a(link(ctx, "/trips?region=" + encodeURIComponent(r)), r)), ["View all", link(ctx, "/map")])}${col("Experiences", kinds.map(([k]) => a(link(ctx, "/trips?kind=" + encodeURIComponent(k)), k)), ["View all", link(ctx, "/trips")])}</div><div class="mega-side"><p class="mega-side-title">How would you like to travel?</p><div class="mega-cards mega-cards-4">${travelCards.join("")}</div></div>`,
    mobile: [a(link(ctx, "/trips"), "All experiences"), a(link(ctx, "/map"), "Map"), a(link(ctx, groupTrip ? "/trips?kind=Join%20Tour" : "/trips"), "Join tour"), a(link(ctx, "/trips/plan/personalized"), "Personalized trip"), a(link(ctx, "/trips/plan/team"), "Travel as a team")],
  });

  // 2. For Organizations: trips planned for a group, and community development.
  panels.push({
    id: "organizations", label: "For Organizations", href: link(ctx, "/trips/plan/proposal"), on: active === "service",
    body: `<div class="mega-cols">${col("Trips for", organizationLinks)}</div><div class="mega-side"><p class="mega-side-title">Work with us</p><div class="mega-cards">${card(link(ctx, "/trips/plan/proposal"), "mail", "Request a proposal", "Share your goals, group size and budget.", photo(), "is-brand")}${card(link(ctx, "/service"), "users", "Community development", "Programs that build community skills and income.", photo())}${card(link(ctx, "/impacts"), "leaf", "Our impacts", "What trips have changed for communities.", photo())}${card(link(ctx, shopOpen ? "/shop/local-alot" : "/goods"), "bag", "Corporate gifts", "Community-made gifts for teams and partners.", photo())}</div></div>`,
    mobile: [...organizationLinks, a(link(ctx, "/trips/plan/proposal"), "Request a proposal"), a(link(ctx, "/service"), "Community development"), a(link(ctx, "/impacts"), "Our impacts"), a(link(ctx, shopOpen ? "/shop/local-alot" : "/goods"), "Corporate gifts")],
  });

  // 3. Local Products: each brand's categories that have products on sale.
  const brandCol = (id: string) => {
    const brand = BRANDS.find((b) => b.id === id)!, path = shopOpen ? "/shop/" + id : id === "local-aroi" ? "/food" : "/goods";
    const used = new Set((ctx.menuProducts || []).filter((p) => p.brand === id).map((p) => p.category));
    const cats = brand.categories.filter((c) => used.has(c.id)).slice(0, TOP);
    return col(brand.name, cats.map((c) => a(link(ctx, path + "?category=" + encodeURIComponent(c.id)), ctx.thai ? c.labelTh : c.label)), ["Shop all " + brand.name, link(ctx, path)]);
  };
  panels.push({
    id: "products", label: "Local Products", href: link(ctx, shopOpen ? "/shop" : "/food"), on: ["food", "goods", "shop"].includes(active),
    body: `<div class="mega-cols">${brandCol("local-aroi")}${brandCol("local-alot")}</div><div class="mega-side"><p class="mega-side-title">Made by the communities we travel with</p><div class="mega-cards">${card(link(ctx, shopOpen ? "/shop?category=gift-sets" : "/food"), "spark", "Gift sets", "Ready-made sets from both brands.", photo())}${card(link(ctx, "/trips"), "bag", "Add to your trip", "Products handed to you on your tour.", photo())}${card(link(ctx, "/stories"), "users", "Meet the makers", "The people behind each product.", photo())}${card(`${home}#plan`, "award", "Corporate gifts", "Gifts for teams, events and partners.", photo())}</div></div>`,
    mobile: [a(link(ctx, shopOpen ? "/shop/local-aroi" : "/food"), "Local Aroi"), a(link(ctx, shopOpen ? "/shop/local-alot" : "/goods"), "Local Alot")],
  });

  // 4. Journal: the latest stories.
  panels.push({
    id: "journal", label: "Journal", href: link(ctx, "/stories"), on: ["stories", "news"].includes(active),
    body: `<div class="mega-cols">${col("Read", [a(link(ctx, "/stories"), "All stories"), a(link(ctx, "/traveller-reviews"), "What travellers say"), a(link(ctx, "/news"), "News & awards")])}</div><div class="mega-side"><p class="mega-side-title">Latest</p><div class="mega-cards mega-posts">${posts.map((p) => `<a class="mega-post" href="${link(ctx, "/update/" + p.slug)}">${own(p.image) ? `<img src="${esc(sized(p.image!, 480))}" alt="" loading="lazy" width="240" height="150">` : ""}<strong>${esc(p.title)}</strong></a>`).join("")}</div></div>`,
    mobile: [a(link(ctx, "/stories"), "All stories"), a(link(ctx, "/traveller-reviews"), "What travellers say"), a(link(ctx, "/news"), "News & awards")],
  });

  // 5. About Us.
  panels.push({
    id: "about", label: "About Us", href: link(ctx, "/our-story"), on: ["our-story", "impacts", "contact"].includes(active),
    body: `<div class="mega-side mega-wide"><p class="mega-side-title">About us</p><div class="mega-cards mega-cards-5">${card(link(ctx, "/our-story"), "book", "Our journey", "How Local Alike began.", photo(s.story.image))}${card(link(ctx, "/impacts"), "leaf", "Our impacts", "Income and change in communities.", photo(s.impacts?.[0]?.image))}${card(link(ctx, pages.has("team") ? "/team" : "/our-story"), "users", "Founder & team", "The people who run Local Alike.", photo())}${card(link(ctx, "/news"), "award", "News & awards", "Press and recognition.", photo(posts[0]?.image))}${card(link(ctx, "/service"), "leaf", "Support community", "Ways to support community work.", photo(), "is-brand")}</div></div><div class="mega-cols">${col("Communities", [a(link(ctx, pages.has("partners") ? "/partners" : "/our-story"), "Partners"), a(link(ctx, "/map"), "Communities"), a(link(ctx, "/service"), "Our development")])}</div>`,
    mobile: [a(link(ctx, "/our-story"), "Our journey"), a(link(ctx, "/impacts"), "Our impacts"), a(link(ctx, "/news"), "News & awards"), a(link(ctx, "/contact"), "Contact")],
  });

  const desktop = `<nav class="mast-nav mega-nav" aria-label="Main menu">${panels.map((p) => `<div class="mega-item" data-mega><a class="mega-top" href="${p.href}"${p.on ? ' aria-current="page"' : ""} aria-haspopup="true" aria-expanded="false" aria-controls="mega-${p.id}">${p.label}<span class="mega-caret" aria-hidden="true"></span></a><div class="mega-panel" id="mega-${p.id}" role="region" aria-label="${p.label}"><div class="mega-inner">${p.body}</div></div></div>`).join("")}</nav>`;
  const mobile = `<nav class="mobile-links mega-mobile" aria-label="Main menu">${panels.map((p) => `<details${p.on ? " open" : ""}><summary>${p.label}</summary><div>${p.mobile.join("")}</div></details>`).join("")}</nav>`;
  return { desktop, mobile };
}

/** The account dropdown. The page is shared between visitors, so it lists the same places for everyone; each one asks for sign-in when needed. */
export function accountMenu(current: boolean, icon: Icon) {
  const row = (view: string, glyph: string, label: string, hint: string) =>
    `<a href="${view.startsWith("/") || view.startsWith("https://") ? view : "/my-trips" + (view ? "?view=" + view : "")}"><span class="acct-ico">${icon(glyph)}</span><span><strong>${label}</strong><small>${hint}</small></span></a>`;
  return `<div class="acct" data-mega><a class="mine" href="/my-trips" data-mega-top aria-haspopup="true" aria-expanded="false" aria-controls="acct-menu"${current ? ' aria-current="page"' : ""}><span class="mine-ico">${icon("user")}</span><span class="mine-text">My trips</span><span class="mega-caret" aria-hidden="true"></span></a>`
    + `<div class="acct-panel" id="acct-menu" role="region" aria-label="My account">`
    + `<a class="acct-invite" href="/my-trips?view=invite"><span class="acct-invite-badge">${icon("spark")}</span><span><strong>Invite friends, earn points</strong><small>Your friend gets points to use on their first booking. You get points when they travel.</small></span><span class="acct-invite-go">${icon("arrow")}</span></a>`
    + `<div class="acct-group">${row("details", "user", "Profile", "Name, sign-in and contact")}${row("upcoming", "bag", "My trips & orders", "Bookings and product orders")}${row("review", "note", "To review", "Trips waiting for your review")}</div>`
    + `<div class="acct-group">${row("rewards", "award", "My rewards", "Coupons you can use now")}${row("points", "coins", "Points", "Balance and history")}${row("missions", "spark", "My missions", "Complete missions, earn points")}${row("https://office.localalike.com/partner-rates","bag","Partners","Reseller dashboard")}${row("affiliate", "wallet", "Affiliates", "Links and commissions")}</div>`
    + `<div class="acct-group">${row("/my-trips/travellers", "users", "Traveller info", "Saved traveller details")}${row("help", "chat", "Settings & help", "Preferences, help center and contact us")}</div>`
    + `</div></div>`;
}