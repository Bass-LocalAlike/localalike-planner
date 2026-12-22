// The visitor's own page: their bookings in one list, one booking in full, and saved details. Pure rendering.
import { communityPhoto } from "./photo";
import { eligible, isCancelled, today, validDay } from "./requests";
import { GOOGLE_MARK, dayLabel, esc, googlePolicy, icon, image, layout, link, optionText, pages, price, safeImage, type RenderContext } from "./render";
import type { pageWindow } from "../list-pager";
import { canRemove, type Details, type TravellerTrip } from "./traveller";
import { TRAVELLERS } from "./traveller-form";
import { travellersOpen } from "./travellers";

/** The address people see. The proxy hands it to the route below; forms post to the route itself. */
export const MY_TRIPS = "/my-trips";
export const MY_TRIPS_POST = "/api/site/requests";
export type MyTripsView = "upcoming" | "booking" | "details";
export type MyTripsData = {
  known: boolean;
  /** Nothing of the visitor's is on this device yet, so another device's My trips can move here. */
  empty: boolean;
  tab: MyTripsView;
  trips: TravellerTrip[];
  total: number;
  /** The booking shown in full, when the visitor opened one. */
  one?: TravellerTrip | null;
  view: ReturnType<typeof pageWindow>;
  details: Details | null;
  payments: boolean;
  notice?: string;
  code?: string;
  /** Google sign-in is on: nothing on this page opens without an account. */
  google?: boolean;
  /** Email of the Google account this device is signed in to. */
  account?: string;
};
const NOTICES: Record<string, [en: string, th: string, bad?: boolean]> = {
  sent: ["Request sent. Our team will reply by email or phone.", "ส่งคำขอแล้ว ทีมงานจะติดต่อกลับทางอีเมลหรือโทรศัพท์"],
  cancelled: ["Booking cancelled. No payment was taken.", "ยกเลิกการจองแล้ว ไม่มีการเก็บเงิน"],
  "cancel-paid": ["This trip is paid or the payment is being processed, so it was not cancelled. Please contact our team.", "ทริปนี้ชำระเงินแล้วหรือกำลังดำเนินการชำระเงิน จึงยังไม่ได้ยกเลิก กรุณาติดต่อทีมงาน", true],
  "cancel-later": ["The booking was not cancelled. Please try again later or contact our team.", "ยังยกเลิกการจองไม่ได้ กรุณาลองใหม่ภายหลังหรือติดต่อทีมงาน", true],
  "cancel-missing": ["This booking cannot be cancelled here.", "ยกเลิกการจองนี้จากหน้านี้ไม่ได้", true],
  "pay-paid": ["This booking is already paid or its payment is being processed.", "การจองนี้ชำระเงินแล้วหรือกำลังดำเนินการชำระเงิน"],
  "pay-later": ["The payment page could not open just now. Please try again in a few minutes.", "ยังเปิดหน้าชำระเงินไม่ได้ในตอนนี้ กรุณาลองใหม่อีกครั้งในอีกสักครู่", true],
  "pay-closed": ["This booking can no longer be paid online. Please contact our team.", "การจองนี้ชำระเงินออนไลน์ไม่ได้แล้ว กรุณาติดต่อทีมงาน", true],
  "pay-missing": ["This booking cannot be paid here.", "ชำระเงินการจองนี้จากหน้านี้ไม่ได้", true],
  confirmed: ["Booking confirmed.", "ยืนยันการจองแล้ว"],
  saved: ["Your details are saved.", "บันทึกข้อมูลของคุณแล้ว"],
  forgotten: ["Your saved details are deleted.", "ลบข้อมูลที่บันทึกไว้แล้ว"],
  added: ["Booking added to My trips.", "เพิ่มการจองในทริปของฉันแล้ว"],
  missing: ["No booking matches that number and email. Check both and try again.", "ไม่พบการจองที่ตรงกับหมายเลขและอีเมลนี้ กรุณาตรวจสอบแล้วลองใหม่", true],
  busy: ["Too many tries. Wait an hour, then try again.", "ลองหลายครั้งเกินไป กรุณารอ 1 ชั่วโมงแล้วลองใหม่", true],
  moved: ["My trips is now on this device. The other device is signed out.", "ย้ายทริปของฉันมาเครื่องนี้แล้ว เครื่องเดิมออกจากระบบแล้ว"],
  code: ["This code is wrong or has expired. Get a new one on the first device.", "รหัสไม่ถูกต้องหรือหมดอายุ กรุณาขอรหัสใหม่จากเครื่องแรก", true],
  google: ["Signed in. Your trips are saved to your Google account.", "เข้าสู่ระบบแล้ว ทริปของคุณบันทึกไว้กับบัญชี Google แล้ว"],
  "google-cancelled": ["Sign-in was cancelled.", "ยกเลิกการเข้าสู่ระบบแล้ว", true],
  "google-failed": ["Google sign-in did not work. Please try again.", "เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองใหม่", true],
  removed: ["Removed from your list.", "ลบรายการออกจากรายการของคุณแล้ว"],
  "remove-open": ["This booking is still open, so it was not removed. Cancel it first.", "รายการนี้ยังดำเนินการอยู่ จึงยังไม่ได้ลบ กรุณายกเลิกการจองก่อน", true],
  gone: ["That booking is not in your list.", "ไม่พบการจองนี้ในรายการของคุณ", true],
  "sign-in": ["Please sign in with Google first.", "กรุณาเข้าสู่ระบบด้วย Google ก่อน", true],
  invalid: ["Check your name, email and phone number.", "กรุณาตรวจสอบชื่อ อีเมล และเบอร์โทร", true],
};
type Tone = "good" | "wait" | "off";
type Step = [en: string, th: string];

