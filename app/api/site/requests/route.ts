import { NextRequest } from "next/server";
import {
  requests,
  Lead,
  fields,
  people,
  eligible,
  validDay,
  today,
  key,
  sheet,
  esc,
  privateHeaders,
} from "@/lib/website/requests";
import {
  ContentError,
  bookableOptions,
  quoteBooking,
} from "@/lib/website/model";
import { readDocs } from "@/lib/website/store";
import { assembleSite } from "@/lib/website/model";
import {
  validateCustomer,
  createOrder,
  newOrderId,
  attachSession,
  orderStates,
} from "@/lib/website/orders";
import { LIST_PAGE_SIZE, pageWindow } from "@/lib/list-pager";
import { createCheckoutSession } from "@/lib/website/stripe";
import { setupOf, stripeKeys } from "@/lib/website/payment-keys";
const cookie = "__Host-la-traveller";
const profile = (req: NextRequest) =>
  req.cookies.get(cookie)?.value.match(/^[a-f0-9]{32}$/)?.[0] || "";

const back = (p: string) =>
  new Response(null, {
    status: 303,
    headers: {
      ...privateHeaders,
      Location: "/api/site/requests",
      "Set-Cookie":
        cookie +
        "=" +
        p +
        "; Path=/; Max-Age=7776000; Secure; HttpOnly; SameSite=Lax",
    },
  });
const error = (message: string, status = 400) =>
  new Response(message, { status, headers: privateHeaders });
