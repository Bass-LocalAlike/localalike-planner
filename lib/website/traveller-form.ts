// The page a customer sees straight after paying: who is travelling. Pure rendering.
import { GOOGLE_MARK, dayLabel, esc, googlePolicy, icon, layout, optionText, words, type RenderContext } from "./render";
import { extrasField } from "./sections";
import { MAX_TRAVELLERS, travellerCount, type Person, type TravellerForm, type TravellerLink, type TravellerOrder } from "./travellers";
import { NO_QUESTIONS, choicesOf, fieldName, say, type Answer, type Question, type QuestionSet } from "./trip-questions";

/** The address people see, and the route its form posts to. */
export const TRAVELLERS = "/my-trips/travellers";
export const TRAVELLERS_POST = "/api/site/travellers";
export type TravellerNotice = "saved" | "deleted" | "invalid" | "answers" | "link-off" | "link-full" | "";
/** The owner's group links: who sent their own details, and a link made just now (shown once). */
export type GroupLinks = { list: TravellerLink[]; names: { link: string; name: string }[]; fresh?: string };

/** The trip's own questions (trip-questions.ts), once for the booking or for one row of travellers. */
function askFields(ctx: RenderContext, { questions }: QuestionSet, per: Question["per"], given: Answer[] | undefined, row = "") {
  const thai = !!ctx.thai;
  return questions.filter((q) => q.per === per).map((q) => {
    const name = fieldName(q, row), raw = given?.find((a) => a.id === q.id)?.raw || [], value = esc(raw[0] || ""), need = q.required ? " required" : "", hint = say(q.help, thai);
    const label = `${esc(say(q.label, thai))}${q.required ? ' <b class="ask-need" aria-hidden="true">*</b>' : ""}`, help = hint ? `<small>${esc(hint)}</small>` : "";
    if (q.type === "single" || q.type === "multi" || q.type === "yesno") {
      const kind = q.type === "multi" ? "checkbox" : "radio";
      return `<div class="field ask" role="group" aria-label="${esc(say(q.label, thai))}"><span>${label}</span>${help}<div class="ask-picks">${choicesOf(q).map((c) => `<label><input type="${kind}" name="${name}" value="${c.id}"${kind === "radio" ? need : ""}${raw.includes(c.id) ? " checked" : ""}><span>${esc(say(c, thai))}</span></label>`).join("")}</div></div>`;
    }
    const input = q.type === "long" ? `<textarea name="${name}" maxlength="1000" rows="3"${need}>${value}</textarea>`
      : q.type === "select" ? `<select name="${name}"${need}><option value="">${thai ? "เลือก" : "Choose"}</option>${choicesOf(q).map((c) => `<option value="${c.id}"${raw.includes(c.id) ? " selected" : ""}>${esc(say(c, thai))}</option>`).join("")}</select>`
      : `<input type="${q.type === "number" ? "number" : q.type === "date" ? "date" : "text"}"${q.type === "number" ? ' step="any"' : q.type === "date" ? " data-native" : ' maxlength="300" autocomplete="off"'} name="${name}"${need} value="${value}">`;
    return `<label class="field"><span>${label}</span>${help}${input}</label>`;
  }).join("");
}
const ANSWERS = (ctx: RenderContext) => ctx.thai ? "ยังมีบางข้อที่ไม่ได้ตอบหรือตอบไม่ถูกรูปแบบ ช่วยดูข้อที่มี * อีกครั้งนะคะ" : "Some answers are missing or don't look right. Please check the questions marked *.";

/**
 * Someone who paid by a link from the team has no account yet. Signing in moves this booking into their
 * Google account, so it is in My trips on any device, and reminders, the review request and member offers reach them.
 */
