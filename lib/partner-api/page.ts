// The frame every page of the partner site shares. No inline script or style: proxy.ts refuses them there.

export type Lang = "th" | "en";
export type Say = (th: string, en: string) => string;
export const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const VERSION = "3";
const LOGO = "/partner-assets/logo.png", NAME = "Localalike for Partners";
const LANG_COOKIE = "la-partner-lang";
export function langOf(request: Request): Lang {
  const saved = new RegExp(`(?:^|;\\s*)${LANG_COOKIE}=(th|en)(?:;|$)`).exec(request.headers.get("cookie") || "")?.[1];
  return (saved || (/^th\b/i.test(request.headers.get("accept-language") || "") ? "th" : "en")) as Lang;
}
export const langCookie = (lang: Lang) => `${LANG_COOKIE}=${lang}; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax`;
export const sayIn = (lang: Lang): Say => (th, en) => (lang === "th" ? th : en);
/** Where the site is: the root of its own address, or /partner-site on a local server. */
export const linkIn = (request: Request) => { const base = /^(?:localhost|127\.0\.0\.1)$/.test(new URL(request.url).hostname) ? "/partner-site" : ""; return (path: string) => base + (path === "/" ? base ? "" : "/" : path); };
/** The part of a page's address after the path that a change of language keeps: which system and which list are open. */
export const keptQuery = (query: string) => (/^\?(?:(?:env=(?:test|live)|view=(?:bookings|requests))(?:&|$))+$/.test(query) ? query.replace(/&$/, "") : "");

export function page(options: { lang: Lang; link: (path: string) => string; path: string; query?: string; title: string; body: string; signedIn: boolean; status?: number; headers?: Headers }) {
  const { lang, link, path, signedIn } = options, say = sayIn(lang), back = encodeURIComponent(path + keptQuery(options.query || ""));
  const nav = [["/docs", say("คู่มือเชื่อมต่อ", "Guide")], ["/account", signedIn ? say("บัญชีของฉัน", "My account") : say("เข้าสู่ระบบ", "Sign in")]];
  const choice = (to: Lang, label: string, name: string) => `<a href="/api/partner-site/lang?to=${to}&amp;back=${back}" lang="${to}" hreflang="${to}" aria-label="${name}"${to === lang ? ' aria-current="true"' : ""} data-lang>${label}</a>`;
  const headers = options.headers || new Headers();
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "no-store, private");
  if (path === "/account") headers.set("X-Robots-Tag", "noindex");
  return new Response(`<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${options.title ? esc(options.title) + " | " : ""}${NAME}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600&family=Prompt:wght@400;500;600&display=swap">
<link rel="stylesheet" href="/partner-assets/partner.css?v=${VERSION}"><link rel="icon" type="image/png" sizes="96x96" href="/partner-assets/favicon.png?v=${VERSION}"><link rel="apple-touch-icon" href="/partner-assets/apple-touch-icon.png?v=${VERSION}"><script src="/partner-assets/partner.js?v=${VERSION}" defer></script></head><body>
<a class="skip" href="#content">${say("ข้ามไปยังเนื้อหา", "Skip to content")}</a>
<header class="top"><div class="wrap"><a class="logo" href="${link("/")}"><img src="${LOGO}" alt="Local Alike" width="90" height="46"><span>${say("สำหรับพาร์ตเนอร์", "for Partners")}</span></a>
<nav aria-label="${say("เมนูหลัก", "Main")}">${nav.map(([to, label]) => `<a href="${link(to)}"${to === path ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>
<div class="lang" role="group" aria-label="${say("ภาษา", "Language")}">${choice("th", "ไทย", "ภาษาไทย")}${choice("en", "EN", "English")}</div></div></header>
<main id="content" class="wrap">${options.body}</main>
<footer><div class="wrap"><a href="${link("/docs")}">${say("คู่มือเชื่อมต่อ", "Guide")}</a><a href="${link("/terms")}">${say("ข้อกำหนดการใช้ API", "API terms")}</a><a href="https://www.localalike.com/privacy-policy">${say("นโยบายความเป็นส่วนตัว", "Privacy policy")}</a><a href="https://www.localalike.com">www.localalike.com</a></div></footer></body></html>`, { status: options.status || 200, headers });
}