export async function GET(req: NextRequest) {
  const p = profile(req);
  let list: Lead[] = [],
    view = pageWindow(0, 0);
  if (p) {
    const db = await requests(),
      total = await db
        .prepare("SELECT count(*) AS total FROM website_requests WHERE profile=?")
        .bind(p)
        .first<number>("total");
    view = pageWindow(total || 0, Number(new URL(req.url).searchParams.get("page")) - 1);
    // Group sizes come with the page, so twenty trips do not need twenty more queries.
    list = (
      await db
        .prepare(
          "SELECT " +
            fields +
            ",CASE WHEN kind='interest' THEN (SELECT sum(o.guests) FROM website_requests o WHERE o.kind='interest' AND o.slug=website_requests.slug AND o.day=website_requests.day) ELSE guests END AS people FROM website_requests WHERE profile=? ORDER BY created DESC,id DESC LIMIT ? OFFSET ?",
        )
        .bind(p, LIST_PAGE_SIZE, view.start)
        .all<Lead>()
    ).results;
  }
  const [keys, payments] = await Promise.all([
    stripeKeys(),
    orderStates(list.map((l) => l.order_id).filter(Boolean)),
  ]);
  const on = setupOf(keys).ready, ready = () => on;
  const blocks = list.map((l) => {
      const count = Number(l.people),
        payment = payments[l.order_id] || null;
      const active = eligible(l, count);
      const step =
        payment === "paid"
          ? "Payment received"
          : payment === "review"
            ? "Payment under review"
            : !validDay(l.day)
              ? "Departure closed"
              : count < l.minimum
                ? "Waiting for more travellers"
                : !l.share
                  ? "Awaiting a proposal"
                  : !l.amount
                    ? "Awaiting a quotation"
                    : l.confirmed
                      ? "Booking confirmed"
                      : "Review your proposal";
      const action = !l.confirmed
        ? "confirm"
        : ready() && !payment
          ? "pay"
          : "";
      return `<article><small>${l.id.slice(0, 8).toUpperCase()} · ${l.day} · ${l.guests} travellers</small><h2>${esc(l.title)}</h2><p>${step}${l.kind === "interest" ? " · " + count + " / " + l.minimum + " interested" : ""}</p>
 ${l.share ? `<a href="/proposal/${l.share}">View itinerary or quotation ↗</a><p>${l.amount ? "฿" + (l.amount / 100).toLocaleString("en-US") + " total" : ""}</p>` : ""}
 ${active && action ? `<form method="post"><input type="hidden" name="id" value="${l.id}"><input type="hidden" name="revision" value="${l.revision}"><button name="action" value="${action}">${action === "confirm" ? "Confirm booking" : "Pay securely"}</button></form>` : active && l.confirmed && !ready() ? "Online payment is currently unavailable." : payment === "pending" ? "Payment pending" : payment === "failed" || payment === "expired" ? "Contact Local Alike to restart payment." : ""}</article>`;
    });
  const lang = new URL(req.url).searchParams.get("lang") === "th" ? "&lang=th" : "",
    turn = (to: number, label: string) =>
      `<a href="?page=${to + 1}${lang}">${label}</a>`;
  return sheet(
    "<h1>My trips</h1><p>Your travel requests and proposals</p>" +
      (blocks.join("") || "No requests yet.") +
      (view.pages > 1
        ? `<nav aria-label="Pages of trips"><p>${view.page ? turn(view.page - 1, "← Newer") + " · " : ""}${view.page + 1} / ${view.pages}${view.page < view.pages - 1 ? " · " + turn(view.page + 1, "Older →") : ""}</p></nav>`
        : "") +
      (p
        ? '<form method="post"><button name="action" value="transfer">Connect another device</button> <button name="action" value="logout">Sign out</button></form>'
        : '<details><summary>Open an existing profile</summary><form method="post"><input required name="code" autocomplete="off" placeholder="One-time code"><button name="action" value="connect">Connect</button></form></details>') +
      '<nav><a href="/site/trips">Explore trips</a></nav>',
  );
}
export async function POST(req: NextRequest) {
  if (req.headers.get("origin") !== new URL(req.url).origin)
    return error("Open this form on Local Alike.", 403);
  if (
    !req.headers
      .get("content-type")
      ?.startsWith("application/x-www-form-urlencoded") ||
    Number(req.headers.get("content-length")) > 16000
  )
    return error("Invalid form");
  try {
    const form = await req.formData(),
      v = (k: string) => String(form.get(k) || "").trim(),
      db = await requests(),
      p = profile(req) || key();
    if (v("action") === "logout") return back("");
    if (v("action") === "transfer" && profile(req)) {
      const code = key();
      await db
        .prepare(
          "INSERT OR REPLACE INTO website_transfer(code,profile,expires) VALUES(?,?,?)",
        )
        .bind(code, p, Date.now() + 600000)
        .run();
      return sheet(
        `<h1>Connect another device</h1><p>Open My trips on your other device and enter this one-time code within ten minutes. It gives access to your trips and booking actions. Keep it private.</p><input readonly value="${code}"><p><a href="/api/site/requests">My trips</a></p>`,
      );
    }
    if (v("action") === "connect" && !profile(req)) {
      const linked = await db
        .prepare(
          "DELETE FROM website_transfer WHERE code=? AND expires>? RETURNING profile",
        )
        .bind(v("code"), Date.now())
        .first<string>("profile");
      return linked ? back(linked) : error("Invalid or expired code.", 403);
    }
    if (v("action")) {
      const l = await db
        .prepare(
          "SELECT " +
            fields +
            " FROM website_requests WHERE profile=? AND id=? AND revision=?",
        )
        .bind(p, v("id"), Number(v("revision")))
        .first<Lead>();
      if (!l || !eligible(l, await people(l)))
        return error("Refresh My trips before continuing.", 409);
      if (v("action") === "confirm" && !l.confirmed) {
        await db
          .prepare(
            "UPDATE website_requests SET confirmed=1, revision=revision+1 WHERE id=? AND revision=?",
          )
          .bind(l.id, l.revision)
          .run();
        return back(p);
      }
      const keys = await stripeKeys();
      if (!setupOf(keys).ready || !l.confirmed || v("action") !== "pay" || l.order_id)
        return error("Payment unavailable.", 409);
      const id = newOrderId(today());
      const lock = await db
        .prepare(
          "UPDATE website_requests SET order_id=? WHERE id=? AND order_id='' AND revision=?",
        )
        .bind(id, l.id, l.revision)
        .run();
      if (!lock.meta.changes) return back(p);
      const origin = new URL(req.url).origin;
      try {
        await createOrder(
          id,
          { slug: l.slug || l.kind, title: l.title },
          {
            quantity: 1,
            unitAmount: l.amount,
            amount: l.amount,
            currency: "thb",
            travelDate: l.day,
            optionLabel: l.guests + " travellers",
          },
          l,
        );
      } catch (e) {
        await db
          .prepare(
            "UPDATE website_requests SET order_id='' WHERE id=? AND order_id=?",
          )
          .bind(l.id, id)
          .run();
        throw e;
      }
      const session = await createCheckoutSession({
        orderId: id,
        name: l.title,
        description: l.day + " · " + l.guests + " travellers",
        unitAmount: l.amount,
        quantity: 1,
        currency: "thb",
        email: l.email,
        successUrl: origin + "/api/site/requests",
        cancelUrl: origin + "/api/site/requests",
      }, keys.secretKey);
      await attachSession(id, session.id);
      return new Response(null, {
        status: 303,
        headers: { ...privateHeaders, Location: session.url },
      });
    }
    if (v("company")) return error("Invalid form");
    const kind = v("kind"),
      slug = v("trip");
    let day = v("date"),
      guests = Number(v("guests")),
      amount = 0;
    const customer = validateCustomer({
      name: v("name"),
      email: v("email"),
      phone: v("phone"),
      note: v("note"),
    });
    const {programs,retail,groupQuote}=await import("@/lib/website/programs");
    const trip = /^group-(?:\d{2}|[a-f0-9]{32})$/.test(slug) ? (await programs()).map(retail).find(t=>t.slug===slug) : slug
      ? assembleSite(await readDocs()).trips.find((t) => t.slug === slug)
      : undefined;
    if (slug && !trip) return error("Trip unavailable");
    if(trip?.group){
      const q=groupQuote(trip,v("option"),guests,day);
      if(!q||kind!=="private")return error("Check group size, service and travel date.");
      amount=q.amount;
      customer.note=[q.label,customer.note].join(" · ").slice(0,1000);
    }
    if (kind === "interest" || kind === "individual") {
      if (
        !trip ||
        (kind === "interest") !== (trip.minimum ?? 1) > 1 ||
        !v("option")
      )
        return error("Check departure.");
      const q = quoteBooking(
        trip,
        Number(v("option")),
        guests,
        day,
        today(),
        form.getAll("count").map(Number),
      );
      day = q.travelDate;
      amount = q.amount;
      guests =
        trip.perPerson || trip.rates?.length
          ? q.quantity
          : Number(q.optionLabel.match(/^Group of (\d+)$/i)?.[1] || 1);
      customer.note = [q.optionLabel, customer.note].join(" · ").slice(0, 1000);
    }
    if (
      !["private", "corporate", "interest", "individual"].includes(kind) ||
      !validDay(day) ||
      !Number.isInteger(guests) ||
      guests < 1 ||
      guests > 10000
    )
      return error("Choose a future date and valid group size.");
    const now = Date.now();
    const added = await db
      .prepare(
        "INSERT OR IGNORE INTO website_requests(id,profile,kind,slug,day,guests,minimum,name,email,phone,note,title,images,amount,body,created) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM website_requests WHERE created>? AND (profile=? OR email=?))<10",
      )
      .bind(
        key(),
        p,
        kind,
        slug,
        day,
        guests,
        kind === "interest" ? trip!.minimum! : 1,
        customer.name,
        customer.email,
        customer.phone,
        customer.note,
        trip?.title ||
          (kind === "corporate" ? "Corporate & CSR" : "Private group"),
        JSON.stringify(trip?.images.slice(0, 4) || []),
        amount,
        trip?.group ? trip.description : "",
        now,
        now - 3600000,
        p,
        customer.email,
      )
      .run();
    if (!added.meta.changes)
      return error(
        "Request already submitted or submission limit reached. Check My trips.",
        409,
      );
    return back(p);
  } catch (e) {
    return e instanceof ContentError
      ? error(e.message, e.status)
      : error("Request unavailable. Check My trips before retrying.", 503);
  }
}
