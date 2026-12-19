import { backToTrip, buy, clearBuyCookie, waitingChoice } from "@/lib/website/checkout";
import { clearGoogleCookie, finishGoogle } from "@/lib/website/google-login";
import { MY_TRIPS } from "@/lib/website/my-trips";
import { privateHeaders } from "@/lib/website/requests";
import { signInTraveller, travellerCookie, travellerOf } from "@/lib/website/traveller";

export const dynamic = "force-dynamic";

/** Google sends the customer back here: on to payment when they were buying, otherwise to My trips. */
export async function GET(request: Request) {
  const { person, problem, lang } = await finishGoogle(request), choice = waitingChoice(request), headers = new Headers(privateHeaders);
  headers.append("Set-Cookie", clearGoogleCookie);
  headers.append("Set-Cookie", clearBuyCookie);
  let notice = problem === "cancelled" ? "google-cancelled" : "google-failed", own = "";
  if (person) {
    try {
      own = await signInTraveller(person, travellerOf(request));
      headers.append("Set-Cookie", travellerCookie(own));
      notice = "google";
    } catch { own = ""; /* storage problem: say it did not work and keep this device as it was */ }
  }
  if (choice) headers.set("Location", own ? (await buy(request, choice, own)).location : backToTrip(request, choice, "login"));
  else headers.set("Location", MY_TRIPS + "?" + new URLSearchParams({ notice, ...(lang && lang !== "en" ? { lang } : {}) }));
  return new Response(null, { status: 303, headers });
}
