import { PROVINCES } from "./map";
import { enabledLanguages, isLanguageCode, type LanguageCode, type Settings, type Trip } from "./model";
import { TRANSLATIONS } from "./translations";
import { MORE, MORE_LANGUAGES } from "./translations-more";


// Exact interface labels. Untranslated CMS content retains the original wording.
const en: Record<string, string> = {
  "ที่เที่ยวหยุดยาวกับ 4 ชุมชนภาคเหนือ สัมผัสวิถีชีวิตกลางธรรมชาติ":
    "Four communities in northern Thailand for a long weekend",
  "บรรยากาศสุดม่วนจากงาน “ฮอดอีสาน ฮอดบ้านเดื่อ”":
    "Scenes from Hod Isan, Hod Ban Duea",
  "ฮอดอีสานมาแล้วเด้อ!": "Hod Isan is here!",
  "Local Alike กับอีกก้าวแห่งความภาคภูมิใจ กับรางวัลเพื่อชุมชน":
    "A community award for Local Alike",
  ข้ามไปยังเนื้อหา: "Skip to content",
  จุดหมาย: "Destinations",
  ค้นหาทริป: "Find trips",
  รู้จักเรา: "About us",
  เรื่องเล่า: "Journal",
  ทริปกลุ่มและองค์กร: "Group travel",
  จองทริป: "Book a trip",
  หน้าแรก: "Home",
  ทริป: "Trips",
  แผนที่: "Map",
  เที่ยวกับเรา: "Travel with us",
  "เกี่ยวกับ Local Alike": "About Local Alike",
  โครงการ: "Projects",
  นโยบายและกฎหมาย: "Legal & Privacy",
  "นโยบายความเป็นส่วนตัว (PDPA)": "Privacy Policy (PDPA)",
  นโยบายคุกกี้: "Cookie Policy",
  "ไม่ขายข้อมูล / สิทธิความเป็นส่วนตัว": "Do Not Sell / Privacy Rights",
  ภาษา: "Language",
  ก่อนหน้า: "Previous",
  ถัดไป: "Next",
  "Open an existing profile": "Open an existing profile",

  อาหาร: "Food",
  สินค้า: "Local goods",
  พัฒนาชุมชน: "Community development",
  ผลลัพธ์: "Impact",
  เรื่องราว: "Our story",
  อัปเดต: "News",
  ติดต่อ: "Contact",
  "เที่ยวดี ชุมชนยั่งยืน": "Travel beyond the ordinary.",
  ภูมิภาค: "Region",
  ทั้งหมด: "All",
  วันเดินทาง: "Travel date",
  เที่ยวที่ไหนดี: "Explore by destination",
  ดูทุกทริป: "View all trips",
  ทริปแนะนำ: "Featured experiences",
  เริ่มต้น: "From",
  "รอบเดินทางเร็ว ๆ นี้": "Upcoming departures",
  "Private trip · ขอใบเสนอราคา": "Private trip · Get a quote",
  "ชื่อ / Name": "Full name",
  "ส่งคำขอ · Submit": "Submit request",
  "Corporate & CSR · ส่งบรีฟ": "Corporate &amp; CSR · Send a brief",
  "เลือกแบบที่ใช่ แล้วไปให้ถึงชุมชน": "Find your kind of adventure",
  ดูทริปทั้งหมด: "Explore all trips",
  เยือนชุมชนกับคนในพื้นที่: "Meet the communities",
  การท่องเที่ยวที่คืนกลับสู่ผู้คนและพื้นที่: "Travel with purpose",
  ดูผลลัพธ์ของเรา: "See our impact",
  "มากกว่าทริป คือการอยู่ กิน และโตไปด้วยกัน": "Local life beyond the journey",
  อ่านเรื่องราวของเรา: "Read our story",
  เรื่องเล่าจากชุมชน: "Stories from the road",
  อ่านทั้งหมด: "Read more",
  พันธมิตรของเรา: "Our partners",
  ตลาดหลักทรัพย์แห่งประเทศไทย: "Stock Exchange of Thailand",
  "อยากไปเที่ยว หรืออยากชวนเราไปทำงานด้วย": "Plan your next journey with us",
  กลับไปด้านบน: "Back to top",
  ทริปทั้งหมด: "Explore all trips",
  "ประสบการณ์ที่ออกแบบและนำเที่ยวโดยคนในชุมชน เลือกพื้นที่หรือรูปแบบที่สนใจ":
    "Choose a region or travel style to find experiences designed and led by local hosts.",
  ประเภท: "Trip type",
  ราคาเริ่มต้นสูงสุด: "Max starting price",
  ล้างตัวกรอง: "Clear filters",
  ยังไม่มีทริปในหมวดนี้: "No trips here yet.",
  "ไม่พบทริปที่ตรงกับการค้นหา ลองใช้คำอื่นหรือลดตัวกรอง":
    "No trips match your search. Try another word or remove a filter.",
  ต่อคน: "per person",
  ต่อการจอง: "per booking",
  "หลังชำระเงิน Stripe จะส่งใบเสร็จไปที่อีเมลของคุณ และทีมงานจะติดต่อกลับเพื่อยืนยันรายละเอียดการเดินทาง":
    "After you pay, Stripe emails your receipt and our team contacts you to confirm the trip details.",
  ดูราคาและวันเดินทาง: "See prices and dates",
  สอบถามราคา: "Request a price",
  สอบถาม: "Enquire",
  ราคา: "Price",
  ตัวเลือก: "Option",
  จำนวนผู้เดินทาง: "Travellers",
  "ชื่อ-นามสกุล": "Full name",
  อีเมล: "Email",
  เบอร์โทร: "Phone",
  "หมายเหตุถึงทีมงาน (ถ้ามี)": "Notes for the team (optional)",
  ราคารวม: "Total",
  "แสดงความสนใจ · Show your interest": "Show your interest",
  "ขอจอง · Request booking": "Request booking",
  จองและชำระเงิน: "Book and pay",
  "ยังไม่ต้องชำระเงิน · No payment now": "No payment now",
  "เลือกช่องทางชำระเงินได้ในหน้าถัดไป ชำระผ่าน Stripe อย่างปลอดภัย เราไม่เก็บข้อมูลบัตรของคุณ":
    "Choose how to pay on the next page. Pay securely with Stripe. We do not store card details.",
  จองทริปนี้: "Book this trip",
  ขอบคุณสำหรับการจอง: "Thank you for booking",
  หมายเลขการจองของคุณคือ: "Booking reference",
  ดูทริปอื่น: "Explore more trips",
  "ติดต่อทาง LINE": "Contact us on LINE",
  "สอบถามทาง LINE": "Ask on LINE",
  สอบถามทางอีเมล: "Email us",
  เที่ยวต่อในพื้นที่เดียวกัน: "More trips nearby",
  "รายละเอียดทริปกำลังจะมาเร็ว ๆ นี้": "Trip details are coming soon.",
  "เนื้อหาหน้านี้กำลังจะมาเร็ว ๆ นี้": "Coming soon",
  อัปเดตและเรื่องเล่า: "Travel journal",
  "ข่าว กิจกรรม และเรื่องราวจากชุมชนที่เราทำงานด้วย":
    "News, events and stories from our partner communities.",
  ยังไม่มีบทความ: "No articles yet",
  ไม่พบหน้านี้: "Page not found",
  หน้าที่คุณเปิดอาจถูกย้ายหรือยังไม่เผยแพร่:
    "This page may have moved or is not yet published.",
  กลับหน้าแรก: "Return home",
  "ชุมชน หรือกิจกรรม": "Community or activity",
  เมนู: "Menu",
  เส้นทาง: "Breadcrumb",
  "Local Alike หน้าแรก": "Local Alike home",
  เมนูหลัก: "Main navigation",
  "15 ปี": "15 years",
  "ทริปที่ออกแบบร่วมกับคนในชุมชน ทุกการเดินทางสร้างงาน รักษาวัฒนธรรม และพาคุณไปเจอเรื่องจริงของท้องถิ่น":
    "Explore Thailand with local hosts. Share a meal, learn a craft and discover the stories behind each place.",
  นักเดินทางนั่งหัวเราะกับคนในชุมชนท่ามกลางแมกไม้:
    "Travellers and local hosts laughing together under the trees",
  "582/27 ซอยโพธิ์ปั้น แยก 21 ดินแดง กรุงเทพฯ 10400":
    "582/27 Soi Pho Pan, Lane 21, Din Daeng, Bangkok 10400",
  ออกแบบทริปองค์กรและงานพัฒนาชุมชนกับเรา: "Bring your team into the community",
  "ทริป CSR ทีมบิลดิ้ง เวิร์กช็อป และโครงการพัฒนาการท่องเที่ยวโดยชุมชน จากประสบการณ์กว่า 15 ปี":
    "Plan a retreat, CSR project or workshop with our local partners.",
  ปรึกษาทีมงาน: "Talk to us",
  ชุมชนที่ได้รับการพัฒนาและปรับปรุงภูมิทัศน์:
    "Communities supported through development and landscape improvements",
  ชุมชนที่มีระบบจัดการขยะที่ดีขึ้น:
    "Communities with improved waste management",
  ของการทำงานเคียงข้างชุมชนทั่วประเทศ:
    "Working alongside communities across Thailand",
  เดินป่า: "Forest walks",
  งานคราฟต์และเวิร์กช็อป: "Craft workshops",
  อาหารท้องถิ่น: "Local food",
  ธรรมชาติและนิเวศ: "Nature escapes",
  ผจญภัย: "Adventure",
  จอยทัวร์: "Join a group",
  งานคราฟต์จากชุมชน: "Local crafts",
  "แบรนด์ไลฟ์สไตล์ที่พางานฝีมือชุมชน ตั้งแต่ผ้าทอมือถึงของขวัญที่มีเรื่องเล่า มาอยู่ในชีวิตประจำวัน":
    "Discover textiles and gifts made by community artisans.",
  รสมือท้องถิ่น: "Local flavours",
  "รสชาติท้องถิ่นแท้ ๆ ถึงโต๊ะคุณ เปลี่ยนภูมิปัญญาอาหารของชุมชนให้เป็นประสบการณ์บนโต๊ะอาหาร":
    "Bring local recipes to your table and support the people who cook them.",
  เรียนรู้และเติบโตไปด้วยกัน: "Learning together",
  "เวิร์กช็อป เครื่องมือ และหลักสูตรเสริมศักยภาพ สำหรับนักพัฒนาและชุมชนที่อยากเติบโตอย่างยั่งยืน":
    "Workshops and courses for communities and local development teams.",
  เริ่มจากคำถามเดียว: "It began with a question",
  "ทำไมคนต้องทิ้งบ้านเกิด เพื่อมาทำงานในกรุงเทพฯ?":
    "Why should people have to leave home to find work in Bangkok?",
  ชายสูงวัยและหญิงสาวนั่งทำร่มกระดาษด้วยกันในเพิงไม้:
    "Making paper umbrellas together",
  "คำถามนั้นคือจุดเริ่มต้นของ Local Alike กิจการเพื่อสังคมที่ช่วยให้ชุมชนเติบโตจากภายในผ่านการท่องเที่ยวโดยชุมชน เราทำงานเคียงข้างคนในพื้นที่ เปลี่ยนวัฒนธรรม ภูมิปัญญา และวิถีชีวิต ให้เป็นประสบการณ์เดินทางที่มีความหมาย":
    "Local Alike grew from that question. We work with communities to build travel experiences around their traditions, skills and daily lives.",
  "เมื่อชุมชนอยู่ดีได้ที่บ้าน การเดินทางก็เป็นมากกว่าทริป":
    "Tourism can help people earn a living close to home.",
  "ยังไม่ได้ชำระเงิน คุณสามารถจองใหม่ได้ทุกเมื่อ":
    "Payment was cancelled. You can book again.",
  "กรุณาตรวจสอบชื่อ อีเมล เบอร์โทร จำนวนคน และวันเดินทางอีกครั้ง":
    "Check your contact details, group size and travel date.",
  "รอบหรือตัวเลือกนี้ปิดรับจองแล้ว กรุณาเลือกใหม่":
    "This departure is closed. Choose another option.",
  "ขณะนี้มีผู้จองจำนวนมาก กรุณาลองใหม่ในอีกสักครู่":
    "Please try again shortly.",
  "ระบบชำระเงินยังไม่พร้อมใช้งาน กรุณาติดต่อเราทาง LINE หรืออีเมล":
    "Payment is unavailable. Please contact us on LINE or by email.",
  "ส่งข้อมูลการจองไม่สำเร็จ กรุณาลองใหม่":
    "Please try submitting your booking again.",
  "เกิดข้อผิดพลาด ยังไม่มีการตัดเงิน กรุณาลองใหม่หรือติดต่อเรา":
    "No payment was taken. Please try again or contact us.",
  "เมื่อระบบยืนยันการชำระเงินแล้ว Stripe จะส่งใบเสร็จไปที่อีเมลของคุณ และทีมงานจะติดต่อกลับเพื่อยืนยันรายละเอียดการเดินทาง":
    "Once payment is confirmed, Stripe will email your receipt and our team will contact you to confirm the trip details.",
  "ม.ค.": "Jan",
  "ก.พ.": "Feb",
  "มี.ค.": "Mar",
  "เม.ย.": "Apr",
  "พ.ค.": "May",
  "มิ.ย.": "Jun",
  "ก.ค.": "Jul",
  "ส.ค.": "Aug",
  "ก.ย.": "Sep",
  "ต.ค.": "Oct",
  "พ.ย.": "Nov",
  "ธ.ค.": "Dec",
};
const th: Record<string, string> = {
  "million THB": "ล้านบาท",
  communities: "ชุมชน",
  people: "คน",
  "Revenue distributed to communities from products and services.": "รายได้ที่กระจายสู่ชุมชนจากสินค้าและบริการ",
  "Have access to community tourism funds.": "เข้าถึงกองทุนท่องเที่ยวชุมชน",
  "Have acquired knowledge in tourism management across Thailand.": "ได้รับความรู้ด้านการจัดการท่องเที่ยวทั่วประเทศไทย",
  "Community funding received from credit and sponsorships.": "เงินทุนที่ชุมชนได้รับจากสินเชื่อและผู้สนับสนุน",
  "Have introduced cultural products.": "มีสินค้าทางวัฒนธรรมออกสู่ตลาด",
  "Have improved service skills.": "มีทักษะการบริการที่ดีขึ้น",
  ...Object.fromEntries(PROVINCES.map((p) => [p.en, p.th])),
  Central: "ภาคกลาง",
  North: "ภาคเหนือ",
  Northeast: "ภาคอีสาน",
  East: "ภาคตะวันออก",
  South: "ภาคใต้",
  "Group Tour": "ทัวร์แบบกลุ่ม",
  "Doi Tung Stargazing: A Night Under the Stars": "ดูดาวบนดอยตุง",
  "Chulabhorn Phatthana 9 Community-Based Tourism: Nature, Mist and Forest Adventure":
    "เที่ยวชุมชนจุฬาภรณ์พัฒนา 9 สัมผัสสายหมอกและผืนป่า",
  "Chiang Mai Soft Trekking &amp; Hmong Village Experience":
    "เชียงใหม่ เดินป่าเบา ๆ และเยือนหมู่บ้านม้ง",
  "Ban Chulabhorn Phatthana 12: From Jungle to Peace 3 Days 2 Nights":
    "บ้านจุฬาภรณ์พัฒนา 12 จากผืนป่าสู่ความสงบ 3 วัน 2 คืน",
  "Chiang Mai Hmong Village &amp; Traditional Cooking Experience":
    "เชียงใหม่ เยือนหมู่บ้านม้งและทำอาหารพื้นบ้าน",
  "Chiang Mai Waterfall Trek &amp; Karen Village Coffee Experience":
    "เชียงใหม่ เดินป่าสู่น้ำตกและชิมกาแฟหมู่บ้านกะเหรี่ยง",
  "Chiang Mai Eco-Farm, Thai Cooking &amp; Traditional Weaving Experience":
    "เชียงใหม่ เที่ยวฟาร์มเชิงนิเวศ ทำอาหารไทยและทอผ้า",
  "Chiang Mai Hmong Village Tour and Black Chicken Herbal Cooking":
    "เชียงใหม่ เยือนหมู่บ้านม้งและทำไก่ดำสมุนไพร",
  "Chiang Mai Tea Picking &amp; Waterfall Trekking Experience":
    "เชียงใหม่ เก็บใบชาและเดินป่าเที่ยวน้ำตก",
  "Chiang Rai Lahu Village Cooking &amp; Waterfall Experience":
    "เชียงราย ทำอาหารที่หมู่บ้านลาหู่และเที่ยวน้ำตก",
  "Chiang Rai Akha Village Cooking &amp; Cultural Experience":
    "เชียงราย ทำอาหารและเรียนรู้วัฒนธรรมอาข่า",
  "Bangkok Thai-Portuguese Heritage Walk &amp; Local Dinner":
    "กรุงเทพฯ เดินชมมรดกไทย–โปรตุเกสและกินมื้อเย็นกับคนท้องถิ่น",
  "Bangkok Chinatown Street Food, TukTuk Tour, Cultural Walk":
    "กรุงเทพฯ ชิมอาหารเยาวราช นั่งตุ๊กตุ๊กและเดินชมย่านเก่า",
  "Bangkok Night Walk &amp; Local Tuk-Tuk Adventure":
    "กรุงเทพฯ เดินเที่ยวกลางคืนและนั่งตุ๊กตุ๊ก",
  "Bangkok&#39;s Biggest Slum &amp; Local Life Experience":
    "กรุงเทพฯ เรียนรู้วิถีชีวิตชุมชนคลองเตย",
  "Our Story": "เรื่องราวของเรา",
  Impacts: "ผลลัพธ์",
  "Community Development": "พัฒนาชุมชน",
  Food: "อาหาร",
  Goods: "สินค้า",
  "Work with Us": "ร่วมงานกับเรา",
  "Contact Us": "ติดต่อเรา",
  "Join Tour": "จอยทัวร์",
  "Private Tour": "ทริปส่วนตัว",
  "Chiang Mai": "เชียงใหม่",
  "Chiang Rai": "เชียงราย",
  Bangkok: "กรุงเทพฯ",
  Options: "ตัวเลือก",
  "From Eco Tourism to Regenerative Tourism":
    "จากการท่องเที่ยวเชิงนิเวศสู่การท่องเที่ยวเชิงฟื้นฟู",
  "Announcing Our Sustainability Policy": "ประกาศนโยบายความยั่งยืน",
  "My trips": "ทริปของฉัน",
  "Travel date": "วันเดินทาง",
  Email: "อีเมล",
  Phone: "เบอร์โทร",
  Travellers: "ผู้เดินทาง",
  "Organization, goals and budget": "องค์กร เป้าหมายและงบประมาณ",
  "Destination, budget and special requests": "จุดหมาย งบประมาณและคำขอพิเศษ",
  "Explore Thailand": "เที่ยวไทย",
  "Featured experiences": "ทริปชุมชน",
  "Local encounters": "พบคนท้องถิ่น",
  "Travel journal": "บันทึกการเดินทาง",
  "Legal & Privacy": "นโยบายและกฎหมาย",
  "Privacy Policy (PDPA)": "นโยบายความเป็นส่วนตัว (PDPA)",
  "Cookie Policy": "นโยบายคุกกี้",
  "Do Not Sell / Privacy Rights": "ไม่ขายข้อมูล / สิทธิความเป็นส่วนตัว",
  "Open an existing profile": "เปิดโปรไฟล์เดิม",
  Connect: "เชื่อมต่อ",
  Language: "ภาษา",
  Menu: "เมนู",
};
/** Parse Accept-Language header and match against enabled languages (fallback: "en"). */
export function detectLanguage(acceptLanguage: string | null | undefined, settings?: Settings): LanguageCode {
  const allowed = new Set(enabledLanguages(settings).map((l) => l.code));
  if (acceptLanguage) {
    const prefs = acceptLanguage
      .split(",")
      .map((part) => {
        const [rawTag, ...params] = part.trim().split(";");
        const qParam = params.find((p) => p.trim().startsWith("q="));
        const q = qParam ? parseFloat(qParam.trim().slice(2)) : 1;
        return { tag: rawTag.trim().toLowerCase(), q: Number.isFinite(q) ? q : 0 };
      })
      .filter((p) => p.tag)
      .sort((a, b) => b.q - a.q);
    for (const { tag } of prefs) {
      const primary = tag.split("-")[0];
      const mapped = primary === "id" ? "ms" : primary;
      if (isLanguageCode(mapped) && allowed.has(mapped)) return mapped;
    }
  }
  return allowed.has("en") ? "en" : enabledLanguages(settings)[0].code;
}

