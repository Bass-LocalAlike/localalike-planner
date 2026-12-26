import {
  rules,
  hotelName,
  hotelSales,
  submitHotel,
} from "@/lib/promotions/channels";
import { auth } from "@/lib/auth/google";
import { partner, programs } from "@/lib/website/programs";
import { esc, privateHeaders } from "@/lib/website/requests";
import { pageWindow } from "@/lib/list-pager";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const session = await auth();
  const user = session?.user as
    | { email?: string; verifiedForExternal?: boolean }
    | undefined;
  if (!user?.email || user.verifiedForExternal !== true)
    return new Response(null, {
      status: 303,
      headers: {
        ...privateHeaders,
        Location: "/sign-in?callbackUrl=/partner-rates",
      },
    });
  const grant = await partner(user.email);
  if (!grant)
    return new Response(
      "This account does not have access to contract rates.",
      { status: 403, headers: privateHeaders },
    );
  const n = Number(new URL(req.url).searchParams.get("guests"));
  const guests = Number.isSafeInteger(n) && n > 0 ? n : 0;
  const q = new URL(req.url).searchParams.get("q")?.trim().toLowerCase() || "";
  const email = user.email.toLowerCase();
  const [access, name, sales] = await Promise.all([
    rules(),
    hotelName(email),
    hotelSales(email),
  ]);
  const list = (await programs())
    .filter((t) => !access.has(t.slug) || access.get(t.slug)!.includes(email))
    .filter((t) => (t.title + " " + t.place).toLowerCase().includes(q));
  const view = pageWindow(
      list.length,
      Number(new URL(req.url).searchParams.get("page")) - 1,
    ),
    turn = (page: number, label: string) =>
      `<a href="?${esc(new URLSearchParams({ ...(q ? { q } : {}), ...(guests ? { guests: String(guests) } : {}), page: String(page + 1) }).toString())}">${label}</a>`;
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Local Alike · Partner rates</title><link rel="stylesheet" href="/site-assets/site.css"><style>main{max-width:970px;margin:auto;padding:32px 5%}summary{cursor:pointer;display:flex;align-items:center;gap:14px}summary img{width:86px;height:68px;border-radius:12px;object-fit:cover}summary:after{content:"+";margin-left:auto;font-size:24px}details[open] summary:after{content:"−"}details{padding:16px;margin:12px 0;background:white;border-radius:16px}input{padding:12px;border-radius:12px;width:100%;border:1px solid #ccc}small{display:block;margin:6px 0}section form{grid-column:1/-1}section{display:flex;flex-wrap:wrap;gap:6px}section span{background:var(--canvas);padding:8px;border-radius:8px}h3{font-size:16px;margin:20px 0 8px}header{border-bottom:3px solid var(--brand);padding-bottom:16px;margin-bottom:18px}button{padding:10px 16px;border:0;background:#215add;color:white;border-radius:9px;cursor:pointer}form label{display:block;margin:8px 0}main>form{display:grid;gap:10px;margin-bottom:20px}details{border:1px solid #ddd}section span{display:block}main>form button{width:100%}input{box-sizing:border-box;min-width:0}section:has(form){display:block}</style><main><header><b>Local Alike / ${esc(grant.audience)}</b> · ${esc(user.email)} · <a href="/api/auth/signout">Sign out</a><h1>Partner dashboard</h1><h2>${esc(name || "Ask Sales to confirm your hotel name before booking")}</h2>Enter the traveller count to request a booking. Collect from the guest and remit the agreed net once Sales confirms availability.<br>Contract rates · Confidential · THB per person · Subject to availability</header>${new URL(req.url).searchParams.has("sent") ? "<p>Request recorded. Await Sales confirmation before remitting.</p>" : ""}<details><summary>My bookings · ${sales.length}</summary>${sales.map((o) => `<p>${esc(o.ref)} · ${esc(o.title)} · ${esc(o.day)} · ${o.guests} guests · ฿${(o.net * o.guests) / 100} · ${o.receipt ? "Payment verified" : o.available ? "Available · remit net to Local Alike using your agreed payment instructions" : "Awaiting Sales"}</p>`).join("") || "Share a program link to track bookings here."}</details><form><input type="search" name="q" placeholder="Find a community or destination" value="${esc(q)}"><input type="number" name="guests" min="1" aria-label="Travellers" placeholder="Travellers" value="${guests || ""}"><button style="padding:12px">Calculate net rates</button> <a href="/partner-rates">Reset</a></form><small>${list.length} programs</small>${list
      .slice(view.start, view.end)
      .map(
        (t) =>
          `<details><summary>${t.images.length ? `<img loading="lazy" src="${esc(t.images[0])}" alt="">` : ""}<div><b>${esc(t.title)}</b><small>${esc(t.place)} · ${t.start} – ${t.end}</small></div></summary>${t.variants
            .map(
              (v, index) =>
                `<h3>${esc(v.label)}</h3><section>${
                  v.bands
                    .map((b, i) => {
                      const [a, z = a] = b.split("-").map(Number);
                      return guests && !(guests >= a && guests <= z)
                        ? ""
                        : `<span><small>${esc(b)} guests</small>฿${v.prices[i].toLocaleString("en-US")}${guests ? " · ฿" + (guests * v.prices[i]).toLocaleString("en-US") + " total" : ""}</span>${name && guests && v.prices[i] > 0 ? `<form method="post"><input type="hidden" name="slug" value="${esc(t.slug)}"><input type="hidden" name="option" value="${index}"><input type="hidden" name="guests" value="${guests}"><input type="hidden" name="total" value="${Math.round(v.prices[i] * 100) * guests}"><label>Hotel booking reference<input name="ref" required maxlength="80"></label><label>Guest Google email<input name="guest" type="email" required></label><label>Travel date<input type="date" name="day" required min="${t.start}" max="${t.end}"></label><button>Request booking</button></form>` : ""}`;
                    })
                    .join("") || "Request a quote"
                }</section>`,
            )
            .join(
              "",
            )}<p style="white-space:pre-line">${esc(t.description)}</p></details>`,
      )
      .join(
        "",
      )}${view.pages > 1 ? `<nav aria-label="Pages of programs">${view.page ? turn(view.page - 1, "← Previous") + " · " : ""}${view.page + 1} / ${view.pages}${view.page < view.pages - 1 ? " · " + turn(view.page + 1, "Next →") : ""}</nav>` : ""}</main></html>`,
    {
      headers: {
        ...privateHeaders,
        "Content-Type": "text/html;charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      },
    },
  );
}
export async function POST(req: Request) {
  const user = (await auth())?.user as
    | { email?: string; verifiedForExternal?: boolean }
    | undefined;
  if (
    !user?.email ||
    user.verifiedForExternal !== true ||
    req.headers.get("origin") !== new URL(req.url).origin
  )
    return new Response("Access denied", {
      status: 403,
      headers: privateHeaders,
    });
  if (!(await submitHotel(user.email.toLowerCase(), await req.formData())))
    return new Response(
      "Check your booking reference, travel date and current rates. Existing references cannot be submitted twice.",
      { status: 409, headers: privateHeaders },
    );
  return new Response(null, {
    status: 303,
    headers: { ...privateHeaders, Location: "/partner-rates?sent=1" },
  });
}
