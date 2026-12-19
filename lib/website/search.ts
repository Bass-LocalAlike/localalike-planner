// Trip search that understands activities in every site language. Trip text is mostly English,
// so a word such as "เดินป่า" is matched through the activity it names, not letter by letter.
import { CATEGORIES } from "./attractions";
import { PROVINCES, provinceOf } from "./map";
import { LANGUAGE_CODES, type Attraction, type LanguageCode, type Trip } from "./model";

type Activity = { id: string; names: Record<LanguageCode, string>; also: string; match: RegExp };
const act = (id: string, names: string, also: string, match: RegExp): Activity => {
  const list = names.split("|");
  return { id, names: Object.fromEntries(LANGUAGE_CODES.map((code, i) => [code, list[i]])) as Record<LanguageCode, string>, also, match };
};
/** Names in the order of LANGUAGE_CODES: th, en, ko, vi, ms, zh, ja, hi, ru. `also` holds other ways people write it. */
export const ACTIVITIES: Activity[] = [
  act("trekking", "เดินป่า|Trekking|트레킹|Đi bộ đường rừng|Merentas hutan|徒步|トレッキング|ट्रेकिंग|Треккинг", "เดินเขา|ปีนเขา|เทรคกิ้ง|เทรกกิ้ง|ศึกษาธรรมชาติ|hike|hiking|trek", /\b(trek|hik|forest walk|nature trail|forest trail|waterfall trek)/i),
  act("cooking", "ทำอาหาร|Cooking|요리|Nấu ăn|Memasak|烹饪|料理体験|खाना बनाना|Кулинария", "เรียนทำอาหาร|ทำขนม|คลาสอาหาร|cook|cooking class", /\bcook/i),
  act("food", "อาหารท้องถิ่น|Local food|현지 음식|Ẩm thực địa phương|Makanan tempatan|当地美食|郷土料理|स्थानीय भोजन|Местная кухня", "อาหาร|ของกิน|กินข้าว|สตรีทฟู้ด|street food|food|culinary|lunch|dinner", /\b(food|lunch|dinner|cuisine|culinary|khantoke|dishes)\b/i),
  act("craft", "งานคราฟต์|Craft workshop|공예 체험|Thủ công|Bengkel kraf|手工艺|手仕事体験|हस्तशिल्प|Ремёсла", "คราฟต์|คราฟท์|คราฟ|งานฝีมือ|หัตถกรรม|เวิร์กช็อป|เวิร์กชอป|เวิร์คช็อป|เวิร์คช้อป|เวิร์คชอป|workshop|handicraft|diy", /\b(workshop|craft|handicraft|handmade|weaving|bracelet|painting|garland|diy)/i),
  act("weaving", "ทอผ้า|Weaving|직조|Dệt vải|Tenunan|织布|機織り|बुनाई|Ткачество", "ผ้าทอ|ผ้าไหม|จักสาน|silk", /\bweav|\bsilk\b/i),
  act("coffee", "กาแฟและชา|Coffee & tea|커피와 차|Cà phê và trà|Kopi & teh|咖啡与茶|コーヒーとお茶|कॉफ़ी और चाय|Кофе и чай", "กาแฟ|ชา|ไร่ชา|เก็บชา|ไร่กาแฟ|คั่วกาแฟ|coffee|tea", /\bcoffee\b|\btea (picking|garden|plantation)|afternoon tea/i),
  act("waterfall", "น้ำตก|Waterfall|폭포|Thác nước|Air terjun|瀑布|滝|झरना|Водопад", "เล่นน้ำ", /\bwaterfall/i),
  act("river", "ล่องแพและพายเรือ|Rafting & boats|래프팅과 보트|Chèo thuyền|Berakit & bot|漂流与划船|川下りとボート|राफ्टिंग और नाव|Сплав и лодки", "ล่องแพ|ล่องเรือ|พายเรือ|คายัค|เรือ|แม่น้ำ|ทะเลสาบ|raft|kayak|boat|river", /\braft|\bkayak|\bboat|\blake\b|reservoir/i),
  act("farm", "เกษตรและฟาร์ม|Farming|농사 체험|Nông trại|Pertanian|农场体验|農業体験|खेती|Фермерство", "ฟาร์ม|เกษตร|ทำนา|นาข้าว|นาขั้นบันได|สวน|farm|rice terraces", /\bfarm|rice terrace|plantation/i),
  act("homestay", "โฮมสเตย์|Homestay|홈스테이|Homestay|Inap desa|民宿|ホームステイ|होमस्टे|Проживание в семье", "ค้างคืน|นอนชุมชน|ที่พัก|โฮมเสตย์|overnight", /\bhomestay|host family|\d nights?\b/i),
  act("culture", "วัฒนธรรมและวิถีชีวิต|Culture|문화 체험|Văn hóa|Budaya|文化体验|文化体験|संस्कृति|Культура", "วัฒนธรรม|วิถีชีวิต|ประเพณี|ชนเผ่า|ชาติพันธุ์|ม้ง|กะเหรี่ยง|อาข่า|ลาหู่|ประวัติศาสตร์|พิพิธภัณฑ์|culture|heritage|hill tribe", /\bcultur|heritage|tradition|hmong|karen|akha|lahu|museum/i),
  act("temple", "วัดและย่านเก่า|Temples & old town|사원과 구시가지|Đền chùa và phố cổ|Kuil & kota lama|寺庙与老城|寺院と旧市街|मंदिर और पुराना शहर|Храмы и старый город", "วัด|ไหว้พระ|เมืองเก่า|ย่านเก่า|ศาลเจ้า|โบสถ์|temple|old town", /\btemple|\bwat [A-Z]|shrine|pagoda|church/),
  act("stars", "ดูดาว|Stargazing|별 관측|Ngắm sao|Melihat bintang|观星|星空観察|तारे देखना|Звёзды", "ฝนดาวตก|ดาราศาสตร์|star|stars", /\bstargaz|\bmeteor|telescope/i),
  act("nature", "ธรรมชาติ|Nature|자연|Thiên nhiên|Alam semula jadi|自然|自然体験|प्रकृति|Природа", "ป่า|ภูเขา|ดอย|ทะเลหมอก|หมอก|วิว|ผจญภัย|แอดเวนเจอร์|nature|mountain|eco|adventure", /\bnature|\bforest|\bmountain|\bmist/i),
  act("tuktuk", "ตุ๊กตุ๊กและเที่ยวกลางคืน|Tuk-tuk & night|툭툭과 야간 투어|Tuk-tuk và đêm|Tuk-tuk & malam|嘟嘟车夜游|トゥクトゥクと夜遊び|टुक-टुक और रात|Тук-тук и ночь", "ตุ๊กตุ๊ก|ตุ๊ก ๆ|กลางคืน|ไนท์|บาร์|tuktuk|tuk tuk|night", /\btuk-?\s?tuk|secret bar|nightlife/i),
  act("meditation", "สมาธิและพักใจ|Meditation|명상|Thiền|Meditasi|冥想|瞑想|ध्यान|Медитация", "ทำสมาธิ|นั่งสมาธิ|พักใจ|ฮีลใจ|meditate", /\bmeditat/i),
];

