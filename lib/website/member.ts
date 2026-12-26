// The member pages behind the account menu: points, rewards, missions, invite a friend and trips to review. Pure rendering;
// the route reads the customer's own ledger and passes it in. Words are English with Thai through t().
import type { LedgerRow } from "../promotions/store";
import type { Promotion } from "../promotions/model";
import type { Trip } from "../promotions/earn";
import type { Affiliate, Commission } from "../promotions/affiliates";
import { GOOGLE_MARK, dayLabel, esc, googlePolicy, icon, layout, link, price, words, type RenderContext } from "./render";
// Same addresses as My trips (my-trips.ts), kept here so this page renders without the storage modules.
const MY_TRIPS = "/my-trips", MY_TRIPS_POST = "/api/site/requests";

export const MEMBER_VIEWS = ["points", "rewards", "missions", "invite", "review", "affiliate", "help"] as const;
export type MemberView = (typeof MEMBER_VIEWS)[number];
export type MemberData = {
  view: MemberView;
  google: boolean;
  account: string;
  balance: number;
  held: number;
  /** Points for ฿1 off in the program running now; 0 when points can't be spent right now. */
  rate: number;
  history: LedgerRow[];
  rewards: Promotion[];
  missions: { mission: Promotion; done: number }[];
  invite: { code: string; link: string; friendPoints: number; inviterPoints: number; joined: number; travelled: number } | null;
  /** An invite this visitor opened and can still accept. */
  join: string;
  trips: Trip[];
  reviewPoints: number;
  earnFrom: string;
  notice: string;
  affiliate?: { me: Affiliate | null; link: string; totals: { clicks: number; bookings: number; pending: number; earned: number; paid: number }; commissions: Commission[]; rate: number; days: number; minimum: number; name: string };
};
const NOTICES: Record<string, [string, string, boolean?]> = {
  google: ["Signed in.", "เข้าสู่ระบบแล้ว"],
  "invite-ok": ["Invite accepted. Your welcome points are in your account.", "รับคำเชิญแล้ว คะแนนต้อนรับเข้าบัญชีของคุณแล้ว"],
  "affiliate-ok": ["Application sent. Marketing will review it.", "ส่งใบสมัครแล้ว ทีมการตลาดจะพิจารณา"],
  "affiliate-bad": ["The application couldn't be sent. Check the form and try again.", "ส่งใบสมัครไม่ได้ ตรวจสอบแบบฟอร์มแล้วลองอีกครั้ง", true],
  "invite-bad": ["That invite couldn't be used.", "ใช้คำเชิญนี้ไม่ได้", true],
};
const REASON: Record<string, [string, string]> = {
  trip: ["Trip", "ทริป"], redeem: ["Used on a booking", "ใช้กับการจอง"], "redeem-return": ["Returned from an unpaid booking", "คืนจากการจองที่ไม่ได้ชำระ"],
  mission: ["Mission", "ภารกิจ"], "referral-welcome": ["Welcome from an invite", "คะแนนต้อนรับจากคำเชิญ"], "referral-inviter": ["Your friend travelled", "เพื่อนของคุณเดินทางแล้ว"], adjust: ["Adjustment", "ปรับปรุง"],
};

