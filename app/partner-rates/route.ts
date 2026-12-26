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
  const n=Number(new URL(req.url).searchParams.get("guests"));const guests=Number.isSafeInteger(n)&&n>0?n:0;
  const q = new URL(req.url).searchParams.get("q")?.trim().toLowerCase() || "";
  const list = (await programs()).filter((t) =>
    (t.title + " " + t.place).toLowerCase().includes(q),
  );
  const view = pageWindow(list.length, Number(new URL(req.url).searchParams.get("page")) - 1),
    turn = (page: number, label: string) => `<a href="?${esc(new URLSearchParams({ ...(q ? { q } : {}), ...(guests?{guests:String(guests)}:{}),page: String(page + 1) }).toString())}">${label}</a>`;
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Local Alike · Partner rates</title><link rel="stylesheet" href="/site-assets/site.css"><style>main{max-width:970px;margin:auto;padding:32px 5%}summary{cursor:pointer;display:flex;align-items:center;gap:14px}summary img{width:86px;height:68px;border-radius:12px;object-fit:cover}summary:after{content:"+";margin-left:auto;font-size:24px}details[open] summary:after{content:"−"}details{padding:16px;margin:12px 0;background:white;border-radius:16px}input{padding:12px;border-radius:12px;width:100%;border:1px solid #ccc}small{display:block;margin:6px 0}section{display:flex;flex-wrap:wrap;gap:6px}section span{background:var(--canvas);padding:8px;border-radius:8px}h3{font-size:16px;margin:20px 0 8px}header{border-bottom:3px solid var(--brand);padding-bottom:16px;margin-bottom:18px}</style><main><header><b>Local Alike / ${esc(grant.audience)}</b> · ${esc(user.email)} · <a href="/api/auth/signout">Sign out</a><h1>Partner dashboard</h1>Contract rates · Confidential · THB per person · Subject to availability</header><form><input type="search" name="q" placeholder="Find a community or destination" value="${esc(q)}"><input type="number" name="guests" min="1" aria-label="Travellers" placeholder="Travellers" value="${guests||""}"><button style="padding:12px">Calculate net rates</button> <a href="/partner-rates">Reset</a></form><small>${list.length} programs</small>${list.slice(view.start, view.end).map((t) => `<details><summary>${t.images.length ? `<img loading="lazy" src="${esc(t.images[0])}" alt="">` : ""}<div><b>${esc(t.title)}</b><small>${esc(t.place)} · ${t.start} – ${t.end}</small></div></summary>${t.variants.map((v) => `<h3>${esc(v.label)}</h3><section>${v.bands.map((b, i) => {const [a,z=a]=b.split("-").map(Number);return guests&&!(guests>=a&&guests<=z)?"":`<span><small>${esc(b)} guests</small>฿${v.prices[i].toLocaleString("en-US")}${guests?" · ฿"+(guests*v.prices[i]).toLocaleString("en-US")+" total":""}</span>`}).join("")||"Request a quote"}</section>`).join("")}<p style="white-space:pre-line">${esc(t.description)}</p></details>`).join("")}${view.pages > 1 ? `<nav aria-label="Pages of programs">${view.page ? turn(view.page - 1, "← Previous") + " · " : ""}${view.page + 1} / ${view.pages}${view.page < view.pages - 1 ? " · " + turn(view.page + 1, "Next →") : ""}</nav>` : ""}</main></html>`,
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
