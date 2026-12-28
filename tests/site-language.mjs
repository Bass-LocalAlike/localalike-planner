import assert from "node:assert/strict";
import { seedSite } from "../lib/website/model.ts";
import { optionText, renderSite } from "../lib/website/render.ts";
import { PROVINCES, provinceOf, tripsByProvince } from "../lib/website/map.ts";

const site = seedSite();
const ctx = { site, today: "2026-12-18", base: "/site", origin: "https://example.invalid", indexable: false };
const paths = [
  [], ["home-preview"], ["reviews"], ["awards"], ["partners"], ["trips"], ["map"], ["attractions"], ["attractions","red-lotus-lake-udon-thani"], ["booking","success"], ["update"],
  ...site.pages.map(p=>[p.slug]),
  ...site.posts.map(p=>["update",p.slug]),
  ...site.trips.map(t=>["trips","p",t.slug])
];
// Thai pages wrap borrowed words so phones cannot split them; the wording itself is checked without the wrappers.
const raw = (path, search="") => renderSite(ctx,path,new URLSearchParams(search));
const render = (path, search="") => { const page = raw(path, search); return { ...page, html: page.html.replace(/<\/?la-[tw]>|<wbr>/g, "") }; };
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
assert.ok(render([]).html.includes("community-based tourism</h1>"));
assert.ok(!render([],"lang=th").html.includes("community-based tourism</h1>"));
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

// Every language (38), auto-detect, trip EN fallback, policies, partner logos, HR emoji, icon stats
import { detectLanguage, localizeTrip } from "../lib/website/language.ts";
const { LANGUAGE_CODES } = await import("../lib/website/model.ts"), { EXTRA, EXTRA_CODES, RTL_CODES } = await import("../lib/website/translations-extra.ts");
assert.equal(LANGUAGE_CODES.length, 38);
for (const code of LANGUAGE_CODES) {
  const res = render([], "lang=" + code);
  assert.equal(res.status, 200, "home in " + code);
  assert.match(res.html, new RegExp(`<html lang="${code}"${RTL_CODES.includes(code) ? ' dir="rtl"' : ""}>`));
  assert.ok(res.html.includes(`hreflang="${code}"`), "language menu has " + code);
}
// The newer languages: every text has a translation, # placeholders are kept, and the home page is not left in English.
const englishHome = render([], "lang=en").html;
for (const code of EXTRA_CODES) {
  const pack = EXTRA[code];
  assert.equal(pack.dates.length, 5, code + " dates");
  for (const [text, out] of Object.entries(pack.strings)) assert.ok(out.trim() && out.split("#").length === text.split("#").length, code + ": " + text);
  const home = render([], "lang=" + code).html;
  assert.ok(home !== englishHome && !home.includes("community-based tourism</h1>"), code + " home translated");
}
assert.equal(detectLanguage("ko-KR,ko;q=0.9,en;q=0.8", site.settings), "ko");
assert.equal(detectLanguage("ja-JP,ja;q=0.9", site.settings), "ja");
assert.equal(detectLanguage("zh-CN,zh;q=0.9", site.settings), "zh");
assert.equal(detectLanguage("vi-VN,vi;q=0.9", site.settings), "vi");
assert.equal(detectLanguage("ms-MY,ms;q=0.9", site.settings), "ms");
assert.equal(detectLanguage("hi-IN,hi;q=0.9", site.settings), "hi");
assert.equal(detectLanguage("ru-RU,ru;q=0.9", site.settings), "ru");
assert.equal(detectLanguage("fr-FR,fr;q=0.9", site.settings), "fr");
assert.equal(detectLanguage("nb-NO,nb;q=0.9", site.settings), "no");
assert.equal(detectLanguage("iw-IL", site.settings), "he");
assert.equal(detectLanguage("sw-KE,sw;q=0.9", site.settings), "en");
const sampleTrip = { ...site.trips[0], translations: { ja: { title: "日本語タイトル" } } };
assert.equal(localizeTrip(sampleTrip, "ja").title, "日本語タイトル");
assert.equal(localizeTrip(sampleTrip, "ko").title, site.trips[0].title, "untranslated trip falls back to English");

