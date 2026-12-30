// The page a payment link opens: who prepared it, each trip with its photos, price and discount, and one Pay button. Opening it
// changes nothing, so a chat app that previews the link cannot start a payment; pressing Pay does. It answers at
// qt.localalike.com/<link> and, for links sent before that address existed, at www.localalike.com/pay/<link>.
import { keepThaiWords, localize, localizeTrip } from "./language";
import type { Trip } from "./model";
import type { Order } from "./orders";
import { CUSTOM_SLUG, type SaleTrip, type StaffSale } from "./staff-sales";
import { LOGO, dayLabel, esc, image, link, optionText, phoneLabel, plain, safeImage, tripPath, words, type RenderContext } from "./render";

export type PayNotice = "" | "paid" | "closed" | "later" | "failed";
export type PayPage = { token: string; order: Order | null; notice: PayNotice; payable: boolean; sale?: StaffSale | null; trips: Trip[] };
export const QUOTE_ASSETS = "1";
/** An amount to pay is written out in full: 120,000.50, never 120,000.5. */
const baht = (satang: number) => "฿" + (satang / 100).toLocaleString("en-US", { minimumFractionDigits: satang % 100 ? 2 : 0, maximumFractionDigits: 2 });
const FIRM = "Local Alike Co.,Ltd. (Head Office)";

