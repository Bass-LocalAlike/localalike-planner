// The website reports policy violations, watches a stricter policy without enforcing it, and the language cookie is
// set by the server as HttpOnly.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SITE_CONTENT_SECURITY_POLICY, SITE_REPORT_ONLY_POLICY } from "../proxy.ts";
import { POST as report } from "../app/api/site/csp-report/route.ts";
import { POST as lang } from "../app/api/site/lang/route.ts";

assert.match(SITE_CONTENT_SECURITY_POLICY, /report-uri \/api\/site\/csp-report; report-to csp$/);
assert.match(SITE_CONTENT_SECURITY_POLICY, /media-src 'self' blob:;/);
assert.match(SITE_CONTENT_SECURITY_POLICY, /connect-src 'self' https:\/\/images\.squarespace-cdn\.com https:\/\/res\.cloudinary\.com;/);
assert.doesNotMatch(SITE_CONTENT_SECURITY_POLICY, /connect-src[^;]* https:;|media-src[^;]* https:;/);
assert.match(SITE_REPORT_ONLY_POLICY, /script-src 'self'; script-src-attr 'none';/);
assert.doesNotMatch(SITE_REPORT_ONLY_POLICY, /script-src 'self' 'unsafe-inline'/);
assert.doesNotMatch(SITE_REPORT_ONLY_POLICY, /report-uri/);
assert.doesNotMatch(SITE_REPORT_ONLY_POLICY, /upgrade-insecure-requests/, "ignored (with a console error) in report-only");
assert.match(SITE_CONTENT_SECURITY_POLICY, /upgrade-insecure-requests/);
assert.match(SITE_REPORT_ONLY_POLICY, /report-to csp$/);
const proxy = readFileSync("proxy.ts", "utf8");
assert.match(proxy, /"Reporting-Endpoints":'csp="\/api\/site\/csp-report"'/);
assert.match(proxy, /"Report-To":JSON\.stringify\(\{group:"csp"/);

// Reports in both browser formats are accepted and answered 204; junk is ignored the same way.
const post = (body, type = "application/csp-report") => report(new Request("https://www.localalike.com/api/site/csp-report", { method: "POST", headers: { "content-type": type }, body }));
const logged = []; const keep = console.log; console.log = (line) => logged.push(line);
assert.equal((await post(JSON.stringify({ "csp-report": { "document-uri": "https://www.localalike.com/trips?q=secret", "effective-directive": "script-src-elem", "blocked-uri": "inline", disposition: "report" } }))).status, 204);
assert.equal((await post(JSON.stringify([{ type: "csp-violation", url: "https://www.localalike.com/", body: { effectiveDirective: "img-src", blockedURL: "https://x.example/a.png", disposition: "enforce" } }]), "application/reports+json")).status, 204);
assert.equal((await post("not json")).status, 204);
assert.equal((await post("x".repeat(10), "text/plain")).status, 204);
console.log = keep;
assert.deepEqual(logged, ["csp report script-src-elem blocked=inline page=https://www.localalike.com/trips", "csp enforce img-src blocked=https://x.example/a.png page=https://www.localalike.com/"], "query strings are not logged");

// The language cookie: our own pages only, a two-letter code, HttpOnly and Secure.
const ask = (q, origin = "https://www.localalike.com") => lang(new Request("https://www.localalike.com/api/site/lang?lang=" + q, { method: "POST", headers: origin ? { origin } : {} }));
const ok = await ask("th");
assert.equal(ok.status, 204);
assert.equal(ok.headers.get("set-cookie"), "la_site_lang=th; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly; Secure");
assert.equal((await ask("th", "https://evil.example")).status, 403);
assert.equal((await ask("th", "")).status, 403);
assert.equal((await ask("thx")).status, 400);
assert.equal((await ask("t%3Bh")).status, 400);
const js = readFileSync("public/site-assets/language.js", "utf8");
assert.doesNotMatch(js, /document\.cookie/, "page scripts never write or read the language cookie");
console.log("PASS CSP reporting: report-uri/report-to, stricter report-only policy, narrowed media and connect sources; reports accepted without query strings; la_site_lang set by the server, HttpOnly and Secure, own pages only.");
