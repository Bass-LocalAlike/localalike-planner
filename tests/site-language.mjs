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

// Every language: counts, trip names, booking form, dates and the map are translated, and form values are not.
for (const [code, trips, book, month] of [["ko","트립 ","트립 예약","2027"],["vi"," chuyến đi","Đặt chuyến đi","2027"],["ms"," percutian","Tempah sekarang","2027"],["zh"," 个行程","预订行程","2027年"],["ja","件のツアー","ツアーを予約","2027"],["hi"," यात्राएं","यात्रा बुक करें","2027"],["ru","Туров: ","Забронировать","2027"]]) {
  const list = render(["trips"], "lang=" + code).html, map = render(["map"], "province=cri&lang=" + code).html;
  assert.ok(list.includes(trips) && list.includes(book) && !/<b>\d+ ทริป/.test(list), code + " list");
  assert.ok(!list.includes("Chiang Mai Tea Picking"), code + " trip names");
  assert.ok(map.includes("lang=" + code) && !map.includes("Provinces with trips") && !map.includes("Other provinces"), code + " map");
  assert.ok(list.includes(`name="lang" value="${code}"`) && list.includes('<option value="Bangkok"') === render(["trips"]).html.includes('<option value="Bangkok"'));
  const contracts = html => html.match(/(?:action|data-rate|data-price|data-dated)="[^"]*"|<option value="[^"]*"/g);
  for (const trip of site.trips) assert.deepEqual(contracts(render(["trips","p",trip.slug],"lang="+code).html), contracts(render(["trips","p",trip.slug]).html));
  assert.ok(optionText("23-25 January 2027", code).includes("2027") && optionText("23-25 January 2027", code) !== "23-25 January 2027");
}
assert.match(render(["trips"]).html, /<b>\d+ trips<\/b>/);
assert.equal(optionText("23-25 January 2027", true), "23-25 ม.ค. 2570");
import { MORE, MORE_LANGUAGES } from "../lib/website/translations-more.ts";
for (const [text, row] of Object.entries(MORE)) {
  assert.ok(row.length === MORE_LANGUAGES.length && row.every(Boolean), text);
  for (const cell of row) assert.equal(cell.split("#").length, text.split("#").length, "numbers in " + text + ": " + cell);
}
// The device decides the first visit; the address and then the saved choice win over it.
const first = (query, more) => renderSite({ ...ctx, ...more }, [], new URLSearchParams(query)).html.match(/<html lang="(\w+)"/)[1];
assert.equal(first("", { acceptLanguage: "ja-JP,en;q=0.8" }), "ja");
assert.equal(first("", { acceptLanguage: "ja-JP", cookieLang: "th" }), "th");
assert.equal(first("lang=ru", { acceptLanguage: "ja-JP", cookieLang: "th" }), "ru");

// Policy pages
for (const p of ["privacy-policy", "cookie-policy", "do-not-sell"]) {
  assert.equal(render([p], "lang=th").status, 200, p + " th");
  assert.equal(render([p], "lang=en").status, 200, p + " en");
}
assert.ok(render(["privacy-policy"], "lang=th").html.includes("PDPA"));
assert.ok(render(["do-not-sell"], "lang=en").html.includes("CCPA") && render(["do-not-sell"], "lang=en").html.includes("GDPR"));

