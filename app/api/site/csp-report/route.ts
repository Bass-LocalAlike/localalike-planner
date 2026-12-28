import { allowed } from "@/lib/website/rate";

// Browsers send content security policy violations here (report-uri and the Reporting API). Nothing is stored:
// one short line per report goes to the Worker log, so a policy change can be checked before it is enforced.
// Anyone can call it, so each network may send only so many, no more than LIMIT bytes are ever read, and what
// is logged can never start a new line. The answer is always 204, as browsers expect, whatever was sent.
const LIMIT = 32_768;
const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
// Every control character, and the two Unicode line breaks, becomes a space.
const short = (value: unknown, max = 160) => (typeof value === "string" ? value : "").replace(/[\x00-\x1f\x7f\u2028\u2029]+/g, " ").slice(0, max);
const where = (value: unknown) => { try { const u = new URL(short(value, 500)); return short(u.origin + u.pathname, 500); } catch { return short(value, 60); } };

/** The body as text, or null when it is longer than LIMIT. Reading stops there. */
async function bounded(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(LIMIT);
  let size = 0;
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    if (size + part.value.length > LIMIT) { await reader.cancel().catch(() => undefined); return null; }
    bytes.set(part.value, size);
    size += part.value.length;
  }
  return new TextDecoder().decode(bytes.subarray(0, size));
}

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > LIMIT) return done();
  const type = (request.headers.get("content-type") || "").toLowerCase();
  if (!type.includes("json") && !type.includes("csp-report")) return done();
  try {
    // 60 requests in 10 minutes for one network. Past that the report is dropped unread.
    if (!(await allowed(request, "csp-report", 60, 600_000))) return done();
    const text = await bounded(request);
    if (text === null) return done();
    const body = JSON.parse(text) as unknown;
    const reports = (Array.isArray(body) ? body : [body]).slice(0, 20) as Record<string, unknown>[];
    for (const item of reports) {
      const r = ((item?.["csp-report"] ?? item?.body ?? item) || {}) as Record<string, unknown>;
      const directive = short(r["effective-directive"] ?? r.effectiveDirective ?? r["violated-directive"], 40);
      const blocked = short(r["blocked-uri"] ?? r.blockedURL, 120);
      const page = where(r["document-uri"] ?? r.documentURL ?? item?.url);
      const mode = short(r.disposition, 10) || "enforce";
      if (directive) console.log(`csp ${mode} ${directive} blocked=${blocked || "-"} page=${page}`);
    }
  } catch {}
  return done();
}
