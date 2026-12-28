import { PARTNERS_ORIGIN } from "./hosts";
import type { RenderContext } from "./render";

// /developers: what the partner API does and how to start. The full guide, sign-in and tokens are on the partner site.
// Written in Thai and English, like that guide.

const API = PARTNERS_ORIGIN + "/api/v1";
export const DEVELOPERS_LANGUAGES = ["en", "th"] as const;

export function developersPage(ctx: RenderContext, icon: (name: string) => string) {
  const t = (en: string, th: string) => (ctx.thai ? th : en);
  const title = t("Connect your system", "เชื่อมต่อระบบของคุณ");
  const description = t("Check seats and book Local Alike community trips from your own website or booking system.", "ตรวจที่นั่งและจองทริปชุมชนของ Local Alike ได้จากเว็บไซต์หรือระบบจองของคุณเอง");
  const steps = [
    [t("Make a test token", "สร้าง token ทดสอบ"), t("Sign in with your business Google account and enter your business name.", "เข้าสู่ระบบด้วยบัญชี Google ของธุรกิจ แล้วกรอกชื่อธุรกิจ")],
    [t("Try a booking", "ลองจอง"), t("Test bookings hold no seats and take no money, so you can try every step.", "การจองทดสอบไม่กันที่นั่งและไม่เก็บเงิน จึงลองได้ทุกขั้นตอน")],
    [t("Change to a live token", "เปลี่ยนเป็น token จริง"), t("The address and the data you send stay the same.", "ที่อยู่ API และข้อมูลที่ส่งเหมือนเดิม")],
  ];
  const does = [
    [t("Trips and prices", "ทริปและราคา"), t("The trips our team has opened to partners, with their options and prices.", "ทริปที่ทีมงานเปิดให้พาร์ตเนอร์ขาย พร้อมตัวเลือกและราคา")],
    [t("Seats", "ที่นั่ง"), t("The same seats our website sells, counted at the moment you ask.", "ที่นั่งชุดเดียวกับเว็บไซต์ของเรา นับใหม่ทุกครั้งที่ถาม")],
    [t("Bookings", "การจอง"), t("Hold seats, confirm with the traveller’s name, then follow the status.", "กันที่นั่ง ยืนยันด้วยชื่อผู้เดินทาง แล้วติดตามสถานะ")],
    [t("Changes", "การเปลี่ยนแปลง"), t("Update the contact details or ask to cancel a booking.", "แก้ข้อมูลติดต่อ หรือขอยกเลิกการจอง")],
  ];
  const pay = [
    [t("Pay through Local Alike", "จ่ายผ่าน Local Alike"), t("Start as soon as you register. The traveller pays through our payment link, and the booking is confirmed once it is paid.", "เริ่มได้ทันทีหลังลงทะเบียน ผู้เดินทางจ่ายผ่านลิงก์ของเรา และการจองสำเร็จเมื่อจ่ายแล้ว")],
    [t("Contract, pay later", "ทำสัญญา จ่ายภายหลัง"), t("You see your own net prices and confirm at once. Our team approves the contract first.", "เห็นราคาสุทธิของคุณและยืนยันการจองได้ทันที ทีมงานต้องอนุมัติสัญญาก่อน")],
  ];
  const cards = (rows: string[][]) => rows.map(([name, copy]) => `<li><h3>${name}</h3><p>${copy}</p></li>`).join("");
  const buttons = `<div class="btn-row"><a class="btn btn-brand" href="${PARTNERS_ORIGIN}/account">${t("Get a token", "ขอ token")}</a><a class="btn btn-soft" href="${PARTNERS_ORIGIN}/docs">${t("Read the guide", "อ่านคู่มือ")}</a></div>`;
  const body = `<div class="developers">
<section class="dev-top"><div><p class="camp-eyebrow">For developers</p><h1>${title}</h1><p>${description}</p>${buttons}</div>
<figure><figcaption>${t("Your first request", "คำขอแรกของคุณ")}</figcaption><pre dir="ltr"><code>curl "${API}/products" \\
  -H "Authorization: Bearer la_test_…"</code></pre></figure></section>
<section><h2>${t("How to start", "เริ่มต้นอย่างไร")}</h2><ol class="dev-steps">${cards(steps)}</ol></section>
<section><h2>${t("What your system can do", "ระบบของคุณทำอะไรได้บ้าง")}</h2><ul class="dev-does">${cards(does)}</ul></section>
<section><h2>${t("Two ways to pay", "การจ่ายเงินสองแบบ")}</h2><ul class="dev-pay">${cards(pay)}</ul></section>
<section class="dev-file"><div><h2>${t("Already use OCTO?", "ใช้มาตรฐาน OCTO อยู่แล้วหรือไม่")}</h2><p>${t("The API follows this open standard for tours and activities. Import the OpenAPI file into Postman or your own tools.", "API นี้ใช้มาตรฐานเปิดสำหรับทัวร์และกิจกรรม นำเข้าไฟล์ OpenAPI ใน Postman หรือเครื่องมือของคุณได้เลย")}</p></div><a class="btn btn-soft" href="${API}/openapi.json">${t("Open the OpenAPI file", "เปิดไฟล์ OpenAPI")} ${icon("arrow")}</a></section></div>`;
  return { title, description, body };
}
