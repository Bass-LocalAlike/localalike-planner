import { htmlPolicy, listPictures } from "@/lib/website/csp";
import { isPlan, plans, planKind } from "@/lib/website/plans";
import {env} from "cloudflare:workers";
import {QuoteRequired} from "@/lib/website/group-price";
import { NextRequest } from "next/server";
import {
  requests,
  type Lead,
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
  fitsDay, createOrder,
  newOrderId,
  attachSession,
  markCheckoutFailed,
} from "@/lib/website/orders";
import { publicSite } from "@/lib/website/store";
import { isSiteHost } from "@/lib/website/hosts";
import { MY_TRIPS, renderMyTrips, type MyTripsView } from "@/lib/website/my-trips";
import { resolveLanguage } from "@/lib/website/language";
import { allowed } from "@/lib/website/rate";
import { TRAVELLER_COOKIE, retireProfile, claimOrder, forgetDetails, saveDetails, hasNothing, moveProfile, transferCode, travellerCookie, travellerDetails, travellerAccount, travellerId, travellerTrip, travellerTrips, removeTrip } from "@/lib/website/traveller";
import { cancelTrip } from "@/lib/website/cancel";
import { repayOrder } from "@/lib/website/repay";
import { backToTrip, choiceFrom, clearBuyCookie, signInFirst } from "@/lib/website/checkout";
import { googleLoginReady, startGoogle } from "@/lib/website/google-login";
import { createCheckoutSession } from "@/lib/website/stripe";
import { withExtras } from "@/lib/website/extras";
import { MEMBER_VIEWS, type MemberView } from "@/lib/website/member";
import { acceptInviteFor, applyAsAffiliate, inviteCookie, memberResponse } from "@/lib/website/member-page";
import {saveSource,credit} from "@/lib/promotions/channels";
import { travellerSub } from "@/lib/website/traveller";
import { payDeadline } from "@/lib/website/payment-window";
import { TRAVELLERS } from "@/lib/website/traveller-form";
import { setupOf, stripeKeys } from "@/lib/website/payment-keys";
import { formSource, attributionFromReferer, readAttribution, storeAttribution } from "@/lib/performance/attribution";
import { seatLimit } from "@/lib/projects/trip-live-seats";
const profile = (req: NextRequest) => travellerId(req.cookies.get(TRAVELLER_COOKIE)?.value);

const back = (p: string, notice = "", lang: string | boolean = "", view = "") => {
  const langCode = typeof lang === "boolean" ? (lang ? "th" : "") : lang;
  const query = new URLSearchParams({ ...(view ? { view } : {}), ...(notice ? { notice } : {}), ...(langCode && langCode !== "en" ? { lang: langCode } : {}) });
  return new Response(null, {
    status: 303,
    headers: {
      ...privateHeaders,
      Location: MY_TRIPS + (query.size ? "?" + query : ""),
      "Set-Cookie": travellerCookie(p),
    },
  });
};
const error = (message: string, status = 400) =>
  sheet(`<h1>${esc(message)}</h1><nav><button type="button" data-back>Go back</button><a href="${MY_TRIPS}">My trips</a></nav>`, status);
