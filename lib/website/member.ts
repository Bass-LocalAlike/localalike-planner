// The member pages behind the account menu: points, rewards, missions, invite a friend and trips to review. Pure rendering;
// the route reads the customer's own ledger and passes it in. Words are English with Thai through t().
import type { LedgerRow } from "../promotions/store";
import type { Promotion } from "../promotions/model";
import type { Trip } from "../promotions/earn";
import { GOOGLE_MARK, dayLabel, esc, googlePolicy, icon, layout, link, price, type RenderContext } from "./render";
// Same addresses as My trips (my-trips.ts), kept here so this page renders without the storage modules.
const MY_TRIPS = "/my-trips", MY_TRIPS_POST = "/api/site/requests";

export const MEMBER_VIEWS = ["points", "rewards", "missions", "invite", "review", "help"] as const;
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
};
const NOTICES: Record<string, [string, string, boolean?]> = {
  google: ["Signed in.", "เข้าสู่ระบบแล้ว"],
  "invite-ok": ["Invite accepted. Your welcome points are in your account.", "รับคำเชิญแล้ว คะแนนต้อนรับเข้าบัญชีของคุณแล้ว"],
  "invite-bad": ["That invite couldn't be used.", "ใช้คำเชิญนี้ไม่ได้", true],
};
const REASON: Record<string, [string, string]> = {
  trip: ["Trip", "ทริป"], redeem: ["Used on a booking", "ใช้กับการจอง"], "redeem-return": ["Returned from an unpaid booking", "คืนจากการจองที่ไม่ได้ชำระ"],
  mission: ["Mission", "ภารกิจ"], "referral-welcome": ["Welcome from an invite", "คะแนนต้อนรับจากคำเชิญ"], "referral-inviter": ["Your friend travelled", "เพื่อนของคุณเดินทางแล้ว"], adjust: ["Adjustment", "ปรับปรุง"],
};