const flat = (value: string) => value.normalize("NFC").toLowerCase().replace(/[\u200b-\u200d\u2060]/g, "").replace(/\s+/g, " ").trim();
const words = (a: Activity) => [...Object.values(a.names), ...a.also.split("|")].map(flat);
const VOCABULARY = ACTIVITIES.map((a) => ({ a, words: words(a) }));
const PLACES = PROVINCES.map((p) => ({ id: p.id, words: [flat(p.th), flat(p.en)] }));
// How visitors write the provinces we sell most in the other site languages.
for (const [id, names] of [
  ["bkk", "กรุงเทพ|กทม|방콕|曼谷|バンコク|बैंकॉक|Бангкок"],
  ["cmi", "치앙마이|清迈|清邁|チェンマイ|चियांग माई|Чиангмай|Чианг Май"],
  ["cri", "치앙라이|清莱|清萊|チェンライ|चियांग राय|Чианграй|Чианг Рай"],
]) PLACES.find((p) => p.id === id)?.words.push(...names.split("|").map(flat));
const spoken = (trip: Trip) => [trip.title, trip.place, trip.region, trip.kind, trip.description, ...(trip.group?.variants.map((v) => v.label) || []), ...Object.values(trip.translations || {}).flatMap((t) => [t?.title, t?.place, t?.kind, t?.description])].filter(Boolean).join(" ");