async function page(req: NextRequest, p: string, tab: MyTripsView, code = "") {
  const url = new URL(req.url), query = url.searchParams;
  const host = (req.headers.get("host") || "").split(":")[0].toLowerCase(), same = new URLSearchParams({ view: tab });
  // Without a Google sign-in nothing of the visitor's is read, so the page can only offer to sign in.
  const account = await travellerAccount(p), own = account || !googleLoginReady() ? p : "";
  if(account?.email&&own){
   const db=env.DB!;
   if(await db.prepare("SELECT name FROM sqlite_master WHERE name='hotel_sales'").first())
    await db.prepare("INSERT OR IGNORE INTO website_order_profiles(order_id,profile,claimed,created) SELECT id,?,0,? FROM hotel_sales WHERE guest=? AND receipt IS NOT NULL").bind(own,Date.now(),account.email.toLowerCase()).run();
  }
  const [{ site }, mine, details, keys, empty] = await Promise.all([publicSite(), travellerTrips(own, Number(query.get("page")) - 1), travellerDetails(own), stripeKeys(), hasNothing(own)]);
  const one = tab === "booking" && own ? await travellerTrip(own, query.get("id") || "") : null;
  if (tab === "booking" && own && !one) return back(p, "gone", query.get("lang") || "");
  if (tab === "booking") same.set("id", query.get("id") || "");
  const lang = resolveLanguage(query.get("lang"), req.cookies.get("la_site_lang")?.value, req.headers.get("accept-language"), site.settings);
  // Bookings still waiting for payment show how long is left to pay.
  const payUntil: Record<string, number> = {};
  for (const item of [...mine.trips, ...(one ? [one] : [])]) {
    if (item.source !== "order" || item.order.payment !== "pending" || item.order.handling === "cancelled" || item.order.id in payUntil || Object.keys(payUntil).length >= 12) continue;
    payUntil[item.order.id] = await payDeadline(item.order.id, item.order.createdAt).catch(() => 0);
  }
  const html = renderMyTrips(
    { site, base: isSiteHost(host) ? "" : "/site", today: today(), indexable: false, origin: url.origin, lang, thai: lang === "th", queryBase: same.toString() },
    { known: !!own, empty, tab, ...mine, one, details, payUntil, payments: setupOf(keys).ready, notice: query.get("notice") || "", code, google: googleLoginReady(), account: account?.email || "" },
  );
  return new Response(html, { headers: { ...privateHeaders, "Content-Type": "text/html;charset=utf-8", "Content-Security-Policy": htmlPolicy(html, listPictures(site)) } });
}
export async function GET(req: NextRequest) {
  const p = profile(req), query = new URL(req.url).searchParams;
  // The booking form asks for these to fill in a returning visitor's name, email and phone.
  if (query.has("contact")) return Response.json((p && (await travellerDetails(p))) || {}, { headers: privateHeaders });
  const view = query.get("view");
  if ((MEMBER_VIEWS as readonly string[]).includes(view || "")) return memberResponse(req, p, view as MemberView);
  if (view === "profile") return page(req, p, "details");
  // Home is the landing page; links to a list page (pagination, older bookmarks) still name "upcoming".
  if (view === "booking" || view === "details" || view === "upcoming") return page(req, p, view);
  return page(req, p, view === "history" || query.has("page") ? "upcoming" : "home");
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
      p = profile(req) || key(),
      thai = v("lang") || "";
    if (v("action") === "logout") { await retireProfile(profile(req)).catch(() => {}); return back("", "", thai); }
    if (v("action") === "google") {
      const start = await startGoogle(new URL(req.url).origin, /^[a-z]{2}$/.test(thai) ? thai : "");
      if (!start) return back(profile(req), "google-failed", thai);
      // Signing in from My trips never continues an earlier purchase.
      const headers = new Headers({ ...privateHeaders, Location: start.url });
      for (const cookie of [start.cookie, clearBuyCookie]) headers.append("Set-Cookie", cookie);
      return new Response(null, { status: 303, headers });
    }
    // Every other My trips action needs the account too, not only the page that shows the button.
    if (v("action") && googleLoginReady() && !(await travellerAccount(profile(req)))) return back(profile(req), "sign-in", thai);
    if (v("action") === "details") {
      try {
        await saveDetails(p, { name: v("name"), email: v("email"), phone: v("phone") });
      } catch (e) {
        if (e instanceof ContentError && e.status === 400) return back(p, "invalid", thai, "details");
        throw e;
      }
      return back(p, "saved", thai, "details");
    }
    if (v("action") === "forget") {
      await forgetDetails(p);
      return back(p, "forgotten", thai, "details");
    }
    if (v("action") === "invite") {
      const ok = (await allowed(req, "invite", 10, 3_600_000)) && (await acceptInviteFor(profile(req), v("code")));
      const response = back(profile(req), ok ? "invite-ok" : "invite-bad", thai, "invite");
      response.headers.append("Set-Cookie", inviteCookie("", 0));
      return response;
    }
    if (v("action") === "affiliate") {
      const result = (await allowed(req, "affiliate", 6, 3_600_000)) ? await applyAsAffiliate(profile(req), { name: v("name"), phone: v("phone"), channel: v("channel"), audience: v("audience"), terms: v("terms") }) : "busy";
      return back(profile(req), result === "ok" ? "affiliate-ok" : "affiliate-bad", thai, "affiliate");
    }
    if (v("action") === "claim") {
      const result = (await allowed(req, "claim", 12, 3_600_000)) ? await claimOrder(p, v("order"), v("email")) : ("busy" as const);
      return back(result === "added" ? p : profile(req), result, thai, result === "added" ? "" : "details");
    }
    if (v("action") === "cancel") {
      const result = await cancelTrip(profile(req), v("id"));
      return back(profile(req), result, thai);
    }
    if (v("action") === "remove") return back(profile(req), await removeTrip(profile(req), v("id")), thai);
    if (v("action") === "repay") {
      if (!(await allowed(req, "repay", 10, 3_600_000))) return back(profile(req), "pay-later", thai);
      const result = await repayOrder(profile(req), v("id"), new URL(req.url).origin, TRAVELLERS + "?order=", MY_TRIPS);
      if (typeof result === "string") return back(profile(req), result, thai);
      return new Response(null, { status: 303, headers: { ...privateHeaders, Location: result.url } });
    }
    if (v("action") === "transfer" && profile(req)) {
      const code = await transferCode(p);
      const next = new NextRequest(req.url.split("?")[0] + "?view=details" + (thai && thai !== "en" ? `&lang=${encodeURIComponent(thai)}` : ""), { headers: req.headers });
      return page(next, p, "details", code);
    }
    if (v("action") === "connect" && (await hasNothing(profile(req)))) {
      const moved = await moveProfile(v("code"), profile(req));
      return moved ? back(moved, "moved", thai) : back(profile(req), "code", thai, "details");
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
        return back(p, "confirmed", thai);
      }
      const keys = await stripeKeys();
      if (!setupOf(keys).ready || !l.confirmed || v("action") !== "pay" || l.order_id)
        return error("Payment unavailable.", 409);
      let cap:number|undefined;
      if(l.kind==="individual" && l.slug){
        const {programs,retail}=await import("@/lib/website/programs");
        const program=(await programs()).find(p=>p.slug===l.slug);
        if(program){
          const trip=retail(program);
          const {runsOn}=await import("@/lib/website/group-price");
          if(!runsOn(trip,l.day,today()))return error("Travel date unavailable.",409);
          cap=trip.group?.dailyCap;
        }
      }
      const id = newOrderId(today());
      const lock = await db
        .prepare(
          "UPDATE website_requests SET order_id=? WHERE id=? AND order_id='' AND revision=?",
        )
        .bind(id, l.id, l.revision)
        .run();
      if (!lock.meta.changes) return back(p, "", thai);
      const origin = new URL(req.url).origin;
      try {
        await createOrder(
          id,
          { slug: l.slug || l.kind, title: l.title },
          {
            // The booking holds the real group size, so seats, Operations and reports count people. The total stays
            // exactly the quoted amount; Stripe is charged that one total (below).
            quantity: Math.max(1, Number(l.guests) || 1),
            unitAmount: Math.round(l.amount / Math.max(1, Number(l.guests) || 1)),
            amount: l.amount,
            currency: "thb",
            travelDate: l.day,
            optionLabel: l.guests + " travellers",
          },
          l,
          // The booking keeps the campaign the request was sent from.
          readAttribution(l.attribution),
          // A join departure with live seats and a maximum: refused, and the request unlocked, if it is full.
          l.kind === "interest" && l.slug ? await seatLimit(l.slug, l.day).catch(() => null) : cap??null,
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
        successUrl: origin + TRAVELLERS + "?order=" + id,
        cancelUrl: origin + MY_TRIPS,
      }, keys.secretKey).catch(async (e) => {
        await markCheckoutFailed(id);
        throw e;
      });
      await attachSession(id, session.id);
      await credit(req,id,l.slug,l.amount,await travellerSub(p).catch(()=>""),l.email,l.id).catch(()=>console.error("Channel credit failed",id));
      return new Response(null, {
        status: 303,
        headers: { ...privateHeaders, Location: session.url },
      });
    }
    if (v("company")) return error("Invalid form");
    let kind = v("kind"),
      slug = v("trip");
    // A join tour goes ahead once enough people are interested, so each of them is counted by their own Google account:
    // an address typed into the form could be anyone's, or nobody's.
    const joining = kind === "interest" && googleLoginReady() ? await travellerAccount(profile(req)) : undefined;
    if (joining === null) {
      const choice = choiceFrom(form);
      choice.attribution = attributionFromReferer(req.headers.get("referer"), new URL(req.url).origin) ?? choice.attribution;
      const next = (await signInFirst(req, choice)) ?? { location: backToTrip(req, choice, "login"), cookies: [] };
      const headers = new Headers({ ...privateHeaders, Location: next.location });
      for (const cookie of next.cookies) headers.append("Set-Cookie", cookie);
      return new Response(null, { status: 303, headers });
    }
    let lockedMinimum:number|undefined;
    let day = v("date"),
      guests = Number(v("guests")),
      amount = 0;
    const customer = validateCustomer({
      name: v("name"),
      email: joining?.email || v("email"),
      phone: v("phone"),
      note: v("note"),
    });
    const plan = v("plan");
    if (!slug && isPlan(plan) && planKind(plan) === kind)
      customer.note = [plans[plan][0], customer.note].join(" · ").slice(0, 1000);
    customer.note = withExtras(form, customer.note);
    const {programs,retail,groupQuote}=await import("@/lib/website/programs");
    // A group program keeps its quote rules even after Sales customises its address.
    const original = slug ? assembleSite(await readDocs()).trips.find(t=>t.slug===slug)
      ?? (await programs()).map(retail).find(t=>t.slug===slug) : undefined;
    const trip=original?(await (await import("@/lib/promotions/program-store")).applyOffers([original]))[0]:undefined;
    if (slug && !trip) return error("Trip unavailable");
    if(trip?.group){
      let q;
      if(trip.group.dailyCap && !(await fitsDay(trip.slug,day,guests,trip.group.dailyCap)))return error("Not enough places.",409);
      try {q=groupQuote(trip,v("option"),guests,day,today());}
      catch(e){if(!(e instanceof QuoteRequired))throw e; q={amount:0,label:"Custom quote requested · "+trip.group.variants[Number(v("option"))].label};}
      if(!q||!["individual","private"].includes(kind))return error("Check group size, service and travel date.");
      // Old open forms submit private. New requests for fixed programmes use the standard availability flow.
      kind=trip.kind==="Private tour"?"private":"individual";
      amount=trip.group.method==="enquiry"?0:q.amount;
      if(amount && "deal" in q && q.deal) lockedMinimum=q.deal.minimum;
      customer.note=[amount?q.label:"Quotation requested · "+q.label,customer.note].join(" · ").slice(0,1000);
    }
    else if (kind === "interest" || kind === "individual") {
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
      lockedMinimum=q.deal?.minimum;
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
    if (!(await allowed(req, "request", 10, 3_600_000))) return error("Submission limit reached. Please try again in an hour, or contact us.", 429);
    const now = Date.now();
    const requestId=key();
    // Counted by who sends it (this visitor here, their network above), never by the typed email: that would let a
    // stranger use up another customer's requests.
    const insert = db
      .prepare(
        "INSERT OR IGNORE INTO website_requests(id,profile,kind,slug,day,guests,minimum,name,email,phone,note,title,images,amount,body,created,attribution) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM website_requests WHERE created>? AND profile=?)<10",
      )
      .bind(
        requestId,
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
        // The campaign on the page the form was sent from; "" when there was none.
        storeAttribution(attributionFromReferer(req.headers.get("referer"), new URL(req.url).origin) ?? formSource(form.get("traffic_source"))),
        now - 3600000,
        p,
      );
    const added = lockedMinimum===undefined ? await insert.run() : (await db.batch([
      insert,
      db.prepare("INSERT INTO website_group_quotes(request_id,amount,minimum) SELECT id,amount,? FROM website_requests WHERE id=? AND profile=?").bind(lockedMinimum,requestId,p),
    ]))[0];
    if (!added.meta.changes)
      return error(
        "Request already submitted or submission limit reached. Check My trips.",
        409,
      );
    await saveSource(req,requestId,slug,customer.email).catch(()=>console.error("Channel capture failed",requestId));
    return back(p, "sent", thai);
  } catch (e) {
    return e instanceof ContentError
      ? error(e.message, e.status)
      : error("Request unavailable. Check My trips before retrying.", 503);
  }
}