function keepTrip(ctx: RenderContext, lang: string) {
  const t = (en: string, th: string) => ctx.thai ? th : en;
  return `<section class="panel my-google keep-trip"><div><h2>${t("Keep this trip in your account", "เก็บทริปนี้ไว้ในบัญชีของคุณ")}</h2><p>${t("Sign in with Google to see this booking in My trips on any device, and to get trip reminders, a review request after your trip and member offers.", "เข้าสู่ระบบด้วย Google เพื่อดูการจองนี้ในทริปของฉันได้ทุกอุปกรณ์ และรับการแจ้งเตือนทริป คำขอรีวิวหลังเดินทาง และสิทธิพิเศษสำหรับสมาชิก")} ${googlePolicy(ctx)}</p></div><form method="post" action="/api/site/requests"><input type="hidden" name="action" value="google"><input type="hidden" name="lang" value="${esc(lang)}"><button class="btn google-button">${GOOGLE_MARK}<span>${t("Sign in with Google", "เข้าสู่ระบบด้วย Google")}</span></button></form></section>`;
}
export function renderTravellerForm(ctx: RenderContext, order: TravellerOrder, data: { form: TravellerForm | null; stored: boolean; notice: TravellerNotice; locked?: boolean; group?: GroupLinks; signIn?: boolean; ask?: QuestionSet }) {
  const ask = data.ask || NO_QUESTIONS, asks = (key: QuestionSet["hide"][number]) => !ask.hide.includes(key), bad = data.notice === "invalid" || data.notice === "answers";
  const lang = ctx.lang || "en", later = "/my-trips" + (lang === "en" ? "" : "?lang=" + lang), { form } = data;
  const blank: Person = { first: "", last: "", diet: "", health: "" };
  const joined = data.group?.names.length || 0;
  const people = form?.people.length ? form.people : Array.from({ length: Math.max(1, travellerCount(order) - joined) }, () => blank);
  const field = (label: string, input: string) => `<label class="field"><span>${label}</span>${input}</label>`;
  const person = (p: Person, i: number) => `<fieldset class="panel traveller"><legend>Traveller ${i + 1}</legend><button type="button" class="traveller-off" aria-label="Remove this traveller" hidden>${icon("close")}</button><input type="hidden" name="row" value="${i}">
<div class="field-pair">${field("First name", `<input name="first" required maxlength="80" autocomplete="off" value="${esc(p.first)}">`)}${field("Last name", `<input name="last" required maxlength="80" autocomplete="off" value="${esc(p.last)}">`)}</div>
${asks("diet") ? field("Dietary restrictions or food allergies (if any)", `<input name="diet" maxlength="300" autocomplete="off" value="${esc(p.diet)}">`) : ""}${asks("health") ? field("Health conditions (if any)", `<input name="health" maxlength="300" autocomplete="off" value="${esc(p.health)}">`) : ""}${askFields(ctx, ask, "person", p.answers, String(i))}</fieldset>`;
  const hidden = `<input type="hidden" name="lang" value="${esc(lang)}"><input type="hidden" name="order" value="${esc(order.id)}">`;
  const notice = data.notice === "saved" ? "Traveller details received. You can change them until the day before the trip." : data.notice === "deleted" ? "Traveller details deleted." : data.notice === "invalid" ? "Check the names, email and phone number, and tick the agreement." : data.notice === "answers" ? ANSWERS(ctx) : data.notice === "link-off" ? (ctx.thai ? "ปิดลิงก์แล้ว และลบข้อมูลที่ผู้เดินทางคนนั้นส่งมา" : "Link closed. What that traveller sent has been removed.") : data.notice === "link-full" ? (ctx.thai ? "การจองนี้มีลิงก์ครบจำนวนสูงสุดแล้ว" : "This booking already has the most links it can have.") : "";
  const first = !data.stored && !data.notice;
  const body = `<header class="page-head my-head">${first ? `<p class="travellers-done">${icon("shield")}<span>${order.payment === "paid" ? "Payment received. One more step:" : "We are confirming your payment. You can fill this in now:"}</span></p>` : ""}<h1>Traveller details</h1><p>Your guide and the travel insurance need these details before the trip.</p></header>${data.signIn ? keepTrip(ctx, lang) : ""}
${notice ? `<p class="notice${bad ? " notice-bad" : ""}" role="status">${notice}</p>` : ""}
<div class="travellers"><aside class="panel travellers-trip"><h2>${esc(order.title)}</h2><dl><div><dt>วันเดินทาง</dt><dd>${esc(dayLabel(order.day, lang))}</dd></div>${order.option ? `<div><dt>ตัวเลือก</dt><dd>${esc(optionText(order.option, lang))}</dd></div>` : ""}<div><dt>${ctx.thai ? "หมายเลขการจอง" : "Booking number"}</dt><dd>${esc(order.id)}</dd></div></dl>${data.group ? groupPanel(ctx, order, data.group, hidden) : ""}</aside>
${data.locked ? `<div class="panel travellers-form"><p class="notice">Traveller details were already sent for this booking. Only the person who made the booking can change them.</p><p>To change a name, or food and health details, sign in with the account that made the booking, or contact us and we will update them for you.</p><div class="btn-row"><a class="btn btn-brand" href="${later}">My trips</a><a class="btn btn-soft" href="${ctx.base}/contact${lang === "en" ? "" : "?lang=" + lang}">Contact us</a></div></div></div>` : `<form method="post" action="${TRAVELLERS_POST}" class="travellers-form">${hidden}
${data.stored && !form ? `<p class="notice">Details were already sent for this booking. Sending this form replaces them.</p>` : ""}
<p class="travellers-tip">Write each name as it appears on the passport or ID card.</p>
<div id="people" data-max="${MAX_TRAVELLERS}">${people.map(person).join("")}</div>
<button type="button" id="add-person" class="btn btn-soft" hidden>${icon("users")}Add a traveller</button>
<fieldset class="panel traveller"><legend>Contact during the trip</legend><div class="field-pair">${field("อีเมล", `<input type="email" name="email" required maxlength="160" autocomplete="email" value="${esc(form?.email ?? (order.claimed ? "" : order.email))}">`)}${field("WhatsApp or phone, with country code", `<input type="tel" name="phone" required maxlength="30" autocomplete="tel" placeholder="+66 81 234 5678" value="${esc(form?.phone ?? (order.claimed ? "" : order.phone))}">`)}</div>
${asks("remarks") ? field("Remarks (if any)", `<textarea name="remarks" maxlength="1000" rows="3">${esc(form?.remarks)}</textarea>`) : ""}</fieldset>
${ask.questions.some((q) => q.per === "booking") ? `<fieldset class="panel traveller"><legend>${ctx.thai ? "ขอถามเพิ่มเรื่องทริปนี้" : "A few questions about this trip"}</legend>${askFields(ctx, ask, "booking", form?.answers)}</fieldset>` : ""}
${asks("extras") ? extrasField(form?.extra, form?.extraDetail) : ""}
<label class="agree"><input type="checkbox" name="agree" value="yes" required><span>I agree that Local Alike keeps these details, including food and health information, and shares them with the guide and the insurer for this trip only. Everyone listed has agreed too.</span></label>
<div class="btn-row"><button class="btn btn-brand" name="action" value="save">Send traveller details</button><a class="btn btn-soft" href="${later}">${data.stored ? "My trips" : "Later, from My trips"}</a></div></form></div>
${data.stored ? `<form method="post" action="${TRAVELLERS_POST}" class="travellers-delete">${hidden}<button class="text-button" name="action" value="delete">Delete these details</button></form>` : ""}`}`;
  return layout({ ...ctx, indexable: false }, { title: "Traveller details", description: "Traveller details", active: "my-trips", path: "/", body });
}
/** Travelling as a group: one private link per traveller, so each fills in their own name, food and health notes. */
function groupPanel(ctx: RenderContext, order: TravellerOrder, group: GroupLinks, hidden: string) {
  const th = ctx.thai, live = group.list.filter((l) => !l.revoked);
  const nameOf = (id: string) => group.names.find((n) => n.link === id)?.name;
  const rows = live.map((l, i) => { const name = nameOf(l.id); return `<li><span><strong>${name ? esc(name) : (th ? "ลิงก์ที่ " : "Link ") + (i + 1)}</strong><small>${name ? (th ? "ส่งข้อมูลแล้ว" : "Details sent") : th ? "ยังไม่ได้ส่งข้อมูล" : "Not filled in yet"}</small></span>
<form method="post" action="${TRAVELLERS_POST}">${hidden}<input type="hidden" name="link" value="${esc(l.id)}"><button class="text-button" name="action" value="link-off">${th ? "ลบ" : "Remove"}</button></form></li>`; }).join("");
  const fresh = group.fresh ? `<div class="group-fresh" role="status"><p>${th ? "ส่งลิงก์นี้ให้ผู้เดินทางหนึ่งคน ลิงก์จะแสดงครั้งเดียวเท่านั้น" : "Send this link to one traveller. It is shown only this once."}</p>
<div class="group-copy"><input readonly value="${esc(group.fresh)}" aria-label="${th ? "ลิงก์สำหรับผู้เดินทาง" : "Link for the traveller"}" data-select><button type="button" class="btn btn-brand" data-copy data-copied="${esc(words(ctx)("Copied", "คัดลอกแล้ว"))}">${th ? "คัดลอก" : "Copy"}</button></div></div>` : "";
  return `<section class="group-links"><h3>${icon("users")}${th ? "เดินทางเป็นกลุ่ม?" : "Travelling as a group?"}</h3><p>${th ? "ส่งลิงก์ส่วนตัวให้แต่ละคนกรอกชื่อ อาหาร และสุขภาพของตัวเอง คุณจะเห็นเพียงชื่อของเขา" : "Send each traveller a private link to fill in their own name, food and health notes. You will see only their name."}</p>
${fresh}${rows ? `<ul>${rows}</ul>` : ""}${live.length < MAX_TRAVELLERS ? `<form method="post" action="${TRAVELLERS_POST}">${hidden}<button class="btn btn-soft" name="action" value="link-new">${icon("users")}${th ? "สร้างลิงก์สำหรับผู้เดินทาง 1 คน" : "Create a link for one traveller"}</button></form>` : ""}</section>`;
}

