// Thai line ends on the public website: lines may end only between words (lib/website/thai).
// The word cutter, the pass over a finished page, and whole pages in Thai and English.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { seedSite } from "../lib/website/model.ts";
import { renderSite } from "../lib/website/render.ts";
import { thaiWords } from "../lib/website/thai/words.ts";
import { keepThaiWords } from "../lib/website/thai/wrap.ts";

const cut = (text) => thaiWords(text).join("|");
const bare = (html) => html.replace(/<\/?la-[tw]>|<wbr>/g, "");

// ---- The word cutter ----
// Everyday sentences, place names, tone marks and sara am.
assert.equal(cut("ฉันรักภาษาไทยเพราะฉันเป็นคนไทย"), "ฉัน|รัก|ภาษาไทย|เพราะ|ฉัน|เป็น|คนไทย");
assert.equal(cut("ท่องเที่ยวโดยชุมชน"), "ท่องเที่ยว|โดย|ชุมชน");
assert.equal(cut("น้ำตกและทำอาหารพื้นบ้าน"), "น้ำตก|และ|ทำอาหาร|พื้นบ้าน");
assert.equal(cut("กรุณาชำระเงินก่อนทำกิจกรรม"), "กรุณา|ชำระเงิน|ก่อน|ทำกิจกรรม");
assert.equal(cut("จองทริปคลองเตยและกุฎีจีนวันนี้"), "จอง|ทริป|คลองเตย|และ|กุฎีจีน|วันนี้");
assert.equal(cut("เชียงใหม่เชียงรายนครศรีธรรมราช"), "เชียงใหม่|เชียงราย|นครศรีธรรมราช");
// Names of ours that PyThaiNLP's list does not know come from extra-words.ts.
assert.equal(cut("บ้านแม่กลางหลวง"), "บ้าน|แม่กลางหลวง");
assert.equal(cut("ไปซางตาครู้สกับขุนช่างเคี่ยน"), "ไป|ซางตาครู้ส|กับ|ขุนช่างเคี่ยน");
assert.equal(cut("โลเคิลอไลค์"), "โลเคิลอไลค์");
// Two readings with as few words: the longer word first.
assert.equal(cut("ทดแทนที่เหมาะสม"), "ทดแทน|ที่|เหมาะสม");
assert.equal(cut("หมู่บ้านม้ง"), "หมู่บ้าน|ม้ง");
// Other writing is passed through whole, one piece per run, and nothing is lost.
assert.equal(cut("ทริป 3 วัน 2 คืน กับ Local Alike ราคา 1,500 บาท"), "ทริป| 3 |วัน| 2 |คืน| |กับ| Local Alike |ราคา| 1,500 |บาท");
assert.deepEqual(thaiWords("Book a trip, 2 days"), ["Book a trip, 2 days"]);
assert.deepEqual(thaiWords(""), []);
// A word the dictionary does not know stays in one piece up to the next known word.
assert.equal(cut("ฟหกดงาน"), "ฟหกด|งาน");
assert.equal(cut("ไปเซเว่นกัน").split("|")[0], "ไป");
// A cut never parts a consonant from its vowels and marks: no piece starts with one, none ends on a leading vowel.
const samples = ["ร่วมกิจกรรมกับหมู่บ้านม้ง", "เดินทางไปบ้านแม่กลางหลวง ดอยอินทนนท์ จังหวัดเชียงใหม่", "ประสบการณ์ต่าง ๆ มากมายๆ", "สวัสดีครับผมชื่อสมชายอยู่ที่ซางตาครู้ส", "กขคงจฉชซ", "เกดหฟกดสาวเ่าสกดเ", "นักท่องเที่ยวสามารถร่วมเวิร์กช็อปทอผ้ามัดย้อมและจักสานกับผู้ประกอบการ", "คำ์ที่่พิมพ์ผิดด้้วยยย์"];
for (const text of samples) {
  const words = thaiWords(text);
  assert.equal(words.join(""), text, "nothing lost: " + text);
  for (const word of words) {
    assert.ok(!/^[\u0e30-\u0e3a\u0e45\u0e47-\u0e4e]/.test(word), "starts with a vowel or mark: " + word + " in " + text);
    if (text !== samples[5]) assert.ok(!/[\u0e40-\u0e44]$/.test(word), "ends on a leading vowel: " + word + " in " + text);
  }
  assert.deepEqual(thaiWords(text), words, "same answer the second time");
}