export function renderMember(ctx: RenderContext, data: MemberData) {
  const t = words(ctx), lang = ctx.lang && ctx.lang !== "en" ? `&amp;lang=${ctx.lang}` : "";
  const num = (n: number) => n.toLocaleString("en-US"), day = (ms: number) => dayLabel(new Date(ms + 7 * 3600_000).toISOString().slice(0, 10), ctx.lang || "en");
  const url = (view: string) => `${MY_TRIPS}?view=${view}${lang}`;
  const post = (action: string, inner: string, cls = "") => `<form method="post" action="${MY_TRIPS_POST}"${cls ? ` class="${cls}"` : ""}><input type="hidden" name="lang" value="${esc(ctx.lang || "en")}"><input type="hidden" name="action" value="${action}">${inner}</form>`;
  const signedIn = !!data.account || !data.google;
  const nav: [MemberView | "upcoming" | "details", string, string][] = [["upcoming", t("My trips", "ทริปของฉัน"), "bag"], ["review", t("To review", "รอรีวิว"), "note"], ["points", t("Points", "คะแนน"), "coins"], ["rewards", t("My rewards", "รางวัลของฉัน"), "award"], ["missions", t("Missions", "ภารกิจ"), "spark"], ["invite", t("Invite friends", "ชวนเพื่อน"), "users"], ["affiliate", t("Affiliates", "ผู้แนะนำ"), "wallet"], ["details", t("Profile", "โปรไฟล์"), "user"], ["help", t("Help", "ช่วยเหลือ"), "chat"]];
  // On a computer the account menu at the top of the page lists these places. Touch screens and narrow windows don't have it, so they get this one.
  const side = `<details class="member-nav"><summary>${icon("user")}<span>${t("My account", "บัญชีของฉัน")}</span><span class="mega-caret" aria-hidden="true"></span></summary><nav aria-label="${t("My account", "บัญชีของฉัน")}"><a href="https://office.localalike.com/partner-rates">${icon("bag")}${t("Partners","พันธมิตร")}</a>${nav.map(([v, label, glyph]) => `<a href="${url(v)}"${v === data.view ? ' aria-current="page"' : ""}>${icon(glyph)}<span>${label}</span></a>`).join("")}</nav></details>`;
  const signIn = `<section class="panel my-google"><div><h2>${data.view==="affiliate"?t("Sign in to apply or see your referrals","เข้าสู่ระบบเพื่อสมัครหรือดูยอดแนะนำ"):t("Sign in to see your points and rewards", "เข้าสู่ระบบเพื่อดูคะแนนและรางวัลของคุณ")}</h2><p>${data.view==="affiliate"?t("Use your creator Google account.","ใช้บัญชี Google ของครีเอเตอร์"):t("Points, rewards and invites are kept with your Google account.", "คะแนน รางวัล และคำเชิญเก็บไว้กับบัญชี Google ของคุณ")} ${googlePolicy(ctx)}</p></div>${post("google", `<button class="btn google-button">${GOOGLE_MARK}<span>${t("Sign in with Google", "เข้าสู่ระบบด้วย Google")}</span></button>`)}</section>`;
  const summary = `<div class="member-balance"><div><span>${t("Your points", "คะแนนของคุณ")}</span><b>${num(data.balance)}</b>${data.held ? `<small>${t(`${num(data.held)} held for unpaid bookings`, `${num(data.held)} คะแนนถูกกันไว้สำหรับการจองที่ยังไม่ชำระ`)}</small>` : ""}</div><p>${data.rate ? t(`${num(data.rate)} points take ฿1 off your next booking.`, `ใช้ ${num(data.rate)} คะแนนเป็นส่วนลด ฿1 ในการจองครั้งถัดไป`) : t("Points can be used when a points offer is running.", "ใช้คะแนนได้เมื่อมีโปรโมชันคะแนน")} ${t("You earn 100 points for every ฿10 spent, after your trip.", "รับ 100 คะแนนทุกการใช้จ่าย ฿10 หลังการเดินทาง")}</p></div>`;

  let main = "";
  if (data.view === "help") {
    const c = ctx.site.settings.contact;
    main = `<section class="panel"><h2>${t("Help & contact", "ช่วยเหลือและติดต่อเรา")}</h2><ul class="member-links">
<li><a href="${link(ctx, "/contact")}">${icon("mail")}<span><strong>${t("Contact us", "ติดต่อเรา")}</strong><small>${t("Email, phone and office hours", "อีเมล โทรศัพท์ และเวลาทำการ")}</small></span></a></li>
${c.line ? `<li><a href="${link(ctx, c.line)}" target="_blank" rel="noopener">${icon("chat")}<span><strong>${t("Chat on LINE", "แชตทาง LINE")}</strong><small>${t("Fastest for questions about a booking", "เร็วที่สุดสำหรับคำถามเรื่องการจอง")}</small></span></a></li>` : ""}
<li><a href="${url("details")}">${icon("user")}<span><strong>${t("Profile & saved details", "โปรไฟล์และข้อมูลที่บันทึกไว้")}</strong><small>${t("Name, email and phone used for bookings", "ชื่อ อีเมล และเบอร์โทรที่ใช้จอง")}</small></span></a></li>
<li><a href="${link(ctx, "/privacy-policy")}">${icon("shield")}<span><strong>${t("Privacy", "ความเป็นส่วนตัว")}</strong><small>${t("How we use your information", "วิธีที่เราใช้ข้อมูลของคุณ")}</small></span></a></li></ul></section>`;
  } else if (!signedIn) main = signIn;
  else if (data.view === "points") {
    main = `${summary}<section class="panel"><h2>${t("History", "ประวัติ")}</h2>${data.history.length ? `<ul class="member-ledger">${data.history.map((r) => `<li><span><strong>${t(...(REASON[r.reason] || [r.reason, r.reason]))}</strong><small>${esc(r.note)} · ${day(r.created)}</small></span><b class="${r.points < 0 ? "is-minus" : "is-plus"}">${r.points > 0 ? "+" : ""}${num(r.points)}</b></li>`).join("")}</ul>` : `<p class="member-empty">${t("No points yet. Your first points arrive after your first trip.", "ยังไม่มีคะแนน คะแนนแรกจะเข้าหลังการเดินทางครั้งแรก")}</p>`}</section>`;
  } else if (data.view === "rewards") {
    main = `${summary}<section class="panel"><h2>${t("Coupons for you", "คูปองสำหรับคุณ")}</h2>${data.rewards.length ? `<ul class="member-coupons">${data.rewards.map((p) => `<li><div class="member-coupon-value">${p.discount!.type === "percent" ? `${p.discount!.value}%` : price(p.discount!.value / 100)}<small>${t("off", "ส่วนลด")}</small></div><div><strong>${esc(p.name)}</strong><small>${p.ends ? `${t("Until", "ถึง")} ${dayLabel(p.ends, ctx.lang || "en")}` : ""}${p.limits.minSpend ? ` · ${t(`Min. spend ${price(p.limits.minSpend / 100)}`, `ขั้นต่ำ ${price(p.limits.minSpend / 100)}`)}` : ""}</small><code>${esc(p.code || "")}</code></div><a class="btn btn-soft" href="${link(ctx, "/trips")}">${t("Use it", "ใช้เลย")}</a></li>`).join("")}</ul><p class="member-fine">${t("Type the code in “Coupon or points” when you book. A coupon and points can be used together.", "กรอกรหัสในช่อง “คูปองหรือคะแนน” ตอนจอง ใช้คูปองและคะแนนร่วมกันได้")}</p>` : `<p class="member-empty">${t("No coupons right now. Check back soon.", "ยังไม่มีคูปองในตอนนี้")}</p>`}</section>`;
  } else if (data.view === "missions") {
    main = `${summary}<section class="panel"><h2>${t("Missions", "ภารกิจ")}</h2>${data.missions.length ? `<ul class="member-missions">${data.missions.map(({ mission: m, done }) => { const spec = m.mission!, full = done >= spec.times; return `<li class="${full ? "is-done" : ""}"><span class="member-mission-ico">${icon(full ? "award" : "spark")}</span><span><strong>${esc(spec.description || m.name)}</strong><small>${spec.times > 1 ? t(`${Math.min(done, spec.times)} of ${spec.times} done`, `ทำแล้ว ${Math.min(done, spec.times)} จาก ${spec.times}`) : full ? t("Done", "สำเร็จแล้ว") : t("Not done yet", "ยังไม่สำเร็จ")}${m.ends ? ` · ${t("until", "ถึง")} ${dayLabel(m.ends, ctx.lang || "en")}` : ""}</small><i class="member-progress" style="--p:${Math.min(1, done / spec.times).toFixed(3)}"></i></span><b>+${num(spec.points)}</b></li>`; }).join("")}</ul>` : `<p class="member-empty">${t("No missions right now.", "ยังไม่มีภารกิจในตอนนี้")}</p>`}</section>`;
  } else if (data.view === "invite") {
    const i = data.invite;
    main = (data.join ? `<section class="panel member-join"><h2>${t("You've been invited", "คุณได้รับคำเชิญ")}</h2><p>${i?.friendPoints ? t(`Accept to get ${num(i.friendPoints)} points to use on your first booking.`, `รับคำเชิญเพื่อรับ ${num(i.friendPoints)} คะแนน ใช้ได้กับการจองครั้งแรก`) : t("Accept the invite from your friend.", "รับคำเชิญจากเพื่อนของคุณ")}</p>${post("invite", `<input type="hidden" name="code" value="${esc(data.join)}"><button class="btn btn-brand">${t("Accept invite", "รับคำเชิญ")}</button>`)}</section>` : "")
      + (i ? `<section class="member-invite"><div class="member-invite-copy"><span class="member-invite-badge">${icon("spark")}</span><h2>${t("Invite friends, earn points", "ชวนเพื่อน รับคะแนน")}</h2><p>${i.friendPoints ? t(`Your friend gets ${num(i.friendPoints)} points to use on their first booking.`, `เพื่อนของคุณได้ ${num(i.friendPoints)} คะแนน ใช้ได้กับการจองครั้งแรก`) : ""} ${i.inviterPoints ? t(`You get ${num(i.inviterPoints)} points when they travel.`, `คุณได้ ${num(i.inviterPoints)} คะแนนเมื่อเพื่อนเดินทาง`) : ""}</p></div>
<div class="member-invite-share"><label>${t("Your invite link", "ลิงก์ชวนเพื่อนของคุณ")}<input readonly value="${esc(i.link)}" onclick="this.select()"></label><div class="btn-row"><button type="button" class="btn btn-brand" data-copy="${esc(i.link)}">${t("Copy link", "คัดลอกลิงก์")}</button><a class="btn btn-soft" href="https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(i.link)}" target="_blank" rel="noopener">${t("Share on LINE", "แชร์ทาง LINE")}</a></div><p class="member-fine">${t("Code", "รหัส")} <code>${esc(i.code)}</code> · ${t(`${i.joined} joined · ${i.travelled} travelled`, `เข้าร่วม ${i.joined} · เดินทางแล้ว ${i.travelled}`)}</p></div></section>
<script>document.querySelectorAll('[data-copy]').forEach(function(b){b.addEventListener('click',function(){navigator.clipboard&&navigator.clipboard.writeText(b.dataset.copy).then(function(){b.textContent=${JSON.stringify(t("Copied", "คัดลอกแล้ว"))}})})})</script>` : `<section class="panel"><p class="member-empty">${t("Invites aren't running right now.", "ยังไม่เปิดให้ชวนเพื่อนในตอนนี้")}</p></section>`);
  } else if (data.view === "affiliate" && data.affiliate) {
    main = affiliateView(data.affiliate, t, post, num, ctx);
  } else if (data.view === "review") {
    const waiting = data.trips.filter((x) => !x.reviewed), done = data.trips.filter((x) => x.reviewed);
    const reward = (x: Trip) => [data.earnFrom && x.day < data.earnFrom ? t(`Review to earn ${num(Math.floor(x.amount / 100) * 10)} points for this trip`, `รีวิวเพื่อรับ ${num(Math.floor(x.amount / 100) * 10)} คะแนนสำหรับทริปนี้`) : "", data.reviewPoints ? t(`+${num(data.reviewPoints)} mission points`, `+${num(data.reviewPoints)} คะแนนภารกิจ`) : ""].filter(Boolean).join(" · ");
    main = `<section class="panel"><h2>${t("Trips to review", "ทริปที่รอรีวิว")}</h2>${waiting.length ? `<ul class="member-links">${waiting.map((x) => `<li><a href="${link(ctx, "/survey/trip/" + encodeURIComponent(x.id))}">${icon("note")}<span><strong>${esc(x.title)}</strong><small>${dayLabel(x.day, ctx.lang || "en")}${reward(x) ? " · " + reward(x) : ""}</small></span><span class="btn btn-brand">${t("Review", "รีวิว")}</span></a></li>`).join("")}</ul>` : `<p class="member-empty">${t("Nothing to review. Trips appear here after you travel.", "ไม่มีทริปที่รอรีวิว ทริปจะแสดงที่นี่หลังการเดินทาง")}</p>`}</section>${done.length ? `<section class="panel"><h2>${t("Reviewed", "รีวิวแล้ว")}</h2><ul class="member-links is-done">${done.map((x) => `<li><span class="member-row">${icon("award")}<span><strong>${esc(x.title)}</strong><small>${dayLabel(x.day, ctx.lang || "en")}</small></span></span></li>`).join("")}</ul></section>` : ""}`;
  }
  const titles: Record<MemberView, [string, string]> = { points: ["Points", "คะแนน"], rewards: ["My rewards", "รางวัลของฉัน"], missions: ["Missions", "ภารกิจ"], invite: ["Invite friends", "ชวนเพื่อน"], review: ["To review", "รอรีวิว"], affiliate: ["Partner dashboard", "แดชบอร์ดพันธมิตร"], help: ["Help", "ช่วยเหลือ"] };
  if(data.view==="affiliate") main=`<section class="panel"><h2>${t("Hotels & resellers","โรงแรมและตัวแทนขาย")}</h2><a class="btn" href="https://office.localalike.com/partner-rates">${t("Sign in for contract rates","เข้าสู่ระบบเพื่อดูราคาคู่ค้า")}</a></section><h2>${t("Creators & affiliates","ครีเอเตอร์และผู้แนะนำ")}</h2>`+main;
  const notice = NOTICES[data.notice];
  const body = `<header class="page-head my-head"><div><h1>${t(...titles[data.view])}</h1>${data.account ? `<p class="my-account">${GOOGLE_MARK}<span>${esc(data.account)}</span></p>` : ""}</div></header>${notice ? `<p class="notice${notice[2] ? " notice-bad" : ""}" role="status">${t(notice[0], notice[1])}</p>` : ""}<div class="member">${side}<div class="member-main">${main}</div></div>`;
  return layout({ ...ctx, indexable: false }, { title: t(...titles[data.view]), description: t("Your Local Alike account", "บัญชี Local Alike ของคุณ"), active: "my-trips", path: "/", body });
}

