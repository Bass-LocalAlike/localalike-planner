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
<p>${say("เช็กที่นั่งและจองทริปจากระบบของคุณได้เลย สมัครแล้วเริ่มลองได้ทันที ไม่ต้องรอใครอนุมัติ ถ้าใช้มาตรฐาน OCTO อยู่แล้วก็ต่อได้เลย", "Check seats and book trips straight from your own system. Sign up and start testing right away, with nobody to wait for. Already speak OCTO? You can connect as you are.")}</p>
<div class="actions"><a class="btn main" href="${link("/account")}">${person ? say("เปิดบัญชีของฉัน", "Open my account") : say("เริ่มเลย", "Get started")}</a><a class="btn" href="${link("/docs")}">${say("อ่านคู่มือ", "Read the guide")}</a></div></div>
<figure class="sample"><figcaption>${say("หน้าตาคำตอบที่ได้", "What you get back")}</figcaption><pre tabindex="0"><code>${esc(sample)}</code></pre></figure></section>
<section><h2>${say("3 ขั้นก็เชื่อมเสร็จ", "Three steps and you're connected")}</h2><ol class="flow">
<li><h3>${say("สมัครแล้วรับ token ทดสอบ", "Sign up and get a test token")}</h3><p>${say("เข้าด้วย Google บอกชื่อธุรกิจ แล้วสร้าง token ได้เลย", "Sign in with Google, tell us your business name and create your token.")}</p></li>
<li><h3>${say("ลองให้มั่นใจก่อน", "Try things out safely")}</h3><p>${say("ข้อมูลทริปเป็นของจริง แต่จองเล่นได้เต็มที่ ที่นั่งไม่หาย และไม่มีใครโดนเก็บเงิน", "The trips are real but the bookings are practice, so book as much as you like. No seats are used and nobody is charged.")}</p></li>
<li><h3>${say("พร้อมเมื่อไรก็เปิดใช้จริง", "Go live when you're ready")}</h3><p>${say("แค่สร้าง token จริงมาใส่แทน โค้ดที่เขียนไว้ใช้ต่อได้ ไม่ต้องแก้อะไรเพิ่ม", "Create a live token and swap it in. The rest of your code stays as it is.")}</p></li></ol>
<p><a href="${link("/docs")}#start">${say("พาทำทีละขั้น มีตัวอย่าง cURL, Node.js และ Python ให้คัดลอกไปใช้", "Follow along step by step, with cURL, Node.js and Python you can copy")}</a></p></section>
<section><h2>${say("เรื่องที่คุณไม่ต้องคอยดูเอง", "Things you don't have to watch")}</h2><dl class="facts">
<div><dt>${say("ที่นั่งไม่ขายซ้ำ", "No seat is sold twice")}</dt><dd>${say("คุณกับเว็บ Local Alike ขายจากที่นั่งชุดเดียวกัน และเราเช็กให้อีกครั้งตอนที่จอง", "You and our website sell from the same seats, and we check them again at the moment you book.")}</dd></div>
<div><dt>${say("จ่ายปุ๊บ จองให้ปั๊บ", "Paid means booked")}</dt><dd>${say(`พอลูกค้าจ่ายผ่านลิงก์ของเรา สถานะจะเป็น CONFIRMED ให้เลย ถ้าไม่จ่ายใน ${HOLD_MINUTES.direct} นาที เราจะคืนที่นั่ง`, `Once your traveller pays through our link, the booking turns CONFIRMED. If they haven't paid in ${HOLD_MINUTES.direct} minutes, we free the seats for someone else.`)}</dd></div>
<div><dt>${say("ย้อนดูได้ทุกรายการ", "Look back at everything")}</dt><dd>${say(`การจองและคำขอ API ย้อนหลัง ${LOG_DAYS} วันอยู่ในบัญชีของคุณ แยกของทดสอบกับของจริงไว้ให้แล้ว`, `Bookings and API requests from the last ${LOG_DAYS} days are in your account, with test and live kept apart.`)}</dd></div>
<div><dt>${say("token อยู่ในมือคุณ", "You're in charge of your tokens")}</dt><dd>${say("จะสร้าง เปลี่ยน ยกเลิก หรือกำหนดว่าให้ใช้จาก IP หรือโดเมนไหน ก็ทำเองได้ และมีผลทันที", "Create, replace or revoke them, and choose which IPs or domains they work from. Changes apply right away.")}</dd></div></dl></section>
<section class="pair"><div><h2>${say("จ่ายผ่าน Local Alike", "Pay through Local Alike")}</h2><p>${say("สมัครเสร็จก็ใช้ได้เลย คุณกันที่นั่ง แล้วส่งลิงก์จ่ายเงินของเราให้ลูกค้า", "Ready as soon as you sign up. You hold the seats, then send your traveller our payment link.")}</p></div>
<div><h2>${say("ทำสัญญา จ่ายภายหลัง", "Contract, pay later")}</h2><p>${say("เห็นราคาสุทธิของคุณ และยืนยันการจองได้โดยยังไม่ต้องจ่าย แบบนี้ต้องคุยและทำสัญญากับทีมเราก่อน", "See your own net prices and confirm bookings before paying. We'll need to agree a contract with you first.")}</p></div></section>`;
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
  return `<article><h1>${say("ข้อกำหนดการใช้ API", "API terms")}</h1><ol class="terms">${items.map(([th, en]) => `<li>${say(th, en)}</li>`).join("")}</ol><p class="quiet">${say("ฉบับวันที่", "Version")} ${day(TERMS_VERSION, say)}</p></article>`;
}
const consent = (say: Say, link: Link) => `<label class="check"><input type="checkbox" name="terms" value="${TERMS_VERSION}" required><span>${say(TERMS.th, TERMS.en)}<a href="${link("/terms")}" target="_blank" rel="noopener">${say("ข้อกำหนดการใช้ API", "API terms")}</a></span></label>`;

function joinForm(person: Person, say: Say, link: Link) {
  return `<article class="narrow"><h1>${say("มาเป็นพาร์ตเนอร์กัน", "Become a partner")}</h1><p>${say("กรอกแค่นี้ แล้วสร้าง token ได้เลย", "Just a few details, then you can create a token.")}</p><form method="post" action="/api/partner-site/join" class="card">
