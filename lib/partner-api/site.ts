import { PARTNERS_ORIGIN } from "../website/hosts";
import { clearGoogleCookie, finishGoogle, googleLoginReady, startGoogle } from "../website/google-login";
import { ContentError } from "../website/model";
import { allowed } from "../website/rate";
import { allowKind, allowList, MOST_ALLOWED } from "./allow";
import { confirm, HOLD_MINUTES, officeBookings, read, reserve, type OfficeBooking } from "./bookings";
import { daysOf, offerFor, offersFor, optionIn, priceOf, type Offer } from "./catalog";
import { codeBlock, guide } from "./guide";
import { addDays, contactOf, dayStart, PartnerError, UUID, type Mode } from "./model";
import { esc, keptQuery, langCookie, langOf, linkIn, page, sayIn, type Say } from "./page";
import { acceptTerms, accountFor, askContract, cutoffDays, join, listTokens, LOG_DAYS, makeToken, OVERLAP_HOURS, recentRequests, revokeToken, sessionCookie, setAllow, signedIn, signIn, signOut, TERMS_VERSION, TOKEN_DAYS, tokenOpen, type Account, type Caller, type LogRow, type Person, type Token } from "./store";

// The partner site at partners.localalike.com: how to connect, the guide, and each partner's own account: its test
// and live systems, tokens, history, and a page that sells a trip by payment link without any API.