type T = (en: string, th: string) => string;
function affiliateView(a: NonNullable<MemberData["affiliate"]>, t: T, post: (action: string, inner: string, cls?: string) => string, num: (n: number) => string, ctx: RenderContext) {
  const baht = (satang: number) => price(satang / 100), pct = (bp: number) => `${(bp / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;
  const how = `<ol class="member-steps"><li><b>1</b><span>${t("Apply with your Google account. Marketing reviews every application.", "สมัครด้วยบัญชี Google ทีมการตลาดจะพิจารณาทุกใบสมัคร")}</span></li><li><b>2</b><span>${t(`Share your link. A booking made within ${a.days} days of a click counts for you.`, `แชร์ลิงก์ของคุณ การจองภายใน ${a.days} วันหลังคลิกนับเป็นของคุณ`)}</span></li><li><b>3</b><span>${t(`Earn ${pct(a.rate)} of what the customer pays, once they've travelled. Payouts from ${baht(a.minimum)}.`, `รับ ${pct(a.rate)} ของยอดที่ลูกค้าชำระ หลังลูกค้าเดินทาง จ่ายเมื่อครบ ${baht(a.minimum)}`)}</span></li></ol>`;
  const me = a.me;
  const form = `<section class="panel"><h2>${t("Apply to be an affiliate", "สมัครเป็นพันธมิตร")}</h2>${me ? "" : how}${post("affiliate", `<div class="member-form">
<label>${t("Your name or brand", "ชื่อหรือแบรนด์ของคุณ")}<input name="name" required maxlength="120" value="${esc(me?.name || a.name)}"></label>
<label>${t("Phone", "โทรศัพท์")}<input name="phone" type="tel" maxlength="40" value="${esc(me?.phone || "")}"></label>
<label class="is-wide">${t("Where you'll share Local Alike", "ช่องทางที่คุณจะแชร์ Local Alike")}<input name="channel" required maxlength="300" placeholder="${t("Website, page or channel link", "ลิงก์เว็บไซต์ เพจ หรือช่อง")}" value="${esc(me?.channel || "")}"></label>
<label class="is-wide">${t("About your audience (optional)", "เกี่ยวกับผู้ติดตามของคุณ (ไม่บังคับ)")}<textarea name="audience" rows="3" maxlength="1000">${esc(me?.audience || "")}</textarea></label>
<label class="member-check is-wide"><input type="checkbox" name="terms" value="yes" required><span>${t("I agree that commission is paid only on trips that take place, never on my own bookings, and that Local Alike may end the program or my place in it. Marketing will contact me about payment details.", "ฉันยอมรับว่าค่าคอมมิชชันจ่ายเฉพาะทริปที่เกิดขึ้นจริง ไม่รวมการจองของฉันเอง และ Local Alike อาจยุติโปรแกรมหรือสถานะของฉันได้ ทีมการตลาดจะติดต่อเรื่องข้อมูลการรับเงิน")}</span></label>
</div><button class="btn btn-brand">${t("Send application", "ส่งใบสมัคร")}</button>`)}</section>`;
  if (!me) return form;
  if (me.status === "applied") return `<section class="panel"><h2>${t("Application received", "ได้รับใบสมัครแล้ว")}</h2><p class="member-empty">${t("Marketing is reviewing your application. Once it's approved, your link appears on this page.", "ทีมการตลาดกำลังพิจารณาใบสมัครของคุณ เมื่ออนุมัติแล้ว ลิงก์ของคุณจะแสดงที่หน้านี้")}</p>${how}</section>`;
  if (me.status === "declined") return `<section class="panel"><h2>${t("Your application wasn't approved", "ใบสมัครของคุณไม่ได้รับการอนุมัติ")}</h2>${me.note ? `<p>${esc(me.note)}</p>` : ""}<p class="member-empty">${t("You can update your details and apply again.", "คุณแก้ไขข้อมูลและสมัครใหม่ได้")}</p></section>${form}`;
  const state: Record<string, [string, string]> = { pending: ["Waiting for the trip", "รอการเดินทาง"], earned: ["Earned", "ได้รับแล้ว"], paid: ["Paid", "จ่ายแล้ว"], cancelled: ["Cancelled", "ยกเลิก"] };
  const stats = `<div class="member-stats"><div><span>${t("Clicks, 30 days", "คลิก 30 วัน")}</span><b>${num(a.totals.clicks)}</b></div><div><span>${t("Bookings", "การจอง")}</span><b>${num(a.totals.bookings)}</b></div><div><span>${t("Waiting for trips", "รอการเดินทาง")}</span><b>${baht(a.totals.pending)}</b></div><div><span>${t("To be paid", "รอจ่าย")}</span><b>${baht(a.totals.earned)}</b></div><div><span>${t("Paid to you", "จ่ายให้คุณแล้ว")}</span><b>${baht(a.totals.paid)}</b></div></div>`;
  const list = `<section class="panel"><h2>${t("Bookings through your link", "การจองผ่านลิงก์ของคุณ")}</h2>${a.commissions.length ? `<ul class="member-ledger">${a.commissions.map((c) => `<li><span><strong>${esc(c.title || t("Booking", "การจอง"))}</strong><small>${c.travelDate ? dayLabel(c.travelDate, ctx.lang || "en") + " · " : ""}${t(...(state[c.state] || [c.state, c.state]))}</small></span><b class="${c.state === "cancelled" ? "is-minus" : "is-plus"}">${c.state === "cancelled" ? "<s>" + baht(c.commission) + "</s>" : baht(c.commission)}</b></li>`).join("")}</ul>` : `<p class="member-empty">${t("No bookings yet. Share your link to get started.", "ยังไม่มีการจอง แชร์ลิงก์ของคุณเพื่อเริ่มต้น")}</p>`}<p class="member-fine">${t(`Marketing prepares payouts once you've earned ${baht(a.minimum)} or more, and contacts you about payment details.`, `ทีมการตลาดจะเตรียมการจ่ายเมื่อคุณได้รับตั้งแต่ ${baht(a.minimum)} ขึ้นไป และจะติดต่อเรื่องข้อมูลการรับเงิน`)}</p></section>`;
  if (me.status === "suspended") return `<section class="panel"><h2>${t("Your affiliate link is paused", "ลิงก์พันธมิตรของคุณถูกระงับชั่วคราว")}</h2><p class="member-empty">${t("New clicks don't count for now. Commission you've already earned is still paid. Contact Marketing for details.", "คลิกใหม่จะยังไม่นับ ค่าคอมมิชชันที่ได้แล้วยังจ่ายตามปกติ ติดต่อทีมการตลาดเพื่อสอบถาม")}</p></section>${stats}${list}`;
  return `<section class="member-invite"><div class="member-invite-copy"><span class="member-invite-badge">${icon("wallet")}</span><h2>${t("Your affiliate link", "ลิงก์พันธมิตรของคุณ")}</h2><p>${t(`You earn ${pct(me.rate)} of what customers pay for trips booked through your link, once they've travelled.`, `คุณได้รับ ${pct(me.rate)} ของยอดที่ลูกค้าชำระสำหรับทริปที่จองผ่านลิงก์ของคุณ หลังลูกค้าเดินทาง`)}</p></div>
<div class="member-invite-share"><label>${t("Share this link", "แชร์ลิงก์นี้")}<input readonly value="${esc(a.link)}" onclick="this.select()"></label><div class="btn-row"><button type="button" class="btn btn-brand" data-copy="${esc(a.link)}">${t("Copy link", "คัดลอกลิงก์")}</button></div><p class="member-fine">${t("Or add", "หรือเพิ่ม")} <code>?aff=${esc(me.code)}</code> ${t("to any Local Alike page link.", "ต่อท้ายลิงก์หน้าใดก็ได้ของ Local Alike")}</p></div></section>
<script>document.querySelectorAll('[data-copy]').forEach(function(b){b.addEventListener('click',function(){navigator.clipboard&&navigator.clipboard.writeText(b.dataset.copy).then(function(){b.textContent=${JSON.stringify(t("Copied", "คัดลอกแล้ว"))}})})})</script>${stats}${list}`;
}