<label>${say("ชื่อธุรกิจ", "Business name")}<input name="business" required maxlength="120" autocomplete="organization"></label>
<label>${say("เราติดต่อใครได้", "Who should we contact?")}<input name="contact" required maxlength="120" autocomplete="name" value="${esc(person.name)}"></label>
<label>${say("โทรศัพท์ (ไม่บังคับ)", "Phone (optional)")}<input name="phone" type="tel" maxlength="30" autocomplete="tel"></label>
<p class="quiet">${say("อีเมล", "Email")}: ${esc(person.email)}</p>
<label class="check"><input type="checkbox" name="contract" value="yes"><span>${say("อยากทำสัญญาแบบจ่ายภายหลังด้วย ระหว่างรอ ใช้แบบจ่ายผ่าน Local Alike ไปก่อนได้", "I'd also like a pay-later contract. You can use Pay through Local Alike in the meantime.")}</span></label>
${consent(say, link)}<button class="btn main">${say("สมัครเลย", "Sign up")}</button></form></article>`;
}

/** The fields that say where a token works from. The list is hidden by partner.js while "anywhere" is chosen. */
function allowFields(say: Say, allow: string) {
  const kind = allowKind(allow), option = (value: string, th: string, en: string) => `<option value="${value}"${value === kind ? " selected" : ""}>${say(th, en)}</option>`;
  return `<label>${say("ให้ใช้ token นี้ได้จาก", "This token works from")}<select name="allowKind" data-allow-kind>${option("any", "ทุกที่ (ไม่จำกัด)", "Anywhere (no limit)")}${option("ip", "IP ที่ระบุเท่านั้น", "Listed IP addresses only")}${option("domain", "โดเมนที่ระบุเท่านั้น", "Listed domains only")}</select></label>
<label data-allow-list>${say("ใส่ IP หรือโดเมน บรรทัดละอัน", "IP addresses or domains, one per line")}<textarea name="allow" rows="3" maxlength="2000" spellcheck="false" autocomplete="off" placeholder="203.0.113.10">${esc(allow)}</textarea><small>${say(`ใส่ได้ถึง ${MOST_ALLOWED} รายการ ถ้าใส่โดเมน เราจะดู IP จาก DNS ของโดเมนนั้น ซึ่งต้องตรงกับ IP ขาออกของ server คุณ`, `Up to ${MOST_ALLOWED}. For a domain, we look up the IPs in its DNS, and one of them has to be your server's outgoing IP.`)}</small></label>`;
}
function tokenRow(token: Token, say: Say) {
  const now = Date.now(), open = tokenOpen(token, now), id = `t-${esc(token.id)}`, env = `<input type="hidden" name="env" value="${token.mode}">`;
  const state = token.revoked ? say("ยกเลิกแล้ว", "Revoked") : token.expires <= now ? say("หมดอายุแล้ว", "Expired") : token.replaced_by ? when(token.expires, say) : day(token.expires, say);
  const fact = (label: string, value: string) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  return `<li class="token${open ? "" : " off"}"><div class="token-main"><strong>${esc(token.name)}</strong><code>la_${token.mode}_••••${esc(token.last)}</code></div>