type Link = (path: string) => string;
const locale = (say: Say) => say("th-TH-u-ca-buddhist", "en-GB");
const day = (at: number | string, say: Say) => new Date(at).toLocaleDateString(locale(say), { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
const when = (at: number | string, say: Say) => new Date(at).toLocaleString(locale(say), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
const travelDay = (value: string, say: Say) => day(dayStart(value), say);
const money = (satang: number) => "฿" + (satang / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
const formId = () => crypto.randomUUID();
const TERMS = { th: "ฉันยอมรับ", en: "I accept the " };
const STATUS: Record<string, [string, string]> = { ON_HOLD: ["กันที่นั่งไว้", "On hold"], PENDING: ["รอชำระเงิน", "Waiting for payment"], CONFIRMED: ["จองสำเร็จ", "Confirmed"], EXPIRED: ["หมดเวลา", "Expired"], CANCELLED: ["ยกเลิกแล้ว", "Cancelled"] };
const statusBadge = (status: string, say: Say) => `<span class="badge s-${status.toLowerCase().replace("_", "-")}">${say(...(STATUS[status] || [status, status]))}</span>`;
const systemName = (mode: Mode, say: Say) => (mode === "live" ? say("ระบบจริง", "Live system") : say("ระบบทดสอบ", "Test system"));

function home(say: Say, link: Link, person: Person | null) {
  const sample = `POST /api/v1/availability\n\n[\n  {\n    "id": "2027-02-14",\n    "status": "AVAILABLE",\n    "vacancies": 8,\n    "capacity": 12,\n    "unitPricing": [\n      { "unitId": "adult", "retail": 250000 }\n    ]\n  }\n]`;
  return `<section class="hero"><div><h1>${say("เชื่อมระบบของคุณกับ Local Alike", "Connect your system to Local Alike")}</h1>
<p>${say("API มาตรฐาน OCTO สำหรับตรวจที่นั่งและจองแบบเรียลไทม์ ลงทะเบียน รับ token และเริ่มทดสอบได้เองทันที ไม่ต้องรออนุมัติ", "An OCTO-standard API for live seats and bookings. Register, get a token and start testing by yourself, with no approval to wait for.")}</p>
<div class="actions"><a class="btn main" href="${link("/account")}">${person ? say("เปิดบัญชีของฉัน", "Open my account") : say("เริ่มเชื่อมต่อ", "Start connecting")}</a><a class="btn" href="${link("/docs")}">${say("อ่านคู่มือ", "Read the guide")}</a></div></div>
<figure class="sample"><figcaption>${say("ตัวอย่างคำตอบ", "A sample answer")}</figcaption><pre tabindex="0"><code>${esc(sample)}</code></pre></figure></section>
<section><h2>${say("เชื่อมต่อใน 3 ขั้น", "Connected in 3 steps")}</h2><ol class="flow">
<li><h3>${say("ลงทะเบียนและรับ token ทดสอบ", "Register and get a test token")}</h3><p>${say("เข้าสู่ระบบด้วย Google กรอกชื่อธุรกิจ แล้วสร้าง token ได้ทันที", "Sign in with Google, enter your business name and make a token at once.")}</p></li>
<li><h3>${say("ทดสอบในระบบทดสอบ", "Try it in the test system")}</h3><p>${say("อ่านข้อมูลจริง แต่การจองเป็นการจำลอง ไม่กระทบที่นั่งและไม่มีการเก็บเงิน", "It reads real data, but bookings are pretend: no seat is touched and no money is taken.")}</p></li>
<li><h3>${say("สลับเป็นระบบจริงเมื่อพร้อม", "Switch to live when you are ready")}</h3><p>${say("สร้าง token จริงเองได้ ที่อยู่ API และรูปแบบข้อมูลเหมือนเดิมทุกอย่าง", "Make a live token yourself. The address and the data stay exactly the same.")}</p></li></ol>
<p><a href="${link("/docs")}#start">${say("ดูบทเรียนเชื่อมต่อทีละขั้น พร้อมตัวอย่าง cURL, Node.js และ Python", "See the step-by-step lesson, with cURL, Node.js and Python examples")}</a></p></section>
<section><h2>${say("ระบบทำงานเองอัตโนมัติ", "The system runs by itself")}</h2><dl class="facts">
<div><dt>${say("ที่นั่งตรงกันเสมอ", "Seats always match")}</dt><dd>${say("ใช้ที่นั่งชุดเดียวกับเว็บไซต์ Local Alike และตรวจในคำสั่งเดียวกับที่จอง จึงไม่มีการจองซ้อน", "The seats are the ones our website sells, checked in the same statement that books, so nothing is sold twice.")}</dd></div>
<div><dt>${say("ยืนยันเมื่อจ่ายเงิน", "Confirmed on payment")}</dt><dd>${say(`ผู้เดินทางจ่ายผ่านลิงก์ของเรา สถานะเปลี่ยนเป็น CONFIRMED เอง และหากไม่จ่ายใน ${HOLD_MINUTES.direct} นาที ที่นั่งถูกปล่อยคืนเอง`, `The traveller pays by our link and the status turns CONFIRMED by itself. Unpaid after ${HOLD_MINUTES.direct} minutes, the seats are released by themselves.`)}</dd></div>
<div><dt>${say("ประวัติครบในบัญชี", "Full history in your account")}</dt><dd>${say(`ทุกการจองและทุกคำขอ API ย้อนหลัง ${LOG_DAYS} วัน แยกระบบทดสอบกับระบบจริง`, `Every booking and every API request of the last ${LOG_DAYS} days, test and live kept apart.`)}</dd></div>
<div><dt>${say("ควบคุม token ได้เอง", "Tokens under your control")}</dt><dd>${say("สร้าง เปลี่ยน ยกเลิก และจำกัด IP หรือโดเมนที่เรียกได้ มีผลทันที", "Make, replace and revoke them, and limit the IPs or domains they work from. It applies at once.")}</dd></div></dl></section>
<section class="pair"><div><h2>${say("จ่ายผ่าน Local Alike", "Pay through Local Alike")}</h2><p>${say("ใช้ได้ทันทีหลังลงทะเบียน ระบบของคุณกันที่นั่ง แล้วส่งลิงก์จ่ายเงินของเราให้ผู้เดินทาง", "Works as soon as you register. Your system holds the seats and passes our payment link to the traveller.")}</p></div>
<div><h2>${say("ทำสัญญา จ่ายภายหลัง", "Contract, pay later")}</h2><p>${say("เห็นราคาสุทธิของคุณและยืนยันการจองได้ทันที ทีมงานต้องอนุมัติสัญญาก่อน", "You see your own net prices and confirm at once. Our team approves the contract first.")}</p></div></section>`;
}

/** Draft wording. The business owner reviews it before the site opens; raise TERMS_VERSION in store.ts when it changes. */
function terms(say: Say) {
  const items: [string, string][] = [
    ["ใช้ token เฉพาะธุรกิจของคุณ เก็บเป็นความลับ และแจ้งเราทันทีหากรั่ว คุณรับผิดชอบการจองที่ทำด้วย token ของคุณ", "Use your tokens for your own business only, keep them secret and tell us at once if one leaks. You are responsible for bookings made with them."],
    ["แสดงชื่อทริป ราคา และเงื่อนไขให้ตรงกับที่ API ส่งให้ และอย่าแจ้งว่าจองสำเร็จก่อนสถานะเป็น CONFIRMED", "Show trips, prices and conditions as the API gives them, and never tell a traveller it is booked before the status is CONFIRMED."],
    ["ส่งข้อมูลผู้เดินทางเท่าที่จำเป็นต่อการจอง และต้องแจ้งผู้เดินทางว่าข้อมูลจะถูกส่งให้ Local Alike", "Send only the traveller details a booking needs, and tell travellers that you pass them to Local Alike."],
    ["การจองที่จ่ายผ่าน Local Alike ใช้เงื่อนไขการยกเลิกของเว็บไซต์ การจองแบบสัญญาใช้เงื่อนไขในสัญญา", "Bookings paid through Local Alike follow the website's cancellation terms. Contract bookings follow the contract."],
    ["เราอาจจำกัดหรือระงับการเข้าถึงเมื่อมีการใช้งานผิดปกติ และจะแจ้งก่อนเปลี่ยน API ในแบบที่กระทบระบบของคุณ", "We may limit or suspend access when it is misused, and we will tell you before changing the API in a way that affects your system."],
  ];
  return `<article class="narrow"><h1>${say("ข้อกำหนดการใช้ API", "API terms")}</h1><ol class="terms">${items.map(([th, en]) => `<li>${say(th, en)}</li>`).join("")}</ol><p class="quiet">${say("ฉบับวันที่", "Version")} ${day(TERMS_VERSION, say)}</p></article>`;
}
const consent = (say: Say, link: Link) => `<label class="check"><input type="checkbox" name="terms" value="${TERMS_VERSION}" required><span>${say(TERMS.th, TERMS.en)}<a href="${link("/terms")}" target="_blank" rel="noopener">${say("ข้อกำหนดการใช้ API", "API terms")}</a></span></label>`;

function joinForm(person: Person, say: Say, link: Link) {
  return `<article class="narrow"><h1>${say("ลงทะเบียนพาร์ตเนอร์", "Register as a partner")}</h1><p>${say("ลงทะเบียนเสร็จแล้วสร้าง token ได้ทันที", "Once you register you can make a token at once.")}</p><form method="post" action="/api/partner-site/join" class="card">
<label>${say("ชื่อธุรกิจ", "Business name")}<input name="business" required maxlength="120" autocomplete="organization"></label>
<label>${say("ชื่อผู้ติดต่อ", "Contact name")}<input name="contact" required maxlength="120" autocomplete="name" value="${esc(person.name)}"></label>
<label>${say("โทรศัพท์ (ไม่บังคับ)", "Phone (optional)")}<input name="phone" type="tel" maxlength="30" autocomplete="tel"></label>
<p class="quiet">${say("อีเมล", "Email")}: ${esc(person.email)}</p>
<label class="check"><input type="checkbox" name="contract" value="yes"><span>${say("ขอทำสัญญาจ่ายภายหลังด้วย ระหว่างรออนุมัติยังใช้แบบจ่ายผ่าน Local Alike ได้", "Also ask for a pay-later contract. You can pay through Local Alike while you wait.")}</span></label>
${consent(say, link)}<button class="btn main">${say("ลงทะเบียน", "Register")}</button></form></article>`;
}

/** The fields that say where a token works from. The list is hidden by partner.js while "anywhere" is chosen. */
function allowFields(say: Say, allow: string) {
  const kind = allowKind(allow), option = (value: string, th: string, en: string) => `<option value="${value}"${value === kind ? " selected" : ""}>${say(th, en)}</option>`;
  return `<label>${say("เรียกใช้ได้จาก", "It works from")}<select name="allowKind" data-allow-kind>${option("any", "ทุกที่ (ไม่จำกัด)", "Anywhere (no limit)")}${option("ip", "IP ที่ระบุเท่านั้น", "Listed IP addresses only")}${option("domain", "โดเมนที่ระบุเท่านั้น", "Listed domains only")}</select></label>
<label data-allow-list>${say("IP หรือโดเมน บรรทัดละหนึ่งรายการ", "IP addresses or domains, one a line")}<textarea name="allow" rows="3" maxlength="2000" spellcheck="false" autocomplete="off" placeholder="203.0.113.10">${esc(allow)}</textarea><small>${say(`สูงสุด ${MOST_ALLOWED} รายการ โดเมนจะใช้ IP ที่ DNS ของโดเมนชี้อยู่ ต้องตรงกับ IP ขาออกของ server คุณ`, `${MOST_ALLOWED} at most. A domain stands for the IPs its DNS names, which must match your server's outgoing IP.`)}</small></label>`;
}
function tokenRow(token: Token, say: Say) {
  const now = Date.now(), open = tokenOpen(token, now), id = `t-${esc(token.id)}`, env = `<input type="hidden" name="env" value="${token.mode}">`;
  const state = token.revoked ? say("ยกเลิกแล้ว", "Revoked") : token.expires <= now ? say("หมดอายุแล้ว", "Expired") : token.replaced_by ? when(token.expires, say) : day(token.expires, say);
  const fact = (label: string, value: string) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  return `<li class="token${open ? "" : " off"}"><div class="token-main"><strong>${esc(token.name)}</strong><code>la_${token.mode}_••••${esc(token.last)}</code></div>
<dl class="token-facts">${fact(say("สิทธิ์", "It can"), token.scopes.includes("book") ? say("อ่านและจอง", "Read and book") : say("อ่านอย่างเดียว", "Read only"))}${fact(say("ใช้ได้ถึง", "Works until"), state)}${fact(say("ใช้ล่าสุด", "Last used"), token.used ? when(token.used, say) : say("ยังไม่เคยใช้", "Never"))}${fact(say("เรียกได้จาก", "Works from"), token.allow ? allowList(token.allow).map(esc).join("<br>") : say("ทุกที่", "Anywhere"))}</dl>
${open ? `<div class="actions"><button type="button" class="btn" data-open="${id}-allow">${say("จำกัดที่มา", "Limit access")}</button>${token.replaced_by ? "" : `<button type="button" class="btn" data-open="${id}-replace">${say("เปลี่ยน", "Replace")}</button>`}<button type="button" class="btn" data-open="${id}-revoke">${say("ยกเลิก", "Revoke")}</button></div>
<dialog id="${id}-allow"><h2>${say("token นี้เรียกใช้ได้จากที่ไหน", "Where this token works from")}</h2><form method="post" action="/api/partner-site/allow"><input type="hidden" name="id" value="${esc(token.id)}">${env}${allowFields(say, token.allow)}<div class="actions"><button type="button" class="btn" data-close>${say("ปิด", "Close")}</button><button class="btn main">${say("บันทึก", "Save")}</button></div></form></dialog>
${token.replaced_by ? "" : `<dialog id="${id}-replace"><h2>${say("เปลี่ยน token นี้?", "Replace this token?")}</h2><p>${say(`คุณจะได้ token ใหม่ ตัวเดิมยังใช้ได้อีก ${OVERLAP_HOURS} ชั่วโมง`, `You get a new token. The old one works for ${OVERLAP_HOURS} more hours.`)}</p><form method="post" action="/api/partner-site/token" class="actions"><input type="hidden" name="replaces" value="${esc(token.id)}">${env}<input type="hidden" name="form" value="${formId()}"><button type="button" class="btn" data-close>${say("ปิด", "Close")}</button><button class="btn main">${say("เปลี่ยน", "Replace")}</button></form></dialog>`}
<dialog id="${id}-revoke"><h2>${say("ยกเลิก token นี้?", "Revoke this token?")}</h2><p>${say("ระบบที่ใช้ token นี้จะเชื่อมต่อไม่ได้ทันที และเรียกคืนไม่ได้", "Systems using it stop working at once. This cannot be undone.")}</p><form method="post" action="/api/partner-site/revoke" class="actions"><input type="hidden" name="id" value="${esc(token.id)}">${env}<button type="button" class="btn" data-close>${say("ปิด", "Close")}</button><button class="btn main">${say("ยกเลิก token", "Revoke token")}</button></form></dialog>` : ""}</li>`;
}

const cells = (head: string[], rows: string[][]) => `<div class="scroll"><table class="list"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell, i) => `<td data-label="${head[i]}">${cell}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
function history(mode: Mode, view: string, bookings: OfficeBooking[], requests: LogRow[], say: Say, link: Link) {
  const tab = (id: string, label: string, count: number) => `<a href="${link("/account")}?env=${mode}&amp;view=${id}#history"${id === view ? ' aria-current="true"' : ""}>${label} <span>${count}</span></a>`;
  const list = view === "requests"
    ? requests.length ? cells([say("เวลา", "Time"), say("คำขอ", "Request"), "Token", say("ผล", "Result"), say("ใช้เวลา", "Took")], requests.map((r) => [when(r.at, say), `<code>${esc(r.action)}</code>`, esc(r.token_name || "-"), `<span class="badge ${r.status < 400 ? "s-confirmed" : "s-expired"}">${r.status}</span>${r.error ? ` <code>${esc(r.error)}</code>` : ""}`, `${r.ms} ms`]))
      : `<p class="empty">${say(`ยังไม่มีคำขอใน${systemName(mode, say)} ช่วง ${LOG_DAYS} วันที่ผ่านมา`, `No requests in the ${systemName(mode, say).toLowerCase()} in the last ${LOG_DAYS} days.`)}</p>`
    : bookings.length ? cells([say("จองเมื่อ", "Booked"), say("ทริป", "Trip"), say("วันเดินทาง", "Travel day"), say("จำนวน", "Guests"), say("ยอด", "Amount"), say("สถานะ", "Status"), say("เลขอ้างอิง", "Reference")], bookings.map((b) => [when(b.created, say), `${esc(b.title)}<small>${esc(b.option_label)}</small>`, travelDay(b.day, say), String(b.quantity), money(b.amount), statusBadge(b.status, say) + (b.cancelRequested ? `<small>${say("ส่งคำขอยกเลิกแล้ว", "Cancellation requested")}</small>` : ""), `<code>${esc(b.order_id)}</code>${b.reference ? `<small>${esc(b.reference)}</small>` : ""}`]))
      : `<p class="empty">${say(`ยังไม่มีการจองใน${systemName(mode, say)}`, `No bookings in the ${systemName(mode, say).toLowerCase()} yet.`)}</p>`;
  return `<section id="history"><div class="section-head"><h2>${say("ประวัติรายการ", "History")}</h2><div class="pills" role="group" aria-label="${say("ชนิดรายการ", "Kind of record")}">${tab("bookings", say("การจอง", "Bookings"), bookings.length)}${tab("requests", say("คำขอ API", "API requests"), requests.length)}</div></div>
<div data-live>${list}</div><p class="quiet" data-live-note>${say("อัปเดตอัตโนมัติทุก 30 วินาที", "Refreshes by itself every 30 seconds.")}</p></section>`;
}

type Shown = { env: Mode; view: string; token?: string };
async function accountPage(account: Account, person: Person, say: Say, link: Link, shown: Shown) {
  const kind = account.kind === "contract" ? say("มีสัญญา จ่ายภายหลัง", "Contract, pay later") : say("จ่ายผ่าน Local Alike", "Pay through Local Alike");
  const head = (extra = "") => `<div class="account-head"><div><h1>${esc(account.business)}</h1><p>${kind} · <span class="quiet">${esc(person.email)}</span></p></div><div class="actions">${extra}<form method="post" action="/api/partner-site/signout"><button class="btn">${say("ออกจากระบบ", "Sign out")}</button></form></div></div>`;
  if (account.status !== "active") return head() + `<p class="notice" role="alert">${say("บัญชีนี้ถูกระงับ token ทั้งหมดหยุดใช้งาน กรุณาติดต่อ Local Alike", "This account is suspended and its tokens do not work. Contact Local Alike.")}</p>`;
  if (account.terms !== TERMS_VERSION) return head() + `<form method="post" action="/api/partner-site/terms" class="card narrow"><h2>${say("ยอมรับข้อกำหนดก่อนสร้าง token", "Accept the terms before making a token")}</h2>${consent(say, link)}<button class="btn main">${say("ยอมรับ", "Accept")}</button></form>`;
  const { env, view } = shown, [all, bookings, requests] = await Promise.all([listTokens(account.id), officeBookings(account.id, env), recentRequests({ account: account.id, mode: env })]), tokens = all.filter((token) => token.mode === env);
  const system = (mode: Mode, note: string) => `<a href="${link("/account")}?env=${mode}"${mode === env ? ' aria-current="true"' : ""}><strong>${systemName(mode, say)}</strong><span>${note}</span></a>`;
  const asking = account.kind === "contract" ? "" : account.contract === "requested" ? `<section><h2>${say("สัญญาจ่ายภายหลัง", "Pay-later contract")}</h2><p>${say("ทีมงานได้รับคำขอแล้วและจะติดต่อกลับ", "Our team has your request and will contact you.")}</p></section>`
    : `<section class="ask"><div><h2>${say("สัญญาจ่ายภายหลัง", "Pay-later contract")}</h2><p>${say("เห็นราคาสุทธิและยืนยันการจองโดยยังไม่ต้องจ่าย ทีมงานจะติดต่อกลับเพื่อทำสัญญา", "See net prices and confirm bookings without paying first. Our team will contact you about the contract.")}</p></div><form method="post" action="/api/partner-site/contract"><button class="btn">${say("ส่งคำขอ", "Ask for one")}</button></form></section>`;
  const reveal = shown.token ? `<section class="shown" role="status"><h2>${say("คัดลอก token ตอนนี้", "Copy your token now")}</h2><p>${say("ระบบจะไม่แสดง token นี้อีก", "It will not be shown again.")}</p>${codeBlock(say, { token: shown.token })}</section>` : "";
  return `${head(`<a class="btn main" href="${link("/sell")}">${say("ขายทริปด้วยลิงก์", "Sell by link")}</a>`)}${reveal}
<nav class="systems-switch ${env}" aria-label="${say("ระบบ", "System")}">${system("test", say("จำลองการจอง ไม่กระทบที่นั่งจริง", "Pretend bookings. No real seats."))}${system("live", say("จองจริงและเก็บเงินจริง", "Real bookings and real money."))}</nav>
<section><div class="section-head"><h2>Token <span class="badge ${env}">${env === "live" ? say("จริง", "Live") : say("ทดสอบ", "Test")}</span></h2><button type="button" class="btn main" data-open="new-token">${env === "live" ? say("สร้าง token จริง", "Make a live token") : say("สร้าง token ทดสอบ", "Make a test token")}</button></div>
${tokens.length ? `<ul class="tokens">${tokens.map((token) => tokenRow(token, say)).join("")}</ul>` : `<p class="empty">${env === "live" ? say("ยังไม่มี token จริง สร้างได้เองทันทีเมื่อทดสอบครบแล้ว", "No live tokens yet. Make one yourself once your tests pass.") : say(`ยังไม่มี token ทดสอบ สร้างแล้วทำตาม<a href="${link("/docs")}#start">บทเรียนเชื่อมต่อ</a>ได้เลย`, `No test tokens yet. Make one, then follow the <a href="${link("/docs")}#start">lesson</a>.`)}</p>`}</section>
${history(env, view, bookings, requests, say, link)}${asking}
<dialog id="new-token"><h2>${env === "live" ? say("สร้าง token จริง", "Make a live token") : say("สร้าง token ทดสอบ", "Make a test token")}</h2><form method="post" action="/api/partner-site/token"><input type="hidden" name="form" value="${formId()}"><input type="hidden" name="mode" value="${env}"><input type="hidden" name="env" value="${env}">
<label>${say("ชื่อ เช่น ชื่อระบบที่จะใช้", "Name, such as the system that will use it")}<input name="name" required maxlength="60" autocomplete="off"></label>
<label>${say("สิทธิ์", "It can")}<select name="scope"><option value="book">${say("อ่านและจอง", "Read and book")}</option><option value="read">${say("อ่านอย่างเดียว", "Read only")}</option></select></label>
<label>${say("อายุ", "Works for")}<select name="days">${[...TOKEN_DAYS].reverse().map((days) => `<option value="${days}">${days} ${say("วัน", "days")}</option>`).join("")}</select></label>
${allowFields(say, "")}<div class="actions"><button type="button" class="btn" data-close>${say("ปิด", "Close")}</button><button class="btn main">${say("สร้าง", "Make")}</button></div></form></dialog>`;
}
const signInPage = (say: Say) => `<article class="narrow signin"><h1>${say("เข้าสู่ระบบพาร์ตเนอร์", "Partner sign-in")}</h1><p>${say("ใช้บัญชี Google ของธุรกิจ ผู้ที่ยังไม่มีบัญชีพาร์ตเนอร์จะลงทะเบียนในขั้นตอนถัดไป", "Use your business Google account. If you are new, you register in the next step.")}</p>${googleLoginReady() ? `<form method="post" action="/api/partner-site/start"><button class="btn main">${say("เข้าสู่ระบบด้วย Google", "Sign in with Google")}</button></form>` : `<p class="notice" role="alert">${say("ยังเข้าสู่ระบบไม่ได้ในตอนนี้ กรุณาลองใหม่ภายหลัง", "Sign-in is not available right now. Try again later.")}</p>`}</article>`;

/* ---------- selling a trip by payment link, without any API ---------- */
// The partner's own account acts as the caller: the same seats, prices, limits and records as a call with a live token.
const sellerOf = (account: Account): Caller => ({ account, token: "site", mode: "live", scopes: ["read", "book"] });
const SELL_DAYS = 180, MOST_DAYS = 90;
const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
async function sellPage(account: Account, query: URLSearchParams, say: Say, link: Link): Promise<string> {
  const back = `<p><a href="${link("/sell")}">${say("← ทริปทั้งหมด", "← All trips")}</a></p>`, done = query.get("done") || "", slug = query.get("trip") || "";
  const lead = account.kind === "contract" ? say("เลือกทริป วัน และจำนวนคน ระบบจะยืนยันการจองทันทีและบันทึกยอดตามสัญญาของคุณ", "Pick a trip, a day and the guests. The booking is confirmed at once and the amount is recorded under your contract.")
    : say(`เลือกทริป วัน และจำนวนคน แล้วรับลิงก์จ่ายเงินไปส่งให้ลูกค้า ที่นั่งถูกกันไว้ ${HOLD_MINUTES.direct} นาที และการจองสำเร็จเองเมื่อลูกค้าจ่าย`, `Pick a trip, a day and the guests, then send your customer the payment link. The seats are held for ${HOLD_MINUTES.direct} minutes and the booking completes by itself when the customer pays.`);
  if (done && UUID.test(done)) {
    const booking = await read(sellerOf(account), done, true), url = booking.localalike.paymentUrl, amount = booking.pricing ? money(booking.pricing.retail) : "";
    return `<article class="narrow"><h1>${say("ขายทริปด้วยลิงก์", "Sell by link")}</h1><div data-live><p class="result">${statusBadge(booking.status, say)} <code>${esc(booking.id)}</code>${amount ? ` · ${amount}` : ""} · ${travelDay(booking.availabilityId, say)}</p>
${url ? `<h2>${say("ส่งลิงก์นี้ให้ลูกค้า", "Send this link to your customer")}</h2>${codeBlock(say, { link: url })}<p>${say(`ลูกค้าต้องจ่ายก่อน ${booking.utcExpiresAt ? when(booking.utcExpiresAt, say) : ""} น. หากไม่จ่าย ที่นั่งจะถูกปล่อยคืนเอง หน้านี้อัปเดตสถานะให้อัตโนมัติ`, `The customer must pay before ${booking.utcExpiresAt ? when(booking.utcExpiresAt, say) : ""}. If not, the seats are released by themselves. This page follows the status for you.`)}</p>`
      : booking.status === "CONFIRMED" ? `<p>${say("จองสำเร็จแล้ว ทีมงาน Local Alike ได้รับการจองนี้แล้ว", "It is booked. The Local Alike team has this booking.")}</p>` : booking.status === "PENDING" ? `<p>${say("กำลังรอผลการจ่ายเงิน", "Waiting for the payment result.")}</p>` : `<p>${say("การจองนี้ไม่มีผลแล้ว ที่นั่งถูกปล่อยคืน สร้างรายการใหม่ได้", "This booking no longer stands and its seats were released. You can make a new one.")}</p>`}</div>
<div class="actions"><a class="btn main" href="${link("/sell")}">${say("ขายทริปอื่น", "Sell another trip")}</a><a class="btn" href="${link("/account")}?env=live#history">${say("ดูประวัติรายการ", "See the history")}</a></div></article>`;
  }
  if (!slug) {
    const offers = await offersFor(account);
    return `<h1>${say("ขายทริปด้วยลิงก์", "Sell by link")}</h1><p>${lead}</p>${offers.length ? `<ul class="trips">${offers.map((offer) => `<li><div><strong>${esc(offer.trip.title)}</strong>${offer.trip.place ? `<small>${esc(offer.trip.place)}</small>` : ""}</div><a class="btn" href="${link("/sell")}?trip=${encodeURIComponent(offer.trip.slug)}">${say("เลือกทริปนี้", "Choose")}</a></li>`).join("")}</ul>` : `<p class="empty">${say("ยังไม่มีทริปที่เปิดขายให้พาร์ตเนอร์ในตอนนี้", "No trips are on sale to partners right now.")}</p>`}`;
  }
  let offer: Offer;
  try { offer = await offerFor(account, slug); } catch { return `<h1>${say("ขายทริปด้วยลิงก์", "Sell by link")}</h1>${back}<p class="empty">${say("ไม่พบทริปนี้ หรือทริปนี้ไม่ได้เปิดขายให้คุณ", "This trip was not found or is not on sale to you.")}</p>`; }
  const option = offer.options.find((item) => item.id === query.get("option")) || offer.options[0], from = today();
  const days = (await daysOf(offer, option, from, addDays(from, SELL_DAYS))).filter((item) => !item.closed && (item.left === null || item.left > 0) && item.cutoff > Date.now()).slice(0, MOST_DAYS);
  const priceFor = (unit: string) => { try { return days[0] ? money(priceOf(offer, option, days[0].day, new Map([[unit, 1]])).amount) : ""; } catch { return ""; } };
  const first = Math.max(1, option.min || 1);
  const pick = offer.options.length > 1 ? `<form method="get" action="${link("/sell")}" class="card" data-auto><input type="hidden" name="trip" value="${esc(offer.trip.slug)}"><label>${say("ตัวเลือก", "Option")}<select name="option">${offer.options.map((item) => `<option value="${esc(item.id)}"${item.id === option.id ? " selected" : ""}>${esc(item.label)}</option>`).join("")}</select></label><button class="btn" data-auto-hide>${say("ดูวันที่ของตัวเลือกนี้", "Show this option's days")}</button></form>` : "";
  return `<article class="narrow"><h1>${esc(offer.trip.title)}</h1>${back}${pick}
${days.length ? `<form method="post" action="/api/partner-site/sell" class="card"><input type="hidden" name="form" value="${formId()}"><input type="hidden" name="trip" value="${esc(offer.trip.slug)}"><input type="hidden" name="option" value="${esc(option.id)}">
<label>${say("วันเดินทาง", "Travel day")}<select name="day" required>${days.map((item) => `<option value="${item.day}">${travelDay(item.day, say)}${item.left === null ? "" : ` · ${say(`เหลือ ${item.left} ที่`, `${item.left} left`)}`}</option>`).join("")}</select></label>
<fieldset><legend>${say("จำนวนผู้เดินทาง", "Guests")}</legend>${offer.units.map((unit, i) => { const price = priceFor(unit.id); return `<label class="qty"><span>${esc(unit.label)}${price ? `<small>${price}</small>` : ""}</span><input type="number" name="qty-${esc(unit.id)}" min="0" max="${Math.max(1, option.max || 50)}" step="1" value="${i ? 0 : first}" inputmode="numeric"></label>`; }).join("")}<small>${say("ราคาที่แสดงเป็นราคาของวันแรกที่ว่าง ยอดจริงจะแสดงหลังสร้างรายการ", "Prices shown are for the first open day. The real total appears once the booking is made.")}</small></fieldset>
<fieldset><legend>${say("ผู้เดินทางหลัก", "Lead traveller")}</legend><div class="two"><label>${say("ชื่อ", "First name")}<input name="firstName" required maxlength="80" autocomplete="off"></label><label>${say("นามสกุล", "Last name")}<input name="lastName" required maxlength="80" autocomplete="off"></label></div>
<label>${say("อีเมล", "Email")}<input name="email" type="email" required maxlength="160" autocomplete="off"></label><label>${say("โทรศัพท์ (ไม่บังคับ)", "Phone (optional)")}<input name="phone" type="tel" maxlength="30" autocomplete="off"></label></fieldset>
<label>${say("เลขอ้างอิงของคุณ (ไม่บังคับ)", "Your own reference (optional)")}<input name="reference" maxlength="120" autocomplete="off"></label>
<button class="btn main">${account.kind === "contract" ? say("ยืนยันการจอง", "Confirm the booking") : say("กันที่นั่งและสร้างลิงก์จ่ายเงิน", "Hold seats and make the payment link")}</button></form>` : `<p class="empty">${say(`ตัวเลือกนี้ไม่มีวันที่ว่างใน ${SELL_DAYS} วันข้างหน้า`, `This option has no open day in the next ${SELL_DAYS} days.`)}</p>`}</article>`;
}

const NOTICES: Record<string, [string, string]> = {
  cancelled: ["ยกเลิกการเข้าสู่ระบบแล้ว", "Sign-in was cancelled."], failed: ["เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่", "Sign-in did not work. Try again."],
  revoked: ["ยกเลิก token แล้ว", "Token revoked."], asked: ["ส่งคำขอสัญญาแล้ว", "Contract request sent."], again: ["แสดง token นี้ไปแล้ว หากไม่ได้คัดลอกไว้ ให้เปลี่ยน token", "This token was already shown. If you did not copy it, replace it."],
  allowed: ["บันทึกแล้ว มีผลกับคำขอถัดไปทันที", "Saved. It applies from the next request."],
};
const PROBLEMS: [RegExp, string][] = [
  [/^Business name is required\.$/, "กรุณากรอกชื่อธุรกิจ"], [/^Contact name is required\.$/, "กรุณากรอกชื่อผู้ติดต่อ"], [/^Token name is required\.$/, "กรุณาตั้งชื่อ token"], [/^Accept the API terms first\.$/, "กรุณายอมรับข้อกำหนดการใช้ API ก่อน"],
  [/^This token cannot be replaced any more\.$/, "token นี้เปลี่ยนไม่ได้แล้ว"], [/^This email address already belongs/, "อีเมลนี้เป็นของพาร์ตเนอร์รายอื่นแล้ว กรุณาติดต่อ Local Alike"],
  [/^Enter at least one IP address\.$/, "กรุณาใส่ IP อย่างน้อยหนึ่งรายการ"], [/^Enter at least one domain\.$/, "กรุณาใส่โดเมนอย่างน้อยหนึ่งรายการ"], [/^"(.*)" is not an IP address or range\.$/, "“$1” ไม่ใช่ IP หรือช่วง IP"], [/^"(.*)" is not a domain\.$/, "“$1” ไม่ใช่ชื่อโดเมน"], [/^A token can list (\d+) addresses at most\.$/, "ใส่ได้สูงสุด $1 รายการ"],
  [/^There are not enough seats left on this day\.$/, "ที่นั่งในวันนี้เหลือไม่พอ"], [/^This day is closed for booking\.$/, "วันนี้ปิดรับจองแล้ว"], [/^Payments are not open right now/, "ยังรับชำระเงินไม่ได้ในตอนนี้ กรุณาลองใหม่ภายหลัง"], [/^You have (\d+) open holds/, "คุณมีรายการที่กันที่นั่งค้างอยู่ $1 รายการ รอให้จ่ายหรือหมดเวลาก่อน"],
  [/^Choose at least one guest\.$/, "กรุณาใส่จำนวนผู้เดินทางอย่างน้อย 1 คน"], [/^A partner can have (\d+) open tokens/, "มี token ที่ยังใช้งานได้ครบ $1 ตัวแล้ว ยกเลิกตัวที่ไม่ใช้ก่อน"],
];
const problemIn = (lang: string, message: string) => { if (lang !== "th") return message; for (const [pattern, thai] of PROBLEMS) if (pattern.test(message)) return message.replace(pattern, thai); return message; };
const envOf = (value: unknown): Mode | "" => (value === "live" || value === "test" ? value : "");

type Extra = { token?: string; problem?: string; status?: number; env?: Mode | "" };
async function showAccount(request: Request, person: Person | null, extra: Extra = {}) {
  const lang = langOf(request), say = sayIn(lang), link = linkIn(request), query = new URL(request.url).searchParams, notice = NOTICES[query.get("notice") || ""];
  const account = person ? await accountFor(person) : null;
  // The live system opens first once it has a token in use; until then the test one does.
  const env: Mode = extra.env || envOf(query.get("env")) || (account && (await listTokens(account.id)).some((token) => token.mode === "live" && tokenOpen(token)) ? "live" : "test"), view = query.get("view") === "requests" ? "requests" : "bookings";
  const line = extra.problem ? `<p class="notice" role="alert">${esc(problemIn(lang, extra.problem))}</p>` : notice ? `<p class="notice" role="status">${say(...notice)}</p>` : "";
  const body = !person ? signInPage(say) : !account ? joinForm(person, say, link) : await accountPage(account, person, say, link, { env, view, token: extra.token });
  return page({ lang, link, path: "/account", query: account ? `?env=${env}&view=${view}` : "", title: say("บัญชีพาร์ตเนอร์", "Partner account"), body: line + body, signedIn: !!person, status: extra.status });
}
async function showSell(request: Request, person: Person | null, extra: Extra & { query?: URLSearchParams } = {}) {
  const lang = langOf(request), say = sayIn(lang), link = linkIn(request), account = person ? await accountFor(person) : null;
  if (!person || !account || account.status !== "active" || account.terms !== TERMS_VERSION) return go(link("/account"));
  const line = extra.problem ? `<p class="notice" role="alert">${esc(problemIn(lang, extra.problem))}</p>` : "";
  return page({ lang, link, path: "/sell", title: say("ขายทริปด้วยลิงก์", "Sell by link"), body: line + (await sellPage(account, extra.query || new URL(request.url).searchParams, say, link)), signedIn: true, status: extra.status });
}

/** GET of a page. */
export async function partnerPage(request: Request, path: string): Promise<Response> {
  const lang = langOf(request), say = sayIn(lang), link = linkIn(request), person = await signedIn(request).catch(() => null), shared = { lang, link, signedIn: !!person };
  if (path === "/") return page({ ...shared, path, title: say("API สำหรับพาร์ตเนอร์", "Partner API"), body: home(say, link, person) });
  if (path === "/docs") return page({ ...shared, path, title: say("คู่มือเชื่อมต่อ API", "Partner API guide"), body: guide(say, link, await cutoffDays()) });
  if (path === "/terms") return page({ ...shared, path, title: say("ข้อกำหนดการใช้ API", "API terms"), body: terms(say) });
  if (path === "/account") return showAccount(request, person);
  if (path === "/sell") {
    try { return await showSell(request, person); } catch (error) {
      if (error instanceof PartnerError) return showSell(request, person, { problem: error.message, status: 400, query: new URLSearchParams() });
      throw error;
    }
  }
  return page({ ...shared, path: "/", title: say("ไม่พบหน้านี้", "Page not found"), status: 404, body: `<article class="narrow"><h1>${say("ไม่พบหน้านี้", "Page not found")}</h1><div class="actions"><a class="btn main" href="${link("/")}">${say("หน้าแรก", "Home")}</a></div></article>` });
}

function go(to: string, cookies: string[] = []) { const headers = new Headers({ Location: to, "Cache-Control": "no-store" }); for (const cookie of cookies) headers.append("Set-Cookie", cookie); return new Response(null, { status: 303, headers }); }
const PAGES = ["/", "/docs", "/account", "/terms", "/sell"];
export async function partnerGet(request: Request, action: string): Promise<Response> {
  const query = new URL(request.url).searchParams, link = linkIn(request);
  if (action === "lang") {
    const [path, rest = ""] = (query.get("back") || "").split("?");
    return go(PAGES.includes(path) ? link(path) + keptQuery(rest ? "?" + rest : "") : link("/"), [langCookie(query.get("to") === "th" ? "th" : "en")]);
  }
  if (action === "google") {
    const { person, problem } = await finishGoogle(request);
    if (!person) return go(link("/account") + "?notice=" + (problem || "failed"), [clearGoogleCookie]);
    return go(link("/account"), [clearGoogleCookie, sessionCookie(await signIn(person))]);
  }
  return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}
/** The site's forms. proxy.ts refuses one sent from another website; a form always says where it came from, so none without that is taken either. */
export async function partnerPost(request: Request, action: string): Promise<Response> {
  const link = linkIn(request), url = new URL(request.url), origin = request.headers.get("origin") || "";
  const plain = (text: string, status: number) => new Response(text, { status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });
  let from = "";
  try { from = new URL(origin).host; } catch { /* missing or unreadable */ }
  if (from !== (request.headers.get("host") || url.host)) return plain("This action can only be done from our own pages.", 403);
  if (Number(request.headers.get("content-length")) > 10_000) return plain("This request is too large.", 413);
  if (!(await allowed(request, "partner-site", 30, 60_000))) return plain("Too many requests. Wait a minute.", 429);
  if (action === "start") { const started = await startGoogle(url.hostname === new URL(PARTNERS_ORIGIN).hostname ? PARTNERS_ORIGIN : url.origin, langOf(request)); return started ? go(started.url, [started.cookie]) : go(link("/account") + "?notice=failed"); }
  if (action === "signout") { await signOut(request); return go(link("/"), [sessionCookie("")]); }
  const person = await signedIn(request);
  if (!person) return go(link("/account"));
  let env: Mode | "" = "", sold: URLSearchParams | undefined;
  try {
    const form = await request.formData(), get = (name: string) => { const value = form.get(name); return typeof value === "string" ? value : ""; };
    env = envOf(get("env"));
    const mine = (notice = "") => link("/account") + (env || notice ? "?" + [env && "env=" + env, notice && "notice=" + notice].filter(Boolean).join("&") : "");
    if (action === "join") { await join(person, { business: get("business"), contact: get("contact"), phone: get("phone"), contract: get("contract"), terms: get("terms") }); return go(link("/account")); }
    const account = await accountFor(person);
    if (!account) return go(link("/account"));
    if (account.status !== "active") return go(link("/account"));
    if (action === "terms") { if (get("terms") !== TERMS_VERSION) throw new PartnerError("BAD_REQUEST", "Accept the API terms first."); await acceptTerms(account, person); return go(link("/account")); }
    if (action === "contract") { await askContract(account, person); return go(mine("asked")); }
    if (action === "revoke") { await revokeToken(person.email, account.id, get("id")); return go(mine("revoked")); }
    if (account.terms !== TERMS_VERSION) throw new PartnerError("BAD_REQUEST", "Accept the API terms first.");
    if (action === "allow") { await setAllow(person.email, account.id, get("id"), get("allowKind"), get("allow")); return go(mine("allowed")); }
    if (action === "token") {
      const token = await makeToken(person.email, account, { name: get("name"), mode: get("mode"), book: get("scope") === "book", days: get("days"), form: get("form"), replaces: get("replaces"), allowKind: get("allowKind"), allow: get("allow") });
      // Shown in this answer only. Loading it again sends the same form, which makes nothing.
      return token ? showAccount(request, person, { token, env }) : go(mine("again"));
    }
    if (action === "sell") {
      // The form's one-time id is the booking's uuid, so sending the form twice makes one booking.
      const uuid = get("form"), slug = get("trip"), option = get("option");
      sold = new URLSearchParams({ trip: slug, option });
      const contact = contactOf({ firstName: get("firstName"), lastName: get("lastName"), emailAddress: get("email"), ...(get("phone").trim() ? { phoneNumber: get("phone") } : {}) });
      const offer = await offerFor(account, slug), unitItems = offer.units.flatMap((unit) => Array.from({ length: Math.min(100, Math.max(0, Math.floor(Number(get("qty-" + unit.id)) || 0))) }, () => ({ unitId: unit.id })));
      optionIn(offer, option);
      if (!unitItems.length) throw new PartnerError("BAD_REQUEST", "Choose at least one guest.");
      const seller = sellerOf(account);
      await reserve(seller, { uuid, productId: slug, optionId: option, availabilityId: get("day"), unitItems }, true);
      await confirm(seller, uuid, { contact, resellerReference: get("reference") }, true);
      return go(link("/sell") + "?done=" + uuid.toLowerCase());
    }
  } catch (error) {
    if (!(error instanceof PartnerError || error instanceof ContentError)) throw error;
    return action === "sell" ? showSell(request, person, { problem: error.message, status: 400, query: sold || new URLSearchParams() }) : showAccount(request, person, { problem: error.message, status: 400, env });
  }
  return plain("Not found", 404);
}
