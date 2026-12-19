import assert from "node:assert/strict";
import { seedSite } from "../lib/website/model.ts";
import { optionText, renderSite } from "../lib/website/render.ts";
import { PROVINCES, provinceOf, tripsByProvince } from "../lib/website/map.ts";

const site = seedSite();
const ctx = { site, today: "2026-12-18", base: "/site", origin: "https://example.invalid", indexable: false };
const paths = [
  [], ["trips"], ["map"], ["booking","success"], ["update"],
  ...site.pages.map(p=>[p.slug]),
  ...site.posts.map(p=>["update",p.slug]),
  ...site.trips.map(t=>["trips","p",t.slug])
];
const render = (path, search="") => renderSite(ctx,path,new URLSearchParams(search));
for (const path of paths) {
  const en = render(path), th = render(path,"lang=th");
  assert.equal(en.status,200);
  assert.equal(th.status,200);
  assert.match(en.html, /<html lang="en">/);
  assert.match(th.html, /<html lang="th">/);
  // Translation must not affect form actions, option values or price data.
  const contracts = html => html.match(/(?:action|data-rate|data-price|data-dated)="[^"]*"|<option value="[^"]*"/g);
  assert.deepEqual(contracts(th.html),contracts(en.html));
}
assert.ok(render([]).html.includes("Travel beyond the ordinary."));
assert.ok(render([],"lang=th").html.includes(site.settings.hero.title));
assert.ok(render(["trips"],"region=Bangkok&lang=th").html.includes('value="Bangkok" selected'));
assert.ok(render(["trips"],"budget=1").html.includes("No trips match"));
assert.equal(render(["missing"],"lang=th").status,404);
assert.ok(!render(["trips"],"q=%22%3E%3Cscript%3E").html.includes('"><script>'));
// The map: every trip has a province, and choosing one lists its trips with a way to book.
assert.equal(PROVINCES.length,77);
assert.deepEqual(site.trips.filter(t=>t.published&&!provinceOf(t)).map(t=>t.slug),[]);
const [id,found]=[...tripsByProvince(site.trips)][0], map=render(["map"],`province=${id}&lang=th`).html;
assert.ok(map.includes(`/trips/p/${found[0].slug}#reserve`)&&map.includes("CC BY 4.0"));
assert.equal(render(["map"],"province=%3Cscript%3E").status,200);
assert.ok(!render(["map"],"province=%3Cscript%3E").html.includes("map-chosen"));
assert.equal(optionText("25 December 2026",true),"25 ธ.ค. 2569");
assert.equal(optionText("25 December 2026"),"25 December 2026");

// 9-language support, auto-detect, trip EN fallback, policies, partner logos, HR emoji, icon stats
import { detectLanguage, localizeTrip } from "../lib/website/language.ts";
for (const code of ["th", "en", "ko", "vi", "ms", "zh", "ja", "hi", "ru"]) {
  const res = render([], "lang=" + code);
  assert.equal(res.status, 200, "home in " + code);
  assert.match(res.html, new RegExp(`<html lang="${code}">`));
}
assert.equal(detectLanguage("ko-KR,ko;q=0.9,en;q=0.8", site.settings), "ko");
assert.equal(detectLanguage("ja-JP,ja;q=0.9", site.settings), "ja");
assert.equal(detectLanguage("zh-CN,zh;q=0.9", site.settings), "zh");
assert.equal(detectLanguage("vi-VN,vi;q=0.9", site.settings), "vi");
assert.equal(detectLanguage("ms-MY,ms;q=0.9", site.settings), "ms");
assert.equal(detectLanguage("hi-IN,hi;q=0.9", site.settings), "hi");
assert.equal(detectLanguage("ru-RU,ru;q=0.9", site.settings), "ru");
assert.equal(detectLanguage("fr-FR,fr;q=0.9", site.settings), "en");
const sampleTrip = { ...site.trips[0], translations: { ja: { title: "日本語タイトル" } } };
assert.equal(localizeTrip(sampleTrip, "ja").title, "日本語タイトル");
assert.equal(localizeTrip(sampleTrip, "ko").title, site.trips[0].title, "untranslated trip falls back to English");

// Policy pages
for (const p of ["privacy-policy", "cookie-policy", "do-not-sell"]) {
  assert.equal(render([p], "lang=th").status, 200, p + " th");
  assert.equal(render([p], "lang=en").status, 200, p + " en");
}
assert.ok(render(["privacy-policy"], "lang=th").html.includes("PDPA"));
assert.ok(render(["do-not-sell"], "lang=en").html.includes("CCPA") && render(["do-not-sell"], "lang=en").html.includes("GDPR"));

// Partner logos, Contact HR emoji, 120/1500 icon stats, mobile 3-bar menu
const homeTh = render([], "lang=th").html;
for (const svg of ["airasia.svg", "agoda.svg", "pernod-ricard.svg", "set.svg", "undp.svg"]) {
  assert.ok(homeTh.includes("/site-assets/partners/" + svg), "partner logo " + svg);
}
assert.ok(homeTh.includes('class="menu-toggle"') && homeTh.includes('class="hamburger"'));
const workHtml = render(["work"], "lang=th").html;
assert.ok(workHtml.includes("✉️") && workHtml.includes('aria-label="Contact HR"'));
const storyHtmlOut = render(["our-story"], "lang=th").html;
assert.ok(storyHtmlOut.includes("impact-stats") && storyHtmlOut.includes("120M") && storyHtmlOut.includes("1,500"));
assert.ok(storyHtmlOut.includes("page-editorial"));

console.log("Public language and form checks passed",paths.length,"pages per language");