<dl class="token-facts">${fact(say("สิทธิ์", "It can"), token.scopes.includes("book") ? say("อ่านและจอง", "Read and book") : say("อ่านอย่างเดียว", "Read only"))}${fact(say("ใช้ได้ถึง", "Works until"), state)}${fact(say("ใช้ล่าสุด", "Last used"), token.used ? when(token.used, say) : say("ยังไม่เคยใช้", "Not yet"))}${fact(say("เรียกได้จาก", "Works from"), token.allow ? allowList(token.allow).map(esc).join("<br>") : say("ทุกที่", "Anywhere"))}</dl>
${open ? `<div class="actions"><button type="button" class="btn" data-open="${id}-allow">${say("จำกัดที่ใช้", "Limit access")}</button>${token.replaced_by ? "" : `<button type="button" class="btn" data-open="${id}-replace">${say("เปลี่ยน", "Replace")}</button>`}<button type="button" class="btn" data-open="${id}-revoke">${say("ยกเลิก", "Revoke")}</button></div>
<dialog id="${id}-allow"><h2>${say("จะให้ใช้ token นี้จากที่ไหนบ้าง", "Where should this token work from?")}</h2><form method="post" action="/api/partner-site/allow"><input type="hidden" name="id" value="${esc(token.id)}">${env}${allowFields(say, token.allow)}<div class="actions"><button type="button" class="btn" data-close>${say("ปิด", "Close")}</button><button class="btn main">${say("บันทึก", "Save")}</button></div></form></dialog>
${token.replaced_by ? "" : `<dialog id="${id}-replace"><h2>${say("เปลี่ยน token นี้?", "Replace this token?")}</h2><p>${say(`เราจะให้ token ใหม่ ส่วนตัวเดิมยังใช้ได้อีก ${OVERLAP_HOURS} ชั่วโมง มีเวลาให้คุณเปลี่ยน`, `You'll get a new token. The old one keeps working for ${OVERLAP_HOURS} hours, so you have time to switch.`)}</p><form method="post" action="/api/partner-site/token" class="actions"><input type="hidden" name="replaces" value="${esc(token.id)}">${env}<input type="hidden" name="form" value="${formId()}"><button type="button" class="btn" data-close>${say("ปิด", "Close")}</button><button class="btn main">${say("เปลี่ยน", "Replace")}</button></form></dialog>`}
<dialog id="${id}-revoke"><h2>${say("ยกเลิก token นี้?", "Revoke this token?")}</h2><p>${say("ระบบที่ใช้ token นี้อยู่จะหยุดทำงานทันที และกู้คืนไม่ได้นะ", "Anything using this token will stop working right away. You can't undo this.")}</p><form method="post" action="/api/partner-site/revoke" class="actions"><input type="hidden" name="id" value="${esc(token.id)}">${env}<button type="button" class="btn" data-close>${say("ปิด", "Close")}</button><button class="btn main">${say("ยกเลิก token", "Revoke token")}</button></form></dialog>` : ""}</li>`;
}

const cells = (head: string[], rows: string[][]) => `<div class="scroll"><table class="list"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell, i) => `<td data-label="${head[i]}">${cell}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
function history(mode: Mode, view: string, bookings: OfficeBooking[], requests: LogRow[], say: Say, link: Link) {
  const tab = (id: string, label: string, count: number) => `<a href="${link("/account")}?env=${mode}&amp;view=${id}#history"${id === view ? ' aria-current="true"' : ""}>${label} <span>${count}</span></a>`;
  const list = view === "requests"
    ? requests.length ? cells([say("เวลา", "Time"), say("คำขอ", "Request"), "Token", say("ผล", "Result"), say("ใช้เวลา", "Took")], requests.map((r) => [when(r.at, say), `<code>${esc(r.action)}</code>`, esc(r.token_name || "-"), `<span class="badge ${r.status < 400 ? "s-confirmed" : "s-expired"}">${r.status}</span>${r.error ? ` <code>${esc(r.error)}</code>` : ""}`, `${r.ms} ms`]))
      : `<p class="empty">${say(`${LOG_DAYS} วันที่ผ่านมายังไม่มีคำขอใน${systemName(mode, say)}เลย`, `Nothing has called the ${systemName(mode, say).toLowerCase()} in the last ${LOG_DAYS} days.`)}</p>`
    : bookings.length ? cells([say("จองเมื่อ", "Booked"), say("ทริป", "Trip"), say("วันเดินทาง", "Travel day"), say("จำนวน", "Guests"), say("ยอด", "Amount"), say("สถานะ", "Status"), say("เลขอ้างอิง", "Reference")], bookings.map((b) => [when(b.created, say), `${esc(b.title)}<small>${esc(b.option_label)}</small>`, travelDay(b.day, say), String(b.quantity), money(b.amount), statusBadge(b.status, say) + (b.cancelRequested ? `<small>${say("ส่งคำขอยกเลิกแล้ว", "Cancellation requested")}</small>` : ""), `<code>${esc(b.order_id)}</code>${b.reference ? `<small>${esc(b.reference)}</small>` : ""}`]))
      : `<p class="empty">${say(`ยังไม่มีการจองใน${systemName(mode, say)} พอมีแล้วจะขึ้นตรงนี้`, `No bookings in the ${systemName(mode, say).toLowerCase()} yet. They'll show up here.`)}</p>`;
  return `<section id="history"><div class="section-head"><h2>${say("ประวัติรายการ", "History")}</h2><div class="pills" role="group" aria-label="${say("ชนิดรายการ", "Kind of record")}">${tab("bookings", say("การจอง", "Bookings"), bookings.length)}${tab("requests", say("คำขอ API", "API requests"), requests.length)}</div></div>