// ---- The pass over a page ----
assert.equal(keepThaiWords("<p>ร่วมกิจกรรมกับหมู่บ้านม้ง</p>"), "<p><la-t><la-w>ร่วม</la-w><wbr><la-w>กิจกรรม</la-w><wbr><la-w>กับ</la-w><wbr><la-w>หมู่บ้าน</la-w><wbr><la-w>ม้ง</la-w></la-t></p>");
// ๆ stays with its word, with the space that was written; letters the dictionary leaves alone stay with a neighbour.
assert.equal(keepThaiWords("<p>กิจกรรมต่าง ๆ มากมาย</p>"), "<p><la-t><la-w>กิจกรรม</la-w><wbr><la-w>ต่าง ๆ</la-w> <la-w>มากมาย</la-w></la-t></p>");
assert.equal(keepThaiWords("<p>ททท. ชวนเที่ยว</p>"), "<p><la-t><la-w>ททท</la-w>. <la-w>ชวน</la-w><wbr><la-w>เที่ยว</la-w></la-t></p>");
// No mark between Thai and other writing: the browser already knows where "3 วัน" or "Local Alike" may wrap.
assert.equal(keepThaiWords("<b>ทริป 3 วัน Local Alike</b>"), "<b><la-t><la-w>ทริป</la-w> 3 <la-w>วัน</la-w> Local Alike</la-t></b>");
// A word over 16 letters is left to the browser, so it can still wrap on a phone.
assert.ok(keepThaiWords("<p>อุตสาหกรรมท่องเที่ยว</p>").includes("อุตสาหกรรมท่องเที่ยว") && !keepThaiWords("<p>อุตสาหกรรมท่องเที่ยว</p>").includes("<la-w>อุตสาหกรรมท่องเที่ยว"));
// Everything that is not visible running text stays byte for byte.
const untouched = [
  '<head><title>ท่องเที่ยวโดยชุมชน</title><meta name="description" content="ท่องเที่ยวโดยชุมชน"></head>',
  '<img src="/a.webp" alt="หมู่บ้านม้งบนดอย" title="หมู่บ้านม้ง" data-words="ท่องเที่ยว ชุมชน">',
  '<input name="q" placeholder="ค้นหาทริปท่องเที่ยว" value="ท่องเที่ยวโดยชุมชน">',
  '<script type="application/ld+json">{"name":"ท่องเที่ยวโดยชุมชน","a":"</p>"}</script>',
  '<script>var label = "ท่องเที่ยวโดยชุมชน" < 1;</script>',
  "<style>.a::after{content:\"ท่องเที่ยวโดยชุมชน\"}</style>",
  "<!-- ท่องเที่ยวโดยชุมชน > ชุมชน -->",
  "<textarea>ท่องเที่ยวโดยชุมชน</textarea>",
  "<select><option value=\"1\">ท่องเที่ยวโดยชุมชน</option></select>",
  "<pre>ท่องเที่ยวโดยชุมชน</pre><code>ท่องเที่ยวโดยชุมชน</code>",
  '<svg viewBox="0 0 9 9"><title>ท่องเที่ยวโดยชุมชน</title><text x="1">ท่องเที่ยวโดยชุมชน</text></svg>',
  '<a href="/trips?q=ท่องเที่ยว" aria-label="ท่องเที่ยวโดยชุมชน &gt; ชุมชน"></a>',
  "<p>Community-based tourism, 3 days &amp; 2 nights</p>",
];
for (const part of untouched) assert.equal(keepThaiWords(part), part, "left alone: " + part);
const mixed = "<!DOCTYPE html><html lang=\"th\">" + untouched.join("<p>ร่วมกิจกรรมกับชุมชน ราคา 1,500 บาท &amp; อื่น ๆ</p>") + "<button>จองทริปนี้</button></html>";
const once = keepThaiWords(mixed);
assert.notEqual(once, mixed);
for (const part of untouched) assert.ok(once.includes(part), "left alone inside a page: " + part);
assert.equal(bare(once), mixed, "removing the marks gives the page back exactly");
assert.equal(keepThaiWords(once), once, "a second pass adds nothing");
assert.ok(once.includes("<button><la-t><la-w>จอง</la-w><wbr><la-w>ทริป</la-w><wbr><la-w>นี้</la-w></la-t></button>"), "a label stays one item");
// Marks are only these three tags, with no attributes: nothing the Content-Security-Policy could refuse.
assert.deepEqual([...new Set(once.replace(mixed, "").match(/<\/?la-[a-z]+[^>]*>|<wbr[^>]*>/g))].sort(), ["</la-t>", "</la-w>", "<la-t>", "<la-w>", "<wbr>"]);

// ---- Whole pages ----
const site = seedSite();
const ctx = { site, today: "2026-12-18", base: "/site", origin: "https://example.invalid", indexable: false };
const trip = site.trips.find((t) => t.published);
for (const path of [[], ["trips"], ["trips", "p", trip.slug], ["our-story"]]) {
  const th = renderSite(ctx, path, new URLSearchParams("lang=th")).html, en = renderSite(ctx, path, new URLSearchParams("lang=en")).html;
  const name = "/" + path.join("/");
  assert.match(th, /<html lang="th">/);
  assert.ok((th.match(/<\/la-w><wbr><la-w>/g) || []).length > 20, "Thai words are marked on " + name);
  assert.equal(keepThaiWords(th), th, "already marked: " + name);
  assert.equal(keepThaiWords(bare(th)), th, "the marks are all that was added on " + name);
  const head = th.slice(0, th.indexOf("</head>"));
  assert.ok(!/<la-|<wbr>/.test(head), "nothing in <head> on " + name);
  for (const [tag] of th.matchAll(/<[a-zA-Z](?:"[^"]*"|[^>"])*>/g)) assert.ok(!/<la-|<wbr/.test(tag.slice(1)), "no mark inside a tag on " + name);
  for (const [block] of th.matchAll(/<(script|style|select|textarea|title)\b[\s\S]*?<\/\1>/g)) assert.ok(!/<la-|<wbr>/.test(block), "no mark in " + block.slice(0, 40));
  // English pages are sent exactly as before: no marks, and the pass has nothing to do with them.
  assert.ok(!/<la-|<wbr>/.test(en), "an English page has no marks: " + name);
}
// The stylesheet keeps a marked word on one line.
assert.match(readFileSync("public/site-assets/site.css", "utf8"), /\nla-w \{\r?\n  white-space: nowrap;\r?\n\}/);

console.log("PASS Thai word wrap: words cut on cluster boundaries with place names, mixed text and unknown words; page pass leaves attributes, head, scripts, styles and form text alone, is exact and repeatable; Thai pages marked, English pages untouched.");