// Every language: counts, trip names, booking form, dates and the map are translated, and form values are not.
for (const [code, trips, book, month] of [["ko","체험 1","체험 예약","2027"],["vi"," trải nghiệm","Đặt trải nghiệm","2027"],["ms"," pengalaman","Tempah pengalaman","2027"],["zh"," 项体验","预订体验","2027年"],["ja","体験 1","体験を予約","2027"],["hi"," अनुभव","अनुभव बुक करें","2027"],["ru","Впечатлений: ","Забронировать","2027"]]) {
  const list = render(["trips"], "lang=" + code).html, map = render(["map"], "province=cri&lang=" + code).html;
  assert.ok(list.includes(trips) && list.includes(book) && !/<b>\d+ (ทริป|experience)/.test(list) && !list.includes("Find experiences"), code + " list");
  assert.ok(!list.includes("Chiang Mai Tea Picking"), code + " trip names");
  assert.ok(map.includes("lang=" + code) && !map.includes("Provinces with trips") && !map.includes("Other provinces"), code + " map");
  assert.ok(list.includes(`name="lang" value="${code}"`) && list.includes('<option value="Bangkok"') === render(["trips"]).html.includes('<option value="Bangkok"'));
  const contracts = html => html.match(/(?:action|data-rate|data-price|data-dated)="[^"]*"|<option value="[^"]*"/g);
  for (const trip of site.trips) assert.deepEqual(contracts(render(["trips","p",trip.slug],"lang="+code).html), contracts(render(["trips","p",trip.slug]).html));
  assert.ok(optionText("23-25 January 2027", code).includes("2027") && optionText("23-25 January 2027", code) !== "23-25 January 2027");
}
assert.match(render(["trips"]).html, /<b>\d+ experiences<\/b>/);
for (const code of ["th","en","ko","vi","ms","zh","ja","hi","ru"]) {
  const page = render(["trips"], "lang=" + code).html, example = /name="q"[^>]*placeholder="([^"]+)"/.exec(page)[1].replace(/^(เช่น|e\.g\.|예:|VD:|cth\.|如：|例：|जैसे|напр\.)\s*/, "");
  const found = render(["trips"], "lang=" + code + "&q=" + encodeURIComponent(example)).html;
  assert.ok(found.includes('class="trip-grid"') && !found.includes('class="notice"'), code + " search example: " + example);
  if (code !== "en") assert.ok(!page.includes("What or where"), code + " search label");
}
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
assert.ok(impact.includes("ไม่ได้รับการอนุมัติจากสหประชาชาติ") && render(["impacts"], "lang=en").html.includes("has not been approved by the United Nations"));
assert.ok(impact.includes("22/204 ถนนมอเตอร์เวย์") && !/79\/1 |582\/27/.test(impact));
for (const lang of ["th", "en", "ja"]) {
  const contact = render(["contact"], "lang=" + lang).html;
  assert.ok(contact.includes(lang === "th" ? "22/204 ถนนมอเตอร์เวย์" : "22/204 Motorway Road, Prawet, Bangkok 10250") && !/79\/1 |582\/27/.test(contact), "offices " + lang);
}
const storyHtmlOut = render(["our-story"], "lang=th").html;
assert.ok(storyHtmlOut.includes("impact-stats") && storyHtmlOut.includes("ล้านบาท") && storyHtmlOut.includes("1,500"));
assert.ok(storyHtmlOut.includes("page-editorial"));

console.log("Public language and form checks passed",paths.length,"pages per language");