<div data-live>${list}</div><p class="quiet" data-live-note>${say("หน้านี้อัปเดตให้ทุก 30 วินาที", "This list updates every 30 seconds.")}</p></section>`;
}

type Shown = { env: Mode; view: string; token?: string };
async function accountPage(account: Account, person: Person, say: Say, link: Link, shown: Shown) {
  const kind = account.kind === "contract" ? say("มีสัญญา จ่ายภายหลัง", "Contract, pay later") : say("จ่ายผ่าน Local Alike", "Pay through Local Alike");
  const head = (extra = "") => `<div class="account-head"><div><h1>${esc(account.business)}</h1><p>${kind} · <span class="quiet">${esc(person.email)}</span></p></div><div class="actions">${extra}<form method="post" action="/api/partner-site/signout"><button class="btn">${say("ออกจากระบบ", "Sign out")}</button></form></div></div>`;
  if (account.status !== "active") return head() + `<p class="notice" role="alert">${say("บัญชีนี้ถูกพักไว้ และ token ทุกตัวหยุดใช้งานแล้ว ทักมาหาทีม Local Alike ได้เลย", "This account is suspended, so its tokens have stopped working. Please get in touch with the Local Alike team.")}</p>`;
  if (account.terms !== TERMS_VERSION) return head() + `<form method="post" action="/api/partner-site/terms" class="card narrow"><h2>${say("อ่านและยอมรับข้อกำหนดก่อนนะ", "One thing first: our terms")}</h2>${consent(say, link)}<button class="btn main">${say("ยอมรับ", "Accept")}</button></form>`;
  const { env, view } = shown, [all, bookings, requests] = await Promise.all([listTokens(account.id), officeBookings(account.id, env), recentRequests({ account: account.id, mode: env })]), tokens = all.filter((token) => token.mode === env);
  const system = (mode: Mode, note: string) => `<a href="${link("/account")}?env=${mode}"${mode === env ? ' aria-current="true"' : ""}><strong>${systemName(mode, say)}</strong><span>${note}</span></a>`;
  const asking = account.kind === "contract" ? "" : account.contract === "requested" ? `<section><h2>${say("สัญญาจ่ายภายหลัง", "Pay-later contract")}</h2><p>${say("เราได้รับคำขอของคุณแล้ว เดี๋ยวทีมงานติดต่อกลับไป", "We've got your request and will be in touch.")}</p></section>`
    : `<section class="ask"><div><h2>${say("สัญญาจ่ายภายหลัง", "Pay-later contract")}</h2><p>${say("เห็นราคาสุทธิ และยืนยันการจองได้โดยยังไม่ต้องจ่าย ถ้าสนใจบอกเราได้เลย เดี๋ยวทีมงานติดต่อกลับไปคุยเรื่องสัญญา", "See net prices and confirm bookings without paying first. Interested? Let us know and we'll get in touch about a contract.")}</p></div><form method="post" action="/api/partner-site/contract"><button class="btn">${say("สนใจทำสัญญา", "I'm interested")}</button></form></section>`;
  const reveal = shown.token ? `<section class="shown" role="status"><h2>${say("ได้ token แล้ว คัดลอกเก็บไว้เลย", "Here's your token. Copy it now")}</h2><p>${say("เราแสดงให้ดูแค่ครั้งนี้ครั้งเดียว ปิดหน้านี้แล้วจะดูอีกไม่ได้", "We only show it once. After you leave this page, you can't see it again.")}</p>${codeBlock(say, { token: shown.token })}</section>` : "";
  return `${head(`<a class="btn main" href="${link("/sell")}">${say("ขายทริปด้วยลิงก์", "Sell by link")}</a>`)}${reveal}