export type JoinNotice = "saved" | "invalid" | "answers" | "";
/** The page behind a traveller's own link: only the trip, and only their own details. */
export function renderTravellerJoin(ctx: RenderContext, trip: { title: string; day: string; option: string }, token: string, data: { person: Person | null; notice: JoinNotice; ask?: QuestionSet }) {
  const ask = data.ask || NO_QUESTIONS;
  const th = ctx.thai, lang = ctx.lang || "en", p = data.person || { first: "", last: "", diet: "", health: "" };
  const field = (label: string, input: string) => `<label class="field"><span>${label}</span>${input}</label>`;
  const notice = data.notice === "saved" ? (th ? "ได้รับข้อมูลของคุณแล้ว แก้ไขได้จากลิงก์นี้จนถึงวันก่อนเดินทาง" : "Your details are in. You can change them from this link until the day before the trip.") : data.notice === "invalid" ? (th ? "กรอกชื่อและนามสกุล และยืนยันความยินยอม" : "Enter your first and last name, and tick the agreement.") : data.notice === "answers" ? ANSWERS(ctx) : "";
  const body = `<header class="page-head my-head"><h1>${th ? "ข้อมูลผู้เดินทางของคุณ" : "Your traveller details"}</h1><p>${th ? "คุณได้รับเชิญให้ร่วมทริปนี้ ไกด์และประกันการเดินทางต้องใช้ข้อมูลนี้ก่อนออกเดินทาง" : "You have been invited on this trip. Your guide and the travel insurance need these details before the trip."}</p></header>
${notice ? `<p class="notice${data.notice === "saved" ? "" : " notice-bad"}" role="status">${notice}</p>` : ""}
<div class="travellers"><aside class="panel travellers-trip"><h2>${esc(trip.title)}</h2><dl><div><dt>${th ? "วันเดินทาง" : "Travel date"}</dt><dd>${esc(dayLabel(trip.day, lang))}</dd></div></dl></aside>
<form method="post" action="${TRAVELLERS_POST}" class="travellers-form"><input type="hidden" name="lang" value="${esc(lang)}"><input type="hidden" name="join" value="${esc(token)}">
<p class="travellers-tip">${th ? "กรอกชื่อตามหนังสือเดินทางหรือบัตรประชาชน" : "Write your name as it appears on your passport or ID card."}</p>
<fieldset class="panel traveller"><legend>${th ? "คุณ" : "You"}</legend><div class="field-pair">${field(th ? "ชื่อ" : "First name", `<input name="first" required maxlength="80" autocomplete="given-name" value="${esc(p.first)}">`)}${field(th ? "นามสกุล" : "Last name", `<input name="last" required maxlength="80" autocomplete="family-name" value="${esc(p.last)}">`)}</div>
${ask.hide.includes("diet") ? "" : field(th ? "ข้อจำกัดด้านอาหารหรืออาหารที่แพ้ (ถ้ามี)" : "Dietary restrictions or food allergies (if any)", `<input name="diet" maxlength="300" autocomplete="off" value="${esc(p.diet)}">`)}${ask.hide.includes("health") ? "" : field(th ? "โรคประจำตัวหรือข้อควรระวังด้านสุขภาพ (ถ้ามี)" : "Health conditions (if any)", `<input name="health" maxlength="300" autocomplete="off" value="${esc(p.health)}">`)}${askFields(ctx, ask, "person", data.person?.answers, "0")}</fieldset>
<label class="agree"><input type="checkbox" name="agree" value="yes" required><span>${th ? "ฉันยินยอมให้ Local Alike เก็บข้อมูลนี้ รวมถึงข้อมูลอาหารและสุขภาพ และแบ่งปันกับไกด์และบริษัทประกันสำหรับทริปนี้เท่านั้น ผู้จองจะเห็นเพียงชื่อของฉัน" : "I agree that Local Alike keeps these details, including food and health information, and shares them with the guide and the insurer for this trip only. The person who booked sees only my name."}</span></label>
<div class="btn-row"><button class="btn btn-brand" name="action" value="join">${data.person ? (th ? "บันทึกการแก้ไข" : "Save changes") : th ? "ส่งข้อมูลของฉัน" : "Send my details"}</button></div></form></div>`;
  return layout({ ...ctx, indexable: false }, { title: th ? "ข้อมูลผู้เดินทางของคุณ" : "Your traveller details", description: "Traveller details", active: "my-trips", path: "/", body });
}
export function renderJoinClosed(ctx: RenderContext) {
  const th = ctx.thai;
  const body = `<header class="page-head my-head"><h1>${th ? "ลิงก์นี้ใช้ไม่ได้แล้ว" : "This link is no longer open"}</h1><p>${th ? "ผู้จองอาจปิดลิงก์นี้ หรือทริปใกล้ถึงวันเดินทางแล้ว ติดต่อผู้จองหรือทีมงานของเราหากต้องการแก้ไขข้อมูล" : "The person who booked may have closed it, or the trip is too close to change details here. Ask them, or contact us, to update your details."}</p><div class="btn-row"><a class="btn btn-soft" href="${ctx.base}/contact${ctx.lang && ctx.lang !== "en" ? "?lang=" + ctx.lang : ""}">${th ? "ติดต่อเรา" : "Contact us"}</a></div></header>`;
  return layout({ ...ctx, indexable: false }, { title: th ? "ลิงก์นี้ใช้ไม่ได้แล้ว" : "Link closed", description: "Traveller details", active: "my-trips", path: "/", body });
}