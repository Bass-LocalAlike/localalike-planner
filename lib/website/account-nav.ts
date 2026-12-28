import { esc, icon, link, words, type RenderContext } from "./render";
import type { MemberView } from "./member";
import type { MyTripsView } from "./my-trips";

type Section = MemberView | Exclude<MyTripsView, "booking">;

export function accountNav(ctx: RenderContext, view: Section | "booking", total?: number) {
  const t = words(ctx);
  const current = view === "booking" ? "upcoming" : view;
  const lang = ctx.lang || (ctx.thai ? "th" : "en");
  const items: [Section, string, string][] = [
    ["home", "home", t("Overview", "ภาพรวม")],
    ["upcoming", "bag", t("Bookings", "การจอง")],
    ["details", "user", t("Profile", "โปรไฟล์")],
    ["review", "note", t("To review", "รอรีวิว")],
    ["points", "coins", t("Points", "คะแนน")],
    ["rewards", "award", t("My rewards", "รางวัลของฉัน")],
    ["missions", "spark", t("Missions", "ภารกิจ")],
    ["invite", "users", t("Invite friends", "ชวนเพื่อน")],
    ["affiliate", "wallet", t("Affiliates", "ผู้แนะนำ")],
    ["help", "chat", t("Help", "ช่วยเหลือ")],
  ];
  const label = t("My account", "บัญชีของฉัน");
  const links = items.map(([key, glyph, name]) => {
    const url = "/my-trips?view=" + key + (lang === "en" ? "" : "&lang=" + encodeURIComponent(lang));
    const count = key === "upcoming" && total !== undefined ? `<small>${esc(String(total))}</small>` : "";
    return `<a href="${link(ctx, url)}"${key === current ? ' aria-current="page"' : ""}>${icon(glyph)}<span>${name}</span>${count}</a>`;
  });
  const secondary = items.slice(3).find(([key]) => key === current);
  const rest = links.slice(3).join("") + `<a href="https://office.localalike.com/partner-rates">${icon("bag")}<span>${t("Partners","พันธมิตร")}</span>${icon("arrow")}</a>`;
  return `<nav class="account-nav" aria-label="${label}"><div class="account-menu">
    <div class="account-primary">${links.slice(0, 3).join("")}</div>
    <div class="account-secondary">${rest}</div>
    <details class="account-more"><summary${secondary ? ' class="is-current"' : ""}>${icon(secondary?.[1] || "user")}<span>${secondary?.[2] || t("More", "เพิ่มเติม")}</span><span class="mega-caret" aria-hidden="true"></span></summary>
    <div>${rest}</div></details>
  </div></nav>`;
}
