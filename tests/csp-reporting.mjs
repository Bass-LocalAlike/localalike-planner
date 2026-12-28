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
import { POST as report } from "../app/api/site/csp-report/route.ts";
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
console.log("PASS CSP reporting: report-uri/report-to, no inline scripts or handlers on any page, no inline styles, no style or script from another site, narrowed picture, media and connect sources; reports accepted without query strings; la_site_lang set by the server, HttpOnly and Secure, own pages only.");