<nav class="systems-switch ${env}" aria-label="${say("ระบบ", "System")}">${system("test", say("ลองจองได้เต็มที่ ไม่กระทบที่นั่งจริง", "Practice bookings. No real seats."))}${system("live", say("จองจริงและเก็บเงินจริง", "Real bookings and real money."))}</nav>
<section><div class="section-head"><h2>Token <span class="badge ${env}">${env === "live" ? say("จริง", "Live") : say("ทดสอบ", "Test")}</span></h2><button type="button" class="btn main" data-open="new-token">${env === "live" ? say("สร้าง token จริง", "Create a live token") : say("สร้าง token ทดสอบ", "Create a test token")}</button></div>
${tokens.length ? `<ul class="tokens">${tokens.map((token) => tokenRow(token, say)).join("")}</ul>` : `<p class="empty">${env === "live" ? say("ยังไม่มี token จริง ลองจนมั่นใจแล้วค่อยมาสร้างได้เลย", "No live tokens yet. Create one whenever your tests are going well.") : say(`ยังไม่มี token ทดสอบ สร้างสักตัวแล้วไป<a href="${link("/docs")}#start">ทำตามคู่มือทีละขั้น</a>กัน`, `No test tokens yet. Create one, then <a href="${link("/docs")}#start">follow the guide step by step</a>.`)}</p>`}</section>
${history(env, view, bookings, requests, say, link)}${asking}
<dialog id="new-token"><h2>${env === "live" ? say("สร้าง token จริง", "Create a live token") : say("สร้าง token ทดสอบ", "Create a test token")}</h2><form method="post" action="/api/partner-site/token"><input type="hidden" name="form" value="${formId()}"><input type="hidden" name="mode" value="${env}"><input type="hidden" name="env" value="${env}">
<label>${say("ตั้งชื่อให้จำง่าย เช่น ชื่อระบบที่จะเอาไปใช้", "Give it a name, like the system that will use it")}<input name="name" required maxlength="60" autocomplete="off"></label>
<label>${say("สิทธิ์", "It can")}<select name="scope"><option value="book">${say("อ่านและจอง", "Read and book")}</option><option value="read">${say("อ่านอย่างเดียว", "Read only")}</option></select></label>
<label>${say("อายุ", "Works for")}<select name="days">${[...TOKEN_DAYS].reverse().map((days) => `<option value="${days}">${days} ${say("วัน", "days")}</option>`).join("")}</select></label>
${allowFields(say, "")}<div class="actions"><button type="button" class="btn" data-close>${say("ปิด", "Close")}</button><button class="btn main">${say("สร้าง", "Create")}</button></div></form></dialog>`;
}
const signInPage = (say: Say) => `<article class="narrow signin"><h1>${say("ยินดีต้อนรับพาร์ตเนอร์", "Welcome, partners")}</h1><p>${say("เข้าด้วยบัญชี Google ของธุรกิจได้เลย ถ้าเพิ่งมาครั้งแรก เดี๋ยวพาสมัครต่อในหน้าถัดไป", "Sign in with your business Google account. First time here? You can sign up on the next page.")}</p>${googleLoginReady() ? `<form method="post" action="/api/partner-site/start"><button class="btn main">${say("เข้าสู่ระบบด้วย Google", "Sign in with Google")}</button></form>` : `<p class="notice" role="alert">${say("ขอโทษด้วย ตอนนี้ยังเข้าสู่ระบบไม่ได้ ลองใหม่อีกทีภายหลังนะ", "Sorry, sign-in isn't working right now. Please try again later.")}</p>`}</article>`;

/* ---------- selling a trip by payment link, without any API ---------- */
// The partner's own account acts as the caller: the same seats, prices, limits and records as a call with a live token.
const sellerOf = (account: Account): Caller => ({ account, token: "site", mode: "live", scopes: ["read", "book"] });
const SELL_DAYS = 180, MOST_DAYS = 90;
const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
async function sellPage(account: Account, query: URLSearchParams, say: Say, link: Link): Promise<string> {
  const back = `<p><a href="${link("/sell")}">${say("← ทริปทั้งหมด", "← All trips")}</a></p>`, done = query.get("done") || "", slug = query.get("trip") || "";
  const lead = account.kind === "contract" ? say("เลือกทริป วัน และจำนวนคน เรายืนยันการจองให้ทันที แล้วลงยอดไว้ตามสัญญาของคุณ", "Pick a trip, a day and how many people. We confirm it right away and add the amount to your contract.")
    : say(`เลือกทริป วัน และจำนวนคน แล้วเอาลิงก์จ่ายเงินไปส่งให้ลูกค้า เรากันที่นั่งไว้ให้ ${HOLD_MINUTES.direct} นาที ลูกค้าจ่ายเมื่อไรก็จองสำเร็จเมื่อนั้น`, `Pick a trip, a day and how many people, then send your customer the payment link. We hold the seats for ${HOLD_MINUTES.direct} minutes, and it's booked as soon as they pay.`);
  if (done && UUID.test(done)) {
    const booking = await read(sellerOf(account), done, true), url = booking.localalike.paymentUrl, amount = booking.pricing ? money(booking.pricing.retail) : "";
    return `<article class="narrow"><h1>${say("ขายทริปด้วยลิงก์", "Sell by link")}</h1><div data-live><p class="result">${statusBadge(booking.status, say)} <code>${esc(booking.id)}</code>${amount ? ` · ${amount}` : ""} · ${travelDay(booking.availabilityId, say)}</p>
${url ? `<h2>${say("ส่งลิงก์นี้ให้ลูกค้า", "Send this link to your customer")}</h2>${codeBlock(say, { link: url })}<p>${say(`บอกลูกค้าให้จ่ายก่อน ${booking.utcExpiresAt ? when(booking.utcExpiresAt, say) : ""} น. ถ้าเลยเวลาเราจะคืนที่นั่ง เปิดหน้านี้ไว้ สถานะจะอัปเดตให้`, `Ask them to pay before ${booking.utcExpiresAt ? when(booking.utcExpiresAt, say) : ""}. After that we free the seats. Keep this page open and the status will update.`)}</p>`
      : booking.status === "CONFIRMED" ? `<p>${say("จองสำเร็จแล้ว ทีม Local Alike ได้รับการจองนี้เรียบร้อย", "All booked! The Local Alike team has it.")}</p>` : booking.status === "PENDING" ? `<p>${say("กำลังเช็กการจ่ายเงินอยู่ รอสักครู่นะ", "We're checking the payment. Hang on a moment.")}</p>` : `<p>${say("การจองนี้ใช้ไม่ได้แล้ว และเราคืนที่นั่งไปแล้ว ถ้าลูกค้ายังสนใจ ทำรายการใหม่ได้เลย", "This booking has ended and the seats are free again. If your customer still wants to go, just start a new one.")}</p>`}</div>
<div class="actions"><a class="btn main" href="${link("/sell")}">${say("ขายทริปอื่น", "Sell another trip")}</a><a class="btn" href="${link("/account")}?env=live#history">${say("ดูประวัติรายการ", "See the history")}</a></div></article>`;
  }
  if (!slug) {
    const offers = await offersFor(account);
    return `<h1>${say("ขายทริปด้วยลิงก์", "Sell by link")}</h1><p>${lead}</p>${offers.length ? `<ul class="trips">${offers.map((offer) => `<li><div><strong>${esc(offer.trip.title)}</strong>${offer.trip.place ? `<small>${esc(offer.trip.place)}</small>` : ""}</div><a class="btn" href="${link("/sell")}?trip=${encodeURIComponent(offer.trip.slug)}">${say("เลือกทริปนี้", "Choose")}</a></li>`).join("")}</ul>` : `<p class="empty">${say("ตอนนี้ยังไม่มีทริปเปิดให้พาร์ตเนอร์ขาย แวะมาดูใหม่ได้นะ", "There are no trips for partners to sell just yet. Please check back soon.")}</p>`}`;
  }
  let offer: Offer;
  try { offer = await offerFor(account, slug); } catch { return `<h1>${say("ขายทริปด้วยลิงก์", "Sell by link")}</h1>${back}<p class="empty">${say("หาทริปนี้ไม่เจอ หรือยังไม่ได้เปิดให้คุณขาย ลองเลือกทริปอื่นดูนะ", "We can't find this trip, or it isn't open for you to sell. Try another one.")}</p>`; }
  const option = offer.options.find((item) => item.id === query.get("option")) || offer.options[0], from = today();
  const days = (await daysOf(offer, option, from, addDays(from, SELL_DAYS))).filter((item) => !item.closed && (item.left === null || item.left > 0) && item.cutoff > Date.now()).slice(0, MOST_DAYS);
  const priceFor = (unit: string) => { try { return days[0] ? money(priceOf(offer, option, days[0].day, new Map([[unit, 1]])).amount) : ""; } catch { return ""; } };
  const first = Math.max(1, option.min || 1);
  const pick = offer.options.length > 1 ? `<form method="get" action="${link("/sell")}" class="card" data-auto><input type="hidden" name="trip" value="${esc(offer.trip.slug)}"><label>${say("ตัวเลือก", "Option")}<select name="option">${offer.options.map((item) => `<option value="${esc(item.id)}"${item.id === option.id ? " selected" : ""}>${esc(item.label)}</option>`).join("")}</select></label><button class="btn" data-auto-hide>${say("ดูวันที่ของตัวเลือกนี้", "Show this option's days")}</button></form>` : "";
  return `<article class="narrow"><h1>${esc(offer.trip.title)}</h1>${back}${pick}
${days.length ? `<form method="post" action="/api/partner-site/sell" class="card"><input type="hidden" name="form" value="${formId()}"><input type="hidden" name="trip" value="${esc(offer.trip.slug)}"><input type="hidden" name="option" value="${esc(option.id)}">
<label>${say("วันเดินทาง", "Travel day")}<select name="day" required>${days.map((item) => `<option value="${item.day}">${travelDay(item.day, say)}${item.left === null ? "" : ` · ${say(`เหลือ ${item.left} ที่`, `${item.left} left`)}`}</option>`).join("")}</select></label>
<fieldset><legend>${say("จำนวนผู้เดินทาง", "Guests")}</legend>${offer.units.map((unit, i) => { const price = priceFor(unit.id); return `<label class="qty"><span>${esc(unit.label)}${price ? `<small>${price}</small>` : ""}</span><input type="number" name="qty-${esc(unit.id)}" min="0" max="${Math.max(1, option.max || 50)}" step="1" value="${i ? 0 : first}" inputmode="numeric"></label>`; }).join("")}<small>${say("ราคานี้เป็นของวันแรกที่ว่าง วันอื่นอาจต่างไป คุณจะเห็นยอดจริงหลังทำรายการ", "These prices are for the first open day and may differ on others. You'll see the real total once the booking is made.")}</small></fieldset>
<fieldset><legend>${say("ผู้เดินทางหลัก", "Lead traveller")}</legend><div class="two"><label>${say("ชื่อ", "First name")}<input name="firstName" required maxlength="80" autocomplete="off"></label><label>${say("นามสกุล", "Last name")}<input name="lastName" required maxlength="80" autocomplete="off"></label></div>
<label>${say("อีเมล", "Email")}<input name="email" type="email" required maxlength="160" autocomplete="off"></label><label>${say("โทรศัพท์ (ไม่บังคับ)", "Phone (optional)")}<input name="phone" type="tel" maxlength="30" autocomplete="off"></label></fieldset>
<label>${say("เลขอ้างอิงของคุณ (ไม่บังคับ)", "Your own reference (optional)")}<input name="reference" maxlength="120" autocomplete="off"></label>
<button class="btn main">${account.kind === "contract" ? say("ยืนยันการจอง", "Confirm the booking") : say("กันที่นั่งและสร้างลิงก์จ่ายเงิน", "Hold the seats and get the link")}</button></form>` : `<p class="empty">${say(`ตัวเลือกนี้ยังไม่มีวันว่างในอีก ${SELL_DAYS} วันข้างหน้า`, `This option has no open days in the next ${SELL_DAYS} days.`)}</p>`}</article>`;
}

