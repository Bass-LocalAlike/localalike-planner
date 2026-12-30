// The page a payment link opens: who prepared the trip, what it includes, its total and one Pay button. Opening it
// changes nothing, so a chat app that previews the link cannot start a payment; pressing Pay does. It answers at
// qt.localalike.com/<link> and, for links sent before that address existed, at www.localalike.com/pay/<link>.
import { keepThaiWords, localizeTrip } from "./language";
import type { Trip } from "./model";
import type { Order } from "./orders";
import type { StaffSale } from "./staff-sales";
import { LOGO, dayLabel, esc, image, link, optionText, phoneLabel, plain, safeImage, tripPath, words, type RenderContext } from "./render";

export type PayNotice = "" | "paid" | "closed" | "later" | "failed";
export type PayPage = { token: string; order: Order | null; notice: PayNotice; payable: boolean; sale?: StaffSale | null; trip?: Trip };
export const QUOTE_ASSETS = "1";

export function renderPayPage(ctx: RenderContext, { token, order, notice, payable, sale, trip }: PayPage) {
  const lang = ctx.lang || "en", t = words(ctx), { contact } = ctx.site.settings;
  const contactUs = `<a class="qt-soft" href="${link(ctx, "/contact")}">${t("Contact us", "ติดต่อเรา")}</a>`;
  if (!order) {
    return shell(ctx, t("Payment link closed", "ลิงก์ชำระเงินปิดแล้ว"), `<section class="qt-card qt-alone"><h1>${t("This payment link is no longer open", "ลิงก์ชำระเงินนี้ใช้ไม่ได้แล้ว")}</h1><p>${t("It may have been replaced by a newer link. Ask the person who sent it, or contact us.", "อาจมีลิงก์ใหม่มาแทนแล้ว กรุณาสอบถามผู้ที่ส่งลิงก์ให้ หรือติดต่อเรา")}</p>${contactUs}</section>`);
  }
  const paid = order.payment === "paid" || order.payment === "review";
  const message: Record<Exclude<PayNotice, "">, string> = {
    paid: t("This booking is already paid. Thank you!", "การจองนี้ชำระเงินแล้ว ขอบคุณค่ะ"),
    closed: t("This booking cannot be paid here any more. Please contact us.", "การจองนี้ไม่สามารถชำระเงินที่นี่ได้แล้ว กรุณาติดต่อเรา"),
    later: t("A payment page for this booking is still open. Please wait a minute, then try again.", "มีหน้าชำระเงินของการจองนี้เปิดอยู่ กรุณารอสักครู่แล้วลองใหม่"),
    failed: t("The payment page could not be opened. Please try again.", "ไม่สามารถเปิดหน้าชำระเงินได้ กรุณาลองใหม่"),
  };
  const shown = paid ? message.paid : notice ? message[notice] : !payable ? message.closed : "";
  const shownTrip = trip && localizeTrip(trip, lang), title = shownTrip?.title || order.tripTitle, picture = safeImage(trip?.images[0] || "");
  // Anyone holding the link can open this page, so it shows nothing about the person: no name, email or phone.
  // The company is there because Sales writes it for the customer to see.
  const facts = [
    ...(order.optionLabel ? [[t("Option", "ตัวเลือก"), esc(optionText(order.optionLabel, lang))]] : []),
    [t("Travel date", "วันเดินทาง"), esc(dayLabel(order.travelDate, lang))],
    [t("Travellers", "ผู้เดินทาง"), String(order.quantity)],
    ...(sale?.company ? [[t("Company", "บริษัท"), esc(sale.company)]] : []),
    ...(sale?.sellerName ? [[t("Prepared by", "ผู้ดูแลการจอง"), esc(sale.sellerName)]] : []),
    [t("Booking number", "หมายเลขการจอง"), esc(order.id)],
  ];
  // An amount to pay is written out in full: 120,000.50, never 120,000.5.
  const total = "฿" + (order.amount / 100).toLocaleString("en-US", { minimumFractionDigits: order.amount % 100 ? 2 : 0, maximumFractionDigits: 2 });
  const about = sale?.details ? esc(sale.details) : shownTrip ? esc(plain(shownTrip.description, 700)) : "";
  const more = trip ? `<p><a class="qt-more" href="${link(ctx, tripPath(trip))}" target="_blank" rel="noopener">${t("See the full trip", "ดูรายละเอียดทริปทั้งหมด")}</a></p>` : "";
  const action = paid ? `<a class="qt-pay" href="${link(ctx.base === "/site" ? { ...ctx, base: "" } : ctx, "/my-trips")}">${t("See it in My trips", "ดูในทริปของฉัน")}</a>`
    : payable ? `<form method="post" action="/api/site/pay"><input type="hidden" name="t" value="${esc(token)}"><input type="hidden" name="lang" value="${esc(lang)}"><button class="qt-pay">${t("Pay", "ชำระเงิน")} ${total}</button></form>
<p class="qt-note">${t("You pay on Stripe's secure page. It stays open for 35 minutes. If it closes, come back to this link and press Pay again.", "คุณจะชำระเงินผ่านหน้าที่ปลอดภัยของ Stripe ซึ่งเปิดไว้ 35 นาที หากหมดเวลา กลับมาที่ลิงก์นี้แล้วกดชำระเงินใหม่ได้เสมอ")}</p>`
    : contactUs;
  const reach = [contact.phone && `<a href="tel:${esc(contact.phone)}">${esc(phoneLabel(contact.phone))}</a>`, contact.email && `<a href="mailto:${esc(contact.email)}">${esc(contact.email)}</a>`].filter(Boolean).join("");
  return shell(ctx, t("Pay for your booking", "ชำระเงินสำหรับการจอง"), `${shown ? `<p class="qt-notice${!paid ? " bad" : ""}" role="status">${shown}</p>` : ""}
<div class="qt-grid"><article class="qt-card qt-trip">${picture ? `<img class="qt-photo" src="${esc(image(picture, 1000))}" alt="">` : ""}<div class="qt-body"><h1>${esc(title)}</h1>
<dl class="qt-facts">${facts.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>
${about || more ? `<section class="qt-about"><h2>${t("Trip details", "รายละเอียดทริป")}</h2>${about ? `<div class="qt-text">${about}</div>` : ""}${more}</section>` : ""}</div></article>
<aside class="qt-card qt-total"><p>${t("Total", "ราคารวม")}</p><strong>${total}</strong>${action}${reach ? `<div class="qt-reach"><span>${t("Questions about this booking?", "มีคำถามเกี่ยวกับการจองนี้?")}</span>${reach}</div>` : ""}</aside></div>`);
}

