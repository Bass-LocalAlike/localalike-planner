// Browsers send content security policy violations here (report-uri and the Reporting API). Nothing is stored:
// one short line per report goes to the Worker log, so a policy change can be checked before it is enforced.
const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
const short = (value: unknown, max = 160) => (typeof value === "string" ? value : "").replace(/[\r\n\t]+/g, " ").slice(0, max);
const where = (value: unknown) => { try { const u = new URL(short(value, 500)); return u.origin + u.pathname; } catch { return short(value, 60); } };

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 32_768) return done();
  const type = (request.headers.get("content-type") || "").toLowerCase();
  if (!type.includes("json") && !type.includes("csp-report")) return done();
  try {
    const body = JSON.parse((await request.text()).slice(0, 32_768)) as unknown;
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