/** Resolve active language: explicit ?lang= query -> saved cookie -> Accept-Language -> fallback ("en"). */
export function resolveLanguage(
  queryLang: string | null | undefined,
  cookieLang: string | null | undefined,
  acceptLanguage: string | null | undefined,
  settings?: Settings,
): LanguageCode {
  const allowed = new Set(enabledLanguages(settings).map((l) => l.code));
  const pick = (candidate: string | null | undefined) => {
    const clean = (candidate || "").trim().toLowerCase();
    return isLanguageCode(clean) && allowed.has(clean) ? clean : null;
  };
  return pick(queryLang) || pick(cookieLang) || detectLanguage(acceptLanguage, settings);
}

/** Return trip copy in the requested language, falling back to English when no translation exists. */
export function localizeTrip(trip: Trip, lang: LanguageCode): Trip {
  const direct = trip.translations?.[lang];
  const fallbackEn = trip.translations?.en;
  if (!direct && !fallbackEn) return trip;
  const pick = (field: "title" | "description" | "place" | "kind") =>
    (direct?.[field]?.trim() || fallbackEn?.[field]?.trim() || trip[field]);
  return {
    ...trip,
    title: pick("title"),
    description: pick("description"),
    place: pick("place"),
    kind: pick("kind"),
  };
}

