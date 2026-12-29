import { PARTNERS_ORIGIN, WEBSITE_ORIGIN } from "../website/hosts";
import { ContentError } from "../website/model";
import { allowed } from "../website/rate";
import { publicSite } from "../website/store";
import { cancel, change, confirm, countsOf, extend, list, read, reserve } from "./bookings";
import { availabilityJson, calendarJson, daysOf, offerFor, offersFor, optionIn, productJson } from "./catalog";
import { addDays, isObject, PartnerError, validDay, type Scope } from "./model";
import { openApi } from "./openapi";
import { callerOf, record, underLimit, type Caller } from "./store";

// One request to the partner API: who is calling, are they allowed to, what they asked, and a record of it.

export const API_PATH = "/api/v1";
const MAX_BODY = 20_000, MAX_DAYS = { calendar: 366, availability: 92 };
const headers = { "Cache-Control": "no-store, private", "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex" };
const answer = (body: unknown, status = 200, more: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { ...headers, ...more } });
const refusal = (error: PartnerError) => answer({ error: error.code, errorMessage: error.message, ...error.extra }, error.status, error.status === 429 ? { "Retry-After": "60" } : error.status === 401 ? { "WWW-Authenticate": "Bearer" } : {});

type Ask = { caller: Caller; pricing: boolean; body: Record<string, unknown>; query: URLSearchParams; id: string };
type Route = { method: string; path: RegExp; name: string; scope: Scope; status?: number; run: (ask: Ask) => Promise<unknown> };

/** The days and units asked about, checked. */
async function asked({ caller, body }: Ask, most: number) {
  const offer = await offerFor(caller.account, body.productId), option = optionIn(offer, body.optionId);
  const ids = body.availabilityIds == null ? null : Array.isArray(body.availabilityIds) ? body.availabilityIds.slice(0, 100) : [];
  let from = body.localDateStart, to = body.localDateEnd;
  if (ids) {
    const bad = ids.find((id) => !validDay(id));
    if (!ids.length || bad !== undefined) throw new PartnerError("INVALID_AVAILABILITY_ID", "Send the ids from an availability answer.", 400, { availabilityId: String(bad ?? "").slice(0, 80) });
    const days = (ids as string[]).slice().sort();
    [from, to] = [days[0], days.at(-1)!];
  }
  if (!validDay(from) || !validDay(to) || from > to) throw new PartnerError("BAD_REQUEST", "Send localDateStart and localDateEnd like 2027-01-31.");
  if (!ids && addDays(from, most) < to) throw new PartnerError("BAD_REQUEST", `Ask for at most ${most} days at a time.`);
  if (body.currency != null && body.currency !== "THB") throw new PartnerError("BAD_REQUEST", "Prices are in THB only.");
  if (body.units != null && !(Array.isArray(body.units) && body.units.every(isObject))) throw new PartnerError("BAD_REQUEST", "units must be a list of { id, quantity }.");
  const units = body.units as Record<string, unknown>[] | undefined, counts = units?.length ? countsOf(offer, units.map((u) => ({ unitId: u.id, quantity: u.quantity ?? 1 }))) : null;
  // Ids far apart must not make us build every day between them.
  const spans = ids ? [...new Set(ids as string[])].sort().map((day) => [day, day]) : [[from, to]];
  const days = (await Promise.all(spans.map(([a, b]) => daysOf(offer, option, a, b)))).flat();
  return { offer, option, days, counts };
}

const ROUTES: Route[] = [
  { method: "GET", path: /^\/supplier$/, name: "GET /supplier", scope: "read", run: async () => {
    const { settings } = (await publicSite()).site;
    return { id: "local-alike", name: "Local Alike", endpoint: PARTNERS_ORIGIN + API_PATH, contact: { website: WEBSITE_ORIGIN, email: settings.contact.email || null, telephone: settings.contact.phone || null, address: settings.contact.address || null } };
  } },
  { method: "GET", path: /^\/products$/, name: "GET /products", scope: "read", run: async ({ caller, pricing }) => Promise.all((await offersFor(caller.account)).map((offer) => productJson(offer, pricing))) },
  { method: "GET", path: /^\/products\/([^/]+)$/, name: "GET /products/{id}", scope: "read", run: async ({ caller, pricing, id }) => productJson(await offerFor(caller.account, id), pricing) },
  { method: "POST", path: /^\/availability\/calendar$/, name: "POST /availability/calendar", scope: "read", run: async (ask) => { const { offer, option, days, counts } = await asked(ask, MAX_DAYS.calendar); return days.map((day) => calendarJson(offer, option, day, counts, ask.pricing)); } },
  { method: "POST", path: /^\/availability$/, name: "POST /availability", scope: "read", run: async (ask) => { const { offer, option, days, counts } = await asked(ask, MAX_DAYS.availability); return days.map((day) => availabilityJson(offer, option, day, counts, ask.pricing)); } },
  { method: "GET", path: /^\/bookings$/, name: "GET /bookings", scope: "read", run: ({ caller, query, pricing }) => list(caller, query, pricing) },
  { method: "POST", path: /^\/bookings$/, name: "POST /bookings", scope: "book", run: ({ caller, body, pricing }) => reserve(caller, body, pricing) },
  { method: "GET", path: /^\/bookings\/([^/]+)$/, name: "GET /bookings/{uuid}", scope: "read", run: ({ caller, id, pricing }) => read(caller, id, pricing) },
  { method: "PATCH", path: /^\/bookings\/([^/]+)$/, name: "PATCH /bookings/{uuid}", scope: "book", run: ({ caller, id, body, pricing }) => change(caller, id, body, pricing) },
  { method: "POST", path: /^\/bookings\/([^/]+)\/confirm$/, name: "POST /bookings/{uuid}/confirm", scope: "book", run: ({ caller, id, body, pricing }) => confirm(caller, id, body, pricing) },
  { method: "POST", path: /^\/bookings\/([^/]+)\/extend$/, name: "POST /bookings/{uuid}/extend", scope: "book", run: ({ caller, id, body, pricing }) => extend(caller, id, body, pricing) },
  { method: "POST", path: /^\/bookings\/([^/]+)\/cancel$/, name: "POST /bookings/{uuid}/cancel", scope: "book", run: ({ caller, id, body, pricing }) => cancel(caller, id, body, pricing) },
];