export function renderPayPage(ctx: RenderContext, { token, order, notice, payable, sale, trips }: PayPage) {
  const lang = ctx.lang || "en", t = words(ctx), { contact } = ctx.site.settings;
  // The company's name and address are texts the website already has in every language.
  const inWords = (text: string) => localize(`<p>${text}</p>`, lang).replace(/^<p>|<\/p>$/g, "");
  const contactUs = `<a class="qt-soft" href="${link(ctx, "/contact")}">${t("Get in touch", "ทักหาเรา")}</a>`;
  if (!order) {
    return shell(ctx, t("This link has closed", "ลิงก์นี้ปิดแล้ว"), `<section class="qt-card qt-alone"><h1>${t("This link doesn't work any more", "ลิงก์นี้ใช้ไม่ได้แล้วค่ะ")}</h1><p>${t("You may have been sent a newer one. Ask the person who sent it to you, or get in touch with us.", "อาจมีลิงก์ใหม่มาแทนแล้ว ลองถามคนที่ส่งลิงก์ให้ หรือทักหาเราได้เลยค่ะ")}</p>${contactUs}</section>`);
  }
  const paid = order.payment === "paid" || order.payment === "review";
  const message: Record<Exclude<PayNotice, "">, string> = {
    paid: t("You're all paid up. Thank you!", "จ่ายเรียบร้อยแล้ว ขอบคุณค่ะ"),
    closed: t("You can't pay for this booking here any more. Get in touch and we'll help.", "ทริปนี้จ่ายผ่านลิงก์นี้ไม่ได้แล้ว ทักหาเราได้เลย เดี๋ยวช่วยดูให้ค่ะ"),
    later: t("Another payment page for this trip is still open. Give it a minute, then try again.", "มีหน้าจ่ายเงินของทริปนี้เปิดค้างอยู่ รอสักครู่แล้วลองใหม่อีกครั้งนะคะ"),
    failed: t("The payment page didn't open, and you haven't been charged. Please try again.", "หน้าจ่ายเงินเปิดไม่สำเร็จ ยังไม่มีการตัดเงิน ลองใหม่อีกครั้งนะคะ"),
  };
  const shown = paid ? message.paid : notice ? message[notice] : !payable ? message.closed : "";
  // Anyone holding the link can open this page, so it shows nothing about the person: no name, email or phone.
  // The company is there because Sales writes it for the customer to see.
  const about = [
    ...(sale?.company ? [[t("Company", "บริษัท"), esc(sale.company)]] : []),
    ...(sale?.sellerName ? [[t("Your contact", "คนดูแลทริปนี้"), esc(sale.sellerName)]] : []),
    [t("Booking number", "เลขที่จอง"), esc(order.id)],
  ];
  const facts = (rows: string[][]) => `<dl class="qt-facts">${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>`;
  // A booking made before Sales wrote these down is one trip at its stored price.
  const lines: SaleTrip[] = sale?.trips.length ? sale.trips : [{ slug: order.tripSlug, title: order.tripTitle, optionLabel: order.optionLabel, travelDate: order.travelDate, guests: order.quantity, list: order.amount, discount: 0, amount: order.amount, details: "", photos: order.tripSlug, holds: true }];
  const many = lines.length > 1, find = (slug: string) => slug && slug !== CUSTOM_SLUG ? trips.find((trip) => trip.slug === slug) : undefined;
  const named = lines.map((line) => { const trip = find(line.slug); return { line, trip, title: (trip && localizeTrip(trip, lang).title) || line.title }; });
  const card = ({ line, trip, title }: (typeof named)[number]) => {
    const heading = many ? "h2" : "h1", photos = (find(line.photos)?.images || []).filter(safeImage).slice(0, 3), shown = photos.length === 2 ? photos.slice(0, 1) : photos;
    const text = line.details ? esc(line.details) : trip ? esc(plain(localizeTrip(trip, lang).description, 700)) : "";
    const more = trip?.published ? `<p><a class="qt-more" href="${link(ctx, tripPath(trip))}" target="_blank" rel="noopener">${t("See the full trip", "ดูรายละเอียดทริปทั้งหมด")}</a></p>` : "";
    return `<article class="qt-card qt-trip">${shown.length ? `<div class="qt-photos${shown.length > 1 ? " three" : ""}">${shown.map((src, n) => `<img src="${esc(image(src, n ? 500 : 1000))}" alt="">`).join("")}</div>` : ""}<div class="qt-body"><${heading}>${esc(title)}</${heading}>
${facts([
      ...(line.optionLabel ? [[t("Option", "ตัวเลือก"), esc(optionText(line.optionLabel, lang))]] : []),
      [t("Travel date", "วันเดินทาง"), esc(dayLabel(line.travelDate, lang))],
      [t("Travellers", "ผู้เดินทาง"), String(line.guests)],
      ...(many ? [[t("Price", "ราคา"), (line.discount ? `<s>${baht(line.list)}</s> ` : "") + baht(line.amount)]] : about),
    ])}
${text || more ? `<section class="qt-about"><h3>${t("What's in the trip", "ทริปนี้มีอะไรบ้าง")}</h3>${text ? `<div class="qt-text">${text}</div>` : ""}${more}</section>` : ""}</div></article>`;
  };
  const total = baht(order.amount), off = lines.reduce((sum, line) => sum + line.discount, 0);
  // The sum is shown only when it explains something: several trips, or a discount.
  const sums = many || off ? `<dl class="qt-sums">${named.map(({ line, title }) => `<div><dt>${esc(many ? title : t("Price", "ราคา"))}</dt><dd>${baht(line.list)}</dd></div>`).join("")}${off ? `<div class="off"><dt>${t("Discount", "ส่วนลด")}</dt><dd>−${baht(off)}</dd></div>` : ""}</dl>` : "";
  const action = paid ? `<a class="qt-pay" href="${link(ctx.base === "/site" ? { ...ctx, base: "" } : ctx, "/my-trips")}">${t("See it in My trips", "ดูในทริปของฉัน")}</a>`
    : payable ? `<form method="post" action="/api/site/pay"><input type="hidden" name="t" value="${esc(token)}"><input type="hidden" name="lang" value="${esc(lang)}"><button class="qt-pay">${t("Pay", "จ่ายเงิน")} ${total}</button></form>
<p class="qt-note">${t("Please pay within 35 minutes. After that, you'll need to start a new payment.", "ต้องชำระเงินภายใน 35 นาที หากเกินต้องทำรายการใหม่")}</p>`
    : contactUs;
  const reach = [contact.phone && `<a href="tel:${esc(contact.phone)}">${esc(phoneLabel(contact.phone))}</a>`, contact.email && `<a href="mailto:${esc(contact.email)}">${esc(contact.email)}</a>`].filter(Boolean).join("");
  return shell(ctx, t("Pay for your trip", "จ่ายค่าทริป"), `${shown ? `<p class="qt-notice${!paid ? " bad" : ""}" role="status">${shown}</p>` : ""}
<div class="qt-grid"><div class="qt-trips">${many ? `<section class="qt-card qt-body"><h1>${t(`Your ${lines.length} trips`, `ทริปของคุณ ${lines.length} ทริป`)}</h1>${facts(about)}</section>` : ""}${named.map(card).join("")}</div>
<aside class="qt-card qt-total">${sums}<p>${t("Total", "ราคารวม")}</p><strong>${total}</strong>${action}<div class="qt-reach"><span>${t("Any questions? Call or email us.", "สงสัยตรงไหน โทรหรืออีเมลหาเราได้เลย")}</span>${reach}</div>
<address class="qt-firm"><strong>${inWords(FIRM)}</strong>${contact.address ? `<span>${inWords(esc(contact.address))}</span>` : ""}</address></aside></div>`);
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