export function localize(html: string, langOrThai: LanguageCode | boolean, settings?: Settings) {
  const lang: LanguageCode = typeof langOrThai === "boolean" ? (langOrThai ? "th" : "en") : langOrThai;
  const thai = lang === "th";
  const overrides = settings?.languages?.find((l) => l.code === lang)?.overrides;
  const dict = lang === "th" || lang === "en" ? null : TRANSLATIONS[lang];
  const more = lang === "th" || lang === "en" ? -1 : MORE_LANGUAGES.indexOf(lang);
  const known = (text: string) =>
    dict && Object.hasOwn(dict, text) ? dict[text] : more >= 0 && Object.hasOwn(MORE, text) ? MORE[text][more] : undefined;
  /** English to the chosen language: the whole text, then the same text with other numbers, then each " · " part. */
  const lookup = (text: string): string | undefined => {
    if (!dict) return undefined;
    const plain = text.replaceAll("&amp;", "&").replaceAll("&#39;", "'");
    const safe = (found: string) => found.replace(/&(?!amp;)/g, "&amp;");
    const whole = known(plain);
    if (whole !== undefined) return safe(whole);
    const numbers = plain.match(/\d[\d,]*/g);
    if (numbers) {
      const pattern = known(plain.replace(/\d[\d,]*/g, "#"));
      if (pattern !== undefined) { let at = 0; return safe(pattern.replace(/#/g, () => numbers[at++] ?? "")); }
    }
    if (!plain.includes(" · ")) return undefined;
    const parts = text.split(" · "), found = parts.map((part) => lookup(part));
    return found.some((part) => part !== undefined) ? parts.map((part, i) => found[i] ?? part).join(" · ") : undefined;
  };

  const translate = (value: string): string => {
    const key = value.trim();
    if (!key) return value;
    if (overrides && Object.hasOwn(overrides, key))
      return value.replace(key, () => overrides[key]);
    if (thai) {
      if (Object.hasOwn(th, key)) return value.replace(key, () => th[key]);
      return key.includes(" · ")
        ? value.split(" · ").map((part) => (Object.hasOwn(th, part) ? th[part] : part)).join(" · ")
        : value;
    }
    // Step 1: Thai source -> English canonical
    let enText = key;
    if (Object.hasOwn(en, key)) {
      enText = en[key];
    } else if (key.startsWith("Local Alike | ท่องเที่ยว")) {
      enText = "Local Alike | Community-based travel in Thailand";
    } else if (key.endsWith(" | Local Alike")) {
      const prefix = translate(key.slice(0, -14));
      return value.replace(key, () => prefix + " | Local Alike");
    } else {
      enText = key
        .replace(/^ทั้งหมด (\d+) ทริป/, "View all $1 trips")
        .replace(/^(\d+) ทริป$/, (_, n) => `${n} trip${n === "1" ? "" : "s"}`)
        .replace(/^ดูรูปที่ (\d+)$/, "View photo $1")
        .replace(
          /^เริ่มชำระเมื่อครบ (\d+) คน · No payment now$/,
          "Pay only when $1 travellers have joined.",
        );
    }
    // Step 2: English canonical -> target language (or overrides), fallback to English
    if (overrides && Object.hasOwn(overrides, enText))
      return value.replace(key, () => overrides[enText]);
    const found = lookup(enText);
    if (found !== undefined) return value.replace(key, () => found);
    return enText === key ? value : value.replace(key, () => enText);
  };

  return html.replace(
    /<script\b[^>]*>[\s\S]*?<\/script>|<[^>]+>|[^<]+/gi,
    (part) => {
      if (part.startsWith("<script")) return part;
      if (!part.startsWith("<")) return translate(part);
      return part.replace(
        /(aria-label|placeholder|alt|title)="([^"]*)"/g,
        (_, name, value) => `${name}="${translate(value)}"`,
      );
    },
  );
}
