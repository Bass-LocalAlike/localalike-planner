import { PARTNERS_ORIGIN } from "../website/hosts";
import { HOLD_MINUTES, OPEN_HOLDS } from "./bookings";
import { esc, type Say } from "./page";
import { LIMITS, OVERLAP_HOURS } from "./store";

// The partner guide, in Thai and English. The examples are complete: a partner can copy one and run it.

const API = PARTNERS_ORIGIN + "/api/v1";
const code = (say: Say, text: string) => `<div class="code"><button type="button" class="btn small" data-copy>${say("คัดลอก", "Copy")}</button><pre tabindex="0"><code>${esc(text)}</code></pre></div>`;
const call = (method: string, path: string, body?: unknown) => [`curl -X ${method} "${API}${path}"`, `-H "Authorization: Bearer $TOKEN"`, `-H "Octo-Capabilities: octo/pricing"`, ...(body ? [`-H "Content-Type: application/json"`, `-d '${JSON.stringify(body, null, 2)}'`] : [])].join(" \\\n  ");
const table = (head: string[], rows: string[][]) => `<table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell, i) => (i ? `<td data-label="${head[i]}">${cell}</td>` : `<th scope="row">${cell}</th>`)).join("")}</tr>`).join("")}</tbody></table>`;

export function guide(say: Say, link: (path: string) => string, cutoff: number) {
  const uuid = "6f1c1f0e-3f0a-4c7e-9d52-0a7b5d1e8c11";
  const parts: [string, string, string][] = [
    ["start", say("เริ่มใช้งาน", "Get started"), `
<ol class="steps">
<li>${say(`<a href="${link("/account")}">เข้าสู่ระบบด้วย Google</a> กรอกชื่อธุรกิจ แล้วสร้าง token ทดสอบ`, `<a href="${link("/account")}">Sign in with Google</a>, enter your business name and make a test token.`)}</li>
<li>${say("ส่ง token ในทุกคำขอ", "Send the token with every request.")}</li>
<li>${say("เมื่อทดสอบครบ เปลี่ยนเป็น token จริง ที่อยู่และข้อมูลที่ส่งเหมือนเดิม", "When your tests pass, change to a live token. The address and the data stay the same.")}</li>
</ol>
${code(say, `export TOKEN="la_test_..."\n${call("GET", "/products")}`)}
<p>${say(`API เป็นไปตามมาตรฐาน <a href="https://docs.octo.travel">OCTO</a> ใช้ได้กับระบบที่รองรับ OCTO อยู่แล้ว และมี <a href="/api/v1/openapi.json">ไฟล์ OpenAPI</a> ให้นำเข้า Postman`, `The API follows the <a href="https://docs.octo.travel">OCTO</a> standard, so systems that already speak OCTO can connect. Import the <a href="/api/v1/openapi.json">OpenAPI file</a> into Postman or your own tools.`)}</p>
<p>${say("ราคาแสดงเมื่อส่ง header <code>Octo-Capabilities: octo/pricing</code> และเป็นจำนวนเต็มหน่วยสตางค์ เช่น 250000 คือ 2,500 บาท", "Prices appear when you send the header <code>Octo-Capabilities: octo/pricing</code>. They are whole numbers in satang: 250000 is ฿2,500.")}</p>
<p>${say("เรียก API จาก server ของคุณเท่านั้น อย่าใส่ token ในหน้าเว็บหรือแอป", "Call the API from your server only. Never put a token in a web page or an app.")}</p>`],
    ["test", say("ทดสอบและใช้จริง", "Test and live"), table([say("Token", "Token"), say("สิ่งที่เกิดขึ้น", "What happens")], [
      ["<code>la_test_…</code>", say("อ่านทริป ราคา และที่นั่งจริง แต่การจองเป็นเพียงการจำลอง ไม่กันที่นั่งและไม่มีการเก็บเงิน หลังยืนยันประมาณ 10 วินาที ระบบจะถือว่าผู้เดินทางจ่ายแล้ว", "Reads real trips, prices and seats, but its bookings are pretend. No seat is held and no money is taken. About 10 seconds after you confirm, the traveller counts as having paid.")],
      ["<code>la_live_…</code>", say("จองจริง ที่นั่งถูกกันทันที", "Makes real bookings. Seats are held at once.")],
    ])],
    ["book", say("จองทริป", "Book a trip"), `