// Partner logos, Contact HR emoji, 120/1500 icon stats, mobile 3-bar menu
const homeTh = render([], "lang=th").html;
for (const svg of ["airasia.webp", "pernod-ricard.webp", "set.webp", "undp.webp", "dasta.webp"]) {
  assert.ok(homeTh.includes("/site-assets/partners/" + svg), "partner logo " + svg);
}
assert.ok(!/agoda/i.test(homeTh));
const storyTh = render(["our-story"], "lang=th").html;
assert.ok(!storyTh.includes("e92d2712") && ["airasia", "pernod-ricard", "set", "undp", "dasta"].every((name) => storyTh.includes(`partners/${name}.webp`)));
// The chat promises a reply time only when staff have set one, in every language.
assert.ok(homeTh.includes("ทีมงานจะตอบในแชทนี้</p>") && !homeTh.includes("จะตอบกลับภายใน"));
{
  const { validateSettings, DEFAULT_SETTINGS } = await import("../lib/website/model.ts"), { localize } = await import("../lib/website/language.ts");
  const set = (chatReply) => validateSettings({ ...DEFAULT_SETTINGS, chatReply }).chatReply;
  assert.deepEqual(set({ within: 15, unit: "minutes" }), { within: 15, unit: "minutes" });
  assert.equal(set({ within: 0, unit: "hours" }), undefined);
  for (const bad of [{ within: 1.5, unit: "hours" }, { within: -1, unit: "hours" }, { within: 5, unit: "days" }]) assert.throws(() => set(bad));
  const say = (text, lang) => localize(`<p>${text}</p>`, lang);
  assert.equal(say("จะตอบกลับภายใน 1 ชั่วโมง", "en"), "<p>We reply within 1 hour</p>");
  assert.equal(say("จะตอบกลับภายใน 15 นาที", "th"), "<p>จะตอบกลับภายใน 15 นาที</p>");
  assert.equal(say("จะตอบกลับภายใน 15 นาที", "ja"), "<p>15分以内に返信します</p>");
  for (const lang of ["ko", "vi", "ms", "zh", "ja", "hi", "ru"]) for (const n of [1, 2]) for (const unit of ["นาที", "ชั่วโมง"]) assert.ok(!/We reply|[\u0e00-\u0e7f]/.test(say(`จะตอบกลับภายใน ${n} ${unit}`, lang)), lang);
}
// Work with Us sits under the company, not the projects; the cookie notice is on every page in its language.
const columns = [...homeTh.matchAll(/<nav class="foot-col" aria-label="([^"]+)">([\s\S]*?)<\/nav>/g)].map((m) => [m[1], m[2].includes('/work"')]);
assert.deepEqual(columns.filter(([, has]) => has).map(([name]) => name), ["เกี่ยวกับ Local Alike"]);
assert.ok(homeTh.includes('id="cookie-note"') && homeTh.includes(">ยืนยัน</button>"));
assert.ok(render(["contact"], "lang=en").html.includes(">Confirm</button>") && render(["contact"], "lang=ja").html.includes(">確認</button>"));
assert.ok(render(["impacts"], "lang=th").html.includes("พ.ศ. 2556") && render(["impacts"], "lang=en").html.includes("The year Local Alike was founded"));
assert.ok(homeTh.includes('class="menu-toggle"') && homeTh.includes('class="hamburger"'));
const workHtml = render(["work"], "lang=th").html;
assert.ok(workHtml.includes("mailto:HR@localalike.com") && workHtml.includes("ติดต่อฝ่ายบุคคล") && !workHtml.includes("res.cloudinary.com"));
assert.equal(workHtml.match(/class="camp-card"/g).length, 6);
// Project pages keep every fact and link that the stored page has.
const bcaw = render(["bcaw"], "lang=en").html, vibes = render(["thaivibes"], "lang=en").html, andaman = render(["cherish-andaman"], "lang=th").html;
for (const text of ["THB 3,999", "THB 4,999", "Ban Bat × Kudeejeen, Bangkok", "300+", "Regenerative", "forms.gle/rs9ENKwKnRZc5HTv7", 'id="freetour"', "catalog/bangkok/ban-bat-kudeejeen", "instagram.com/localalike"]) assert.ok(bcaw.includes(text), "bcaw " + text);
assert.ok(!bcaw.includes("](https://"));
for (const path of ["heritage-vibes", "deal-vibes", "heritage-route-vibes", "heritage-vibes/handcrafts", "heritage-vibes/river-life", "heritage-vibes/taste-of-the-town", "heritage-vibes/thailand-culture"]) assert.ok(vibes.includes(`/site/${path}"`), path);
for (const text of ["มีความหมายต่อโลก", "cherish-for-partners", "ch-phang-nga", "12 ชุมชนเป้าหมาย"]) assert.ok(andaman.includes(text), "andaman " + text);
// These pages are translated in every language: no Thai left over, and every row is complete.
const { PAGES, PAGE_LANGUAGES } = await import("../lib/website/translations-pages.ts");
for (const [text, row] of Object.entries(PAGES)) assert.ok(row.length === PAGE_LANGUAGES.length && row.slice(1).every(Boolean), "row " + text);
for (const lang of ["en", "ko", "vi", "ms", "zh", "ja", "hi", "ru"]) for (const slug of ["work", "cherish-andaman", "thaivibes", "bcaw", "impacts", "contact"]) {
  const html = render([slug], "lang=" + lang).html, main = html.slice(html.indexOf("<main"), html.indexOf("</main>")).replace(/<[^>]*>/g, "");
  assert.ok(!/[\u0E00-\u0E7F]/.test(main), slug + " " + lang + ": " + main.match(/.{0,40}[\u0E00-\u0E7F]+.{0,40}/)?.[0]);
  if (lang !== "en") assert.ok(!/community-led|living heritage|More than sightseeing|What we believe|How we work|Our Offices/.test(main), slug + " " + lang);
}
const impact = render(["impacts"], "lang=th").html;
assert.equal(impact.match(/\/site-assets\/sdg\//g).length, 7);
assert.ok(impact.includes("has not been approved by the United Nations"));
assert.ok(impact.includes("22/204 ถนนมอเตอร์เวย์") && impact.includes("79/1 ซอยสุนทรศิริ") && !impact.includes("582/27"));
const storyHtmlOut = render(["our-story"], "lang=th").html;
assert.ok(storyHtmlOut.includes("impact-stats") && storyHtmlOut.includes("ล้านบาท") && storyHtmlOut.includes("1,500"));
assert.ok(storyHtmlOut.includes("page-editorial"));

console.log("Public language and form checks passed",paths.length,"pages per language");

// Content pages: photos form grids and cards, never one long column, and every photo and word is kept.
for (const slug of ["goods", "food", "service"]) {
  const html = render([slug]).html, page = site.pages.find((p) => p.slug === slug);
  assert.ok(!html.includes("photo-grid") && !html.includes('<figure class="photo">'), slug + " layout");
  assert.equal((html.split("<main")[1].split("</main>")[0].match(/<img /g) || []).length, page.sections.flat().filter((b) => b.type === "image").length, slug + " photos");
}
assert.ok(render(["goods"]).html.includes("photos-7") && render(["food"]).html.includes("tiles-6 tiles-short"));
