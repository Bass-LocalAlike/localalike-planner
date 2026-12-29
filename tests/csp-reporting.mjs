// The website reports policy violations, refuses scripts written into its pages, and the language cookie is
// set by the server as HttpOnly.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { SITE_CONTENT_SECURITY_POLICY } from "../proxy.ts";
import { RING_WAIT } from "../lib/website/home-page.ts";
import { seedSite } from "../lib/website/model.ts";
import { renderSite } from "../lib/website/render.ts";
import { htmlPolicy } from "../lib/website/csp.ts";
import { errorPage } from "../lib/website/error-page.ts";
import ts from "typescript";
// The report route with a stand-in for the visitor limit, so the limit can be reached here without a database.
const limit = { calls: [], open: true };
const route = { exports: {} };
new Function("exports", "require", "module", ts.transpile(readFileSync("app/api/site/csp-report/route.ts", "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }))(route.exports, (name) => {
  if (name !== "@/lib/website/rate") throw Error("Unexpected import " + name);
  return { allowed: async (request, action, max, windowMs) => { limit.calls.push([request.headers.get("cf-connecting-ip"), action, max, windowMs]); return limit.open; } };
}, route);
const report = route.exports.POST;
import { POST as lang } from "../app/api/site/lang/route.ts";

assert.match(SITE_CONTENT_SECURITY_POLICY, /; report-to csp$/);
assert.match(SITE_CONTENT_SECURITY_POLICY, /media-src 'self' blob:;/);
assert.match(SITE_CONTENT_SECURITY_POLICY, /connect-src 'self' https:\/\/images\.squarespace-cdn\.com https:\/\/res\.cloudinary\.com;/);
assert.doesNotMatch(SITE_CONTENT_SECURITY_POLICY, /connect-src[^;]* https:;|media-src[^;]* https:;/);
const allowed = "sha256-" + createHash("sha256").update(RING_WAIT).digest("base64");
assert.ok(SITE_CONTENT_SECURITY_POLICY.includes(`script-src 'self' '${allowed}'; script-src-attr 'none';`), "lib/website/csp.ts needs " + allowed);
assert.doesNotMatch(SITE_CONTENT_SECURITY_POLICY, /script-src[^;]*unsafe/);
assert.match(SITE_CONTENT_SECURITY_POLICY, /upgrade-insecure-requests/);
assert.doesNotMatch(SITE_CONTENT_SECURITY_POLICY, /unsafe|\*|https:(?:[ ;]|$)/, "nothing is allowed from everywhere");
assert.match(SITE_CONTENT_SECURITY_POLICY, /style-src-attr 'none'/);
// A page names the hosts of its own pictures, and only real host names get into the header.
const own = htmlPolicy('<img src="https://photos.example.org/a.jpg" srcset="https://two.example.org/a.jpg 1x"><a href="https://link.example.org/"><img data-src="https://bad host;script-src/x">', ["https://three.example.org/b.png", "javascript:1"]);
for (const host of ["photos", "two", "three"]) assert.ok(own.includes(` https://${host}.example.org`), host);
assert.doesNotMatch(own, /link\.example|bad|javascript/);
assert.equal(own.match(/script-src /g).length, 1);
const styleOk = (html, where) => {
  for (const [, css] of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) { const key = "sha256-" + createHash("sha256").update(css).digest("base64"); assert.ok(SITE_CONTENT_SECURITY_POLICY.includes(`'${key}'`), `${where}: STYLES in lib/website/csp.ts needs ${key}`); }
  assert.doesNotMatch(html, /\sstyle="/, where + " carries a style attribute");
  assert.doesNotMatch(html, /<(?:script|link)\b[^>]*(?:src|href)="https?:\/\/[^"]*"(?![^>]*rel="(?:canonical|alternate|preconnect))(?<!rel="(?:canonical|alternate|preconnect)"[^>]*)/, where + " loads a file from another site");
};
for (const lang of ["en", "th"]) styleOk(errorPage(lang, "/"), "error page");
const proxy = readFileSync("proxy.ts", "utf8");
assert.match(proxy, /"Reporting-Endpoints":'csp="https:\/\/www\.localalike\.com\/api\/site\/csp-report"'/);
assert.doesNotMatch(proxy, /"Report-To"/);

