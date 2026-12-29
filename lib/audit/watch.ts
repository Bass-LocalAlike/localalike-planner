// The audit log's one hook. cloudflare/web-worker.ts passes every request through it, so a new API route is recorded
// without its author doing anything. The answer is returned untouched; everything here happens beside it or after it,
// and a failure of any kind is written to the console and goes no further.
import { detailsOf, formBody, pathOf, type Body } from "./event";
import { guestOf } from "./note";
import { signedIn, whoIs } from "./person";
import { describe, outOfScope, routeFor, WRITING_READS, type Route } from "./routes";
import { add, type Database, type Outcome } from "./store";

type Context = Pick<ExecutionContext, "waitUntil">;
type Settings = { DB?: unknown; AUTH_SECRET?: unknown };
type Watch = { at: string; path: string; query: URLSearchParams; method: string; route: Route; cookie: string; body: Promise<Body> };
/** A larger body is an upload or a whole document. It is recorded without looking inside. */
const MAX_BODY = 512 * 1024;

const failed = (error: unknown) => console.error("audit-log-failed", error instanceof Error ? error.name + ": " + error.message.slice(0, 200) : "unknown");

/** Reads a copy of the body. The application's own body is never read here, and a copy that grows too large is dropped. */
async function readCopy(request: Request): Promise<Body> {
  const type = request.headers.get("content-type") ?? "", json = /^application\/json/i.test(type), form = /^(?:multipart\/form-data|application\/x-www-form-urlencoded)/i.test(type);
  if (!request.body || request.bodyUsed || (!json && !form) || Number(request.headers.get("content-length")) > MAX_BODY) return null;
  const reader = (request.clone().body as ReadableStream<Uint8Array>).getReader(), chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    // Not awaited: with a copied body, cancelling one side waits for the other side to be read to its end.
    if (size > MAX_BODY) { void reader.cancel().catch(() => {}); return null; }
    chunks.push(value);
  }
  const copy = new Response(new Blob(chunks as BlobPart[]), { headers: { "content-type": type } });
  if (form) return formBody(await copy.formData());
  const value: unknown = await copy.json();
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** Null for everything that is not a signed-in person's change, which is most requests. */
function begin(request: Request): Watch | null {
  const { method } = request;
  if (method === "HEAD" || method === "OPTIONS") return null;
  const url = new URL(request.url), path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
  if (method === "GET" && !WRITING_READS.has(path)) return null;
  const cookie = request.headers.get("cookie") ?? "";
  if (!signedIn(cookie) || outOfScope(path)) return null;
  const route = routeFor(path);
  if (route.skip === true) return null;
  return { at: new Date().toISOString(), path, query: url.searchParams, method, route, cookie, body: readCopy(request).catch(() => null) };
}

/** `location` is where a redirect goes: our pages and the Meta answer say a refusal there, with a status that looks fine. */
export function outcomeOf(status: number, location = ""): Outcome {
  if (status === 401 || status === 403 || /[?&]meta=unauthorized/.test(location)) return "refused";
  return status >= 400 || /[?&](?:error=|meta=(?:error|invalid))/.test(location) ? "failed" : "ok";
}

async function finish(watch: Watch, status: number, location: string, env: Settings, ctx: Context): Promise<void> {
  const { path, query, method, route } = watch, details = detailsOf(path, query, await watch.body);
  if (Array.isArray(route.skip) && (route.skip.includes(details.action) || route.skip.includes(method))) return;
  if (!env.DB) return;
  const db = env.DB as Database, who = await whoIs(db, watch.cookie, typeof env.AUTH_SECRET === "string" ? env.AUTH_SECRET : "", guestOf(ctx));
  if (!who) return;
  const { category, label } = describe(route, method, details.action, query.get("module") ?? "");
  const quiet = route.quiet === true || (Array.isArray(route.quiet) && route.quiet.includes(details.action));
  await add(db, { at: watch.at, ...who, category, label: label[0], labelTh: label[1], ...details, method, path: pathOf(path), status, outcome: outcomeOf(status, location) }, quiet);
}

/** Answers with `run` and records the change afterwards. The request is not replaced and the answer is returned as it is. */
export async function audited(request: Request, env: Settings, ctx: Context, run: () => Response | Promise<Response>): Promise<Response> {
  let watch: Watch | null = null;
  try { watch = begin(request); } catch (error) { failed(error); }
  if (!watch) return run();
  const seen = watch;
  const record = (status: number, location = "") => { try { ctx.waitUntil(finish(seen, status, location, env, ctx).catch(failed)); } catch (error) { failed(error); } };
  let response: Response;
  try { response = await run(); } catch (error) { record(500); throw error; }
  record(response.status, response.headers.get("location") ?? response.headers.get("x-action-redirect") ?? "");
  return response;
}
