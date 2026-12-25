// The page a payment link opens: the booking, its total and one Pay button. Opening it changes nothing,
// so a chat app that previews the link cannot start a payment; pressing Pay does.
import type { Order } from "./orders";
import { PAY_PATH } from "./pay-links";
import { dayLabel, esc, icon, layout, link, optionText, price, type RenderContext } from "./render";

export type PayNotice = "" | "paid" | "closed" | "later" | "failed";
export function renderPayPage(ctx: RenderContext, token: string, order: Order | null, notice: PayNotice, payable: boolean) {
  const th = ctx.thai, lang = ctx.lang || "en", t = (en: string, thai: string) => th ? thai : en;
  const contact = `<a class="btn btn-soft" href="${link(ctx, "/contact")}">${t("Contact us", "ติดต่อเรา")}</a>`;
  const message: Record<Exclude<PayNotice, "">, string> = {
    paid: t("This booking is already paid. Thank you!", "การจองนี้ชำระเงินแล้ว ขอบคุณค่ะ"),
    closed: t("This booking cannot be paid here any more. Please contact us.", "การจองนี้ไม่สามารถชำระเงินที่นี่ได้แล้ว กรุณาติดต่อเรา"),
    later: t("A payment page for this booking is still open. Please wait a minute, then try again.", "มีหน้าชำระเงินของการจองนี้เปิดอยู่ กรุณารอสักครู่แล้วลองใหม่"),
    failed: t("The payment page could not be opened. Please try again.", "ไม่สามารถเปิดหน้าชำระเงินได้ กรุณาลองใหม่"),
  };
  if (!order) {
    const body = `<header class="page-head my-head"><h1>${t("This payment link is no longer open", "ลิงก์ชำระเงินนี้ใช้ไม่ได้แล้ว")}</h1><p>${t("It may have been replaced by a newer link. Ask the person who sent it, or contact us.", "อาจมีลิงก์ใหม่มาแทนแล้ว กรุณาสอบถามผู้ที่ส่งลิงก์ให้ หรือติดต่อเรา")}</p><div class="btn-row">${contact}</div></header>`;
    return layout({ ...ctx, indexable: false }, { title: t("Payment link closed", "ลิงก์ชำระเงินปิดแล้ว"), description: "Payment", active: "my-trips", path: "/", body });
  }
  const facts = [
    [t("Trip", "ทริป"), esc(order.tripTitle)],
    ...(order.optionLabel ? [[t("Option", "ตัวเลือก"), esc(optionText(order.optionLabel, lang))]] : []),
    [t("Travel date", "วันเดินทาง"), esc(dayLabel(order.travelDate, lang))],
    [t("Guests", "ผู้เดินทาง"), String(order.quantity)],
    // Anyone holding the link can open this page, so it shows nothing about the person: no name, email or phone.
    [t("Booking number", "หมายเลขการจอง"), esc(order.id)],
  ];
  const paid = order.payment === "paid" || order.payment === "review";
  const action = paid ? `<div class="btn-row"><a class="btn btn-brand" href="/my-trips">${t("See it in My trips", "ดูในทริปของฉัน")}</a></div>`
    : payable ? `<form method="post" action="/api/site/pay"><input type="hidden" name="t" value="${esc(token)}"><input type="hidden" name="lang" value="${esc(lang)}"><button class="btn btn-brand pay-now">${icon("shield")}<span>${t("Pay", "ชำระเงิน")} ${price(order.amount / 100)}</span></button></form><p class="my-note">${t("You pay on Stripe's secure page. Next you can add traveller details and sign in with Google to keep this trip in your account.", "คุณจะชำระเงินผ่านหน้าที่ปลอดภัยของ Stripe จากนั้นกรอกข้อมูลผู้เดินทาง และเข้าสู่ระบบด้วย Google เพื่อเก็บทริปนี้ไว้ในบัญชีของคุณ")}</p>`
    : `<div class="btn-row">${contact}</div>`;
  const shown = notice ? message[notice] : paid ? message.paid : !payable ? message.closed : "";
  const body = `<header class="page-head my-head"><h1>${t("Pay for your booking", "ชำระเงินสำหรับการจอง")}</h1><p>${t("Local Alike prepared this booking for you.", "Local Alike เตรียมการจองนี้ไว้ให้คุณแล้ว")}</p></header>
${shown ? `<p class="notice${notice === "failed" || notice === "later" || (!paid && !payable) ? " notice-bad" : ""}" role="status">${shown}</p>` : ""}
<section class="panel my-box pay-box"><dl class="pay-facts">${facts.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}<div class="pay-total"><dt>${t("Total", "ราคารวม")}</dt><dd>${price(order.amount / 100)}</dd></div></dl>${action}</section>
<style>.pay-box{max-width:560px}.pay-facts{display:grid;gap:10px;margin:0 0 18px}.pay-facts div{display:flex;justify-content:space-between;gap:16px;border-bottom:1px solid var(--line,#e5e7eb);padding-bottom:8px}.pay-facts dt{color:var(--muted,#6b7280)}.pay-facts dd{margin:0;text-align:right;font-weight:600}.pay-total dd{font-size:1.25rem}.pay-now{width:100%;justify-content:center}</style>`;
  return layout({ ...ctx, indexable: false }, { title: t("Pay for your booking", "ชำระเงินสำหรับการจอง"), description: "Payment", active: "my-trips", path: PAY_PATH + token, body });
}
