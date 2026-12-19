import { clearGoogleCookie, finishGoogle } from "@/lib/website/google-login";
import { MY_TRIPS } from "@/lib/website/my-trips";
import { privateHeaders } from "@/lib/website/requests";
import { signInTraveller, travellerCookie, travellerOf } from "@/lib/website/traveller";

export const dynamic = "force-dynamic";

/** Google sends the customer back here. Whatever happens, they end on My trips. */
export async function GET(request: Request) {
  const { person, problem, lang } = await finishGoogle(request), headers = new Headers(privateHeaders);
  headers.append("Set-Cookie", clearGoogleCookie);
  let notice = problem === "cancelled" ? "google-cancelled" : "google-failed";
  if (person) {
    try {
      headers.append("Set-Cookie", travellerCookie(await signInTraveller(person, travellerOf(request))));
      notice = "google";
    } catch { /* storage problem: say it did not work and keep this device as it was */ }
  }
  headers.set("Location", MY_TRIPS + "?" + new URLSearchParams({ notice, ...(lang && lang !== "en" ? { lang } : {}) }));
  return new Response(null, { status: 303, headers });
}
