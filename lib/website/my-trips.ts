import { accountNav } from "./account-nav";
// The visitor's own page: their bookings in one list, one booking in full, and saved details. Pure rendering.
import { communityPhoto } from "./photo";
import { eligible, isCancelled, today, validDay } from "./requests";
import { GOOGLE_MARK, dayLabel, esc, googlePolicy, icon, image, layout, link, optionText, pages, price, progressClass, safeImage, words, type RenderContext } from "./render";
import type { pageWindow } from "../list-pager";
import { canRemove, type Details, type TravellerTrip } from "./traveller";
import { TRAVELLERS } from "./traveller-form";
import { travellersOpen } from "./travellers";

/** The address people see. The proxy hands it to the route below; forms post to the route itself. */
export const MY_TRIPS = "/my-trips";
export const MY_TRIPS_POST = "/api/site/requests";
/** An option named only by its date ("26 February 2027") repeats the travel date shown under it. */
const saysDay = (option: string, day: string) => {
  const at = /^\d{1,2} [A-Za-z]+ \d{4}$/.test(option.trim()) ? Date.parse(option.trim() + " UTC") : NaN;
  return Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === day;
};
export type MyTripsView = "home" | "upcoming" | "booking" | "details";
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
  /** When the time to pay ends, by booking, in milliseconds. Only bookings that are timed and still waiting. */
  payUntil?: Record<string, number>;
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
  const t = words(ctx),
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
      facts = [[t("Travel date", "วันเดินทาง"), view.day ? dayLabel(view.day, activeLang) : t("To be agreed", "รอตกลง")], [t("Travellers", "ผู้เดินทาง"), view.guests], [t("Total", "ราคารวม"), view.option.startsWith("Booked via ")?t("Paid through partner","ชำระผ่านพันธมิตร"):view.amount ? price(view.amount / 100) : t("Awaiting a quotation", "รอใบเสนอราคา")], [t("Booking number", "หมายเลขการจอง"), view.reference]];
    return `<li class="booking"><span class="booking-photo">${cover}</span><div class="booking-main"><div class="booking-top"><h2>${full ? esc(view.title) : `<a href="${open}">${esc(view.title)}</a>`}</h2><span class="status status-${view.tone}">${t(...view.status)}</span></div>
${view.option && !saysDay(view.option, view.day) ? `<p class="booking-option">${esc(optionText(view.option, activeLang))}</p>` : ""}<dl class="booking-facts">${[...facts, ...more].map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>
${view.past ? "" : `<ol class="steps ${progressClass(Math.min(1, Math.max(0, view.done) / Math.max(1, view.steps.length - 1)))}" aria-label="${t("Progress", "ความคืบหน้า")}">${view.steps.map((step, i) => `<li${i < view.done ? ' class="is-done"' : i === view.done ? ' class="is-next" aria-current="step"' : ""}>${t(...step)}</li>`).join("")}</ol>`}
${view.hint ? `<p class="booking-hint">${view.hint}</p>` : ""}<div class="btn-row">${view.actions}${full ? "" : `<a class="btn btn-soft" href="${open}">${t("View booking details", "ดูรายละเอียดการจอง")}</a>`}${href && (full || view.past) ? `<a class="btn btn-soft" href="${href}">${view.past ? t("Book again", "จองอีกครั้ง") : t("Open the trip page", "เปิดหน้าทริป")}</a>` : ""}${!view.past && contact.line ? `<a class="btn btn-soft" href="${link(ctx, contact.line)}" target="_blank" rel="noopener">${icon("chat")}${t("Ask on LINE", "สอบถามทาง LINE")}</a>` : ""}</div>${view.cancel}</div></li>`;
  }
  const photoFor = (slug: string, images = "[]") => {
    let own: string[] = [];
    try { own = JSON.parse(images || "[]") as string[]; } catch { /* keep the trip's own photo */ }
    return [...own, ...(ctx.site.trips.find((trip) => trip.slug === slug)?.images || [])].map(safeImage).find((src) => src && communityPhoto(src)) || "";
  };
  /** Paid and not yet travelled: the customer can send or change who is travelling. */
  const travellers = (order: { id: string; payment: string; handling?: string; day: string }, sent: boolean) =>
    order.payment !== "pending" && travellersOpen(order) ? `<a class="btn ${sent ? "btn-soft" : "btn-brand"}" href="${TRAVELLERS}?order=${esc(order.id)}${lang.replace("&", "&amp;")}">${icon("users")}${sent ? t("Edit traveller details", "แก้ไขข้อมูลผู้เดินทาง") : t("Fill in traveller details", "กรอกข้อมูลผู้เดินทาง")}</a>` : "";
  /** Opens a new payment page for a booking that is not paid yet. The amount is the one already booked. */
  const payAgain = (id: string, pending: boolean) => data.payments ? form("repay", `<input type="hidden" name="id" value="${esc(id)}"><button class="btn btn-brand">${pending ? t("Pay now", "ชำระเงินตอนนี้") : t("Pay again", "ชำระเงินอีกครั้ง")}</button>`) : "";
  /** Opens a question first; the button inside it cancels. Works without scripts. */
  const cancel = (id: string) => `<details class="cancel-trip"><summary>${t("Cancel booking", "ยกเลิกการจอง")}</summary><div><p>${t("Cancel this booking? This cannot be undone. Nothing has been charged.", "ต้องการยกเลิกการจองนี้ใช่ไหม ยกเลิกแล้วย้อนกลับไม่ได้ และยังไม่มีการเก็บเงิน")}</p>${form("cancel", `<input type="hidden" name="id" value="${esc(id)}"><button class="btn btn-brand">${t("Yes, cancel it", "ยืนยันยกเลิก")}</button>`)}</div></details>`;
  /** For a booking that is over and was never paid: it leaves the list, with a question first. */
  const remove = (id: string) => `<details class="cancel-trip"><summary>${t("Remove from my list", "ลบรายการนี้")}</summary><div><p>${t("Remove this booking from your list? It was not paid for. This cannot be undone.", "ต้องการลบรายการนี้ออกจากรายการของคุณใช่ไหม รายการนี้ไม่ได้ชำระเงิน ลบแล้วย้อนกลับไม่ได้")}</p>${form("remove", `<input type="hidden" name="id" value="${esc(id)}"><button class="btn btn-brand">${t("Yes, remove it", "ยืนยันลบ")}</button>`)}</div></details>`;
  /** From 00:00 Bangkok on the trip date the survey page is the authority on whether feedback is still open. */
  const feedback = (order: { id: string; payment: string; handling?: string; day: string }) => {
    // A plain date check: validDay() only accepts dates still ahead, and feedback opens on the trip date.
    const day = order.day, now = today(), until = /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day + "T00:00:00Z")) ? new Date(Date.parse(day + "T00:00:00Z") + 37 * 86400_000).toISOString().slice(0, 10) : "";
    if (order.handling === "cancelled" || !["paid", "review"].includes(order.payment) || !day || day > now || now > until) return "";
    const to = link(ctx, "/survey/trip/" + encodeURIComponent(order.id));
    return `<a class="btn btn-brand" href="${to}${lang ? "?" + lang.slice(1) : ""}">${t("Give feedback", "ให้ความคิดเห็น")}</a><a class="btn btn-soft" href="${to}?qr=1${lang}">${t("Show QR for my group", "แสดง QR ให้กลุ่ม")}</a>`;
  };
  /** Where a booking stands, in the customer's words. One source for the list, the full booking and Home. */
  function orderState(o: Extract<TravellerTrip, { source: "order" }>["order"]): [Step, Tone, string, number] {
    const gone = o.travelDate < today();
    return (
        o.handling === "cancelled" ? [["Cancelled", "ยกเลิกแล้ว"], "off", "", 1]
        : o.payment === "failed" || o.payment === "expired" ? [["Not paid", "ไม่ได้ชำระเงิน"], "off", gone ? t("No payment was taken for this booking.", "การจองนี้ยังไม่มีการตัดเงิน") : t("No payment was taken. You can pay again below.", "ยังไม่มีการตัดเงิน กดชำระเงินอีกครั้งได้ด้านล่าง"), 1]
        : o.payment === "pending" ? [["Waiting for payment", "รอการชำระเงิน"], "wait", t("PromptPay and some banks can take a few minutes to confirm.", "พร้อมเพย์และบางธนาคารอาจใช้เวลาสักครู่ในการยืนยัน"), 1]
        : o.payment === "review" ? [["Payment under review", "กำลังตรวจสอบการชำระเงิน"], "wait", t("Our team is checking this payment and will contact you.", "ทีมงานกำลังตรวจสอบการชำระเงินและจะติดต่อคุณ"), 1]
        : gone ? [["Travelled", "เดินทางแล้ว"], "good", "", 3]
        : o.handling === "confirmed" ? [["Booking confirmed", "ยืนยันการจองแล้ว"], "good", "", 3]
        : [["Payment received", "ชำระเงินแล้ว"], "good", t("Our team will contact you to confirm the trip details.", "ทีมงานจะติดต่อคุณเพื่อยืนยันรายละเอียดการเดินทาง"), 2]) as [Step, Tone, string, number];
  }
  /** Time left to pay, counted down on the page (site.js). The seconds left come from the server, so a wrong clock on the phone does not matter. */
  function payClock(o: { id: string; payment: string; handling?: string }) {
    const until = o.payment === "pending" && o.handling !== "cancelled" ? data.payUntil?.[o.id] || 0 : 0;
    if (!until) return "";
    const left = Math.max(0, Math.round((until - Date.now()) / 1000)), over = t("Time to pay has ended. This booking is being cancelled.", "หมดเวลาชำระเงินแล้ว ระบบกำลังยกเลิกการจองนี้");
    const clock = String(Math.floor(left / 60)).padStart(2, "0") + ":" + String(left % 60).padStart(2, "0");
    return `<span class="pay-clock" role="timer" data-pay-left="${left}" data-over="${esc(over)}">${left ? `${t("Time left to pay", "เหลือเวลาชำระเงิน")} <b>${clock}</b>` : over}</span>`;
  }
  function leadState(item: Extract<TravellerTrip, { source: "request" }>): [Step, Tone, number] {
    const l = item.lead, paid = item.payment, short = item.people < l.minimum;
    // Once paid, the booking's own state leads, as it does for a standard booking.
    return (isCancelled(l) || item.handling === "cancelled" ? [["Cancelled", "ยกเลิกแล้ว"], "off", 0]
      : paid === "paid" && l.day && l.day < today() ? [["Travelled", "เดินทางแล้ว"], "good", 5]
      : paid === "paid" && item.handling === "confirmed" ? [["Confirmed by our team", "ทีมงานยืนยันแล้ว"], "good", 5]
      : paid === "paid" ? [["Payment received", "ชำระเงินแล้ว"], "good", 4]
      : paid === "failed" || paid === "expired" ? [["Not paid", "ไม่ได้ชำระเงิน"], "off", 3]
      : paid === "review" ? [["Payment under review", "กำลังตรวจสอบการชำระเงิน"], "wait", 3]
      : !validDay(l.day) ? [["Departure closed", "รอบเดินทางนี้ปิดแล้ว"], "off", 1]
      : short ? [["Waiting for more travellers", "รอผู้ร่วมเดินทาง"], "wait", 1]
      : !l.share ? [["Awaiting a proposal", "รอข้อเสนอ"], "wait", 1]
      : !l.amount ? [["Awaiting a quotation", "รอใบเสนอราคา"], "wait", 1]
      : l.confirmed ? [["Booking confirmed", "ยืนยันการจองแล้ว"], "good", 3]
      : [["Review your proposal", "ตรวจสอบข้อเสนอ"], "wait", 2]) as [Step, Tone, number];
  }
  function row(item: TravellerTrip) {
    const past = item.past;
    if (item.source === "order") {
      const o = item.order, gone = o.travelDate < today();
      const [status, tone, note, done] = orderState(o), hint = payClock(o) + note;
      return card({ id: o.id, made: madeOn(o.createdAt), contact: o.own ? [o.customerName, o.customerEmail, o.customerPhone] : [], slug: o.tripSlug, title: o.tripTitle, photo: photoFor(o.tripSlug), day: o.travelDate, guests: String(o.quantity), reference: o.id, option: o.optionLabel, amount: o.amount, status, tone, hint, steps: [["Booked", "จองแล้ว"], ["Paid", "ชำระเงิน"], ["Confirmed by our team", "ทีมงานยืนยัน"]], done, actions: (o.optionLabel.startsWith("Booked via ")?`<a class="btn btn-soft" href="${link(ctx,"/contact")}">${t("Contact Local Alike","ติดต่อโลคอล อไลค์")}</a>`:"")+(o.own && !gone && o.handling !== "cancelled" && ["pending", "failed", "expired"].includes(o.payment) && o.amount > 0 ? payAgain(o.id, o.payment === "pending") : "") + travellers({ id: o.id, payment: o.payment, handling: o.handling, day: o.travelDate }, !!o.sent) + feedback({ id: o.id, payment: o.payment, handling: o.handling, day: o.travelDate }), cancel: o.own && o.payment === "pending" ? cancel(o.id) : canRemove(o.payment, false) ? remove(o.id) : "", past });
    }
    const l = item.lead, paid = item.payment, active = eligible(l, item.people), short = item.people < l.minimum;
    const [status, tone, done] = leadState(item);
    const hint = isCancelled(l) ? "" : l.kind === "interest" && short ? t(`${item.people} / ${l.minimum} interested`, `มีผู้สนใจแล้ว ${item.people} / ${l.minimum} คน`)
      : active && l.confirmed && !data.payments && !paid ? t("Online payment is currently unavailable.", "ยังไม่เปิดรับชำระเงินออนไลน์")
      : paid === "pending" ? t("Payment pending", "รอการชำระเงิน")
      : paid === "failed" || paid === "expired" ? (active && data.payments ? t("No payment was taken. You can pay again below.", "ยังไม่มีการตัดเงิน กดชำระเงินอีกครั้งได้ด้านล่าง") : t("Contact Local Alike to restart payment.", "ติดต่อ Local Alike เพื่อชำระเงินอีกครั้ง"))
      : !l.share && validDay(l.day) && !short ? t("Our team is preparing your itinerary and price.", "ทีมงานกำลังเตรียมแผนการเดินทางและราคาให้คุณ") : "";
    const action = !active ? "" : !l.confirmed ? "confirm" : data.payments && !paid ? "pay" : "";
    const actions = (active && l.order_id && ["pending", "failed", "expired"].includes(paid) ? payAgain(l.id, paid === "pending") : "") + (isCancelled(l) ? "" : travellers({ id: l.order_id, payment: paid, day: l.day }, item.sent) + (l.order_id ? feedback({ id: l.id, payment: paid, handling: item.handling, day: l.day }) : "")) + (action ? `<form method="post" action="${MY_TRIPS_POST}">${hidden}<input type="hidden" name="id" value="${esc(l.id)}"><input type="hidden" name="revision" value="${l.revision}"><button class="btn btn-brand" name="action" value="${action}">${action === "confirm" ? t("Confirm booking", "ยืนยันการจอง") : t("Pay securely", "ชำระเงิน")}</button></form>` : "")
      + (l.share ? `<a class="btn btn-soft" href="/proposal/${esc(l.share)}">${t("View itinerary or quotation", "ดูแผนการเดินทางหรือใบเสนอราคา")}</a>` : "");
    return card({ id: l.id, made: madeOn(l.created), contact: [l.name, l.email, l.phone], slug: l.slug, title: l.title, photo: photoFor(l.slug, l.images), day: l.day, guests: String(l.guests), reference: l.id.slice(0, 8).toUpperCase(), option: "", amount: l.amount, status, tone, hint, steps: [["Request sent", "ส่งคำขอแล้ว"], ["Proposal", "รับข้อเสนอ"], ["You confirm", "คุณยืนยัน"], ["Paid", "ชำระเงิน"], ["Confirmed by our team", "ทีมงานยืนยัน"]], done, actions, cancel: !past && paid !== "paid" && paid !== "review" ? cancel(l.id) : paid !== "pending" && canRemove(paid, isCancelled(l) || !validDay(l.day)) && (isCancelled(l) || !validDay(l.day)) ? remove(l.id) : "", past });
  }

  /**
   * My Local Alike home: the next trip, then only what the customer still has to do, then enquiries in progress.
   * Every item comes from the same bookings and actions as the list, so the two can never disagree.
   */
  function home() {
    // By travel date, not the list's "past": a failed payment for a trip still ahead is exactly what needs attention.
    const ahead = data.trips.filter((item) => item.source === "order" ? item.order.travelDate >= today() : validDay(item.lead.day));
    const open = (id: string) => `${MY_TRIPS}?view=booking&amp;id=${encodeURIComponent(id)}${lang.replace("&", "&amp;")}`;
    type Todo = { id: string; title: string; text: string; action: string };
    const todo: Todo[] = [];
    for (const item of ahead) {
      if (item.source === "order") {
        const o = item.order, gone = o.travelDate < today();
        if (o.handling === "cancelled") continue;
        if (o.own && !gone && ["pending", "failed", "expired"].includes(o.payment) && o.amount > 0)
          todo.push({ id: o.id, title: o.tripTitle, text: o.payment === "pending" ? t("Waiting for payment", "รอการชำระเงิน") : t("Payment needed to keep this booking", "ต้องชำระเงินเพื่อยืนยันการจองนี้"), action: payAgain(o.id, o.payment === "pending") });
        const who = travellers({ id: o.id, payment: o.payment, handling: o.handling, day: o.travelDate }, !!o.sent);
        if (who && !o.sent) todo.push({ id: o.id, title: o.tripTitle, text: t("Traveller details are still missing", "ยังไม่ได้กรอกข้อมูลผู้เดินทาง"), action: who });
        continue;
      }
      const l = item.lead, paid = item.payment;
      if (isCancelled(l) || !eligible(l, item.people)) continue;
      const leadForm = (action: string, label: string) => `<form method="post" action="${MY_TRIPS_POST}">${hidden}<input type="hidden" name="id" value="${esc(l.id)}"><input type="hidden" name="revision" value="${l.revision}"><button class="btn btn-brand" name="action" value="${action}">${label}</button></form>`;
      if (l.share && l.amount && !l.confirmed)
        todo.push({ id: l.id, title: l.title, text: t("Your proposal is ready to review", "ข้อเสนอของคุณพร้อมให้ตรวจสอบแล้ว"), action: `<a class="btn btn-soft" href="/proposal/${esc(l.share)}">${t("View proposal", "ดูข้อเสนอ")}</a>${leadForm("confirm", t("Confirm booking", "ยืนยันการจอง"))}` });
      else if (l.confirmed && data.payments && !paid && !l.order_id)
        todo.push({ id: l.id, title: l.title, text: t("Confirmed. Pay to secure your places", "ยืนยันแล้ว ชำระเงินเพื่อยืนยันที่นั่ง"), action: leadForm("pay", t("Pay securely", "ชำระเงิน")) });
      else if (l.order_id && ["pending", "failed", "expired"].includes(paid))
        todo.push({ id: l.id, title: l.title, text: t("Payment needed to keep this booking", "ต้องชำระเงินเพื่อยืนยันการจองนี้"), action: payAgain(l.id, paid === "pending") });
      const who = travellers({ id: l.order_id, payment: paid, day: l.day }, item.sent);
      if (who && !item.sent) todo.push({ id: l.id, title: l.title, text: t("Traveller details are still missing", "ยังไม่ได้กรอกข้อมูลผู้เดินทาง"), action: who });
    }
    // Feedback is asked from the trip date for five weeks, so it looks at trips already travelled too, in every flow.
    for (const item of data.trips) {
      const say = item.source === "order" ? feedback({ id: item.order.id, payment: item.order.payment, handling: item.order.handling, day: item.order.travelDate })
        : item.lead.order_id && !isCancelled(item.lead) ? feedback({ id: item.lead.id, payment: item.payment, handling: item.handling, day: item.lead.day }) : "";
      if (say) todo.push({ id: item.source === "order" ? item.order.id : item.lead.id, title: item.source === "order" ? item.order.tripTitle : item.lead.title, text: t("How was your trip?", "ทริปเป็นอย่างไรบ้าง"), action: say });
    }
    // The next trip: the soonest one still going ahead (the list is already soonest first).
    const next = ahead.find((item) => item.source === "order" ? item.order.handling !== "cancelled" && ["paid", "review", "pending"].includes(item.order.payment) : !isCancelled(item.lead) && validDay(item.lead.day) && (item.lead.confirmed || ["paid", "review"].includes(item.payment)));
    let hero = "";
    if (next) {
      const o = next.source === "order" ? next.order : null, l = next.source === "request" ? next.lead : null;
      const id = o ? o.id : l!.id, title = o ? o.tripTitle : l!.title, day = o ? o.travelDate : l!.day, guests = o ? o.quantity : l!.guests;
      const photo = o ? photoFor(o.tripSlug) : photoFor(l!.slug, l!.images);
      const [status, tone] = o ? orderState(o) : leadState(next as Extract<TravellerTrip, { source: "request" }>);
      const days = Math.round((Date.parse(day + "T00:00:00Z") - Date.parse(today() + "T00:00:00Z")) / 86400_000);
      const when = days === 0 ? t("Today", "วันนี้") : days === 1 ? t("Tomorrow", "พรุ่งนี้") : days > 1 ? t(`In ${days} days`, `อีก ${days} วัน`) : "";
      hero = `<section class="my-next" aria-labelledby="my-next-title">${photo ? `<img src="${esc(image(photo, 1200))}" alt="" fetchpriority="high">` : ""}<div class="my-next-body"><p class="eyebrow">${days === 0 ? t("Today's adventure", "ทริปวันนี้") : t("Your next adventure", "ทริปถัดไปของคุณ")}</p><h2 id="my-next-title">${esc(title)}</h2><p class="my-next-meta">${esc(dayLabel(day, activeLang))}${when ? ` · ${when}` : ""} · ${t(Number(guests) === 1 ? "1 traveller" : `${guests} travellers`, `ผู้เดินทาง ${guests} คน`)}</p><p><span class="status status-${tone}">${t(...status)}</span></p><div class="btn-row"><a class="btn btn-brand" href="${open(id)}">${t("View trip", "ดูทริป")}</a>${!o && l!.share ? `<a class="btn btn-soft" href="/proposal/${esc(l!.share)}">${t("View itinerary", "ดูแผนการเดินทาง")}</a>` : ""}${contact.line ? `<a class="btn btn-soft" href="${link(ctx, contact.line)}" target="_blank" rel="noopener">${icon("chat")}${t("Contact us on LINE", "ติดต่อทาง LINE")}</a>` : ""}</div></div></section>`;
    }
    const attention = todo.length ? `<section class="panel my-box my-wide my-todo"><h2>${t("Needs attention", "สิ่งที่ต้องทำ")} <span class="my-count">${todo.length}</span></h2><ul>${todo.map((item) => `<li><div><a href="${open(item.id)}">${esc(item.title)}</a><p>${item.text}</p></div><div class="btn-row">${item.action}</div></li>`).join("")}</ul></section>` : "";
    // Private and corporate requests until they become bookings: where they stand, without internal detail.
    const asks = ahead.filter((item): item is Extract<TravellerTrip, { source: "request" }> => item.source === "request" && ["private", "corporate"].includes(item.lead.kind) && !isCancelled(item.lead) && !["paid", "review"].includes(item.payment));
    const enquiries = asks.length ? `<section class="panel my-box my-wide my-asks"><h2>${t("My enquiries", "คำขอของฉัน")}</h2><ul>${asks.map((item) => { const [status, tone] = leadState(item); return `<li><a href="${open(item.lead.id)}">${esc(item.lead.title)}</a><span>${item.lead.day ? esc(dayLabel(item.lead.day, activeLang)) : ""}</span><span class="status status-${tone}">${t(...status)}</span></li>`; }).join("")}</ul></section>` : "";
    const explore = `<section class="panel my-box my-wide my-explore"><h2>${t("Plan your next experience", "วางแผนทริปถัดไป")}</h2><div class="btn-row"><a class="btn btn-soft" href="${link(ctx, "/trips")}">${t("All trips", "ดูทริปทั้งหมด")}</a><a class="btn btn-soft" href="${link(ctx, "/map")}">${icon("pin")}${t("Choose on the map", "เลือกจากแผนที่")}</a></div></section>`;
    if (!data.trips.length) return nothing;
    return `${hero}<div class="my-grid">${attention}${enquiries}${explore}</div>`;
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

  const google = data.google && !data.account ? `<section class="panel my-google"><div><h2>${data.tab === "details" ? t("Sign in to manage your profile", "เข้าสู่ระบบเพื่อจัดการโปรไฟล์") : t("Sign in to see your trips", "เข้าสู่ระบบเพื่อดูทริปของคุณ")}</h2><p>${t("Your bookings and details are kept with your Google account.", "การจองและข้อมูลของคุณเก็บไว้กับบัญชี Google ของคุณ")} ${googlePolicy(ctx)}</p></div>${form("google", `<button class="btn google-button">${GOOGLE_MARK}<span>${t("Sign in with Google", "เข้าสู่ระบบด้วย Google")}</span></button>`)}</section>` : "";
  const notice = NOTICES[data.notice || ""];
  const nothing = `<div class="my-grid"><section class="panel my-box my-wide my-empty">${icon("calendar")}<h2>${t("No bookings yet", "ยังไม่มีการจอง")}</h2><p>${t("Choose a place on the map, or look through every trip.", "เลือกสถานที่จากแผนที่ หรือดูทริปทั้งหมด")}</p><div class="btn-row"><a class="btn btn-brand" href="${link(ctx, "/map")}">${icon("pin")}${t("Choose on the map", "เลือกจากแผนที่")}</a><a class="btn btn-soft" href="${link(ctx, "/trips")}">${t("All trips", "ดูทริปทั้งหมด")}</a></div></section>${find}${pair ? connect : ""}</div>`;
  const list = data.trips.length ? `<ul class="bookings">${data.trips.map(row).join("")}</ul>${pages({ ...ctx, base: "" }, MY_TRIPS, new URLSearchParams({ view: "upcoming", ...(activeLang !== "en" ? { lang: activeLang } : {}) }), data.view, data.total)}` : nothing;
  const one = data.one ? `<p class="my-back"><a href="${tabUrl("upcoming")}">${icon("arrow")}${t("All my bookings", "การจองทั้งหมดของฉัน")}</a></p><ul class="bookings booking-full">${row(data.one)}</ul>` : "";
  // Signing out sits with the account it signs out of, on every tab.
  const out = data.known ? form("logout", `<button class="btn btn-soft">${t("Sign out", "ออกจากระบบ")}</button>`, "my-out") : "";
  const body = `<header class="page-head my-head account-head"><div><h1>${data.tab === "details" ? t("Profile", "โปรไฟล์") : data.tab === "upcoming" || full ? t("My trips", "ทริปของฉัน") : t("My Local Alike", "Local Alike ของฉัน")}</h1>${data.details?.name ? `<p><span>${t("Hello", "สวัสดี")}</span> ${esc(data.details.name)}</p>` : ""}${data.account ? `<p class="my-account">${GOOGLE_MARK}<span>${t("Signed in with Google", "เข้าสู่ระบบด้วย Google แล้ว")}</span> <span>${esc(data.account)}</span></p>` : ""}</div>${google ? "" : out}</header>
<div class="${google ? "account-signin" : "account-layout"}">${google ? "" : accountNav(ctx, data.tab, data.total)}<div class="account-content">${notice ? `<p class="notice${notice[2] ? " notice-bad" : ""}" role="status">${t(notice[0], notice[1])}</p>` : ""}${google || `<div id="list">${data.tab === "details" ? details : data.tab === "home" ? home() : one || list}</div>`}</div></div>`;
  return layout({ ...ctx, indexable: false }, { title: t("My Local Alike", "Local Alike ของฉัน"), description: t("Your bookings and saved details", "การจองและข้อมูลที่บันทึกไว้ของคุณ"), active: "my-trips", path: "/", body });
}
