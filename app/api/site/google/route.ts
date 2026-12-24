import { backToChoice, clearBuyCookie, waitingChoice } from "@/lib/website/checkout";
import { clearGoogleCookie, finishGoogle } from "@/lib/website/google-login";
import { MY_TRIPS } from "@/lib/website/my-trips";
import { inviteOf } from "@/lib/website/member-page";
import { privateHeaders } from "@/lib/website/requests";
import { signInTraveller, travellerCookie, travellerOf } from "@/lib/website/traveller";

export const dynamic = "force-dynamic";

/** Google sends the customer back here: back to the trip they were choosing, ready to pay, otherwise to My trips. */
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
  if (choice) headers.set("Location", backToChoice(request, choice, own ? "ready" : "login"));
  // Someone who opened a friend's invite comes back to it, to accept it.
  else headers.set("Location", MY_TRIPS + "?" + new URLSearchParams({ ...(own && inviteOf(request) ? { view: "invite" } : {}), notice, ...(lang && lang !== "en" ? { lang } : {}) }));
  return new Response(null, { status: 303, headers });
}
