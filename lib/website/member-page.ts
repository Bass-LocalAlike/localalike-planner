import { htmlPolicy } from "./csp";
import { earnFor, travelledTrips } from "../promotions/earn";
import { acceptInvite, earnFrom, heldPoints, invitesOf, livePromotions, missionProgress, pointsBalance, pointsHistory, referralCode, rewardsFor } from "../promotions/store";
import { googleLoginReady } from "./google-login";
import { isSiteHost } from "./hosts";
import { resolveLanguage } from "./language";
import { renderMember, type MemberData, type MemberView } from "./member";
import { affiliateOf, affiliateSettings, affiliateTotals, applyAffiliate, commissionsOf, settleCommissions } from "../promotions/affiliates";
import { privateHeaders, today } from "./requests";
import { publicSite } from "./store";
import { travellerAccount, travellerSub } from "./traveller";

// The member pages and accepting an invite. Everything is read for the Google account signed in on this device.
export const INVITE_COOKIE = "__Host-la-invite";
export const inviteCookie = (code: string, age = 7 * 86400) => `${INVITE_COOKIE}=${code}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax`;
const cleanCode = (v: unknown) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
export const inviteOf = (request: Request) => cleanCode(new RegExp(`(?:^|;\\s*)${INVITE_COOKIE}=([A-Z0-9]{4,12})`).exec(request.headers.get("cookie") || "")?.[1]);

export async function memberResponse(request: Request, profile: string, view: MemberView) {
  const url = new URL(request.url), query = url.searchParams, host = (request.headers.get("host") || "").split(":")[0].toLowerCase(), day = today();
  const join = cleanCode(query.get("join")) || inviteOf(request);
  const [{ site }, account] = await Promise.all([publicSite(), travellerAccount(profile).catch(() => null)]);
  const sub = account ? await travellerSub(profile).catch(() => "") : "";
  let data = { balance: 0, held: 0, rate: 0, history: [] as Awaited<ReturnType<typeof pointsHistory>>, rewards: [] as Awaited<ReturnType<typeof rewardsFor>>, missions: [] as { mission: Awaited<ReturnType<typeof livePromotions>>[number]; done: number }[], invite: null as null | { code: string; link: string; friendPoints: number; inviterPoints: number; joined: number; travelled: number }, trips: [] as Awaited<ReturnType<typeof travelledTrips>>, reviewPoints: 0, earnFrom: "" };
  if (sub && view !== "help") {
    await earnFor(sub, day).catch(() => undefined);
    const [balance, held, program, history, rewards, missions, progress, referral, start, trips] = await Promise.all([
      pointsBalance(sub), heldPoints(sub), livePromotions("points", day).then((l) => l[0]), view === "points" ? pointsHistory(sub, 100) : Promise.resolve([]),
      view === "rewards" ? rewardsFor(sub, day) : Promise.resolve([]), livePromotions("mission", day), missionProgress(sub), livePromotions("referral", day).then((l) => l[0]), earnFrom(), view === "review" ? travelledTrips(profile, day) : Promise.resolve([]),
    ]);
    const invite = view === "invite" && referral ? { code: await referralCode(sub), friendPoints: referral.friendPoints || 0, inviterPoints: referral.inviterPoints || 0, ...(await invitesOf(sub)) } : null;
    data = {
      balance, held, rate: program?.pointsPerBaht || 0, history, rewards, trips, earnFrom: start,
      missions: missions.map((mission) => ({ mission, done: progress[mission.id] || 0 })),
      reviewPoints: missions.find((m) => m.mission?.trigger === "review")?.mission?.points || 0,
      invite: invite && { ...invite, link: `${url.origin}/my-trips?view=invite&join=${invite.code}` },
    };
  }
  let affiliate: MemberData["affiliate"];
  if (sub && view === "affiliate") {
    await settleCommissions(day).catch(() => undefined);
    const [me, settings] = await Promise.all([affiliateOf(sub), affiliateSettings()]);
    const live = me && me.status !== "applied" && me.status !== "declined";
    affiliate = {
      me, ...settings, name: account?.name || "",
      link: me ? `${url.origin}${isSiteHost(host) ? "" : "/site"}/?aff=${me.code}` : "",
      totals: live ? await affiliateTotals(sub, me.code, day) : { clicks: 0, bookings: 0, pending: 0, earned: 0, paid: 0 },
      commissions: live ? await commissionsOf(sub, 50) : [],
    };
  }
  const lang = resolveLanguage(query.get("lang"), request.headers.get("cookie")?.match(/(?:^|;\s*)la_site_lang=([a-z]{2})/)?.[1], request.headers.get("accept-language"), site.settings);
  const html = renderMember(
    { site, base: isSiteHost(host) ? "" : "/site", today: day, indexable: false, origin: url.origin, lang, thai: lang === "th", queryBase: new URLSearchParams({ view }).toString() },
    { view, google: googleLoginReady(), account: account?.email || "", join: join && join !== data.invite?.code ? join : "", notice: query.get("notice") || "", ...data, affiliate },
  );
  const headers = new Headers({ ...privateHeaders, "Content-Type": "text/html;charset=utf-8", "Content-Security-Policy": htmlPolicy(html) });
  // The invite waits while the visitor signs in with Google, then brings them back here.
  if (cleanCode(query.get("join"))) headers.append("Set-Cookie", inviteCookie(cleanCode(query.get("join"))));
  return new Response(html, { headers });
}

/** The signed-in visitor accepts an invite. New customers only: someone who has booked before can't. */
export async function acceptInviteFor(profile: string, code: string) {
  const sub = await travellerSub(profile).catch(() => "");
  if (!sub) return false;
  const day = today(), hasBooked = !!(await travelledTrips(profile, "9999-12-31")).length;
  const result = await acceptInvite(sub, cleanCode(code), hasBooked, day);
  return result.ok;
}

/** The signed-in visitor applies to the affiliate program. */
export async function applyAsAffiliate(profile: string, input: Record<string, string>) {
  const account = await travellerAccount(profile).catch(() => null), sub = account ? await travellerSub(profile).catch(() => "") : "";
  if (!sub) return "signin" as const;
  try {
    await applyAffiliate(sub, input, account?.email || "");
    return "ok" as const;
  } catch {
    return "bad" as const;
  }
}