// ---------- Team feedback: search, timeline, story, articles, impact, extras ----------
{
  const { searchTrips } = await import("../lib/website/search.ts"), { parseProgram } = await import("../lib/website/trip-program.ts");
  const { upcomingDepartures } = await import("../lib/website/model.ts"), { withExtras } = await import("../lib/website/extras.ts"), { JOURNEY } = await import("../lib/website/translations-journey.ts");
  const count = (q) => searchTrips(site.trips, q).trips.length;
  // Activities are understood in every language although the descriptions are English; several at once still answer.
  for (const q of ["เดินป่า", "ทำอาหาร", "ทอผ้า", "trekking", "เดินป่า ทำอาหาร", "เดินป่า, ทอผ้า, ดูดาว"]) assert.ok(count(q) > 0, "search " + q);
  assert.equal(count("zzzzqq"), 0);
  // Borrowed words stay whole on Thai pages only, and never inside plain-text elements.
  assert.ok(raw(["trips"], "lang=th").html.includes("<la-w>ทริป</la-w>") && !raw(["trips"], "lang=en").html.includes("<la-"));
  assert.ok(!/<(title|option|textarea)[^>]*>[^<]*<la-/.test(raw(["trips"], "lang=th").html));
  // Every imported trip has a timeline, folded details and the extra services.
  for (const trip of site.trips) {
    assert.ok(parseProgram(trip.description), "program " + trip.slug);
    const html = render(["trips", "p", trip.slug]).html;
    assert.ok(html.includes('class="timeline"'), "timeline " + trip.slug);
    assert.ok(html.includes('name="extra"'), "extras " + trip.slug);
  }
  const plainSchedule = parseProgram("Travel daily\r\n\r\n7.00 Meet the host\r\n8:30 - 10.00 Boat trip\nBring a hat");
  assert.deepEqual(plainSchedule.overview, ["Travel daily"]);
  assert.deepEqual(plainSchedule.days[0].stops.map(s=>s.time), ["07:00","08:30–10:00"]);
  assert.deepEqual(plainSchedule.days[0].stops[1].text, ["Bring a hat"]);
  assert.equal(parseProgram("Day 1\n7.30 Arrive\nDay 2\n8:00 Depart").days.length,2);
  assert.equal(parseProgram("Just a short note."), null);
  // Each trip is listed once among the next departures.
  const next = upcomingDepartures(site.trips, "2026-12-18", 9);
  assert.equal(new Set(next.map((d) => d.trip.slug)).size, next.length);
  // Extra services become one note line; unknown values are dropped and the length is bounded.
  const form = new FormData(); form.append("extra", "car"); form.append("extra", "<b>"); form.append("extra_detail", "two vans\nplease");
  assert.equal(withExtras(form, "Hello"), "Extra services: Private car or transfer (two vans please) · Hello");
  assert.equal(withExtras(new FormData(), "Hello"), "Hello");
  assert.equal(withExtras(form, "x".repeat(2000)).length, 1000);
  // Stories and news are separate pages and every article leads to trips.
  const stories = render(["stories"]), news = render(["news"]), award = "/update/blog-post-title-three-gjz6p";
  assert.ok(stories.status === 200 && !stories.html.includes(award) && stories.html.includes("article-cta"));
  assert.ok(news.status === 200 && news.html.includes(award) && news.html.includes("/site/cherish-andaman"));
  for (const post of site.posts) assert.ok(render(["update", post.slug]).html.includes("article-cta"), post.slug);
  for (const lang of ["en", "ko", "vi", "ms", "zh", "ja", "hi", "ru"]) {
    if (lang !== "en") for (const text of ["What the community gets", "How communities change"]) assert.ok(!render(["impacts"], "lang=" + lang).html.includes(">" + text + "<"), lang + " " + text);
  }
  for (const [text, row] of Object.entries(JOURNEY)) for (const cell of row) assert.equal(cell.split("#").length, text.split("#").length, text + ": " + cell);
}

// Content pages: photos form grids and cards, never one long column, and every photo and word is kept.
for (const slug of ["goods", "food", "service"]) {
  const html = render([slug]).html, page = site.pages.find((p) => p.slug === slug);
  assert.ok(!html.includes("photo-grid") && !html.includes('<figure class="photo">'), slug + " layout");
  assert.equal((html.split("<main")[1].split("</main>")[0].match(/<img /g) || []).length, page.sections.flat().filter((b) => b.type === "image").length, slug + " photos");
}
assert.ok(render(["goods"]).html.includes("photos-7") && render(["food"]).html.includes("tiles-6 tiles-short"));