<h3>${say("1. ดูที่นั่งและราคา", "1. Check seats and prices")}</h3>
<p>${say("ใช้ <code>productId</code> <code>optionId</code> และ <code>unitId</code> จาก <code>GET /products</code>", "Take <code>productId</code>, <code>optionId</code> and the unit ids from <code>GET /products</code>.")}</p>
${code(say, call("POST", "/availability", { productId: "TRIP-ID", optionId: "OPTION-ID", localDateStart: "2027-02-01", localDateEnd: "2027-02-28", units: [{ id: "UNIT-ID", quantity: 2 }] }))}
<h3>${say("2. กันที่นั่ง", "2. Hold the seats")}</h3>
<p>${say("สร้าง <code>uuid</code> ใหม่หนึ่งค่าต่อหนึ่งการจอง หากไม่ได้รับคำตอบ ให้ส่ง <code>uuid</code> เดิมซ้ำ ระบบจะคืนการจองเดิมและไม่จองซ้ำ", "Make one new <code>uuid</code> for each booking. If no answer reaches you, send the same <code>uuid</code> again: you get the same booking back, never a second one.")}</p>
${code(say, call("POST", "/bookings", { uuid, productId: "TRIP-ID", optionId: "OPTION-ID", availabilityId: "2027-02-14", unitItems: [{ unitId: "UNIT-ID" }, { unitId: "UNIT-ID" }] }))}
<h3>${say("3. ยืนยันพร้อมชื่อผู้เดินทาง", "3. Confirm with the traveller's name")}</h3>
${code(say, call("POST", `/bookings/${uuid}/confirm`, { contact: { firstName: "Mali", lastName: "Example", emailAddress: "mali@example.com", phoneNumber: "+66800000000" }, resellerReference: "YOUR-1001" }))}
<h3>${say("4. ติดตามสถานะ", "4. Follow the status")}</h3>
<p>${say("หากผู้เดินทางเป็นผู้จ่าย ให้ตรวจทุก 30 วินาทีจนสถานะไม่ใช่ <code>PENDING</code>", "When the traveller pays, ask every 30 seconds until the status is no longer <code>PENDING</code>.")}</p>
${code(say, call("GET", `/bookings/${uuid}`))}`],
    ["pay", say("การจ่ายเงินสองแบบ", "Two ways to pay"), table([say("แบบ", "Kind"), say("ราคาที่เห็น", "Prices you see"), say("เมื่อยืนยัน", "When you confirm")], [
      [say("จ่ายผ่าน Local Alike", "Pay through Local Alike"), say("ราคาขาย", "Retail"), say(`ได้สถานะ <code>PENDING</code> และลิงก์ใน <code>localalike.paymentUrl</code> ส่งลิงก์ให้ผู้เดินทางจ่ายภายใน ${HOLD_MINUTES.direct} นาทีนับจากเวลาที่กันที่นั่ง จ่ายแล้วเป็น <code>CONFIRMED</code> ไม่จ่ายเป็น <code>EXPIRED</code>`, `You get <code>PENDING</code> and a link in <code>localalike.paymentUrl</code>. Send it to the traveller, who has ${HOLD_MINUTES.direct} minutes from the moment you held the seats. Paid becomes <code>CONFIRMED</code>; unpaid becomes <code>EXPIRED</code>.`)],
      [say("มีสัญญา จ่ายภายหลัง", "Contract, pay later"), say("ราคาขายและราคาสุทธิของคุณ", "Retail and your own net price"), say("เป็น <code>CONFIRMED</code> ทันที ยอดที่ค้างอยู่ใน <code>localalike.amountOwed</code> คุณเก็บเงินจากผู้เดินทางเอง", "<code>CONFIRMED</code> at once. What you owe is in <code>localalike.amountOwed</code>. You collect from the traveller yourself.")],
    ])],
    ["status", say("สถานะการจอง", "Booking statuses"), table([say("สถานะ", "Status"), say("ความหมาย", "Meaning")], [
      ["<code>ON_HOLD</code>", say("กันที่นั่งแล้ว รอคุณยืนยันก่อน <code>utcExpiresAt</code>", "Seats are held. Confirm before <code>utcExpiresAt</code>.")],
      ["<code>PENDING</code>", say("ยืนยันแล้ว รอผู้เดินทางจ่าย หรือทีมงานกำลังตรวจการจ่ายเงิน อย่าแจ้งว่าจองสำเร็จ", "Confirmed by you, waiting for the traveller's payment or for our team to check it. Do not tell the traveller it is booked.")],
      ["<code>CONFIRMED</code>", say("จองสำเร็จ", "Booked.")],
      ["<code>EXPIRED</code>", say("หมดเวลา ที่นั่งถูกปล่อยคืนแล้ว", "Time ran out and the seats were released.")],
      ["<code>CANCELLED</code>", say("ยกเลิกแล้ว", "Cancelled.")],
    ]) + `<p>${say(`ขอเวลาเพิ่มได้ที่ <code>/extend</code> การจองแบบสัญญาอยู่ได้สูงสุด ${HOLD_MINUTES.contract} นาทีนับจากเวลาที่กันที่นั่ง แบบจ่ายผ่าน Local Alike อยู่ที่ ${HOLD_MINUTES.direct} นาที ให้ดูเวลาจริงใน <code>utcExpiresAt</code>`, `Ask for more time at <code>/extend</code>. A contract hold can last ${HOLD_MINUTES.contract} minutes from when it was made; one paid through Local Alike keeps ${HOLD_MINUTES.direct}. The time you really have is in <code>utcExpiresAt</code>.`)}</p>`],
    ["seats", say("ที่นั่ง", "Seats"), `<p>${say("ที่นั่งใช้ชุดเดียวกับเว็บไซต์ Local Alike จึงเปลี่ยนได้ตลอด ตรวจอีกครั้งก่อนจอง และอย่าเก็บคำตอบไว้นานเกินไม่กี่นาที", "Seats are shared with the Local Alike website and change all the time. Check again before you book, and do not keep an answer for more than a few minutes.")}</p>` + table([say("สถานะ", "Status"), say("ความหมาย", "Meaning")], [
      ["<code>AVAILABLE</code>", say("ว่าง จำนวนอยู่ใน <code>vacancies</code>", "Open. <code>vacancies</code> has the number.")],
      ["<code>LIMITED</code>", say("เหลือน้อยกว่าครึ่ง", "Less than half is left.")],
      ["<code>FREESALE</code>", say("จองได้ ทริปนี้ไม่จำกัดที่นั่ง <code>vacancies</code> เป็น null", "Open. This trip has no seat limit, so <code>vacancies</code> is null.")],
      ["<code>SOLD_OUT</code>", say("เต็ม หรือเหลือไม่พอกับจำนวนที่ถาม", "Full, or fewer seats than you asked for.")],
      ["<code>CLOSED</code>", say("ปิดรับจองวันนั้น", "Not open for booking that day.")],
    ])],
    ["cancel", say("ยกเลิก", "Cancel"), code(say, call("POST", `/bookings/${uuid}/cancel`, { reason: "Traveller changed plans" })) + `<p>${say(`ยกเลิกได้ทันทีเมื่อยังไม่จ่าย และการจองแบบสัญญายกเลิกได้จนถึง ${cutoff} วันก่อนเดินทาง นอกเหนือจากนั้นระบบจะตอบ <code>UNPROCESSABLE_ENTITY</code> และส่งคำขอให้ทีมงาน การจองยังมีผลจนกว่าสถานะจะเป็น <code>CANCELLED</code>`, `An unpaid booking is cancelled at once, and a contract booking until ${cutoff} days before travel. After that, or once a traveller has paid, the answer is <code>UNPROCESSABLE_ENTITY</code> and your request goes to our team. The booking stands until its status is <code>CANCELLED</code>.`)}</p>`],
    ["errors", say("ข้อผิดพลาดและขีดจำกัด", "Errors and limits"), code(say, `{ "error": "INVALID_PRODUCT_ID", "errorMessage": "This product does not exist or is not on sale to you.", "productId": "TRIP-ID" }`) + table([say("รหัส", "Code"), say("สิ่งที่ควรทำ", "What to do")], [
      ["<code>INVALID_…</code>", say("รหัสที่ส่งมาไม่ถูกต้อง อ่านทริปใหม่อีกครั้ง", "An id is wrong. Read the products again.")],
      ["<code>BAD_REQUEST</code>", say("ข้อมูลไม่ครบหรือรูปแบบผิด ดู <code>errorMessage</code>", "Something is missing or in the wrong form. See <code>errorMessage</code>.")],
      ["<code>UNPROCESSABLE_ENTITY</code>", say("ทำไม่ได้ในตอนนี้ เช่น ที่นั่งไม่พอ หรือหมดเวลา", "Not possible now, such as too few seats or an ended hold.")],
      ["<code>UNAUTHORIZED</code>", say("ไม่ได้ส่ง token", "No token was sent.")],
      ["<code>FORBIDDEN</code>", say("token ผิด หมดอายุ ถูกยกเลิก หรือไม่มีสิทธิ์จอง", "The token is wrong, expired, revoked or cannot book.")],
      ["<code>TOO_MANY_REQUESTS</code>", say("รอตามจำนวนวินาทีใน <code>Retry-After</code>", "Wait for the seconds in <code>Retry-After</code>.")],
      ["<code>INTERNAL_SERVER_ERROR</code>", say("ลองใหม่ด้วย <code>uuid</code> เดิม", "Try again with the same <code>uuid</code>.")],
    ]) + `<p>${say(`แต่ละ token อ่านได้ ${LIMITS.read} ครั้งและจองได้ ${LIMITS.book} ครั้งต่อนาที การกันที่นั่งที่ยังไม่ยืนยันเปิดพร้อมกันได้ ${OPEN_HOLDS.direct} รายการ หรือ ${OPEN_HOLDS.contract} รายการเมื่อมีสัญญา`, `Each token can read ${LIMITS.read} times and make ${LIMITS.book} booking calls a minute. You can have ${OPEN_HOLDS.direct} unpaid holds open at once, or ${OPEN_HOLDS.contract} unconfirmed ones with a contract.`)}</p>`],
    ["token", say("ดูแล token", "Look after your tokens"), `<p>${say(`token แสดงเพียงครั้งเดียวตอนสร้าง เก็บไว้ในที่เก็บความลับของระบบคุณ เมื่อเปลี่ยน token ตัวเดิมยังใช้ได้อีก ${OVERLAP_HOURS} ชั่วโมงเพื่อให้สลับได้โดยไม่สะดุด หาก token รั่ว ให้กดยกเลิก ระบบจะหยุดรับทันที`, `A token is shown once, when it is made. Keep it in your system's secret store. When you replace one, the old token works for ${OVERLAP_HOURS} more hours so you can change over without a gap. If a token leaks, revoke it: it stops working at once.`)}</p>`],
  ];
  return `<div class="guide"><nav class="toc" aria-label="${say("หัวข้อในคู่มือ", "Guide contents")}">${parts.map(([id, title]) => `<a href="#${id}">${title}</a>`).join("")}</nav><div class="guide-body"><h1>${say("คู่มือเชื่อมต่อ API", "Partner API guide")}</h1>
<p class="lead"><span>${say("ที่อยู่ API", "API address")}</span> <code>${API}</code></p>${parts.map(([id, title, body]) => `<section id="${id}"><h2>${title}</h2>${body}</section>`).join("")}</div></div>`;
}
