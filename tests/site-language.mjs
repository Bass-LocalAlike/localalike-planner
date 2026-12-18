import assert from "node:assert/strict";
import { seedSite } from "../lib/website/model.ts";
import { renderSite } from "../lib/website/render.ts";

const site = seedSite();
const ctx = { site, today: "2026-12-18", base: "/site", origin: "https://example.invalid", indexable: false };
const paths = [
  [], ["trips"], ["booking","success"], ["update"],
  ...site.pages.map(p=>[p.slug]),
  ...site.posts.map(p=>["update",p.slug]),
  ...site.trips.map(t=>["trips","p",t.slug])
];
const render = (path, search="") => renderSite(ctx,path,new URLSearchParams(search));
for (const path of paths) {
  const en = render(path), th = render(path,"lang=th");
  assert.equal(en.status,200);
  assert.equal(th.status,200);
  assert.match(en.html, /<html lang="en">/);
  assert.match(th.html, /<html lang="th">/);
  // Translation must not affect form actions, option values or price data.
  const contracts = html => html.match(/(?:action|data-rate|data-price|data-dated)="[^"]*"|<option value="[^"]*"/g);
  assert.deepEqual(contracts(th.html),contracts(en.html));
}
assert.ok(render([]).html.includes("Travel beyond the ordinary."));
assert.ok(render([],"lang=th").html.includes(site.settings.hero.title));
assert.ok(render(["trips"],"region=Bangkok&lang=th").html.includes('value="Bangkok" selected'));
assert.ok(render(["trips"],"budget=1").html.includes("No trips match"));
assert.equal(render(["missing"],"lang=th").status,404);
assert.ok(!render(["trips"],"q=%22%3E%3Cscript%3E").html.includes('"><script>'));
console.log("Public language and form checks passed",paths.length,"pages per language");
