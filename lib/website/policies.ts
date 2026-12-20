// Legal & compliance policy pages for Local Alike:
// Privacy Policy & PDPA (Thailand B.E. 2562), Cookie Policy,
// and Do Not Sell / US (CCPA/CPRA) / EU (GDPR) / International Privacy Rights.
import type { LanguageCode, Settings } from "./model";

export type PolicySlug = "privacy-policy" | "cookie-policy" | "do-not-sell";

export const POLICY_ALIASES: Record<string, PolicySlug> = {
  "privacy-policy": "privacy-policy",
  privacy: "privacy-policy",
  "cookie-policy": "cookie-policy",
  cookies: "cookie-policy",
  "do-not-sell": "do-not-sell",
  "privacy-rights": "do-not-sell",
};

export type PolicySection = {
  /** Link target, when another page points straight at this section. */
  id?: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
};

export type PolicyDoc = {
  slug: PolicySlug;
  eyebrow: string;
  title: string;
  updated: string;
  summary: string;
  sections: PolicySection[];
};

export function getPolicyDoc(slug: PolicySlug, lang: LanguageCode, contact: Settings["contact"]): PolicyDoc {
  const email = contact.email || "booking@localalike.com";
  const address = contact.address || "582/27 Pho Pan Alley, Lane 21, Din Daeng, Bangkok 10400, Thailand";
  const isThai = lang === "th";

  if (slug === "privacy-policy") {
    if (isThai) {
      return {
        slug,
        eyebrow: "นโยบายและกฎหมาย",
        title: "นโยบายความเป็นส่วนตัว (PDPA)",
        updated: "อัปเดตล่าสุด: ธันวาคม 2569",
        summary: "บริษัท โลเคิล อไลค์ จำกัด ให้ความสำคัญกับการคุ้มครองข้อมูลส่วนบุคคลของคุณตามพระราชบัญญัติคุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA) และมาตรฐานสากล",
        sections: [
          {
            heading: "1. ผู้ควบคุมข้อมูลส่วนบุคคล",
            paragraphs: [
              `บริษัท โลเคิล อไลค์ จำกัด (Local Alike Co., Ltd.) ที่อยู่ ${address} อีเมลติดต่อ ${email} ทำหน้าที่เป็นผู้ควบคุมข้อมูลส่วนบุคคลสำหรับการจองทริป การขอใบเสนอราคา และการให้บริการผ่านเว็บไซต์นี้`,
            ],
          },
          {
            heading: "2. ข้อมูลส่วนบุคคลที่เราเก็บรวบรวม",
            paragraphs: ["เราเก็บเฉพาะข้อมูลที่จำเป็นต่อการออกแบบและให้บริการการเดินทางอย่างปลอดภัยและราบรื่น ได้แก่:"],
            bullets: [
              "ข้อมูลระบุตัวตนและข้อมูลติดต่อ: ชื่อ-นามสกุล อีเมล หมายเลขโทรศัพท์ และข้อกำหนดพิเศษด้านอาหารหรือสุขภาพที่คุณแจ้ง",
              "ข้อมูลผู้เดินทางหลังชำระเงิน: ชื่อ-นามสกุลตามพาสปอร์ตของผู้เดินทางทุกคน อาหารที่แพ้ และข้อมูลสุขภาพ (ถ้ามี) ใช้กับไกด์และประกันการเดินทางของทริปนั้นเท่านั้น ลบได้เองจนถึงวันก่อนเดินทาง หรือแจ้งทีมงานให้ลบได้ทุกเมื่อ",
              "ข้อมูลการจองและการเดินทาง: รายละเอียดทริป วันเดินทาง จำนวนผู้เดินทาง หมายเลขการจอง และประวัติคำขอในหน้าทริปของฉัน",
              "การเข้าสู่ระบบด้วย Google (ต้องใช้เมื่อจองและชำระเงิน และเมื่อเปิดหน้าทริปของฉัน): ชื่อ อีเมล และรหัสบัญชี Google เราไม่ได้รับรหัสผ่าน และยกเลิกการเชื่อมบัญชีได้ในหน้าทริปของฉัน",
              "ข้อความแชท: ชื่อ ช่องทางติดต่อที่คุณให้ไว้ และข้อความที่คุณส่งถึงทีมงานผ่านแชทบนเว็บไซต์",
              "ข้อมูลการชำระเงิน: ประมวลผลผ่านผู้ให้บริการชำระเงินที่ได้รับมาตรฐานความปลอดภัย (Stripe) โดยเว็บไซต์ของเราไม่จัดเก็บหมายเลขบัตรเครดิตหรือรหัส CVV ของคุณ",
              "ข้อมูลทางเทคนิค: ค่าภาษาที่เลือก คุกกี้ที่จำเป็นต่อการใช้งาน และบันทึกความปลอดภัยของระบบ",
            ],
          },
          {
            heading: "3. ฐานทางกฎหมายและวัตถุประสงค์ในการประมวลผล (PDPA)",
            paragraphs: ["เราประมวลผลข้อมูลของคุณภายใต้ฐานทางกฎหมายตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 ดังนี้:"],
            bullets: [
              "ฐานสัญญา (Contract): เพื่อดำเนินการจองทริป ยืนยันรอบเดินทาง ประสานงานกับชุมชนและมัคคุเทศก์ท้องถิ่น และส่งใบเสนอราคา",
              "ฐานการปฏิบัติตามกฎหมาย (Legal Obligation): เพื่อออกเอกสารทางบัญชี ภาษีอากร และปฏิบัติตามข้อกำหนดของกฎหมายการท่องเที่ยว",
              "ฐานประโยชน์อันชอบด้วยกฎหมาย (Legitimate Interest): เพื่อป้องกันการทุจริต รักษาความปลอดภัยของระบบ และปรับปรุงประสบการณ์ผู้ใช้",
              "ฐานความยินยอม (Consent): สำหรับข้อมูลสุขภาพและอาหารของผู้เดินทาง คุกกี้วิเคราะห์หรือข่าวสารทางการตลาด ซึ่งคุณสามารถถอนความยินยอมได้ทุกเมื่อ",
            ],
          },
          {
            heading: "4. การเปิดเผยข้อมูลและการโอนข้อมูลไปต่างประเทศ",
            paragraphs: [
              "เราอาจแบ่งปันข้อมูลที่จำเป็นให้แก่พันธมิตรชุมชน ผู้ให้บริการขนส่ง ประกันภัยการเดินทาง และผู้ให้บริการโครงสร้างพื้นฐานดิจิทัล (เช่น ระบบชำระเงินและคลาวด์) ภายใต้ข้อตกลงการรักษาความลับและมาตรการคุ้มครองข้อมูลที่เหมาะสม หากมีการโอนข้อมูลออกนอกราชอาณาจักรไทย เราจะดำเนินการให้เป็นไปตามมาตรฐานการคุ้มครองข้อมูลที่เพียงพอตามมาตรา 28–29 แห่ง PDPA",
            ],
          },
          {
            heading: "5. ระยะเวลาการจัดเก็บข้อมูล",
            paragraphs: [
              "เราจะจัดเก็บข้อมูลส่วนบุคคลเท่าที่จำเป็นตามวัตถุประสงค์ของการให้บริการ หรือตามระยะเวลาที่กฎหมายกำหนด (เช่น เอกสารทางบัญชีและภาษีสูงสุด 5–10 ปี) เมื่อพ้นกำหนด ข้อมูลจะถูกลบ ทำลาย หรือทำให้ไม่สามารถระบุตัวบุคคลได้ คุณยังสามารถลบข้อมูลติดต่อที่บันทึกไว้ในหน้า \"ทริปของฉัน\" ได้ด้วยตนเองตลอดเวลา",
            ],
          },
          {
            heading: "6. สิทธิของเจ้าของข้อมูลส่วนบุคคลตาม PDPA (มาตรา 30–36)",
            paragraphs: ["คุณมีสิทธิตามกฎหมายคุ้มครองข้อมูลส่วนบุคคลดังต่อไปนี้:"],
            bullets: [
              "สิทธิในการเข้าถึงและขอรับสำเนาข้อมูลส่วนบุคคลของคุณ",
              "สิทธิในการขอโอนย้ายข้อมูล (Data Portability) ในรูปแบบที่อ่านได้ด้วยเครื่องมืออัตโนมัติ",
              "สิทธิในการคัดค้านการเก็บรวบรวม ใช้ หรือเปิดเผยข้อมูลส่วนบุคคล",
              "สิทธิในการขอให้ลบ ทำลาย หรือทำให้ข้อมูลเป็นนิรนาม (Right to Erasure)",
              "สิทธิในการขอระงับการใช้ข้อมูล และสิทธิในการขอแก้ไขข้อมูลให้ถูกต้องเป็นปัจจุบัน",
              "สิทธิในการถอนความยินยอม และสิทธิในการร้องเรียนต่อสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคล (สคส. / PDPC)",
            ],
          },
          {
            heading: "7. ช่องทางติดต่อเจ้าหน้าที่คุ้มครองข้อมูลส่วนบุคคล (DPO)",
            paragraphs: [
              `หากคุณต้องการใช้สิทธิหรือมีข้อสงสัยเกี่ยวกับนโยบายความเป็นส่วนตัว กรุณาติดต่อเราที่อีเมล ${email} โดยระบุหัวข้อ "PDPA / Privacy Request" เราจะตอบกลับภายใน 30 วันตามที่กฎหมายกำหนด`,
            ],
          },
          {
            id: "google-sign-in",
            heading: "8. การเข้าสู่ระบบด้วย Google",
            paragraphs: ["คุณต้องเข้าสู่ระบบด้วย Google เพื่อจองและชำระเงิน และเพื่อเปิดหน้าทริปของฉัน เราใช้ข้อมูลจากบัญชี Google ของคุณดังนี้:"],
            bullets: [
              "ข้อมูลที่เราเก็บ: ชื่อ อีเมล และรหัสบัญชี Google เท่านั้น เราไม่ได้รับรหัสผ่าน และไม่ได้ขอสิทธิ์เข้าถึง Gmail, Google Drive, ปฏิทิน หรือรายชื่อผู้ติดต่อ",
              "สิ่งที่ใช้ทำ: ยืนยันตัวตน เก็บการจองไว้กับบัญชีของคุณ กรอกชื่อและอีเมลในการจอง และส่งอีเมลให้ Stripe เมื่อคุณชำระเงิน",
              "สิ่งที่ไม่ทำ: เราไม่ขายข้อมูลนี้ และไม่ใช้เพื่อการโฆษณา",
              "ยกเลิกการเชื่อม: เปิดทริปของฉัน ไปที่ข้อมูลของฉัน แล้วกดยกเลิกการเชื่อมบัญชี Google เราจะลบรหัสบัญชี ชื่อ และอีเมลที่ใช้เข้าสู่ระบบ ส่วนข้อมูลการจองจะยังเก็บไว้ตามข้อ 5 คุณยกเลิกสิทธิ์ของเว็บไซต์นี้ในหน้าบัญชี Google ได้ด้วย",
              `ขอลบข้อมูลทั้งหมด: ส่งอีเมลถึง ${email} เราจะลบข้อมูลที่กฎหมายไม่ได้กำหนดให้เก็บไว้`,
            ],
          },
        ],
      };
    }
    return {
      slug,
      eyebrow: "Legal & Privacy",
      title: "Privacy Policy & Thailand PDPA",
      updated: "Last updated: December 2026",
      summary: "Local Alike Co., Ltd. is committed to protecting your personal data in full compliance with Thailand's Personal Data Protection Act B.E. 2562 (PDPA) and international privacy standards.",
      sections: [
        {
          heading: "1. Data Controller",
          paragraphs: [
            `Local Alike Co., Ltd. (${address}; email: ${email}) acts as the Data Controller for bookings, trip enquiries, proposals, and community-based travel services provided through this website.`,
          ],
        },
        {
          heading: "2. Personal Data We Collect",
          paragraphs: ["We collect only the information necessary to plan, confirm, and deliver your travel experiences safely:"],
          bullets: [
            "Identity & Contact Data: full name, email address, phone number, and any dietary or accessibility notes you choose to share.",
            "Traveller details after payment: the passport names of everyone travelling, and any food allergies or health conditions you give. Used only for that trip's guide and travel insurance. You can delete them yourself until the day before the trip, or ask us to delete them at any time.",
            "Booking & Trip Data: selected itineraries, travel dates, traveller counts, booking references, and requests stored under My Trips.",
            "Google sign-in (needed to book and pay, and to open My Trips): your name, email and Google account ID. We never receive your password, and you can remove the link in My Trips.",
            "Chat messages: your name, any contact details you give, and the messages you send our team in the website chat.",
            "Payment Processing: online payments are processed securely by Stripe. Local Alike never stores your full card number or CVV.",
            "Technical Data: language preferences, strictly necessary session cookies, and security logs.",
          ],
        },
        {
          heading: "3. Lawful Bases & Purposes (PDPA)",
          paragraphs: ["Under Thailand PDPA B.E. 2562, we process your personal data on the following lawful bases:"],
          bullets: [
            "Contractual Necessity: to process bookings, coordinate with community hosts and local guides, and deliver proposals.",
            "Legal Obligation: to comply with Thai tax, accounting, and tourism licensing laws.",
            "Legitimate Interest: to prevent fraud, secure our platform, and improve site usability.",
            "Consent: for travellers' health and food information, and for optional analytics or marketing communications, which you may withdraw at any time.",
          ],
        },
        {
          heading: "4. Disclosures & Cross-Border Transfers",
          paragraphs: [
            "We share only necessary trip details with community hosts, local guides, travel insurers, and vetted infrastructure providers (such as Stripe and cloud hosting) bound by confidentiality obligations. Any international data transfers comply with PDPA Sections 28–29 and appropriate contractual safeguards.",
          ],
        },
        {
          heading: "5. Data Retention",
          paragraphs: [
            "We retain personal data only as long as required for the stated purposes or statutory retention periods (up to 5–10 years for financial and tax records). You may delete your saved contact details directly at any time from the My Trips page.",
          ],
        },
        {
          heading: "6. Your Rights under Thailand PDPA (Sections 30–36)",
          paragraphs: ["You have the right to:"],
          bullets: [
            "Access and obtain a copy of your personal data.",
            "Request data portability in a structured, machine-readable format.",
            "Object to or restrict certain processing activities.",
            "Request erasure or anonymization of your personal data.",
            "Request rectification of inaccurate or incomplete personal data.",
            "Withdraw consent at any time and lodge a complaint with the Personal Data Protection Committee (PDPC) of Thailand.",
          ],
        },
        {
          heading: "7. Contact Our Data Protection Team",
          paragraphs: [
            `To exercise any privacy right or ask questions about this policy, email ${email} with the subject line "PDPA / Privacy Request". We respond within 30 days.`,
          ],
        },
        {
          id: "google-sign-in",
          heading: "8. Signing In with Google",
          paragraphs: ["You sign in with Google to book and pay, and to open My Trips. This is how we use your Google account:"],
          bullets: [
            "What we keep: only your name, email and Google account ID. We never receive your password, and we do not ask for access to Gmail, Google Drive, your calendar or your contacts.",
            "What we use it for: to confirm who you are, keep your bookings with your account, fill in your name and email when you book, and pass your email to Stripe when you pay.",
            "What we do not do: we do not sell this information or use it for advertising.",
            "Remove the link: open My Trips, then My details, and choose Remove Google sign-in. We then delete the account ID, name and email used for signing in. Booking records are kept as described in section 5. You can also remove this website's access in your Google account settings.",
            `Delete everything: email ${email}. We delete whatever the law does not require us to keep.`,
          ],
        },
      ],
    };
  }

  if (slug === "cookie-policy") {
    if (isThai) {
      return {
        slug,
        eyebrow: "นโยบายและกฎหมาย",
        title: "นโยบายคุกกี้ (Cookie Policy)",
        updated: "อัปเดตล่าสุด: ธันวาคม 2569",
        summary: "คำอธิบายเกี่ยวกับประเภทของคุกกี้และพื้นที่จัดเก็บข้อมูลบนเบราว์เซอร์ที่เว็บไซต์ Local Alike ใช้งาน รวมถึงวิธีจัดการการตั้งค่าคุกกี้ของคุณ",
        sections: [
          {
            heading: "1. คุกกี้คืออะไร",
            paragraphs: [
              "คุกกี้ (Cookies) และพื้นที่จัดเก็บข้อมูลในเบราว์เซอร์ (Local Storage) คือไฟล์ข้อความขนาดเล็กที่จัดเก็บไว้บนอุปกรณ์ของคุณเมื่อเข้าชมเว็บไซต์ เพื่อให้เว็บไซต์จดจำการตั้งค่าและทำงานได้อย่างถูกต้อง",
            ],
          },
          {
            heading: "2. ประเภทของคุกกี้ที่เราใช้",
            paragraphs: ["เว็บไซต์ Local Alike ใช้คุกกี้เท่าที่จำเป็นและโปร่งใส ดังนี้:"],
            bullets: [
              "คุกกี้ที่จำเป็นอย่างยิ่ง (Strictly Necessary Cookies): ใช้สำหรับรักษาสถานะโปรไฟล์หน้า \"ทริปของฉัน\" การเชื่อมต่ออุปกรณ์ด้วยรหัสใช้ครั้งเดียว และความปลอดภัยในการส่งคำขอจอง",
              "คุกกี้การตั้งค่าภาษา (Preference Cookies): เช่น la_site_lang และค่าใน localStorage เพื่อจดจำภาษาที่คุณเลือกจาก 9 ภาษาที่รองรับ",
              "คุกกี้การชำระเงินของบุคคลที่สาม (Payment Provider Cookies): เมื่อคุณเข้าสู่หน้าชำระเงินของ Stripe เพื่อป้องกันการทุจริตและยืนยันธุรกรรมอย่างปลอดภัย",
            ],
          },
          {
            heading: "3. เราไม่ใช้คุกกี้เพื่อขายข้อมูลของคุณ",
            paragraphs: [
              "Local Alike ไม่มีนโยบายจำหน่ายข้อมูลส่วนบุคคลหรือข้อมูลพฤติกรรมการใช้งานจากคุกกี้ให้แก่นายหน้าข้อมูล (Data Brokers) หรือบุคคลที่สามเพื่อแลกกับผลตอบแทนทางการเงิน",
            ],
          },
          {
            heading: "4. วิธีจัดการหรือปิดการใช้งานคุกกี้",
            paragraphs: [
              "คุณสามารถลบหรือบล็อกคุกกี้ได้ทุกเมื่อผ่านการตั้งค่าความเป็นส่วนตัวของเบราว์เซอร์ที่คุณใช้งาน (Chrome, Safari, Firefox, Edge) อย่างไรก็ตาม การปิดคุกกี้ที่จำเป็นอาจทำให้ไม่สามารถจดจำโปรไฟล์ในหน้า \"ทริปของฉัน\" หรือภาษาที่เลือกไว้ได้",
              "เมื่อเข้าเว็บไซต์ครั้งแรก เราจะขอให้คุณกดยืนยันว่ารับทราบการใช้คุกกี้ คำตอบนี้เก็บไว้ในเบราว์เซอร์ของคุณเท่านั้น หากล้างข้อมูลเบราว์เซอร์ เราจะถามอีกครั้ง",
            ],
          },
          {
            heading: "5. ติดต่อสอบถามเพิ่มเติม",
            paragraphs: [
              `หากมีคำถามเกี่ยวกับนโยบายคุกกี้ กรุณาติดต่อเราที่ ${email}`,
            ],
          },
        ],
      };
    }
    return {
      slug,
      eyebrow: "Legal & Privacy",
      title: "Cookie Policy",
      updated: "Last updated: December 2026",
      summary: "This Cookie Policy explains how Local Alike uses cookies and browser storage to deliver a fast, multilingual, and secure travel booking experience.",
      sections: [
        {
          heading: "1. What Are Cookies?",
          paragraphs: [
            "Cookies and browser local storage are small files stored on your device when you visit a website. They help remember your preferences and keep your session working smoothly.",
          ],
        },
        {
          heading: "2. Categories of Cookies We Use",
          paragraphs: ["We keep our cookie footprint minimal and transparent:"],
          bullets: [
            "Strictly Necessary Cookies: Required for your My Trips profile session, one-time device transfer codes, and secure booking requests.",
            "Preference Storage: Stores your chosen display language (la_site_lang / localStorage) across the 9 supported languages.",
            "Payment Security Cookies: Set only when you proceed to Stripe Checkout for fraud prevention and secure payment authentication.",
          ],
        },
        {
          heading: "3. No Sale of Cookie Data",
          paragraphs: [
            "Local Alike does not sell personal information or cookie identifiers to data brokers or third parties for monetary consideration.",
          ],
        },
        {
          heading: "4. Managing Your Cookie Preferences",
          paragraphs: [
            "You can clear or block cookies at any time through your browser settings (Chrome, Safari, Firefox, Edge). Disabling strictly necessary cookies may prevent My Trips or language preferences from persisting between visits.",
            "On your first visit we ask you to confirm that you know we use cookies. Your answer is kept only in your browser; if you clear your browser data, we ask again.",
          ],
        },
        {
          heading: "5. Contact Us",
          paragraphs: [`Questions about our use of cookies? Contact us at ${email}.`],
        },
      ],
    };
  }

  // do-not-sell (US CCPA/CPRA, EU/UK GDPR, International)
  if (isThai) {
    return {
      slug,
      eyebrow: "สิทธิความเป็นส่วนตัวสากล",
      title: "ไม่ขายข้อมูลส่วนบุคคล และสิทธิความเป็นส่วนตัว (US / EU / สากล)",
      updated: "อัปเดตล่าสุด: ธันวาคม 2569",
      summary: "คำประกาศสิทธิไม่ขายหรือแบ่งปันข้อมูลส่วนบุคคล สำหรับผู้เดินทางจากสหรัฐอเมริกา (CCPA/CPRA) สหภาพยุโรปและสหราชอาณาจักร (GDPR) รวมถึงมาตรฐานความเป็นส่วนตัวระดับสากล",
      sections: [
        {
          heading: "1. คำมั่นสัญญา: เราไม่ขายข้อมูลส่วนบุคคลของคุณ",
          paragraphs: [
            "บริษัท โลเคิล อไลค์ จำกัด (Local Alike) ไม่ขาย (Do Not Sell) และไม่แบ่งปัน (Do Not Share) ข้อมูลส่วนบุคคลของคุณเพื่อการโฆษณาแบบติดตามข้ามบริบท (Cross-Context Behavioral Advertising) หรือเพื่อแลกกับค่าตอบแทนทางการเงินใด ๆ",
          ],
        },
        {
          heading: "2. สิทธิสำหรับผู้พำนักในสหรัฐอเมริกา (US — CCPA / CPRA และกฎหมายมลรัฐ)",
          paragraphs: ["หากคุณพำนักอยู่ในรัฐแคลิฟอร์เนีย (CCPA/CPRA) เวอร์จิเนีย (VCDPA) โคโลราโด (CPA) คอนเนตทิคัต (CTDPA) หรือยูทาห์ (UCPA) คุณมีสิทธิดังต่อไปนี้:"],
          bullets: [
            "สิทธิในการรับทราบ (Right to Know): ขอทราบประเภทและรายละเอียดของข้อมูลส่วนบุคคลที่เราเก็บรวบรวมและใช้",
            "สิทธิในการขอลบ (Right to Delete) และสิทธิในการขอแก้ไข (Right to Correct) ข้อมูลส่วนบุคคลที่ไม่ถูกต้อง",
            "สิทธิในการปฏิเสธการขายหรือแบ่งปันข้อมูล (Right to Opt-Out of Sale or Sharing): เราเคารพสัญญาณ Global Privacy Control (GPC) จากเบราว์เซอร์ของคุณโดยอัตโนมัติ",
            "สิทธิในการจำกัดการใช้ข้อมูลส่วนบุคคลอ่อนไหว (Limit Use of Sensitive Personal Information)",
            "สิทธิในการไม่ถูกเลือกปฏิบัติ (Non-Discrimination): คุณจะไม่ถูกปฏิเสธบริการหรือคิดราคาต่างออกไปเมื่อใช้สิทธิความเป็นส่วนตัว",
          ],
        },
        {
          heading: "3. สิทธิสำหรับผู้พำนักในสหภาพยุโรป เขตเศรษฐกิจยุโรป และสหราชอาณาจักร (EU / EEA / UK — GDPR)",
          paragraphs: ["ภายใต้กฎหมาย GDPR (มาตรา 15–22) และ UK GDPR คุณมีสิทธิดังต่อไปนี้:"],
          bullets: [
            "สิทธิในการเข้าถึง แก้ไข ลบข้อมูล (Right to be Forgotten) และจำกัดการประมวลผล",
            "สิทธิในการโอนย้ายข้อมูล (Data Portability) และสิทธิในการคัดค้านการประมวลผลบนฐานประโยชน์อันชอบด้วยกฎหมาย",
            "มาตรการคุ้มครองการโอนข้อมูลระหว่างประเทศ: ใช้ข้อสัญญามาตรฐาน (Standard Contractual Clauses — SCCs) และมาตรการความปลอดภัยที่เหมาะสม",
            "สิทธิในการยื่นเรื่องร้องเรียนต่อหน่วยงานกำกับดูแลการคุ้มครองข้อมูล (Supervisory Authority) ในประเทศของคุณ",
          ],
        },
        {
          heading: "4. มาตรฐานความเป็นส่วนตัวระดับสากล (International)",
          paragraphs: [
            "สำหรับผู้เดินทางจากภูมิภาคเอเชียแปซิฟิก (ญี่ปุ่น เกาหลีใต้ เวียดนาม มาเลเซีย จีน อินเดีย ฯลฯ) และทั่วโลก Local Alike ยึดหลักการเก็บข้อมูลเท่าที่จำเป็น (Data Minimization) ความโปร่งใส และการรักษาความปลอดภัยตามแนวทาง OECD Privacy Guidelines และ ASEAN Framework on Personal Data Protection รวมถึงไม่มีนโยบายเก็บข้อมูลจากเด็กอายุต่ำกว่า 13 ปี (หรืออายุตามกฎหมายท้องถิ่น) โดยไม่ได้รับความยินยอมจากผู้ปกครอง",
          ],
        },
        {
          heading: "5. วิธีส่งคำขอใช้สิทธิไม่ขายข้อมูลหรือลบข้อมูล",
          paragraphs: [
            `ส่งอีเมลมาที่ ${email} โดยระบุหัวข้อ "Do Not Sell / Privacy Rights Request" พร้อมชื่อ อีเมลที่ใช้จอง และประเทศ/มลรัฐที่คุณพำนัก เราจะยืนยันตัวตนและดำเนินการให้แล้วเสร็จภายใน 30 วัน (หรือ 45 วันตามกรอบ CCPA)`,
          ],
        },
      ],
    };
  }

  return {
    slug,
    eyebrow: "Global Privacy Rights",
    title: "Do Not Sell or Share My Personal Information (US / EU / International)",
    updated: "Last updated: December 2026",
    summary: "Local Alike does not sell your personal information. This notice sets out your privacy rights under United States (CCPA/CPRA), European Union & UK (GDPR), and International privacy frameworks.",
    sections: [
      {
        heading: "1. Our Commitment: We Do Not Sell Personal Information",
        paragraphs: [
          "Local Alike Co., Ltd. does not sell your personal information for monetary or other valuable consideration, nor do we share your personal information for cross-context behavioral advertising.",
        ],
      },
      {
        heading: "2. United States Privacy Rights (CCPA / CPRA & State Laws)",
        paragraphs: ["Residents of California (CCPA/CPRA), Virginia (VCDPA), Colorado (CPA), Connecticut (CTDPA), Utah (UCPA), and other applicable US states have the following rights:"],
        bullets: [
          "Right to Know & Access: Request disclosure of the categories and specific pieces of personal information we have collected.",
          "Right to Delete & Right to Correct: Request deletion of your personal information or correction of inaccurate data.",
          "Right to Opt-Out of Sale or Sharing: Although we do not sell personal data, we also honor Global Privacy Control (GPC) browser signals automatically.",
          "Right to Limit Use of Sensitive Personal Information: Limit processing strictly to what is necessary to deliver your booked travel service.",
          "Right to Non-Discrimination: We will never deny services, charge different prices, or provide lower quality because you exercised your privacy rights.",
        ],
      },
      {
        heading: "3. European Union, EEA & UK Privacy Rights (GDPR / UK GDPR)",
        paragraphs: ["If you are located in the EU, EEA, or United Kingdom, you have the following rights under Articles 15–22 of the GDPR / UK GDPR:"],
        bullets: [
          "Right of access, rectification, erasure ('right to be forgotten'), and restriction of processing.",
          "Right to data portability and right to object to processing based on legitimate interests.",
          "International Data Transfers: Protected via Standard Contractual Clauses (SCCs) and technical encryption safeguards.",
          "Right to Lodge a Complaint: You may contact your local EU/EEA Data Protection Authority or the UK Information Commissioner's Office (ICO).",
        ],
      },
      {
        heading: "4. International Privacy Standards",
        paragraphs: [
          "For travellers worldwide (including Korea, Japan, Vietnam, Malaysia, China, India, Russia, and ASEAN), Local Alike adheres to data minimization, purpose limitation, and security safeguards aligned with the OECD Privacy Guidelines and the ASEAN Framework on Personal Data Protection. We do not knowingly collect personal data from children under 13 (or applicable local age of consent) without parental authorization.",
        ],
      },
      {
        heading: "5. How to Submit a Privacy or Opt-Out Request",
        paragraphs: [
          `Email ${email} with the subject line "Do Not Sell / Privacy Rights Request" including your name, the email address used for your booking, and your state or country of residence. We will verify and fulfill your request within 30 days (and no later than 45 days under CCPA/CPRA).`,
        ],
      },
    ],
  };
}