export function renderMyTrips(ctx: RenderContext, data: MyTripsData) {
  const t = (en: string, th: string) => (ctx.thai ? th : en),
    activeLang = ctx.lang || (ctx.thai ? "th" : "en"),
    lang = activeLang !== "en" ? `&lang=${activeLang}` : "",
    tabUrl = (tab: string) => `${MY_TRIPS}?view=${tab}${lang}`,
    hidden = `<input type="hidden" name="lang" value="${esc(activeLang)}">`,
    contact = ctx.site.settings.contact;
  const form = (action: string, inner: string, cls = "") => `<form method="post" action="${MY_TRIPS_POST}"${cls ? ` class="${cls}"` : ""}>${hidden}<input type="hidden" name="action" value="${action}">${inner}</form>`;

  const full = data.tab === "booking";
  /** A date and time kept by the system, as a day in Thailand. */
  const madeOn = (at: string | number) => { const ms = typeof at === "number" ? at : Date.parse(at); return Number.isFinite(ms) && ms > 0 ? dayLabel(new Date(ms + 7 * 3600_000).toISOString().slice(0, 10), activeLang) : ""; };
  function card(view: { id: string; slug: string; title: string; photo: string; day: string; guests: string; reference: string; option: string; amount: number; status: Step; tone: Tone; hint: string; steps: Step[]; done: number; actions: string; cancel: string; past: boolean; made: string; contact: string[] }) {
    const href = view.slug && ctx.site.trips.some((trip) => trip.slug === view.slug) ? link(ctx, "/trips/p/" + view.slug) : "",
      open = `${MY_TRIPS}?view=booking&amp;id=${encodeURIComponent(view.id)}${lang.replace("&", "&amp;")}`,
      more = full ? [[t("Booked on", "วันที่จอง"), view.made], [t("Full name", "ชื่อ-นามสกุล"), view.contact[0]], [t("Email", "อีเมล"), view.contact[1]], [t("Phone", "เบอร์โทร"), view.contact[2]]].filter(([, value]) => value) : [],
      cover = view.photo ? `<img loading="lazy" src="${esc(image(view.photo, 750))}" alt="">` : icon("compass"),
      facts = [[t("Travel date", "วันเดินทาง"), view.day ? dayLabel(view.day, activeLang) : t("To be agreed", "รอตกลง")], [t("Travellers", "ผู้เดินทาง"), view.guests], [t("Total", "ราคารวม"), view.amount ? price(view.amount / 100) : t("Awaiting a quotation", "รอใบเสนอราคา")], [t("Booking number", "หมายเลขการจอง"), view.reference]];
    return `<li class="booking"><span class="booking-photo">${cover}</span><div class="booking-main"><div class="booking-top"><h2>${full ? esc(view.title) : `<a href="${open}">${esc(view.title)}</a>`}</h2><span class="status status-${view.tone}">${t(...view.status)}</span></div>
${view.option ? `<p class="booking-option">${esc(optionText(view.option, activeLang))}</p>` : ""}<dl class="booking-facts">${[...facts, ...more].map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>
${view.past ? "" : `<ol class="steps" style="--p:${Math.min(1, Math.max(0, view.done) / Math.max(1, view.steps.length - 1)).toFixed(3)}" aria-label="${t("Progress", "ความคืบหน้า")}">${view.steps.map((step, i) => `<li${i < view.done ? ' class="is-done"' : i === view.done ? ' class="is-next" aria-current="step"' : ""}>${t(...step)}</li>`).join("")}</ol>`}
${view.hint ? `<p class="booking-hint">${view.hint}</p>` : ""}<div class="btn-row">${view.actions}${full ? "" : `<a class="btn btn-soft" href="${open}">${t("View booking details", "ดูรายละเอียดการจอง")}</a>`}${href && (full || view.past) ? `<a class="btn btn-soft" href="${href}">${view.past ? t("Book again", "จองอีกครั้ง") : t("Open the trip page", "เปิดหน้าทริป")}</a>` : ""}${!view.past && contact.line ? `<a class="btn btn-soft" href="${link(ctx, contact.line)}" target="_blank" rel="noopener">${icon("chat")}${t("Ask on LINE", "สอบถามทาง LINE")}</a>` : ""}</div>${view.cancel}</div></li>`;
  }
  const photoFor = (slug: string, images = "[]") => {
    let own: string[] = [];
    try { own = JSON.parse(images || "[]") as string[]; } catch { /* keep the trip's own photo */ }
    return [...own, ...(ctx.site.trips.find((trip) => trip.slug === slug)?.images || [])].map(safeImage).find((src) => src && communityPhoto(src)) || "";
  };
  /** Paid and not yet travelled: the customer can send or change who is travelling. */
  const travellers = (order: { id: string; payment: string; handling?: string; day: string }, sent: boolean) =>
    order.payment !== "pending" && travellersOpen(order) ? `<a class="btn ${sent ? "btn-soft" : "btn-brand"}" href="${TRAVELLERS}?order=${esc(order.id)}${lang.replace("&", "&amp;")}">${icon("users")}${sent ? "Edit traveller details" : "Fill in traveller details"}</a>` : "";
  /** Opens a new payment page for a booking that is not paid yet. The amount is the one already booked. */
  const payAgain = (id: string, pending: boolean) => data.payments ? form("repay", `<input type="hidden" name="id" value="${esc(id)}"><button class="btn btn-brand">${pending ? t("Pay now", "ชำระเงินตอนนี้") : t("Pay again", "ชำระเงินอีกครั้ง")}</button>`) : "";
  /** Opens a question first; the button inside it cancels. Works without scripts. */
  const cancel = (id: string) => `<details class="cancel-trip"><summary>${t("Cancel booking", "ยกเลิกการจอง")}</summary><div><p>${t("Cancel this booking? This cannot be undone. Nothing has been charged.", "ต้องการยกเลิกการจองนี้ใช่ไหม ยกเลิกแล้วย้อนกลับไม่ได้ และยังไม่มีการเก็บเงิน")}</p>${form("cancel", `<input type="hidden" name="id" value="${esc(id)}"><button class="btn btn-brand">${t("Yes, cancel it", "ยืนยันยกเลิก")}</button>`)}</div></details>`;
  /** For a booking that is over and was never paid: it leaves the list, with a question first. */
  const remove = (id: string) => `<details class="cancel-trip"><summary>${t("Remove from my list", "ลบรายการนี้")}</summary><div><p>${t("Remove this booking from your list? It was not paid for. This cannot be undone.", "ต้องการลบรายการนี้ออกจากรายการของคุณใช่ไหม รายการนี้ไม่ได้ชำระเงิน ลบแล้วย้อนกลับไม่ได้")}</p>${form("remove", `<input type="hidden" name="id" value="${esc(id)}"><button class="btn btn-brand">${t("Yes, remove it", "ยืนยันลบ")}</button>`)}</div></details>`;
  /** From 00:00 Bangkok on the trip date the survey page is the authority on whether feedback is still open. */
  const feedback = (order: { id: string; payment: string; handling?: string; day: string }) => {
    const day = order.day, now = today(), until = validDay(day) ? new Date(Date.parse(day + "T00:00:00Z") + 37 * 86400_000).toISOString().slice(0, 10) : "";
    if (order.handling === "cancelled" || !["paid", "review"].includes(order.payment) || !day || day > now || now > until) return "";
    const to = link(ctx, "/survey/trip/" + encodeURIComponent(order.id));
    return `<a class="btn btn-brand" href="${to}${lang ? "?" + lang.slice(1) : ""}">${t("Give feedback", "ให้ความคิดเห็น")}</a><a class="btn btn-soft" href="${to}?qr=1${lang}">${t("Show QR for my group", "แสดง QR ให้กลุ่ม")}</a>`;
  };
  function row(item: TravellerTrip) {
    const past = item.past;
    if (item.source === "order") {
      const o = item.order, gone = o.travelDate < today();
      const [status, tone, hint, done]: [Step, Tone, string, number] =
        o.handling === "cancelled" ? [["Cancelled", "ยกเลิกแล้ว"], "off", "", 1]
        : o.payment === "failed" || o.payment === "expired" ? [["Not paid", "ไม่ได้ชำระเงิน"], "off", gone ? t("No payment was taken for this booking.", "การจองนี้ยังไม่มีการตัดเงิน") : t("No payment was taken. You can pay again below.", "ยังไม่มีการตัดเงิน กดชำระเงินอีกครั้งได้ด้านล่าง"), 1]
        : o.payment === "pending" ? [["Waiting for payment", "รอการชำระเงิน"], "wait", t("PromptPay and some banks can take a few minutes to confirm.", "พร้อมเพย์และบางธนาคารอาจใช้เวลาสักครู่ในการยืนยัน"), 1]
        : o.payment === "review" ? [["Payment under review", "กำลังตรวจสอบการชำระเงิน"], "wait", t("Our team is checking this payment and will contact you.", "ทีมงานกำลังตรวจสอบการชำระเงินและจะติดต่อคุณ"), 1]
        : gone ? [["Travelled", "เดินทางแล้ว"], "good", "", 3]
        : o.handling === "confirmed" ? [["Booking confirmed", "ยืนยันการจองแล้ว"], "good", "", 3]
        : [["Payment received", "ชำระเงินแล้ว"], "good", t("Our team will contact you to confirm the trip details.", "ทีมงานจะติดต่อคุณเพื่อยืนยันรายละเอียดการเดินทาง"), 2];
      return card({ id: o.id, made: madeOn(o.createdAt), contact: o.own ? [o.customerName, o.customerEmail, o.customerPhone] : [], slug: o.tripSlug, title: o.tripTitle, photo: photoFor(o.tripSlug), day: o.travelDate, guests: String(o.quantity), reference: o.id, option: o.optionLabel, amount: o.amount, status, tone, hint, steps: [["Booked", "จองแล้ว"], ["Paid", "ชำระเงิน"], ["Confirmed by our team", "ทีมงานยืนยัน"]], done, actions: (o.own && !gone && o.handling !== "cancelled" && ["pending", "failed", "expired"].includes(o.payment) && o.amount > 0 ? payAgain(o.id, o.payment === "pending") : "") + travellers({ id: o.id, payment: o.payment, handling: o.handling, day: o.travelDate }, !!o.sent) + feedback({ id: o.id, payment: o.payment, handling: o.handling, day: o.travelDate }), cancel: o.own && o.payment === "pending" ? cancel(o.id) : canRemove(o.payment, false) ? remove(o.id) : "", past });
    }
    const l = item.lead, paid = item.payment, active = eligible(l, item.people), short = item.people < l.minimum;
    const [status, tone, done]: [Step, Tone, number] =
      isCancelled(l) ? [["Cancelled", "ยกเลิกแล้ว"], "off", 0]
      : paid === "paid" ? [["Payment received", "ชำระเงินแล้ว"], "good", 4]
      : paid === "review" ? [["Payment under review", "กำลังตรวจสอบการชำระเงิน"], "wait", 3]
      : !validDay(l.day) ? [["Departure closed", "รอบเดินทางนี้ปิดแล้ว"], "off", 1]
      : short ? [["Waiting for more travellers", "รอผู้ร่วมเดินทาง"], "wait", 1]
      : !l.share ? [["Awaiting a proposal", "รอข้อเสนอ"], "wait", 1]
      : !l.amount ? [["Awaiting a quotation", "รอใบเสนอราคา"], "wait", 1]
      : l.confirmed ? [["Booking confirmed", "ยืนยันการจองแล้ว"], "good", 3]
      : [["Review your proposal", "ตรวจสอบข้อเสนอ"], "wait", 2];
    const hint = isCancelled(l) ? "" : l.kind === "interest" && short ? t(`${item.people} / ${l.minimum} interested`, `มีผู้สนใจแล้ว ${item.people} / ${l.minimum} คน`)
      : active && l.confirmed && !data.payments && !paid ? t("Online payment is currently unavailable.", "ยังไม่เปิดรับชำระเงินออนไลน์")
      : paid === "pending" ? t("Payment pending", "รอการชำระเงิน")
      : paid === "failed" || paid === "expired" ? (active && data.payments ? t("No payment was taken. You can pay again below.", "ยังไม่มีการตัดเงิน กดชำระเงินอีกครั้งได้ด้านล่าง") : t("Contact Local Alike to restart payment.", "ติดต่อ Local Alike เพื่อชำระเงินอีกครั้ง"))
      : !l.share && validDay(l.day) && !short ? t("Our team is preparing your itinerary and price.", "ทีมงานกำลังเตรียมแผนการเดินทางและราคาให้คุณ") : "";
    const action = !active ? "" : !l.confirmed ? "confirm" : data.payments && !paid ? "pay" : "";
    const actions = (active && l.order_id && ["pending", "failed", "expired"].includes(paid) ? payAgain(l.id, paid === "pending") : "") + (isCancelled(l) ? "" : travellers({ id: l.order_id, payment: paid, day: l.day }, item.sent)) + (action ? `<form method="post" action="${MY_TRIPS_POST}">${hidden}<input type="hidden" name="id" value="${esc(l.id)}"><input type="hidden" name="revision" value="${l.revision}"><button class="btn btn-brand" name="action" value="${action}">${action === "confirm" ? t("Confirm booking", "ยืนยันการจอง") : t("Pay securely", "ชำระเงิน")}</button></form>` : "")
      + (l.share ? `<a class="btn btn-soft" href="/proposal/${esc(l.share)}">${t("View itinerary or quotation", "ดูแผนการเดินทางหรือใบเสนอราคา")}</a>` : "");
    return card({ id: l.id, made: madeOn(l.created), contact: [l.name, l.email, l.phone], slug: l.slug, title: l.title, photo: photoFor(l.slug, l.images), day: l.day, guests: String(l.guests), reference: l.id.slice(0, 8).toUpperCase(), option: "", amount: l.amount, status, tone, hint, steps: [["Request sent", "ส่งคำขอแล้ว"], ["Proposal", "รับข้อเสนอ"], ["You confirm", "คุณยืนยัน"], ["Paid", "ชำระเงิน"]], done, actions, cancel: !past && paid !== "paid" && paid !== "review" ? cancel(l.id) : paid !== "pending" && canRemove(paid, isCancelled(l) || !validDay(l.day)) && (isCancelled(l) || !validDay(l.day)) ? remove(l.id) : "", past });
  }

  const field = (label: string, input: string) => `<label class="field"><span>${label}</span>${input}</label>`;
  const pair = data.empty && !data.google; // one-time codes are only for use without Google sign-in
  // Alone in its row it takes the whole width; next to the profile card it takes half.
  // With a Google account the second card is gone, so this one stands beside the contact details.
  const beside = pair || (data.tab === "details" && !!data.account);
  const level = data.tab === "details" && !!data.account; // the two boxes sit side by side and end on the same line
  const find = `<section class="panel my-box my-card${beside ? "" : " my-wide"}${level ? " my-level" : ""}"><div class="my-card-head"><span class="my-card-ico">${icon("bag")}</span><div><h2>${t("Add a booking", "เพิ่มการจองที่มีอยู่")}</h2><p>${t("Enter the booking number and the email you used.", "ใส่หมายเลขการจองและอีเมลที่ใช้จอง")}</p></div></div>${form("claim", `${field(t("Booking number", "หมายเลขการจอง"), '<input name="order" required maxlength="20" placeholder="LA-261219-XXXXXXXX" autocomplete="off" autocapitalize="characters">')}${field(t("Email used to book", "อีเมลที่ใช้จอง"), '<input type="email" name="email" required maxlength="160" autocomplete="email">')}<button class="btn btn-brand">${t("Find booking", "ค้นหาการจอง")}</button>`, "book-form my-inline-form")}${level ? `<p class="my-note">${t("A booking you add is listed in My trips.", "การจองที่เพิ่มจะแสดงในทริปของฉัน")}</p>` : ""}</section>`;
  const connect = `<section class="panel my-box my-card my-connect-card"><div class="my-card-head"><span class="my-card-ico">${icon("users")}</span><div><h2>${t("Open an existing profile", "เปิดโปรไฟล์เดิม")}</h2><p>${t("Open My trips on the first device, then My details, to get a one-time code.", "เปิดทริปของฉันในเครื่องแรก ไปที่ข้อมูลของฉัน แล้วขอรหัสใช้ครั้งเดียว")}</p></div></div>${form("connect", `${field(t("One-time code", "รหัสใช้ครั้งเดียว"), '<input name="code" required autocomplete="off" placeholder="XXXX-XXXX">')}<button class="btn btn-brand">${t("Connect", "เชื่อมต่อ")}</button>`, "book-form my-connect-form")}</section>`;
  const d = data.details;
  const details = `<div class="my-grid"><section class="panel my-box${data.known || data.account ? "" : " my-wide"}${level ? " my-level" : ""}"><h2>${t("Contact details", "ข้อมูลติดต่อ")}</h2><p>${d?.google ? t("This comes from your Google account. Add your phone number, then save.", "ข้อมูลนี้มาจากบัญชี Google ของคุณ ใส่เบอร์โทรแล้วกดบันทึก") : d && !d.saved ? t("These come from your latest booking. Save them to keep or change them.", "ข้อมูลนี้มาจากการจองล่าสุดของคุณ กดบันทึกเพื่อเก็บไว้หรือแก้ไข") : t("We fill these in for you the next time you book.", "ครั้งต่อไปที่จอง เราจะกรอกข้อมูลนี้ให้อัตโนมัติ")}</p>
${form("details", `${field(t("Full name", "ชื่อ-นามสกุล"), `<input name="name" required maxlength="120" autocomplete="name" value="${esc(d?.name)}">`)}<div class="field-pair">${field(t("Email", "อีเมล"), `<input type="email" name="email" required maxlength="160" autocomplete="email" value="${esc(d?.email)}">`)}${field(t("Phone", "เบอร์โทร"), `<input type="tel" name="phone" required maxlength="30" autocomplete="tel" value="${esc(d?.phone)}">`)}</div><div class="btn-row"><button class="btn btn-brand">${t("Save details", "บันทึกข้อมูล")}</button>${d?.saved ? `<button class="text-button" form="my-forget" formnovalidate>${t("Delete saved details", "ลบข้อมูลที่บันทึกไว้")}</button>` : ""}</div>`, "book-form")}
${d?.saved ? form("forget", "").replace("<form ", '<form id="my-forget" hidden ') : ""}${data.account ? `<p class="my-note">${t("Your bookings and details are kept with your Google account.", "การจองและข้อมูลของคุณเก็บไว้กับบัญชี Google ของคุณ")} ${googlePolicy(ctx)}</p>` : ""}</section>
${data.known && !data.account ? `<section class="panel my-box"><h2>${t("Use another device", "ใช้กับเครื่องอื่น")}</h2>${data.code ? `<p>${t("Enter this code on your other device within ten minutes. My trips then moves there and this device is signed out.", "ใส่รหัสนี้ในอีกเครื่องภายใน 10 นาที ทริปของฉันจะย้ายไปเครื่องนั้น และเครื่องนี้จะออกจากระบบ")}</p><output class="my-code">${esc(data.code.replace(/^(.{4})(.{4})$/, "$1-$2"))}</output>` : `<p>${t("My trips opens on one device at a time. Get a one-time code to move it to another phone or computer.", "ทริปของฉันเปิดได้ทีละเครื่องเดียว ขอรหัสใช้ครั้งเดียวเพื่อย้ายไปมือถือหรือคอมพิวเตอร์เครื่องอื่น")}</p>${form("transfer", `<button class="btn btn-soft">${t("Get a code", "ขอรหัส")}</button>`)}`}</section>` : ""}${find}${pair ? connect : ""}</div>`;

  const google = data.google && !data.account ? `<section class="panel my-google"><div><h2>${t("Sign in to see your trips", "เข้าสู่ระบบเพื่อดูทริปของคุณ")}</h2><p>${t("Your bookings and details are kept with your Google account.", "การจองและข้อมูลของคุณเก็บไว้กับบัญชี Google ของคุณ")} ${googlePolicy(ctx)}</p></div>${form("google", `<button class="btn google-button">${GOOGLE_MARK}<span>${t("Sign in with Google", "เข้าสู่ระบบด้วย Google")}</span></button>`)}</section>` : "";
  const notice = NOTICES[data.notice || ""];
  const nothing = `<div class="my-grid"><section class="panel my-box my-wide my-empty">${icon("calendar")}<h2>${t("No bookings yet", "ยังไม่มีการจอง")}</h2><p>${t("Choose a place on the map, or look through every trip.", "เลือกสถานที่จากแผนที่ หรือดูทริปทั้งหมด")}</p><div class="btn-row"><a class="btn btn-brand" href="${link(ctx, "/map")}">${icon("pin")}${t("Choose on the map", "เลือกจากแผนที่")}</a><a class="btn btn-soft" href="${link(ctx, "/trips")}">${t("All trips", "ดูทริปทั้งหมด")}</a></div></section>${find}${pair ? connect : ""}</div>`;
  const list = data.trips.length ? `<ul class="bookings">${data.trips.map(row).join("")}</ul>${pages({ ...ctx, base: "" }, MY_TRIPS, new URLSearchParams({ view: "upcoming", ...(activeLang !== "en" ? { lang: activeLang } : {}) }), data.view, data.total)}` : nothing;
  const one = data.one ? `<p class="my-back"><a href="${tabUrl("upcoming")}">${icon("arrow")}${t("All my bookings", "การจองทั้งหมดของฉัน")}</a></p><ul class="bookings booking-full">${row(data.one)}</ul>` : "";
  // Signing out sits with the account it signs out of, on every tab.
  const out = data.known ? form("logout", `<button class="btn btn-soft">${t("Sign out", "ออกจากระบบ")}</button>`, "my-out") : "";
  const tab = (key: MyTripsView, label: string, count?: number) => `<a href="${tabUrl(key)}"${data.tab === key || (key === "upcoming" && full) ? ' aria-current="page"' : ""}>${label}${count === undefined ? "" : ` <span>${count}</span>`}</a>`;
  const body = `<header class="page-head my-head"><div><h1>${t("My trips", "ทริปของฉัน")}</h1>${data.details?.name ? `<p><span>${t("Hello", "สวัสดี")}</span> ${esc(data.details.name)}</p>` : ""}${data.account ? `<p class="my-account">${GOOGLE_MARK}<span>${t("Signed in with Google", "เข้าสู่ระบบด้วย Google แล้ว")}</span> <span>${esc(data.account)}</span></p>` : ""}</div>${google ? "" : out}</header>
${google ? "" : `<nav class="tabs" aria-label="${t("My trips", "ทริปของฉัน")}">${tab("upcoming", t("My bookings", "การจองของฉัน"), data.total)}${tab("details", t("My details", "ข้อมูลของฉัน"))}</nav>`}
${notice ? `<p class="notice${notice[2] ? " notice-bad" : ""}" role="status">${t(notice[0], notice[1])}</p>` : ""}${google || `<div id="list">${data.tab === "details" ? details : one || list}</div>`}`;
  return layout({ ...ctx, indexable: false }, { title: t("My trips", "ทริปของฉัน"), description: t("Your bookings and saved details", "การจองและข้อมูลที่บันทึกไว้ของคุณ"), active: "my-trips", path: "/", body });
}
