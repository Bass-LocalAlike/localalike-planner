import { visitorChat, visitorSend } from "@/lib/website/chat";
import { ContentError } from "@/lib/website/model";
import { allowed } from "@/lib/website/rate";
import { key, privateHeaders as headers } from "@/lib/website/requests";
import { travellerCookie, travellerOf } from "@/lib/website/traveller";

// Public: a visitor reads and writes only the chat that belongs to their own device cookie.
const failure = (error: unknown) => {
  const known = error instanceof ContentError;
  return Response.json({ error: known ? error.message : "Chat is unavailable. Try again." }, { status: known ? error.status : error instanceof SyntaxError ? 400 : 503, headers });
};
export async function GET(request: Request) {
  try {
    return Response.json(await visitorChat(travellerOf(request), new URL(request.url).searchParams.get("after")), { headers });
  } catch (error) { return failure(error); }
}
export async function POST(request: Request) {
  try {
    if (request.headers.get("origin") !== new URL(request.url).origin) throw new ContentError("Open the chat on Local Alike.", 403);
    if (!request.headers.get("content-type")?.includes("application/json")) throw new ContentError("JSON required.", 415);
    if (!(await allowed(request, "chat", 30, 600_000))) throw new ContentError("You are sending messages very quickly. Please wait a few minutes.", 429);
    const text = await request.text();
    if (text.length > 8000) throw new ContentError("Message is too long.", 413);
    const own = travellerOf(request), profile = own || key(), body = JSON.parse(text) as unknown;
    if (!body || typeof body !== "object") throw new ContentError("Invalid message.");
    return Response.json(await visitorSend(profile, body), { headers: own ? headers : { ...headers, "Set-Cookie": travellerCookie(profile) } });
  } catch (error) { return failure(error); }
}