const NOTICES: Record<string, [string, string]> = {
  cancelled: ["ยังไม่ได้เข้าสู่ระบบ พร้อมเมื่อไรกดใหม่ได้เลย", "You're not signed in yet. Try again whenever you're ready."], failed: ["เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้งนะ", "That didn't work. Please try signing in again."],
  revoked: ["ยกเลิก token เรียบร้อย", "Done. That token no longer works."], asked: ["ได้รับคำขอแล้ว เดี๋ยวทีมงานติดต่อกลับไป", "Got it. We'll be in touch about your contract."], again: ["เราแสดง token นี้ไปแล้ว ถ้าคัดลอกไม่ทัน กดเปลี่ยนเพื่อรับตัวใหม่ได้", "We've already shown you this token. Missed it? Replace it to get a new one."],
  allowed: ["บันทึกแล้ว เริ่มใช้ตั้งแต่คำขอถัดไป", "Saved. It applies from your next request."],
};
const PROBLEMS: [RegExp, string][] = [
  [/^Business name is required\.$/, "อย่าลืมใส่ชื่อธุรกิจนะ"], [/^Contact name is required\.$/, "บอกชื่อคนที่เราติดต่อได้ด้วยนะ"], [/^Token name is required\.$/, "ตั้งชื่อ token ก่อนนะ"], [/^Accept the API terms first\.$/, "ต้องยอมรับข้อกำหนดการใช้ API ก่อนนะ"],
  [/^This token cannot be replaced any more\.$/, "token นี้เปลี่ยนไม่ได้แล้ว"], [/^This email address already belongs/, "มีพาร์ตเนอร์รายอื่นใช้อีเมลนี้อยู่แล้ว ทักมาหาทีม Local Alike ได้เลย"],
  [/^Enter at least one IP address\.$/, "ใส่ IP อย่างน้อยหนึ่งอันนะ"], [/^Enter at least one domain\.$/, "ใส่โดเมนอย่างน้อยหนึ่งอันนะ"], [/^"(.*)" is not an IP address or range\.$/, "“$1” ไม่ใช่ IP หรือช่วง IP ลองเช็กอีกที"], [/^"(.*)" is not a domain\.$/, "“$1” ไม่ใช่ชื่อโดเมน ลองเช็กอีกที"], [/^A token can list (\d+) addresses at most\.$/, "ใส่ได้สูงสุด $1 รายการ"],
  [/^There are not enough seats left on this day\.$/, "วันนี้ที่นั่งเหลือไม่พอ ลองลดจำนวนคนหรือเลือกวันอื่นดูนะ"], [/^This day is closed for booking\.$/, "วันนี้ปิดรับจองแล้ว ลองเลือกวันอื่นดูนะ"], [/^Payments are not open right now/, "ขอโทษด้วย ตอนนี้ยังรับชำระเงินไม่ได้ ลองใหม่อีกทีภายหลังนะ"], [/^You have (\d+) open holds/, "คุณกันที่นั่งค้างไว้ $1 รายการแล้ว รอให้ลูกค้าจ่ายหรือหมดเวลาก่อนนะ"],
  [/^Choose at least one guest\.$/, "ใส่จำนวนคนเดินทางอย่างน้อย 1 คนนะ"], [/^A partner can have (\d+) open tokens/, "คุณมี token ที่ใช้งานอยู่ครบ $1 ตัวแล้ว ยกเลิกตัวที่ไม่ใช้ก่อนนะ"],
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
  if (path === "/") return page({ ...shared, path, title: "", body: home(say, link, person) });
  if (path === "/docs") return page({ ...shared, path, title: say("คู่มือเชื่อมต่อ API", "Partner API guide"), body: guide(say, link, await cutoffDays()) });
  if (path === "/terms") return page({ ...shared, path, title: say("ข้อกำหนดการใช้ API", "API terms"), body: terms(say) });
  if (path === "/account") return showAccount(request, person);
  if (path === "/sell") {
    try { return await showSell(request, person); } catch (error) {
      if (error instanceof PartnerError) return showSell(request, person, { problem: error.message, status: 400, query: new URLSearchParams() });
      throw error;
    }
  }
  return page({ ...shared, path: "/", title: say("ไม่พบหน้านี้", "Page not found"), status: 404, body: `<article class="narrow"><h1>${say("หาหน้านี้ไม่เจอ", "We can't find that page")}</h1><div class="actions"><a class="btn main" href="${link("/")}">${say("กลับหน้าแรก", "Back to home")}</a></div></article>` });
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