/** A page of its own, without the website's menus: the customer came to read one offer and pay for it. */
function shell(ctx: RenderContext, title: string, body: string) {
  const lang = ctx.lang || "en", choice = (code: "th" | "en", name: string) => `<a href="?lang=${code}" hreflang="${code}"${lang === code ? ' aria-current="true"' : ""}>${name}</a>`;
  const page = `<!DOCTYPE html><html lang="${lang}"${lang === "ar" || lang === "he" ? ' dir="rtl"' : ""}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${title} | Local Alike</title>
<link rel="icon" type="image/png" href="/site-assets/favicon.png"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="/site-assets/fonts.css?v=1"><link rel="stylesheet" href="/site-assets/quote.css?v=${QUOTE_ASSETS}"></head>
<body><header class="qt-head"><a href="${link(ctx, "/")}" aria-label="Local Alike"><img src="${esc(image(LOGO, 300))}" alt="Local Alike" width="90" height="46"></a><nav aria-label="${ctx.thai ? "ภาษา" : "Language"}">${choice("th", "ไทย")}${choice("en", "EN")}</nav></header>
<main>${body}</main><footer class="qt-foot"><span>LOCAL ALIKE © ${ctx.today.slice(0, 4)}</span></footer></body></html>`;
  return ctx.thai ? keepThaiWords(page) : page;
}
