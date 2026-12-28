import { type Terms, netRate, roles, quote } from "@/lib/promotions/agreements";
import type { Sale } from "@/lib/promotions/channels";
import { applyOffers } from "@/lib/promotions/program-store";
import { retail, type Program, dateTH } from "@/lib/website/programs";
import { earliestDay, runsOn } from "@/lib/website/group-price";
import { esc as e } from "@/lib/website/requests";
import { communityPhoto } from "@/lib/website/photo";
import { pageWindow } from "@/lib/list-pager";
const cash = (n: number) =>
  "฿" + (n / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
/** 2026-12-28 as 28/12/2026. */
const dmy = (d: string) => d.split("-").reverse().join("/");
const hidden = (key: string, value: string | number) =>
  `<input type=hidden name="${key}" value="${e(String(value))}">`;
const line = (key: string, value: string) =>
  `<div class=row><span>${key}</span><strong>${value}</strong></div>`;
type Store = {
  role: string;
  name: string;
  params: URLSearchParams;
  present: boolean;
  terms: Terms;
  items: Program[];
  members: { email: string; role: string }[];
  sales: Sale[];
};
function studio({ terms: t, members, role, name }: Store) {
  const fields = [
    ["Business name", "organization", t.profile?.organization || name],
    ["Contact", "contact", t.profile?.contact],
    ["Phone", "phone", t.profile?.phone],
    ["Logo URL · hosted on Local Alike", "logo", t.profile?.logo],
  ];
  return `<h1>Partner Studio</h1><div class=grid><article><h2>Organisation</h2><form method=post>${hidden("action", "profile")}${fields.map(([label, k, v]) => `<label>${label}<input name="${k}" value="${e(v || "")}" ${k === "organization" ? "required" : ""}></label>`).join("")}<label>Client discount on all programs (%)<input required type=number step=.01 min=0 max=99.99 name=promo value="${t.promo / 100}"></label><small>Your net rates stay fixed. Review profit before offering a discount.</small><button>Save changes</button></form></article>
 ${
   role === "Owner"
     ? `<article><h2>Team access</h2><p>Admin manages the business and sales. Sales requests bookings and records collections. Finance reports transfers. Presenter sees only client prices.</p><form method=post>${hidden("action", "team")}<label>Google account<input type=email name=member required></label><label>Access<select name=role>${[
         ...roles,
       ]
         .reverse()
         .map((r) => "<option>" + r + "</option>")
         .join(
           "",
         )}</select></label><button>Add or update member</button></form><small>Access starts immediately. Share the partner sign-in link directly.</small>${members.map((m) => `<form class=row method=post>${hidden("action", "team") + hidden("member", m.email) + hidden("role", "Remove")}<span>${e(m.email)} · ${e(m.role)}</span><button class=light>Remove</button></form>`).join("")}</article>`
     : ""
 }</div>`;
}
function orders({ sales, role }: Store) {
  const paid = sales.filter((s) => s.receipt && s.client != null);
  return `<h1>Bookings</h1><p>${paid.length} verified with client totals · Gross profit ${cash(paid.reduce((a, s) => a + Number(s.client) - s.net * s.guests, 0))} before fees and taxes</p>${sales.length === 200 ? "<small>Showing 200 bookings, pending first</small>" : ""}<div class=grid>${
    sales
      .map((s) => {
        const id = hidden("id", s.id);
        return `<article><small>${e(s.ref)} · ${e(dmy(s.day))} · ${s.guests} travellers</small><h2>${e(s.title)}</h2><p>${e(s.service)} · ${e(s.guest)}</p>${s.agent ? "<small>Agent · " + e(s.agent) + "</small>" : ""}${s.client ? line("Client price", cash(s.client)) : ""}${line("Local Alike net", cash(s.net * s.guests))}${s.client ? line("Gross profit", cash(s.client - s.net * s.guests)) : ""}
 ${s.receipt ? "<strong>Payment verified · Available in My Trips</strong>" : !s.available ? "<strong>Waiting for availability · Do not transfer yet</strong>" : s.client && !s.collected ? `<form method=post>${id + hidden("action", "collect")}<label class=row><input type=checkbox required>I received ${cash(s.client)} from the client</label><button>Record collection</button></form>` : `<p>Transfer ${cash(s.net * s.guests)} using your agreed Local Alike payment instructions. Use ${e(s.ref)} as the booking reference.</p>${s.transfer ? "<strong>Awaiting verification · " + e(s.transfer) + "</strong>" : ""}${s.client && role !== "Sales" ? `<form method=post>${id + hidden("action", "transfer")}<label>Bank transfer reference<input required name=transfer maxlength=100></label><button>${s.transfer ? "Update reference" : "Report transfer"}</button></form>` : ""}`}</article>`;
      })
      .join("") ||
    "<p>No bookings yet. Select a program to request availability.</p>"
  }</div>`;
}
async function catalogue(s: Store) {
  const { terms: t, items, params, present, role, name } = s;
  const q = params.get("q")?.trim() || "",
    count = Number(params.get("guests")),
    n = Number.isSafeInteger(count) && count > 0 && count <= 10000 ? count : 0;
  const raw = params.get("day") || "",
    day = /^\d{4}-\d\d-\d\d$/.test(raw) ? raw : "";
  const mode = present
    ? "present"
    : params.get("mode") === "compare"
      ? "compare"
      : params.get("mode") === "client"
        ? "client"
        : "partner";
  const client = mode === "client" || present;
  const link = (m: string, page = 1) =>
    "?" +
    e(
      new URLSearchParams({
        mode: m,
        q,
        guests: n ? String(n) : "",
        day,
        page: String(page),
      }).toString(),
    );
  const list = items.filter((p) =>
    (p.title + " " + p.place + " " + p.region)
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  const page = pageWindow(list.length, Number(params.get("page")) - 1),
    visible = list.slice(page.start, page.end),
    trips = await applyOffers(visible.map(retail));
  return `<h1>Local experiences</h1>${
    present
      ? ""
      : `<nav>${[
          ["client", "Client price"],
          ["partner", "Partner price"],
          ["compare", "Compare"],
        ]
          .map(
            ([k, v]) =>
              `<a ${mode === k ? "aria-current=page" : ""} href="${link(k, page.page + 1)}">${v}</a>`,
          )
          .join(
            "",
          )}<a href="${link("present", page.page + 1)}">Present ↗</a></nav>`
  }
 <form class=filter>${hidden("mode", mode)}<label>Destination or program<input name=q type=search value="${e(q)}" placeholder="Search experiences"></label><label>Travellers<input type=number min=1 max=10000 name=guests value="${n || ""}" placeholder="All sizes"></label><label>Travel date<input name=day type=date min="${earliestDay(dateTH())}" value="${day}"></label><button>Show prices</button></form>
 <p>${list.length} ${list.length === 1 ? "program" : "programs"} · ${n ? n + " travellers · Group totals" : "Per person · Choose a group size for totals"}${day ? " · " + dmy(day) : " · Choose a date to confirm pricing"}${client ? "" : " · Confidential"}</p>
 ${!name && !present ? "<p>Ask Sales to confirm your business name before booking.</p>" : ""}
 ${!client && name && (!n || !day) && role !== "Finance" ? "<p>Enter a date and traveller count, then select Show prices to book.</p>" : ""}
 <div class=grid>${
   visible
     .map((p, k) => {
       const src = p.images[0] && communityPhoto(p.images[0]);
       const closed =
         day &&
         (day < p.start || day > p.end || !runsOn({ group: p }, day, dateTH()));
       return `<article>${src && /^(https:\/\/|\/site-assets\/)/.test(src) ? `<img loading=lazy alt="" src="${e(src)}">` : ""}<small>${e(p.place)} · ${dmy(p.start)} – ${dmy(p.end)}</small><h2>${e(p.title)}</h2><details><summary>Program details</summary><p class=description>${e(p.description)}</p></details>
 ${
   closed
     ? "<p>Unavailable on this date</p>"
     : p.variants
         .map((v, j) => {
           const price = n
             ? quote(t, p, j, n, day, trips[k].pricing)
             : undefined;
           const rows = n
             ? price
               ? `${mode === "compare" ? line("Public", cash(price.public)) : ""}${mode !== "partner" ? line("Client", cash(price.client)) : ""}${!client ? line("Partner", cash(price.net * n) + " total") : ""}${mode === "compare" ? line("Gross profit", cash(price.profit)) : ""}${t.promo && mode !== "partner" ? "<strong class=deal>" + t.promo / 100 + "% below public price</strong>" : ""}
 ${
   !client && name && day && role !== "Finance"
     ? `<details><summary>Book for client</summary><form method=post>${hidden("slug", p.slug) + hidden("option", j) + hidden("guests", n) + hidden("day", day) + hidden("total", price.net * n) + hidden("client", price.client)}
 ${line("Collect from client", cash(price.client))}${line("Pay Local Alike", cash(price.net * n))}<label>Booking reference<input required maxlength=80 name=ref></label><label>Client Google email<input required type=email maxlength=160 name=guest></label><small>The itinerary will appear in this account after payment verification.</small><button>Request availability</button></form></details>`
     : ""
 }`
               : "<small>Contact Sales for a quote for this group.</small>"
             : v.bands
                 .map((b, i) => {
                   const net = netRate(t, p, j, i),
                     base = Math.round(
                       100 * trips[k].group!.variants[j].prices[i],
                     ),
                     sale = Math.round((base * (10000 - t.promo)) / 10000);
                   return line(
                     e(b) + " guests",
                     !net || sale < net
                       ? "Ask for quote"
                       : mode === "partner"
                         ? cash(net)
                         : client
                           ? cash(sale)
                           : cash(sale) +
                             " − " +
                             cash(net) +
                             " = " +
                             cash(sale - net),
                   );
                 })
                 .join("");
           return `<section><b>${e(v.label)}</b>${!n && mode === "compare" ? "<small>Client − partner = gross profit</small>" : ""}${!n && t.promo && mode !== "partner" ? "<small class=deal>" + t.promo / 100 + "% off public rates</small>" : ""}${rows}</section>`;
         })
         .join("")
 }</article>`;
     })
     .join("") || "<p>Try another destination or clear your search.</p>"
 }</div>
 <nav>${page.page ? `<a href="${link(mode, page.page)}">← Previous</a>` : ""}${page.page + 1 < page.pages ? `<a href="${link(mode, page.page + 2)}">Next →</a>` : ""}</nav>`;
}
const LOGO = '<img alt="Local Alike" src="/site-assets/community/9676d771-dfbb-4102-a767-a9bc1be1d22e.webp">';
const head = (title: string, lang = "en") =>
  `<!doctype html><html lang=${lang}><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${title}</title><link rel=icon type="image/png" href="/site-assets/favicon.png"><link rel=stylesheet href="/site-assets/fonts.css?v=1"><link rel=stylesheet href="/site-assets/partner.css?v=2">`;
/** One short message on a page of its own, with the ways on from it. The first is the main one. */
export const partnerMessage = (title: string, body: string, ways: [string, string][], lang = "en") =>
  `${head(title + " | Local Alike", lang)}<main class=message><header class=brand>${LOGO}</header><article><h1>${title}</h1>${body}<nav>${ways.map(([href, label], i) => `<a class=${i ? "light" : "main"} href="${href}">${label}</a>`).join("")}</nav></article></main></html>`;
/** For a signed-in person who is not a partner: which account this is, and where to go from here. */
export const notPartner = (email: string, thai: boolean) => {
  const t = (en: string, th: string) => (thai ? th : en);
  return partnerMessage(
    t("This account is not a partner account", "บัญชีนี้ไม่ใช่บัญชีพาร์ตเนอร์"),
    `<p>${t("You are signed in as", "คุณเข้าสู่ระบบด้วย")} <strong>${e(email)}</strong></p><p>${t("Contract rates open only for hotels and travel partners that Local Alike has approved.", "ราคาคู่ค้าเปิดให้เฉพาะโรงแรมและตัวแทนขายที่ Local Alike อนุมัติแล้ว")}</p>`,
    [
      ["/api/auth/signout", t("Use another account", "ใช้บัญชีอื่น")],
      ["https://www.localalike.com/contact", t("Ask to become a partner", "ติดต่อขอเป็นพาร์ตเนอร์")],
    ],
    thai ? "th" : "en",
  );
};
export async function renderStore(s: Store) {
  const { terms: t, present, params, role, name } = s,
    view = present ? "" : params.get("view"),
    admin = ["Owner", "Admin"].includes(role);
  const logo = t.profile?.logo,
    brand = e(t.profile?.organization || name || "Travel partner");
  return `${head("Local Alike × " + brand)}<main>
 <header class=row><div class=brand>${LOGO} × ${logo && logo.startsWith("https://") ? `<img alt="${brand}" src="${e(logo)}">` : brand}</div>
 ${present ? (role === "Presenter" ? '<a href="/api/auth/signout">Sign out</a>' : '<a href="?mode=client">Exit presentation</a>') : `<nav>${[["/partner-rates", "Programs", ""], ["?view=orders", "Bookings", "orders"], ...(admin ? [["?view=studio", "Studio", "studio"]] : [])].map(([href, label, key]) => `<a href="${href}"${key === (view === "orders" || (view === "studio" && admin) ? view : "") ? " aria-current=page" : ""}>${label}</a>`).join("")}<a href="/api/auth/signout">Sign out</a></nav>`}</header>
 ${present ? "" : params.has("sent") ? "<p role=status>Request recorded. Wait for Sales to confirm availability before transferring.</p>" : params.has("saved") ? "<p role=status>Changes saved</p>" : ""}
 ${view === "studio" && admin ? studio(s) : view === "orders" ? orders(s) : await catalogue(s)}</main></html>`;
}
