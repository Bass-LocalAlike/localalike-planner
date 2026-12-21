// Places the team can take people to, with or without a set programme there.
// Pure data and functions, shared by the public pages, the Planner editor and tests.
import { namesFrom } from "./language-names";
import EXTRA_ATTRACTIONS from "./languages/attractions.json";
import { ATTRACTION_SEED } from "./attraction-seed";
import { PROVINCES, type Province } from "./map";
import type { Attraction, LanguageCode } from "./model";

type Category = { id: string; names: Record<LanguageCode, string>; also: string };
const cat = (id: string, names: string, also: string): Category => {
  // namesFrom adds the newer languages from language-names.ts; model.ts reads this file while it loads, so it cannot use LANGUAGE_CODES.
  return { id, names: namesFrom(names.split("|")) as Record<LanguageCode, string>, also };
};
/** Names in the order of CODES: th, en, ko, vi, ms, zh, ja, hi, ru. `also` holds other words people type. */
export const CATEGORIES: Category[] = [
  cat("nature", "ธรรมชาติ|Nature|자연|Thiên nhiên|Alam semula jadi|自然|自然|प्रकृति|Природа", "ป่า|forest|outdoors"),
  cat("water", "ทะเลสาบและแม่น้ำ|Lakes & rivers|호수와 강|Hồ và sông|Tasik & sungai|湖泊与河流|湖と川|झीलें और नदियाँ|Озёра и реки", "ล่องเรือ|บึง|หนอง|boat|lake|river|wetland"),
  cat("waterfall", "น้ำตก|Waterfalls|폭포|Thác nước|Air terjun|瀑布|滝|झरने|Водопады", "waterfall|เล่นน้ำ"),
  cat("sea", "ทะเลและเกาะ|Beaches & islands|해변과 섬|Biển và đảo|Pantai & pulau|海滩与海岛|ビーチと島|समुद्र तट और द्वीप|Пляжи и острова", "ชายหาด|beach|island|diving|snorkel"),
  cat("mountain", "ภูเขาและจุดชมวิว|Mountains & viewpoints|산과 전망대|Núi và điểm ngắm cảnh|Gunung & tempat pemandangan|山与观景点|山と展望台|पहाड़ और व्यू पॉइंट|Горы и смотровые", "ดอย|ทะเลหมอก|mountain|viewpoint|mist"),
  cat("seasonal", "ดอกไม้และฤดูกาล|Flowers & seasons|꽃과 계절|Hoa theo mùa|Bunga & musim|花季|花と季節|फूल और मौसम|Цветы и сезоны", "ทุ่งดอกไม้|flower|bloom|season"),
  cat("wildlife", "สัตว์ป่าและดูนก|Wildlife & birds|야생동물과 새|Động vật và chim|Hidupan liar & burung|野生动物与观鸟|野生動物と野鳥|वन्यजीव और पक्षी|Животные и птицы", "ดูนก|อุทยาน|bird|national park"),
  cat("temple", "วัด|Temples|사원|Chùa|Kuil|寺庙|寺院|मंदिर|Храмы", "ไหว้พระ|temple|wat"),
  cat("history", "ประวัติศาสตร์และพิพิธภัณฑ์|History & museums|역사와 박물관|Lịch sử và bảo tàng|Sejarah & muzium|历史与博物馆|歴史と博物館|इतिहास और संग्रहालय|История и музеи", "โบราณสถาน|เมืองเก่า|museum|heritage|ruins|old town"),
  cat("culture", "วัฒนธรรมและชุมชน|Culture & villages|문화와 마을|Văn hóa và làng bản|Budaya & kampung|文化与村落|文化と村|संस्कृति और गाँव|Культура и деревни", "วิถีชีวิต|หมู่บ้าน|culture|village"),
  cat("market", "ตลาดและของกิน|Markets & food|시장과 음식|Chợ và ẩm thực|Pasar & makanan|市场与美食|市場とグルメ|बाज़ार और भोजन|Рынки и еда", "ตลาดน้ำ|ถนนคนเดิน|market|food|street food"),
];
export const categoriesOf = (a: Pick<Attraction, "categories">) => CATEGORIES.filter((c) => a.categories.includes(c.id));
export const provinceById = (id: string): Province | undefined => PROVINCES.find((p) => p.id === id);
export const attractionPath = (a: Pick<Attraction, "slug">) => `/attractions/${a.slug}`;

type Shipped = { title: string; bestTime: string; excerpt: string; body: string };
/** Translations into the newer languages ship with the code. They are used only while the English page is still the text they were made from. */
function shippedTranslation(a: Attraction, lang: LanguageCode): Shipped | undefined {
  const seed = ATTRACTION_SEED.find((s) => s.slug === a.slug);
  if (!seed || seed.excerpt !== a.excerpt || seed.title !== a.title) return undefined;
  return (EXTRA_ATTRACTIONS as Record<string, Record<string, Shipped>>)[a.slug]?.[lang];
}

/** The page in the language being read; anything not translated stays in the language it was written in. */
export function localizeAttraction(a: Attraction, lang: LanguageCode): Attraction {
  const own = a.translations?.[lang] || shippedTranslation(a, lang), en = a.translations?.en;
  if (!own && !en) return a;
  const body = own?.body || en?.body;
  return {
    ...a,
    title: own?.title || en?.title || a.title,
    excerpt: own?.excerpt || en?.excerpt || a.excerpt,
    bestTime: own?.bestTime || en?.bestTime || a.bestTime,
    // A translated page is one text followed by the photos of the original.
    sections: body ? [[{ type: "text", text: body }], a.sections.flat().filter((b) => b.type === "image")].filter((s) => s.length) as Attraction["sections"] : a.sections,
  };
}