// ---------- Page copy in every language ----------
{
  const { CONTENT, CONTENT_ENGLISH, CONTENT_FROM_THAI } = await import("../lib/website/translations-content.ts"), { keepThaiWords } = await import("../lib/website/language.ts");
  for (const [lang, lines] of Object.entries(CONTENT)) assert.ok(lines.length === CONTENT_ENGLISH.length && lines.every((line) => line.trim()), lang + " has a line for every text");
  assert.ok(Object.values(CONTENT_FROM_THAI).every((text) => CONTENT_ENGLISH.includes(text)));
  const THAI = /[\u0E00-\u0E7F]/, words = (html) => html.split("<main")[1].split("</main>")[0].replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, "").replace(/<q lang="en">.*?<\/q>/g, "").split(/<[^>]*>/).map((text) => text.trim()).filter(Boolean);
  for (const path of paths) {
    const english = new Set(words(render(path, "lang=en").html));
    for (const text of english) assert.ok(!THAI.test(text.replace(/฿/g, "")) || text.startsWith("#"), path.join("/") + " Thai on the English page: " + text);
    for (const lang of ["th", "ko", "vi", "ms", "zh", "ja", "hi", "ru", "de", "ar", "sr", "el"]) for (const text of words(render(path, "lang=" + lang).html)) {
      if (lang !== "th") assert.ok(!THAI.test(text.replace(/฿/g, "")) || text.startsWith("#"), path.join("/") + " " + lang + " Thai left: " + text);
      // Names may stay the same; a sentence may not.
      if (english.has(text) && text.split(" ").length > 6 && !text.startsWith("#")) assert.ok(/^582\/27|^Ban Mae Klang Luang, |^Khun Nan – Ban Mae Mae – /.test(text), path.join("/") + " " + lang + " English left: " + text);
    }
  }
  assert.equal(keepThaiWords("<p>ร่วมกิจกรรมกับหมู่บ้านม้ง</p>"), "<p><la-t><la-w>ร่วม</la-w><wbr><la-w>กิจกรรม</la-w><wbr><la-w>กับ</la-w><wbr><la-w>หมู่บ้าน</la-w><wbr><la-w>ม้ง</la-w></la-t></p>");
}
// The main menu and the account menu are on every page: no phrase in them may stay in English.
{
  const menuCtx = { ...ctx, base: "", menuProducts: [{ brand: "local-aroi", category: "snacks" }, { brand: "local-alot", category: "textiles" }] };
  const menu = lang => { const html = renderSite(menuCtx, [], new URLSearchParams("lang=" + lang)).html, head = html.slice(0, html.indexOf("</header>")).replace(/<div class="(?:lang-menu|mobile-langs)"[\s\S]*?<\/div>|<div class="mega-cards mega-posts">[\s\S]*?<\/div>/g, ""); return new Set([...head.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<\/?la-[tw]>|<wbr>/g, "").matchAll(/>([^<>]+)</g)].map(m => m[1].trim())); };
  const phrases = [...menu("en")].filter(text => /[a-z].* .*[a-z]/i.test(text) && !/^Local (Alike|Aroi|Alot)$|^(Chiang|Samut|Udon|Phang|Surat|Nakhon|Mae) /.test(text));
  assert.ok(phrases.includes("Invite friends, earn points") && phrases.includes("How would you like to travel?") && phrases.length > 50);
  for (const code of LANGUAGE_CODES) if (code !== "en") { const shown = menu(code); assert.deepEqual(phrases.filter(text => shown.has(text)), [], code + " menu left in English"); }
}
// A short label may be the same word in both languages ("Find booking" in Danish). Every sentence of the account pages (member, My trips, traveller form) reads in the visitor's language, whatever numbers it holds.
{
  const { readFileSync } = await import("node:fs"), { localize } = await import("../lib/website/language.ts");
  const said = new Set();
  for (const file of ["member", "my-trips", "traveller-form"]) {
    const code = readFileSync(new URL("../lib/website/" + file + ".ts", import.meta.url), "utf8"), TH = "[^\"`]*[\u0e01-\u0e3a\u0e40-\u0e7f][^\"`]*";
    for (const m of code.matchAll(new RegExp("([\"`])([^\"`]+)\\1, [\"`]" + TH + "[\"`]", "g"))) said.add(m[2]);
    for (const m of code.matchAll(new RegExp("th \\? \"" + TH + "\" : \"([^\"]+)\"", "g"))) said.add(m[1]);
  }
  const sentences = [...said].map(text => text.replace(/\$\{(?:price|baht)\([^{}]*\)\}/g, "฿1,500").replace(/\$\{pct\([^{}]*\)\}/g, "7.5%").replace(/\$\{[^{}]*\}/g, "12")).filter(text => /[a-z] .*[a-z]/i.test(text) && !/[\u0e01-\u0e3a]/.test(text));
  assert.ok(sentences.length > 150 && sentences.some(text => text.includes("7.5%")) && sentences.includes("My enquiries"));
  sentences.push("Coupon or points", "Coupon code", "Use my points", "That coupon can't be used on this booking. Check the code or remove it. Nothing has been charged.");
  for (const code of LANGUAGE_CODES) if (code !== "en" && code !== "th") {
    assert.deepEqual(sentences.filter(text => localize(text, code) === text && text.length > 20), [], code + " account pages left in English");
    for (const text of sentences) if (/\d/.test(text)) assert.deepEqual(localize(text, code).match(/\d[\d,.]*\d|\d/g), text.match(/\d[\d,.]*\d|\d/g), code + " numbers in: " + text);
  }
}
