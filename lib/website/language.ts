import { PROVINCES } from "./map";
/** Wording saved by staff goes into the page as text. */
const plain = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
import { enabledLanguages, isLanguageCode, type LanguageCode, type Settings, type Trip } from "./model";
import { TRANSLATIONS } from "./translations";
import { MORE, MORE_LANGUAGES } from "./translations-more";
import { WHOLE_WORDS } from "./thai-words";
import { contentText } from "./translations-content";
import { FROM_THAI, PAGES, PAGE_LANGUAGES } from "./translations-pages";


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
  ประสบการณ์และสินค้า: "Travel with us",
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
  เรื่องเล่าจากชุมชน: "Community stories",
  ข่าวและรางวัล: "News and awards",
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
  "ไม่พบประสบการณ์ที่ตรงกับการค้นหา ลองใช้คำอื่นหรือลดตัวกรอง":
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
  แชทกับเรา: "Chat with us",
  "ทีมงานจะตอบในแชทนี้": "Our team replies in this chat.",
  ปิดแชท: "Close chat",
  ข้อความ: "Messages",
  "อีเมลหรือเบอร์โทร (ถ้ามี)": "Email or phone (optional)",
  พิมพ์ข้อความ: "Write a message",
  ส่ง: "Send",
  "ส่งไม่สำเร็จ กรุณาลองใหม่": "Not sent. Please try again.",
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
  เมนู: "Menu",
  เส้นทาง: "Breadcrumb",
  "Local Alike หน้าแรก": "Local Alike home",
  เมนูหลัก: "Main navigation",
  "15 ปี": "15 years",
  "ประสบการณ์ที่ออกแบบร่วมกับคนในชุมชน ทุกการเดินทางสร้างงาน รักษาวัฒนธรรม และพาคุณไปเจอเรื่องจริงของท้องถิ่น":
    "Explore Thailand with local hosts. Share a meal, learn a craft and discover the stories behind each place.",
  นักเดินทางนั่งหัวเราะกับคนในชุมชนท่ามกลางแมกไม้:
    "Travellers and local hosts laughing together under the trees",
  "22/204 ถนนมอเตอร์เวย์ แขวงประเวศ เขตประเวศ กรุงเทพมหานคร 10250":
    "22/204 Motorway Road, Prawet, Bangkok 10250",
  ที่อยู่ส่งเอกสาร: "Mailing address",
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
  เที่ยวร่วมกลุ่ม: "Join a group",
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
  "กรุณาตรวจสอบข้อมูลที่กรอก จำนวนคน และวันเดินทางอีกครั้ง":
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
  // Account menu (mega-menu.ts)
  "Invite friends, earn points": "ชวนเพื่อน รับคะแนน",
  "Your friend gets points to use on their first booking. You get points when they travel.": "เพื่อนได้คะแนนไว้ใช้ในการจองครั้งแรก คุณได้คะแนนเมื่อเพื่อนเดินทาง",
  "Profile": "โปรไฟล์",
  "Name, sign-in and contact": "ชื่อ การเข้าสู่ระบบ และข้อมูลติดต่อ",
  "My trips & orders": "ทริปและคำสั่งซื้อของฉัน",
  "Bookings and product orders": "การจองทริปและสินค้า",
  "To review": "รอรีวิว",
  "Trips waiting for your review": "ทริปที่รอรีวิวจากคุณ",
  "My rewards": "รางวัลของฉัน",
  "Coupons you can use now": "คูปองที่ใช้ได้ตอนนี้",
  "Points": "คะแนน",
  "Balance and history": "ยอดคงเหลือและประวัติ",
  "My missions": "ภารกิจของฉัน",
  "Complete missions, earn points": "ทำภารกิจ รับคะแนน",
  "Affiliate": "พันธมิตร",
  "Earn money sharing Local Alike": "แชร์ Local Alike แล้วรับรายได้",
  "Traveller info": "ข้อมูลผู้เดินทาง",
  "Saved traveller details": "ข้อมูลผู้เดินทางที่บันทึกไว้",
  "Settings & help": "การตั้งค่าและความช่วยเหลือ",
  "Preferences, help center and contact us": "การตั้งค่า ศูนย์ช่วยเหลือ และติดต่อเรา",
  "My account": "บัญชีของฉัน",
  // Main menu (mega-menu.ts)
  Travel: "ท่องเที่ยว",
  "For Organizations": "สำหรับองค์กร",
  "Local Products": "สินค้าชุมชน",
  Journal: "เรื่องเล่า",
  "About Us": "เกี่ยวกับเรา",
  "Main menu": "เมนูหลัก",
  Destinations: "จุดหมาย",
  Experiences: "ประสบการณ์",
  "View all": "ดูทั้งหมด",
  "How would you like to travel?": "อยากเที่ยวแบบไหน",
  "Coupon or points": "คูปองหรือคะแนน",
  "Coupon code": "รหัสคูปอง",
  "Use my points": "ใช้คะแนนของฉัน",
  "That coupon can't be used on this booking. Check the code or remove it. Nothing has been charged.": "ใช้คูปองนี้กับการจองนี้ไม่ได้ กรุณาตรวจสอบรหัสหรือนำออก ยังไม่มีการตัดเงิน",
  "Your points couldn't be used on this booking. Remove them or try again. Nothing has been charged.": "ใช้คะแนนกับการจองนี้ไม่ได้ กรุณานำออกหรือลองใหม่ ยังไม่มีการตัดเงิน",
  "Pick from programs": "เลือกจากโปรแกรม",
  "Ready-made trips. Book and pay online.": "ทริปพร้อมเที่ยว จองและชำระเงินออนไลน์",
  "Personalized for you": "ออกแบบเพื่อคุณ",
  "Travel with others": "เที่ยวกับเพื่อนใหม่",
  "Join a tour. It goes ahead once enough people sign up.": "ร่วมทัวร์ ออกเดินทางเมื่อมีผู้สมัครครบ",
  "Travel as a team": "เที่ยวแบบทีม",
  "Friends, family or colleagues on your own private trip.": "เพื่อน ครอบครัว หรือเพื่อนร่วมงาน ในทริปส่วนตัวของคุณ",
  "Popular": "ยอดนิยม",
  "Best": "ดีที่สุด",
  "Team": "ทีม",
  "Personalized trip": "ทริปออกแบบเอง",
  "Standard trip": "ทริปตามโปรแกรม",
  "Pick a program, book and pay online.": "เลือกโปรแกรม จองและชำระเงินออนไลน์",
  "Join tour": "ร่วมกลุ่มกับคนอื่น",
  "Travel with others. It goes ahead once the group is big enough.": "เที่ยวไปกับคนอื่น ทริปออกเดินทางเมื่อครบจำนวน",
  "Private tour": "ทริปส่วนตัว",
  "Tell us your plan. We send a custom itinerary and quotation.": "บอกแผนของคุณ เราส่งโปรแกรมและใบเสนอราคาให้",
  "All experiences": "ประสบการณ์ทั้งหมด",
  Map: "แผนที่",
  "Trips for": "ทริปสำหรับ",
  "Corporate & team building": "องค์กรและทีมบิลดิ้ง",
  "CSR & community programs": "CSR และโครงการเพื่อชุมชน",
  "Education & study trips": "การศึกษาและดูงาน",
  "Government & funded projects": "โครงการภาครัฐและทุนสนับสนุน",
  "Work with us": "ทำงานร่วมกับเรา",
  "Request a proposal": "ขอข้อเสนอโครงการ",
  "Share your goals, group size and budget.": "บอกเป้าหมาย ขนาดกลุ่มและงบประมาณ",
  "Community development": "พัฒนาชุมชน",
  "Programs that build community skills and income.": "โครงการเสริมทักษะและรายได้ให้ชุมชน",
  "Our impacts": "ผลลัพธ์ของเรา",
  "What trips have changed for communities.": "สิ่งที่การท่องเที่ยวเปลี่ยนแปลงให้ชุมชน",
  "Corporate gifts": "ของขวัญองค์กร",
  "Community-made gifts for teams and partners.": "ของขวัญฝีมือชุมชนสำหรับทีมและพันธมิตร",
  "Shop all Local Aroi": "ดูสินค้า Local Aroi ทั้งหมด",
  "Shop all Local Alot": "ดูสินค้า Local Alot ทั้งหมด",
  "Made by the communities we travel with": "ผลิตโดยชุมชนที่เราร่วมเดินทางด้วย",
  "Gift sets": "ชุดของขวัญ",
  "Ready-made sets from both brands.": "ชุดสำเร็จจากทั้งสองแบรนด์",
  "Add to your trip": "เพิ่มในทริปของคุณ",
  "Products handed to you on your tour.": "รับสินค้าระหว่างทริป",
  "Meet the makers": "รู้จักผู้ผลิต",
  "The people behind each product.": "ผู้คนเบื้องหลังสินค้าแต่ละชิ้น",
  "Gifts for teams, events and partners.": "ของขวัญสำหรับทีม งานอีเวนต์และพันธมิตร",
  Read: "อ่าน",
  "All stories": "เรื่องเล่าทั้งหมด",
  "What travellers say": "เสียงจากนักเดินทาง",
  "News & awards": "ข่าวและรางวัล",
  Latest: "ล่าสุด",
  "About us": "เกี่ยวกับเรา",
  "Our journey": "เส้นทางของเรา",
  "How Local Alike began.": "จุดเริ่มต้นของ Local Alike",
  "Income and change in communities.": "รายได้และการเปลี่ยนแปลงในชุมชน",
  "Founder & team": "ผู้ก่อตั้งและทีมงาน",
  "The people who run Local Alike.": "ทีมงานเบื้องหลัง Local Alike",
  "Press and recognition.": "ข่าวและการยอมรับ",
  "Community support": "สนับสนุนชุมชน",
  "For developers": "สำหรับนักพัฒนา",
  "Ways to support community work.": "ร่วมสนับสนุนงานของชุมชน",
  Communities: "ชุมชน",
  Partners: "พันธมิตร",
  "Our development": "งานพัฒนาของเรา",
  Contact: "ติดต่อ",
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
  "Group Tour": "ไปเป็นกลุ่ม",
  "Show your interest": "แสดงความสนใจ",
  "Submit request": "ส่งคำขอ",
  "Pay only when # travellers have joined.": "เริ่มชำระเมื่อครบ # คน ตอนนี้ยังไม่ต้องจ่าย",
  "Request booking": "ส่งคำขอจอง",
  "No payment now": "ยังไม่ต้องชำระเงิน",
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
  "Join Tour": "ร่วมกลุ่มกับคนอื่น",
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
  "Featured experiences": "ประสบการณ์แนะนำ",
  "Local encounters": "พบคนท้องถิ่น",
  "Travel journal": "บันทึกการเดินทาง",
  "Legal & Privacy": "นโยบายและกฎหมาย",
  "Privacy Policy (PDPA)": "นโยบายความเป็นส่วนตัว (PDPA)",
  "Cookie Policy": "นโยบายคุกกี้",
  "Do Not Sell / Privacy Rights": "ไม่ขายข้อมูล / สิทธิความเป็นส่วนตัว",
  "Open an existing profile": "เปิดโปรไฟล์เดิม",
  Connect: "เชื่อมต่อ",
  "Contact HR": "ติดต่อฝ่ายบุคคล",
  Regenerative: "เชิงฟื้นฟู",
  "Contact Local Alike · Get in touch": "ติดต่อ Local Alike · พูดคุยกับเรา",
  "Let’s connect.": "มาคุยกัน",
  "Whether you’re planning a journey, looking to Collaborate with Us, or simply want to learn more about Local Alike, we’d love to hear from you.": "ไม่ว่าจะกำลังวางแผนเดินทาง อยากร่วมงานกับเรา หรือแค่อยากรู้จัก Local Alike ให้มากขึ้น เรายินดีรับฟังคุณเสมอ",
  "Email Booking@localalike.com": "อีเมล Booking@localalike.com",
  "Office Mobile 064 559 8636": "โทร 064 559 8636",
  "Our Offices": "สำนักงานของเรา",
  "Tax Invoice Address": "ที่อยู่ออกใบกำกับภาษี",
  "Mailing Address": "ที่อยู่ส่งเอกสาร",
  "Local Alike Co.,Ltd. (Head Office)": "บริษัท โลเคิล อไลค์ จำกัด (สำนักงานใหญ่)",
  "Follow the journey": "ติดตามการเดินทาง",
  "Discover stories, people, places and experiences from the Local Alike community.": "พบเรื่องราว ผู้คน สถานที่ และประสบการณ์จากชุมชนของ Local Alike",
  "Collaborate with Us": "ร่วมมือกับเรา",
  "Create meaningful experiences together.": "มาสร้างประสบการณ์ที่มีความหมายด้วยกัน",
  "We work with people, organizations and partners who believe in creating positive change through responsible and meaningful travel experiences.": "เราทำงานกับผู้คน องค์กร และพาร์ตเนอร์ที่เชื่อในการสร้างการเปลี่ยนแปลงที่ดี ผ่านการเดินทางที่รับผิดชอบและมีความหมาย",
  "Local Alike with Climate Actions": "Local Alike กับการลงมือเพื่อสภาพภูมิอากาศ",
  "Tourism that gives back to people and place.": "การท่องเที่ยวที่คืนกลับสู่ผู้คนและพื้นที่",
  "Local Alike works with communities to strengthen local livelihoods, improve destinations, and develop regenerative tourism that creates measurable benefits for culture, community, and the environment.": "Local Alike ทำงานร่วมกับชุมชนเพื่อเสริมความเข้มแข็งของอาชีพในท้องถิ่น ปรับปรุงพื้นที่ท่องเที่ยว และพัฒนาการท่องเที่ยวเชิงฟื้นฟูที่สร้างประโยชน์ซึ่งวัดผลได้ต่อวัฒนธรรม ชุมชน และสิ่งแวดล้อม",
  "Communities have undergone landscape development and improvements.": "ชุมชนได้รับการพัฒนาและปรับปรุงภูมิทัศน์",
  "Communities have implemented better waste-management systems.": "ชุมชนมีระบบจัดการขยะที่ดีขึ้น",
  "Tourism designed to leave communities and destinations stronger than before.": "การท่องเที่ยวที่ออกแบบให้ชุมชนและพื้นที่เข้มแข็งกว่าเดิม",
  "Behind the journeys": "เบื้องหลังการเดินทาง",
  "Curious what else we&#39;ve created?": "อยากรู้ไหมว่าเราสร้างอะไรไว้อีกบ้าง",
  "Meet the people behind Local Alike — the curious minds creating meaningful journeys with communities across Thailand and beyond.": "พบกับคนเบื้องหลัง Local Alike กลุ่มคนช่างสงสัยที่ร่วมสร้างการเดินทางที่มีความหมายกับชุมชนทั่วไทยและที่อื่น ๆ",
  "Life at Local Alike": "ชีวิตการทำงานที่ Local Alike",
  "Work that goes somewhere.": "งานที่พาเราไปได้ไกล",
  "At Local Alike, we believe work should be more than a job. It should be an opportunity to create something meaningful.": "ที่ Local Alike เราเชื่อว่างานควรเป็นมากกว่าอาชีพ และควรเป็นโอกาสให้ได้สร้างสิ่งที่มีความหมาย",
  "We bring together people who care about travel, communities, creativity and positive change. Together, we create experiences that connect travellers with local communities while helping destinations thrive.": "เรารวมคนที่ใส่ใจเรื่องการเดินทาง ชุมชน ความคิดสร้างสรรค์ และการเปลี่ยนแปลงที่ดี มาร่วมกันสร้างประสบการณ์ที่เชื่อมนักเดินทางกับชุมชน และช่วยให้พื้นที่นั้นเติบโต",
  "You don&#39;t need to have all the answers. You just need curiosity, courage and a willingness to learn.": "คุณไม่จำเป็นต้องมีคำตอบทุกอย่าง ขอแค่มีความสงสัย ความกล้า และพร้อมจะเรียนรู้",
  "What we believe": "สิ่งที่เราเชื่อ",
  "Bring your whole self. Leave a positive impact.": "เป็นตัวเองให้เต็มที่ แล้วฝากผลลัพธ์ดี ๆ ไว้",
  "Stay Curious": "ช่างสงสัยอยู่เสมอ",
  "Ask questions, explore new perspectives and keep learning from the people and places around us.": "ตั้งคำถาม เปิดมุมมองใหม่ และเรียนรู้จากผู้คนและสถานที่รอบตัว",
  "People First": "คนมาก่อน",
  "Communities are at the heart of everything we do. We listen first and design with people, not just for them.": "ชุมชนคือหัวใจของทุกสิ่งที่เราทำ เราฟังก่อน และออกแบบร่วมกับผู้คน ไม่ใช่แค่ออกแบบให้",
  "Make It Matter": "ทำให้มีความหมาย",
  "We focus on meaningful outcomes and believe business can be a force for positive change.": "เรามุ่งที่ผลลัพธ์ที่มีความหมาย และเชื่อว่าธุรกิจเป็นแรงสร้างการเปลี่ยนแปลงที่ดีได้",
  "Think Boldly": "กล้าคิด",
  "Challenge assumptions, experiment with ideas and don&#39;t be afraid to try a different path.": "ท้าทายความเชื่อเดิม ทดลองไอเดีย และไม่กลัวที่จะลองเส้นทางที่ต่างออกไป",
  "Grow Together": "เติบโตไปด้วยกัน",
  "Share knowledge, support one another and celebrate progress as a team.": "แบ่งปันความรู้ ช่วยเหลือกัน และฉลองความก้าวหน้าเป็นทีม",
  "Keep It Human": "ใส่ใจความเป็นมนุษย์",
  "Empathy, honesty and kindness matter just as much as strategy, technology and results.": "ความเข้าใจ ความซื่อสัตย์ และความใจดี สำคัญไม่แพ้กลยุทธ์ เทคโนโลยี และผลลัพธ์",
  "Your next journey": "การเดินทางครั้งต่อไปของคุณ",
  "Ready to create something meaningful?": "พร้อมสร้างสิ่งที่มีความหมายหรือยัง",
  "Whether you simply want to introduce yourself, we&#39;d love to hear from you. HR@localalike.com": "แค่อยากแนะนำตัวก็ได้ เรายินดีรับฟังคุณเสมอ HR@localalike.com",
  Language: "ภาษา",
  Menu: "เมนู",
};
// The project, careers, impact and contact pages keep their wording in one table for every language.
Object.assign(en, FROM_THAI);
for (const [text, row] of Object.entries(PAGES)) if (row[0]) th[text.replaceAll("'", "&#39;")] ??= row[0];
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
      // Old and regional tags browsers still send.
      const mapped = ({ nb: "no", nn: "no", iw: "he", in: "id" } as Record<string, string>)[primary] ?? primary;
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
    dict && Object.hasOwn(dict, text) ? dict[text] : more >= 0 && Object.hasOwn(MORE, text) ? MORE[text][more] : Object.hasOwn(PAGES, text) ? PAGES[text][PAGE_LANGUAGES.indexOf(lang)] : undefined;
  /** English to the chosen language: the whole text, then the same text with other numbers, then each " · " part. */
  const lookup = (text: string): string | undefined => {
    if (!dict) return undefined;
    const plain = text.replaceAll("&amp;", "&").replaceAll("&#39;", "'");
    const safe = (found: string) => found.replace(/&(?!amp;)/g, "&amp;");
    const whole = known(plain);
    if (whole !== undefined) return safe(whole);
    // "#" stands for a number; a rate such as 7.5% counts as one.
    for (const number of [/\d[\d,]*/g, /\d[\d,]*(?:\.\d+)?/g]) {
      const numbers = plain.match(number);
      if (!numbers) break;
      const pattern = known(plain.replace(number, "#"));
      if (pattern !== undefined) { let at = 0; return safe(pattern.replace(/#/g, () => numbers[at++] ?? "")); }
    }
    const copy = contentText(text, lang);
    if (copy !== undefined) return copy;
    if (!plain.includes(" · ")) return undefined;
    const parts = text.split(" · "), found = parts.map((part) => lookup(part));
    return found.some((part) => part !== undefined) ? parts.map((part, i) => found[i] ?? part).join(" · ") : undefined;
  };

  const translate = (value: string): string => {
    const key = value.trim();
    if (!key) return value;
    if (overrides && Object.hasOwn(overrides, key))
      return value.replace(key, () => plain(overrides[key]));
    if (thai) {
      if (Object.hasOwn(th, key)) return value.replace(key, () => th[key]);
      // Page text holds "&" as "&amp;".
      const unescaped = key.replaceAll("&amp;", "&");
      if (unescaped !== key && Object.hasOwn(th, unescaped)) return value.replace(key, () => th[unescaped].replace(/&(?!amp;)/g, "&amp;"));
      const inThai = (part: string) => {
        if (Object.hasOwn(th, part)) return th[part];
        const numbers = part.match(/\d[\d,]*/g), shape = part.replace(/\d[\d,]*/g, "#");
        if (!numbers || !Object.hasOwn(th, shape)) return contentText(part, "th") ?? part;
        let at = 0;
        return th[shape].replace(/#/g, () => numbers[at++] ?? "");
      };
      const copy = contentText(key, "th");
      if (copy !== undefined) return value.replace(key, () => copy);
      if (key.endsWith(" | Local Alike")) return value.replace(key, () => translate(key.slice(0, -14)) + " | Local Alike");
      return value.replace(key, () => key.split(" · ").map(inThai).join(" · "));
    }
    // Step 1: Thai source -> English canonical
    let enText = key;
    if (Object.hasOwn(en, key)) {
      enText = en[key];
    } else if (key.startsWith("Local Alike | ท่องเที่ยว")) {
      enText = "Local Alike | Community-based travel in Thailand";
    } else if (contentText(key, "en") !== undefined) {
      enText = contentText(key, "en")!;
    } else if (key.endsWith(" | Local Alike")) {
      const prefix = translate(key.slice(0, -14));
      return value.replace(key, () => prefix + " | Local Alike");
    } else {
      enText = key
        .replace(/^ทั้งหมด (\d+) ทริป/, "View all $1 trips")
        .replace(/^(\d+) ทริป$/, (_, n) => `${n} trip${n === "1" ? "" : "s"}`)
        .replace(/^ดูรูปที่ (\d+)$/, "View photo $1")
        .replace(/^จะตอบกลับภายใน (\d+) (นาที|ชั่วโมง)$/, (_, n, unit) => `We reply within ${n} ${unit === "นาที" ? "minute" : "hour"}${n === "1" ? "" : "s"}`)
        .replace(
          /^เริ่มชำระเมื่อครบ (\d+) คน · No payment now$/,
          "Pay only when $1 travellers have joined.",
        );
    }
    // Step 2: English canonical -> target language (or overrides), fallback to English
    if (overrides && Object.hasOwn(overrides, enText))
      return value.replace(key, () => plain(overrides[enText]));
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

const LETTER = /[\u0e01-\u0e2e\u0e40-\u0e44]/;
/** Keeps those words on one line. Only visible text changes; attributes, scripts and plain-text elements stay as they are. */
export function keepThaiWords(html: string) {
  let inside = "";
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<[^>]+>|[^<]+/gi, (part) => {
    if (part.startsWith("<script")) return part;
    if (part.startsWith("<")) {
      const tag = /^<(\/?)(title|option|textarea|text|style)\b/i.exec(part);
      if (tag) inside = tag[1] ? "" : tag[2];
      return part;
    }
    if (inside) return part;
    const kept = part.replace(/ ๆ/g, "\u00a0ๆ").replace(WHOLE_WORDS, (word, at: number) => `<la-w>${word}</la-w>${LETTER.test(part[at + word.length] || "") ? "<wbr>" : ""}`);
    // Own element names: no span rule applies, and the outer one keeps a button label a single flex item.
    return kept === part ? part : `<la-t>${kept}</la-t>`;
  });
}