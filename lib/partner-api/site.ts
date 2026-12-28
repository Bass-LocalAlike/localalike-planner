import { PARTNERS_ORIGIN } from "../website/hosts";
import { clearGoogleCookie, finishGoogle, googleLoginReady, startGoogle } from "../website/google-login";
import { ContentError } from "../website/model";
import { allowed } from "../website/rate";
import { guide } from "./guide";
import { PartnerError } from "./model";
import { esc, langCookie, langOf, linkIn, page, sayIn, type Say } from "./page";
import { acceptTerms, accountFor, askContract, cutoffDays, join, listTokens, makeToken, OVERLAP_HOURS, revokeToken, sessionCookie, signedIn, signIn, signOut, TERMS_VERSION, TOKEN_DAYS, tokenOpen, type Account, type Person, type Token } from "./store";

// The partner site at partners.localalike.com: what the API is, the guide, and each partner's own account and tokens.

const day = (at: number | string, say: Say) => new Date(at).toLocaleDateString(say("th-TH-u-ca-buddhist", "en-GB"), { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
const formId = () => crypto.randomUUID();
const TERMS = { th: "ฉันยอมรับ", en: "I accept the" };

function home(say: Say, link: (path: string) => string, person: Person | null) {
  return `<section class="hero"><h1>${say("ขายทริปชุมชนของ Local Alike ในระบบของคุณ", "Sell Local Alike community trips in your own system")}</h1>
<p>${say("ตรวจที่นั่งและจองทริปได้จากระบบของคุณโดยตรง ที่นั่งชุดเดียวกับเว็บไซต์ของเรา", "Check seats and book trips straight from your system. The seats are the same ones our website sells.")}</p>
<div class="actions"><a class="btn main" href="${link("/account")}">${person ? say("เปิดบัญชีของคุณ", "Open your account") : say("ขอ token", "Get a token")}</a><a class="btn" href="${link("/docs")}">${say("อ่านคู่มือ", "Read the guide")}</a></div></section>
<section class="pair"><div><h2>${say("จ่ายผ่าน Local Alike", "Pay through Local Alike")}</h2><p>${say("ใช้ได้ทันทีหลังลงทะเบียน คุณกันที่นั่ง แล้วส่งลิงก์จ่ายเงินให้ผู้เดินทาง การจองสำเร็จเมื่อจ่ายแล้ว", "Works as soon as you register. You hold the seats and send the traveller our payment link. The booking is confirmed once it is paid.")}</p></div>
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
const consent = (say: Say, link: (path: string) => string) => `<label class="check"><input type="checkbox" name="terms" value="${TERMS_VERSION}" required><span>${say(TERMS.th, TERMS.en)}<a href="${link("/terms")}" target="_blank" rel="noopener">${say("ข้อกำหนดการใช้ API", " API terms")}</a></span></label>`;

function joinForm(person: Person, say: Say, link: (path: string) => string) {
  return `<article class="narrow"><h1>${say("ลงทะเบียนพาร์ตเนอร์", "Register as a partner")}</h1><form method="post" action="/api/partner-site/join" class="card">
<label>${say("ชื่อธุรกิจ", "Business name")}<input name="business" required maxlength="120" autocomplete="organization"></label>
<label>${say("ชื่อผู้ติดต่อ", "Contact name")}<input name="contact" required maxlength="120" autocomplete="name" value="${esc(person.name)}"></label>
<label>${say("โทรศัพท์ (ไม่บังคับ)", "Phone (optional)")}<input name="phone" type="tel" maxlength="30" autocomplete="tel"></label>
<p class="quiet">${say("อีเมล", "Email")}: ${esc(person.email)}</p>
<label class="check"><input type="checkbox" name="contract" value="yes"><span>${say("ขอทำสัญญาจ่ายภายหลังด้วย ระหว่างรออนุมัติยังใช้แบบจ่ายผ่าน Local Alike ได้", "Also ask for a pay-later contract. You can pay through Local Alike while you wait.")}</span></label>
${consent(say, link)}<button class="btn main">${say("ลงทะเบียน", "Register")}</button></form></article>`;
}

function tokenRow(token: Token, say: Say) {
  const now = Date.now(), open = tokenOpen(token, now), id = `t-${esc(token.id)}`;
  const state = token.revoked ? say("ยกเลิกแล้ว", "Revoked") : token.expires <= now ? say("หมดอายุ", "Expired") : `${say("ใช้ได้ถึง", "Works until")} ${token.replaced_by ? new Date(token.expires).toLocaleString(say("th-TH-u-ca-buddhist", "en-GB"), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" }) : day(token.expires, say)}`;
  return `<li class="token${open ? "" : " off"}"><div><strong>${esc(token.name)}</strong><code>la_${token.mode}_••••${esc(token.last)}</code></div>
<p>${token.mode === "live" ? say("ใช้จริง", "Live") : say("ทดสอบ", "Test")} · ${token.scopes.includes("book") ? say("อ่านและจอง", "Read and book") : say("อ่านอย่างเดียว", "Read only")}<br>${state} · ${token.used ? `${say("ใช้ล่าสุด", "Last used")} ${day(token.used, say)}` : say("ยังไม่เคยใช้", "Never used")}</p>
${open ? `<div class="actions">${token.replaced_by ? "" : `<button type="button" class="btn" data-open="${id}-replace">${say("เปลี่ยน", "Replace")}</button>`}<button type="button" class="btn" data-open="${id}-revoke">${say("ยกเลิก", "Revoke")}</button></div>
${token.replaced_by ? "" : `<dialog id="${id}-replace"><h2>${say("เปลี่ยน token นี้?", "Replace this token?")}</h2><p>${say(`คุณจะได้ token ใหม่ ตัวเดิมยังใช้ได้อีก ${OVERLAP_HOURS} ชั่วโมง`, `You get a new token. The old one works for ${OVERLAP_HOURS} more hours.`)}</p><form method="post" action="/api/partner-site/token" class="actions"><input type="hidden" name="replaces" value="${esc(token.id)}"><input type="hidden" name="form" value="${formId()}"><button type="button" class="btn" data-close>${say("ปิด", "Close")}</button><button class="btn main">${say("เปลี่ยน", "Replace")}</button></form></dialog>`}
<dialog id="${id}-revoke"><h2>${say("ยกเลิก token นี้?", "Revoke this token?")}</h2><p>${say("ระบบที่ใช้ token นี้จะเชื่อมต่อไม่ได้ทันที และเรียกคืนไม่ได้", "Systems using it stop working at once. This cannot be undone.")}</p><form method="post" action="/api/partner-site/revoke" class="actions"><input type="hidden" name="id" value="${esc(token.id)}"><button type="button" class="btn" data-close>${say("ปิด", "Close")}</button><button class="btn main">${say("ยกเลิก token", "Revoke token")}</button></form></dialog>` : ""}</li>`;
}
function accountPage(account: Account, person: Person, tokens: Token[], say: Say, link: (path: string) => string, shown: string) {
  const contract = account.kind === "contract" ? say("มีสัญญา จ่ายภายหลัง", "Contract, pay later") : say("จ่ายผ่าน Local Alike", "Pay through Local Alike");
  const head = `<div class="account-head"><div><h1>${esc(account.business)}</h1><p>${contract}<br><span class="quiet">${esc(person.email)}</span></p></div><form method="post" action="/api/partner-site/signout"><button class="btn">${say("ออกจากระบบ", "Sign out")}</button></form></div>`;
  if (account.status !== "active") return head + `<p class="notice" role="alert">${say("บัญชีนี้ถูกระงับ token ทั้งหมดหยุดใช้งาน กรุณาติดต่อ Local Alike", "This account is suspended and its tokens do not work. Contact Local Alike.")}</p>`;
  if (account.terms !== TERMS_VERSION) return head + `<form method="post" action="/api/partner-site/terms" class="card narrow"><h2>${say("ยอมรับข้อกำหนดก่อนสร้าง token", "Accept the terms before making a token")}</h2>${consent(say, link)}<button class="btn main">${say("ยอมรับ", "Accept")}</button></form>`;
  const asking = account.kind === "contract" ? "" : account.contract === "requested" ? `<section><h2>${say("สัญญาจ่ายภายหลัง", "Pay-later contract")}</h2><p>${say("ทีมงานได้รับคำขอแล้วและจะติดต่อกลับ", "Our team has your request and will contact you.")}</p></section>`
    : `<section class="ask"><div><h2>${say("สัญญาจ่ายภายหลัง", "Pay-later contract")}</h2><p>${say("เห็นราคาสุทธิและยืนยันการจองโดยยังไม่ต้องจ่าย ทีมงานจะติดต่อกลับเพื่อทำสัญญา", "See net prices and confirm bookings without paying first. Our team will contact you about the contract.")}</p></div><form method="post" action="/api/partner-site/contract"><button class="btn">${say("ส่งคำขอ", "Ask for one")}</button></form></section>`;
  return `${head}${shown}
<section><div class="section-head"><h2>${say("Token", "Tokens")}</h2><button type="button" class="btn main" data-open="new-token">${say("สร้าง token", "Make a token")}</button></div>
${tokens.length ? `<ul class="tokens">${tokens.map((token) => tokenRow(token, say)).join("")}</ul>` : `<p>${say("ยังไม่มี token เริ่มจาก token ทดสอบ การจองจะไม่กันที่นั่งจริง", "No tokens yet. Start with a test token: its bookings hold no real seats.")}</p>`}</section>${asking}
<dialog id="new-token"><h2>${say("สร้าง token", "Make a token")}</h2><form method="post" action="/api/partner-site/token"><input type="hidden" name="form" value="${formId()}">
<label>${say("ชื่อ เช่น ชื่อระบบที่จะใช้", "Name, such as the system that will use it")}<input name="name" required maxlength="60" autocomplete="off"></label>
<label>${say("ใช้สำหรับ", "For")}<select name="mode"><option value="test">${say("ทดสอบ", "Testing")}</option><option value="live">${say("ใช้จริง", "Live bookings")}</option></select></label>
<label>${say("สิทธิ์", "It can")}<select name="scope"><option value="book">${say("อ่านและจอง", "Read and book")}</option><option value="read">${say("อ่านอย่างเดียว", "Read only")}</option></select></label>
<label>${say("อายุ", "Works for")}<select name="days">${[...TOKEN_DAYS].reverse().map((days) => `<option value="${days}">${days} ${say("วัน", "days")}</option>`).join("")}</select></label>
<div class="actions"><button type="button" class="btn" data-close>${say("ปิด", "Close")}</button><button class="btn main">${say("สร้าง", "Make")}</button></div></form></dialog>`;
}
const signInPage = (say: Say) => `<article class="narrow signin"><h1>${say("เข้าสู่ระบบพาร์ตเนอร์", "Partner sign-in")}</h1><p>${say("ใช้บัญชี Google ของธุรกิจ ผู้ที่ยังไม่มีบัญชีพาร์ตเนอร์จะลงทะเบียนในขั้นตอนถัดไป", "Use your business Google account. If you are new, you register in the next step.")}</p>${googleLoginReady() ? `<form method="post" action="/api/partner-site/start"><button class="btn main">${say("เข้าสู่ระบบด้วย Google", "Sign in with Google")}</button></form>` : `<p class="notice" role="alert">${say("ยังเข้าสู่ระบบไม่ได้ในตอนนี้ กรุณาลองใหม่ภายหลัง", "Sign-in is not available right now. Try again later.")}</p>`}</article>`;

const NOTICES: Record<string, [string, string]> = {
  cancelled: ["ยกเลิกการเข้าสู่ระบบแล้ว", "Sign-in was cancelled."], failed: ["เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่", "Sign-in did not work. Try again."],
  revoked: ["ยกเลิก token แล้ว", "Token revoked."], asked: ["ส่งคำขอสัญญาแล้ว", "Contract request sent."], again: ["แสดง token นี้ไปแล้ว หากไม่ได้คัดลอกไว้ ให้เปลี่ยน token", "This token was already shown. If you did not copy it, replace it."],
};
const PROBLEMS: Record<string, string> = {
  "Business name is required.": "กรุณากรอกชื่อธุรกิจ", "Contact name is required.": "กรุณากรอกชื่อผู้ติดต่อ", "Token name is required.": "กรุณาตั้งชื่อ token", "Accept the API terms first.": "กรุณายอมรับข้อกำหนดการใช้ API ก่อน",
  "This token cannot be replaced any more.": "token นี้เปลี่ยนไม่ได้แล้ว", "This email address already belongs to another partner. Contact Local Alike.": "อีเมลนี้เป็นของพาร์ตเนอร์รายอื่นแล้ว กรุณาติดต่อ Local Alike",
};
async function showAccount(request: Request, person: Person | null, extra: { token?: string; problem?: string; status?: number } = {}) {
  const lang = langOf(request), say = sayIn(lang), link = linkIn(request), key = new URL(request.url).searchParams.get("notice") || "", notice = NOTICES[key];
  const account = person ? await accountFor(person) : null;
  const shown = extra.token ? `<section class="shown" role="status"><h2>${say("คัดลอก token ตอนนี้", "Copy your token now")}</h2><p>${say("ระบบจะไม่แสดง token นี้อีก", "It will not be shown again.")}</p><div class="code"><button type="button" class="btn small" data-copy>${say("คัดลอก", "Copy")}</button><pre tabindex="0"><code>${esc(extra.token)}</code></pre></div></section>` : "";
  const line = extra.problem ? `<p class="notice" role="alert">${esc(lang === "th" ? PROBLEMS[extra.problem] || extra.problem : extra.problem)}</p>` : notice ? `<p class="notice" role="status">${say(...notice)}</p>` : "";
  const body = !person ? signInPage(say) : !account ? joinForm(person, say, link) : accountPage(account, person, await listTokens(account.id), say, link, shown);
  return page({ lang, link, path: "/account", title: say("บัญชีพาร์ตเนอร์", "Partner account"), body: line + body, signedIn: !!person, status: extra.status });
}

/** GET of a page. */
export async function partnerPage(request: Request, path: string): Promise<Response> {
  const lang = langOf(request), say = sayIn(lang), link = linkIn(request), person = await signedIn(request).catch(() => null), shared = { lang, link, signedIn: !!person };
  if (path === "/") return page({ ...shared, path, title: say("API สำหรับพาร์ตเนอร์", "Partner API"), body: home(say, link, person) });
  if (path === "/docs") return page({ ...shared, path, title: say("คู่มือเชื่อมต่อ API", "Partner API guide"), body: guide(say, link, await cutoffDays()) });
  if (path === "/terms") return page({ ...shared, path, title: say("ข้อกำหนดการใช้ API", "API terms"), body: terms(say) });
  if (path === "/account") return showAccount(request, person);
  return page({ ...shared, path: "/", title: say("ไม่พบหน้านี้", "Page not found"), status: 404, body: `<article class="narrow"><h1>${say("ไม่พบหน้านี้", "Page not found")}</h1><div class="actions"><a class="btn main" href="${link("/")}">${say("หน้าแรก", "Home")}</a></div></article>` });
}

const go = (to: string, cookies: string[] = []) => { const headers = new Headers({ Location: to, "Cache-Control": "no-store" }); for (const cookie of cookies) headers.append("Set-Cookie", cookie); return new Response(null, { status: 303, headers }); };
const PAGES = ["/", "/docs", "/account", "/terms"];
export async function partnerGet(request: Request, action: string): Promise<Response> {
  const query = new URL(request.url).searchParams, link = linkIn(request);
  if (action === "lang") return go(link(PAGES.includes(query.get("back") || "") ? query.get("back")! : "/"), [langCookie(query.get("to") === "th" ? "th" : "en")]);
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
  try {
    const form = await request.formData(), get = (name: string) => { const value = form.get(name); return typeof value === "string" ? value : ""; };
    if (action === "join") { await join(person, { business: get("business"), contact: get("contact"), phone: get("phone"), contract: get("contract"), terms: get("terms") }); return go(link("/account")); }
    const account = await accountFor(person);
    if (!account) return go(link("/account"));
    if (account.status !== "active") return go(link("/account"));
    if (action === "terms") { if (get("terms") !== TERMS_VERSION) throw new PartnerError("BAD_REQUEST", "Accept the API terms first."); await acceptTerms(account, person); return go(link("/account")); }
    if (action === "contract") { await askContract(account, person); return go(link("/account") + "?notice=asked"); }
    if (action === "revoke") { await revokeToken(person.email, account.id, get("id")); return go(link("/account") + "?notice=revoked"); }
    if (action === "token") {
      if (account.terms !== TERMS_VERSION) throw new PartnerError("BAD_REQUEST", "Accept the API terms first.");
      const token = await makeToken(person.email, account, { name: get("name"), mode: get("mode"), book: get("scope") === "book", days: get("days"), form: get("form"), replaces: get("replaces") });
      // Shown in this answer only. Loading it again sends the same form, which makes nothing.
      return token ? showAccount(request, person, { token }) : go(link("/account") + "?notice=again");
    }
  } catch (error) {
    if (error instanceof PartnerError || error instanceof ContentError) return showAccount(request, person, { problem: error.message, status: 400 });
    throw error;
  }
  return plain("Not found", 404);
}