// No page carries a script or event handler of its own, apart from the one allowed above and search-engine data.
const site = seedSite(), ctx = { site, origin: "https://www.localalike.com", base: "", lang: "en", thai: false, today: "2026-12-28", indexable: true };
const paths = [[], ["shop"], ["food"], ["goods"], ["trips"], ["map"], ["contact"], ["stories"], ["attractions"], ["no-such-page"], ...site.pages.map((p) => [p.slug]), ...site.trips.map((t) => ["trips", "p", t.slug]), ...site.posts.slice(0, 20).map((p) => ["update", p.slug])];
for (const path of paths) {
  const { html } = renderSite(ctx, path, new URLSearchParams());
  styleOk(html, "/" + path.join("/"));
  for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) assert.ok(/\bsrc=/.test(attrs) || /application\/ld\+json/.test(attrs) || body === RING_WAIT, "inline script on /" + path.join("/"));
  assert.doesNotMatch(html.replace(/<script\b[\s\S]*?<\/script>/g, ""), /<[^>"]*(?:"[^"]*"[^>"]*)*\son[a-z]+=/, "inline handler on /" + path.join("/"));
}
for (const file of ["render", "member", "member-page", "traveller-form", "home-page", "sections", "requests", "my-trips", "pay-page"]) assert.doesNotMatch(readFileSync(`lib/website/${file}.ts`, "utf8").replace("<script>${RING_WAIT}", ""), /<script>|\son(?:click|load|focus|error|change|submit)=/, file);
assert.doesNotMatch(readFileSync("lib/surveys/reviews-html.ts", "utf8"), /<script/);
// Pages that need a sign-in or a payment are checked from their source.
const sources = ["lib/website/requests.ts", "lib/website/member.ts", "lib/website/member-page.ts", "lib/website/my-trips.ts", "lib/website/pay-page.ts", "lib/website/traveller-form.ts", "lib/commerce/storefront.ts", "lib/surveys/page.ts", "lib/surveys/reviews-html.ts", ...["site", "home", "page", "survey", "language"].map((x) => `public/site-assets/${x}.js`)];
for (const file of sources) styleOk(readFileSync(file, "utf8").replace(/\r\n/g, "\n"), file);
assert.match(readFileSync("public/_headers", "utf8"), /Strict-Transport-Security: max-age=31536000/);

// Reports in both browser formats are accepted and answered 204; junk is ignored the same way.
const post = (body, type = "application/csp-report") => report(new Request("https://www.localalike.com/api/site/csp-report", { method: "POST", headers: { "content-type": type }, body }));
const logged = []; const keep = console.log; console.log = (line) => logged.push(line);
assert.equal((await post(JSON.stringify({ "csp-report": { "document-uri": "https://www.localalike.com/trips?q=secret", "effective-directive": "script-src-elem", "blocked-uri": "inline", disposition: "report" } }))).status, 204);
assert.equal((await post(JSON.stringify([{ type: "csp-violation", url: "https://www.localalike.com/", body: { effectiveDirective: "img-src", blockedURL: "https://x.example/a.png", disposition: "enforce" } }]), "application/reports+json")).status, 204);
assert.equal((await post("not json")).status, 204);
assert.equal((await post("x".repeat(10), "text/plain")).status, 204);
assert.deepEqual(logged, ["csp report script-src-elem blocked=inline page=https://www.localalike.com/trips", "csp enforce img-src blocked=https://x.example/a.png page=https://www.localalike.com/"], "query strings are not logged");
// Each network is limited (60 in 10 minutes), counted before the body is read; a report of another type is not counted.
assert.deepEqual(limit.calls, [[null, "csp-report", 60, 600000], [null, "csp-report", 60, 600000], [null, "csp-report", 60, 600000]]);
// Past the limit the answer is the same 204, nothing is logged and the body is never read.
const one = JSON.stringify({ "csp-report": { "document-uri": "https://www.localalike.com/a", "effective-directive": "img-src", "blocked-uri": "x" } });
const sent = (body, headers = {}) => new Request("https://www.localalike.com/api/site/csp-report", { method: "POST", headers: { "content-type": "application/csp-report", "cf-connecting-ip": "203.0.113.9", ...headers }, body, duplex: "half" });
logged.length = 0; limit.open = false;
const over = sent(one), refused = await report(over);
assert.equal(refused.status, 204); assert.equal(refused.headers.get("cache-control"), "no-store"); assert.equal(over.bodyUsed, false, "a report past the limit is not read"); assert.deepEqual(logged, []);
assert.equal(limit.calls.at(-1)[0], "203.0.113.9");
limit.open = true;
assert.equal((await report(sent(one))).status, 204); assert.deepEqual(logged, ["csp enforce img-src blocked=x page=https://www.localalike.com/a"]);
// No more than 32,768 bytes are read, whatever the caller says about the length: reading stops and nothing is logged.
logged.length = 0;
let pulled = 0;
const endless = new ReadableStream({ pull(c) { pulled++; c.enqueue(new TextEncoder().encode(pulled === 1 ? '{"csp-report":{"effective-directive":"img-src","blocked-uri":"' : "a".repeat(8192))); } }, { highWaterMark: 0 });
assert.equal((await report(sent(endless))).status, 204); assert.ok(pulled <= 7, "stopped after " + pulled + " parts"); assert.deepEqual(logged, []);
assert.equal((await report(sent(JSON.stringify({ "csp-report": { "effective-directive": "img-src", "blocked-uri": "b".repeat(40000) } })))).status, 204); assert.deepEqual(logged, []);
const stated = sent(one, { "content-length": "40000" });
assert.equal((await report(stated)).status, 204); assert.equal(stated.bodyUsed, false); assert.deepEqual(logged, []);
// A report can never start a new line in the log or carry a control character into it.
const dirty = "\u0000\u0001\u0008\u000b\u000c\u001b[31m\u007f\r\n\t\u2028\u2029";
assert.equal((await report(sent(JSON.stringify({ "csp-report": { "effective-directive": "img" + dirty + "src", "blocked-uri": "x" + dirty + "csp enforce forged", "document-uri": "not a url" + dirty + "y", disposition: "re" + dirty + "p" } })))).status, 204);
assert.equal(logged.length, 1);
assert.doesNotMatch(logged[0], /[\u0000-\u001f\u007f\u2028\u2029]/);
assert.equal(logged[0], "csp re [31m p img [31m src blocked=x [31m csp enforce forged page=not a url [31m y");
console.log = keep;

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
console.log("PASS CSP reporting: report-uri/report-to, no inline scripts or handlers on any page, no inline styles, no style or script from another site, narrowed picture, media and connect sources; reports accepted without query strings; la_site_lang set by the server, HttpOnly and Secure, own pages only.");