export const activitiesOf = (trip: Trip) => { const text = spoken(trip); return new Set(ACTIVITIES.filter((a) => a.match.test(text)).map((a) => a.id)); };
/** Activities that lead to at least one trip, for suggestions. */
export function offered(trips: Trip[]) {
  const seen = new Set(trips.flatMap((t) => [...activitiesOf(t)]));
  return ACTIVITIES.filter((a) => seen.has(a.id));
}

type Wish = (trip: { text: string; acts: Set<string>; province: string }) => boolean;
const FILLER = new Set(["และ", "หรือ", "กับ", "ที่", "ทริป", "เที่ยว", "ทัวร์", "and", "or", "the", "in", "trip", "trips", "tour", "tours", "with"]);
/** Breaks what was typed into wishes: known activities and provinces first, then the remaining words as written. */
function wishes(query: string): Wish[] {
  const out: Wish[] = [];
  const known = [...VOCABULARY.flatMap(({ a, words }) => words.map((word) => ({ word, key: "a:" + a.id, test: ((t) => t.acts.has(a.id) || t.text.includes(word)) as Wish }))),
    ...PLACES.flatMap((p) => p.words.map((word) => ({ word, key: "p:" + p.id, test: ((t) => t.province === p.id || t.text.includes(word)) as Wish })))].sort((a, b) => b.word.length - a.word.length);
  for (const part of flat(query).split(/[,،、，;/+&|]+/)) {
    let rest = ` ${part.trim()} `;
    const used = new Set<string>();
    for (const { word, key, test } of known) {
      // Latin words must stand alone; Thai, Chinese and Japanese are written without spaces.
      const at = /^[a-z0-9 &-]+$/.test(word) ? rest.indexOf(` ${word} `) : rest.indexOf(word);
      if (at < 0) continue;
      rest = rest.replace(word, "  ");
      if (!used.has(key)) { used.add(key); out.push(test); }
    }
    for (const word of rest.split(" ")) if (word.length > 1 && !FILLER.has(word)) out.push((t) => t.text.includes(word));
  }
  return out;
}

/** Items that fit everything typed; when none does, those that fit the most of it (`near`). */
function search<T>(items: T[], query: string, read: (item: T) => { text: string; acts: Set<string>; province: string }): { found: T[]; near: boolean } {
  const text = flat(query);
  if (!text) return { found: items, near: false };
  const wanted = wishes(query), rows = items.map((item) => ({ item, ...read(item) }));
  const exact = rows.filter((row) => row.text.includes(text) || (wanted.length > 0 && wanted.every((wish) => wish(row))));
  if (exact.length || wanted.length < 2) return { found: exact.map((row) => row.item), near: false };
  const scored = rows.map((row) => ({ item: row.item, score: wanted.filter((wish) => wish(row)).length })).filter((row) => row.score);
  return { found: scored.sort((a, b) => b.score - a.score).map((row) => row.item), near: scored.length > 0 };
}
export function searchTrips(trips: Trip[], query: string): { trips: Trip[]; near: boolean } {
  const { found, near } = search(trips, query, (trip) => ({ text: flat(spoken(trip)), acts: activitiesOf(trip), province: provinceOf(trip)?.id || "" }));
  return { trips: found, near };
}
/** Attractions answer to their text in every language, their categories and their province. */
export function searchAttractions(attractions: Attraction[], query: string): { attractions: Attraction[]; near: boolean } {
  const { found, near } = search(attractions, query, (a) => {
    const own = CATEGORIES.filter((c) => a.categories.includes(c.id)), province = PROVINCES.find((p) => p.id === a.province);
    const text = [a.title, a.excerpt, a.bestTime, ...a.sections.flat().map((b) => (b.type === "text" || b.type === "heading" ? b.text : "")), ...Object.values(a.translations || {}).flatMap((t) => [t?.title, t?.excerpt, t?.body]), ...own.flatMap((c) => [...Object.values(c.names), ...c.also.split("|")]), province?.en, province?.th].filter(Boolean).join(" ");
    return { text: flat(text), acts: new Set(ACTIVITIES.filter((x) => x.match.test(text)).map((x) => x.id)), province: a.province };
  });
  return { attractions: found, near };
}