async function bodyOf(request: Request): Promise<Record<string, unknown>> {
  if (request.method === "GET") return {};
  if (Number(request.headers.get("content-length")) > MAX_BODY) throw new PartnerError("BAD_REQUEST", "This request is too large.", 413);
  const text = await request.text();
  if (text.length > MAX_BODY) throw new PartnerError("BAD_REQUEST", "This request is too large.", 413);
  if (!text.trim()) return {};
  if (!/^application\/json\b/i.test(request.headers.get("content-type") || "")) throw new PartnerError("BAD_REQUEST", "Send JSON with Content-Type: application/json.", 415);
  let body: unknown;
  try { body = JSON.parse(text); } catch { throw new PartnerError("BAD_REQUEST", "The body is not valid JSON."); }
  if (!isObject(body)) throw new PartnerError("BAD_REQUEST", "The body must be a JSON object.");
  return body;
}
/** An error from the rest of the app, in OCTO's words. Anything unexpected says nothing about what went wrong inside. */
function toError(error: unknown): PartnerError {
  if (error instanceof PartnerError) return error;
  if (error instanceof ContentError && error.status === 429) return new PartnerError("TOO_MANY_REQUESTS", error.message, 429);
  if (error instanceof ContentError && error.status < 500) return new PartnerError("UNPROCESSABLE_ENTITY", error.message);
  console.error("Partner API error", error instanceof Error ? error.name + ": " + error.message : "unknown");
  return new PartnerError("INTERNAL_SERVER_ERROR", "Something went wrong here. Try again.", 500);
}

export async function handle(request: Request): Promise<Response> {
  const url = new URL(request.url), path = url.pathname.slice(API_PATH.length).replace(/\/+$/, "") || "/", started = Date.now();
  if (path === "/openapi.json" && request.method === "GET") return new Response(JSON.stringify(openApi()), { headers: { ...headers, "Cache-Control": "public, max-age=300" } });
  const here = ROUTES.filter((route) => route.path.test(path)), route = here.find((item) => item.method === request.method);
  let caller: Caller | null = null, response: Response, failed = "";
  try {
    caller = await callerOf(request);
    if (!here.length) throw new PartnerError("BAD_REQUEST", "There is nothing at this address. See the guide.", 404);
    if (!route) throw new PartnerError("BAD_REQUEST", `Use ${here.map((item) => item.method).join(" or ")} here.`, 405);
    if (!caller.scopes.includes(route.scope)) throw new PartnerError("FORBIDDEN", "This token can only read. Use one that can book.", 403);
    if (!(await underLimit(caller.token, route.scope))) throw new PartnerError("TOO_MANY_REQUESTS", "Too many requests. Wait a minute.", 429);
    const wanted = `${request.headers.get("octo-capabilities") || ""},${url.searchParams.get("_capabilities") || ""}`.split(",").map((name) => name.trim().toLowerCase());
    const pricing = wanted.includes("pricing") || wanted.includes("octo/pricing");
    let id = "";
    try { id = decodeURIComponent(route.path.exec(path)?.[1] || ""); } catch { /* an address that cannot be read matches nothing */ }
    response = answer(await route.run({ caller, pricing, id, query: url.searchParams, body: await bodyOf(request) }), 200, pricing ? { "Octo-Capabilities": wanted.includes("octo/pricing") ? "octo/pricing" : "pricing" } : {});
  } catch (error) {
    let problem = toError(error);
    // Someone trying tokens one after another is slowed down by address.
    if (!caller && [401, 403].includes(problem.status) && !(await allowed(request, "partner-token", 30, 60_000))) problem = new PartnerError("TOO_MANY_REQUESTS", "Too many requests. Wait a minute.", 429);
    failed = problem.code;
    response = refusal(problem);
  }
  if (caller) await record({ account: caller.account.id, token: caller.token, mode: caller.mode, action: route?.name || request.method + " (unknown)", status: response.status, error: failed, ms: Date.now() - started }).catch(() => undefined);
  return response;
}