export function renderMember(ctx: RenderContext, data: MemberData) {
  const t = (en: string, th: string) => (ctx.thai ? th : en), lang = ctx.lang && ctx.lang !== "en" ? `&amp;lang=${ctx.lang}` : "";
  const num = (n: number) => n.toLocaleString("en-US"), day = (ms: number) => dayLabel(new Date(ms + 7 * 3600_000).toISOString().slice(0, 10), ctx.lang || "en");
  const url = (view: string) => `${MY_TRIPS}?view=${view}${lang}`;
  const post = (action: string, inner: string, cls = "") => `<form method="post" action="${MY_TRIPS_POST}"${cls ? ` class="${cls}"` : ""}><input type="hidden" name="lang" value="${esc(ctx.lang || "en")}"><input type="hidden" name="action" value="${action}">${inner}</form>`;
  const signedIn = !!data.account || !data.google;
  const nav: [MemberView | "upcoming" | "details", string, string][] = [["upcoming", t("My trips", "ทริปของฉัน"), "bag"], ["review", t("To review", "รอรีวิว"), "note"], ["points", t("Points", "คะแนน"), "coins"], ["rewards", t("My rewards", "รางวัลของฉัน"), "award"], ["missions", t("Missions", "ภารกิจ"), "spark"], ["invite", t("Invite friends", "ชวนเพื่อน"), "users"], ["details", t("Profile", "โปรไฟล์"), "user"], ["help", t("Help", "ช่วยเหลือ"), "chat"]];
  const side = `<nav class="member-nav" aria-label="${t("My account", "บัญชีของฉัน")}">${nav.map(([v, label, glyph]) => `<a href="${url(v)}"${v === data.view ? ' aria-current="page"' : ""}>${icon(glyph)}<span>${label}</span></a>`).join("")}</nav>`;
  const signIn = `<section class="panel my-google"><div><h2>${t("Sign in to see your points and rewards", "เข้าสู่ระบบเพื่อดูคะแนนและรางวัลของคุณ")}</h2><p>${t("Points, rewards and invites are kept with your Google account.", "คะแนน รางวัล และคำเชิญเก็บไว้กับบัญชี Google ของคุณ")} ${googlePolicy(ctx)}</p></div>${post("google", `<button class="btn google-button">${GOOGLE_MARK}<span>${t("Sign in with Google", "เข้าสู่ระบบด้วย Google")}</span></button>`)}</section>`;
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
    main = `${summary}<section class="panel"><h2>${t("Coupons for you", "คูปองสำหรับคุณ")}</h2>${data.rewards.length ? `<ul class="member-coupons">${data.rewards.map((p) => `<li><div class="member-coupon-value">${p.discount!.type === "percent" ? `${p.discount!.value}%` : price(p.discount!.value / 100)}<small>${t("off", "ส่วนลด")}</small></div><div><strong>${esc(p.name)}</strong><small>${p.ends ? t(`Until ${dayLabel(p.ends, ctx.lang || "en")}`, `ถึง ${dayLabel(p.ends, ctx.lang || "en")}`) : ""}${p.limits.minSpend ? ` · ${t(`Min. spend ${price(p.limits.minSpend / 100)}`, `ขั้นต่ำ ${price(p.limits.minSpend / 100)}`)}` : ""}</small><code>${esc(p.code || "")}</code></div><a class="btn btn-soft" href="${link(ctx, "/trips")}">${t("Use it", "ใช้เลย")}</a></li>`).join("")}</ul><p class="member-fine">${t("Type the code in “Coupon or points” when you book. A coupon and points can be used together.", "กรอกรหัสในช่อง “คูปองหรือคะแนน” ตอนจอง ใช้คูปองและคะแนนร่วมกันได้")}</p>` : `<p class="member-empty">${t("No coupons right now. Check back soon.", "ยังไม่มีคูปองในตอนนี้")}</p>`}</section>`;
  } else if (data.view === "missions") {
    main = `${summary}<section class="panel"><h2>${t("Missions", "ภารกิจ")}</h2>${data.missions.length ? `<ul class="member-missions">${data.missions.map(({ mission: m, done }) => { const spec = m.mission!, full = done >= spec.times; return `<li class="${full ? "is-done" : ""}"><span class="member-mission-ico">${icon(full ? "award" : "spark")}</span><span><strong>${esc(spec.description || m.name)}</strong><small>${spec.times > 1 ? t(`${Math.min(done, spec.times)} of ${spec.times} done`, `ทำแล้ว ${Math.min(done, spec.times)} จาก ${spec.times}`) : full ? t("Done", "สำเร็จแล้ว") : t("Not done yet", "ยังไม่สำเร็จ")}${m.ends ? ` · ${t("until", "ถึง")} ${dayLabel(m.ends, ctx.lang || "en")}` : ""}</small><i class="member-progress" style="--p:${Math.min(1, done / spec.times).toFixed(3)}"></i></span><b>+${num(spec.points)}</b></li>`; }).join("")}</ul>` : `<p class="member-empty">${t("No missions right now.", "ยังไม่มีภารกิจในตอนนี้")}</p>`}</section>`;
  } else if (data.view === "invite") {
    const i = data.invite;
    main = (data.join ? `<section class="panel member-join"><h2>${t("You've been invited", "คุณได้รับคำเชิญ")}</h2><p>${i?.friendPoints ? t(`Accept to get ${num(i.friendPoints)} points to use on your first booking.`, `รับคำเชิญเพื่อรับ ${num(i.friendPoints)} คะแนน ใช้ได้กับการจองครั้งแรก`) : t("Accept the invite from your friend.", "รับคำเชิญจากเพื่อนของคุณ")}</p>${post("invite", `<input type="hidden" name="code" value="${esc(data.join)}"><button class="btn btn-brand">${t("Accept invite", "รับคำเชิญ")}</button>`)}</section>` : "")
      + (i ? `<section class="member-invite"><div class="member-invite-copy"><span class="member-invite-badge">${icon("spark")}</span><h2>${t("Invite friends, earn points", "ชวนเพื่อน รับคะแนน")}</h2><p>${i.friendPoints ? t(`Your friend gets ${num(i.friendPoints)} points to use on their first booking.`, `เพื่อนของคุณได้ ${num(i.friendPoints)} คะแนน ใช้ได้กับการจองครั้งแรก`) : ""} ${i.inviterPoints ? t(`You get ${num(i.inviterPoints)} points when they travel.`, `คุณได้ ${num(i.inviterPoints)} คะแนนเมื่อเพื่อนเดินทาง`) : ""}</p></div>
<div class="member-invite-share"><label>${t("Your invite link", "ลิงก์ชวนเพื่อนของคุณ")}<input readonly value="${esc(i.link)}" onclick="this.select()"></label><div class="btn-row"><button type="button" class="btn btn-brand" data-copy="${esc(i.link)}">${t("Copy link", "คัดลอกลิงก์")}</button><a class="btn btn-soft" href="https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(i.link)}" target="_blank" rel="noopener">${t("Share on LINE", "แชร์ทาง LINE")}</a></div><p class="member-fine">${t("Code", "รหัส")} <code>${esc(i.code)}</code> · ${t(`${i.joined} joined · ${i.travelled} travelled`, `เข้าร่วม ${i.joined} · เดินทางแล้ว ${i.travelled}`)}</p></div></section>
<script>document.querySelectorAll('[data-copy]').forEach(function(b){b.addEventListener('click',function(){navigator.clipboard&&navigator.clipboard.writeText(b.dataset.copy).then(function(){b.textContent=${JSON.stringify(t("Copied", "คัดลอกแล้ว"))}})})})</script>` : `<section class="panel"><p class="member-empty">${t("Invites aren't running right now.", "ยังไม่เปิดให้ชวนเพื่อนในตอนนี้")}</p></section>`);
  } else if (data.view === "review") {
    const waiting = data.trips.filter((x) => !x.reviewed), done = data.trips.filter((x) => x.reviewed);
    const reward = (x: Trip) => [data.earnFrom && x.day < data.earnFrom ? t(`Review to earn ${num(Math.floor(x.amount / 100) * 10)} points for this trip`, `รีวิวเพื่อรับ ${num(Math.floor(x.amount / 100) * 10)} คะแนนสำหรับทริปนี้`) : "", data.reviewPoints ? t(`+${num(data.reviewPoints)} mission points`, `+${num(data.reviewPoints)} คะแนนภารกิจ`) : ""].filter(Boolean).join(" · ");
    main = `<section class="panel"><h2>${t("Trips to review", "ทริปที่รอรีวิว")}</h2>${waiting.length ? `<ul class="member-links">${waiting.map((x) => `<li><a href="${link(ctx, "/survey/trip/" + encodeURIComponent(x.id))}">${icon("note")}<span><strong>${esc(x.title)}</strong><small>${dayLabel(x.day, ctx.lang || "en")}${reward(x) ? " · " + reward(x) : ""}</small></span><span class="btn btn-brand">${t("Review", "รีวิว")}</span></a></li>`).join("")}</ul>` : `<p class="member-empty">${t("Nothing to review. Trips appear here after you travel.", "ไม่มีทริปที่รอรีวิว ทริปจะแสดงที่นี่หลังการเดินทาง")}</p>`}</section>${done.length ? `<section class="panel"><h2>${t("Reviewed", "รีวิวแล้ว")}</h2><ul class="member-links is-done">${done.map((x) => `<li><span class="member-row">${icon("award")}<span><strong>${esc(x.title)}</strong><small>${dayLabel(x.day, ctx.lang || "en")}</small></span></span></li>`).join("")}</ul></section>` : ""}`;
  }
  const titles: Record<MemberView, [string, string]> = { points: ["Points", "คะแนน"], rewards: ["My rewards", "รางวัลของฉัน"], missions: ["Missions", "ภารกิจ"], invite: ["Invite friends", "ชวนเพื่อน"], review: ["To review", "รอรีวิว"], help: ["Help", "ช่วยเหลือ"] };
  const notice = NOTICES[data.notice];
  const body = `<header class="page-head my-head"><div><h1>${t(...titles[data.view])}</h1>${data.account ? `<p class="my-account">${GOOGLE_MARK}<span>${esc(data.account)}</span></p>` : ""}</div></header>${notice ? `<p class="notice${notice[2] ? " notice-bad" : ""}" role="status">${t(notice[0], notice[1])}</p>` : ""}<div class="member">${side}<div class="member-main">${main}</div></div>`;
  return layout({ ...ctx, indexable: false }, { title: t(...titles[data.view]), description: t("Your Local Alike account", "บัญชี Local Alike ของคุณ"), active: "my-trips", path: "/", body });
}
